# HEALTH CENTER HUB — M12 CONTROLLED PILOT
## PostgreSQL Infrastructure Backup & PITR Recovery Handoff Package

---

### 1. DBA HANDOFF DOCUMENT

#### A. Purpose
This document provides the official technical specification, verification checklists, safe restoration procedures, and sign-off template for a Cloud Infrastructure Database Administrator (DBA) or Infrastructure Operations Engineer. 

The purpose of this handoff package is to establish, test, and operationally verify PostgreSQL physical backups, continuous Write-Ahead Logging (WAL) archiving, and Point-In-Time Recovery (PITR) capabilities **BEFORE** real patient data is introduced into the Health Center Hub Controlled Pilot (M12).

#### B. Current Status
```text
CURRENT BACKUP & RECOVERY STATUS: BACKUP/RECOVERY NOT VERIFIED
```
> **Notice**: All software application logic, database schema constraints, atomic transaction boundaries (`prisma.$transaction`), and idempotent FHIR import mechanisms (`ImportedRecordProvenance`) are 100% verified via automated test suites. However, infrastructure-level database snapshot execution, WAL log shipping, and cloud server restoration tests **CANNOT** be claimed as verified from the software repository alone and require physical DBA execution on cloud deployment infrastructure.

#### C. Required Infrastructure Capabilities
The cloud deployment environment MUST provide the following infrastructure capabilities prior to real patient onboarding:
- **Managed PostgreSQL Database Instance**: PostgreSQL (v14 or higher) with full WAL capability (`wal_level = replica` or `logical`).
- **Continuous WAL Archiving**: `archive_command` or native cloud WAL shipping to isolated cloud storage.
- **Automated Physical Backups**: Daily full instance/cluster snapshots.
- **Isolated Backup Storage**: Storage independent from the primary database cluster.
- **Off-Site / Multi-Region Replication**: Backup object storage replicated across distinct fault domains or cloud regions.
- **Encryption at Rest & in Transit**: KMS-managed encryption for backup storage buckets and TLS/SSL for database transport.
- **Least-Privilege Access Controls**: Dedicated IAM roles restricting backup bucket access to infrastructure backup services.
- **Backup Health Monitoring**: Real-time alert triggers for failed WAL archival runs or dropped snapshot schedules.
- **Isolated Recovery Environment**: Staging cluster environment isolated from production/pilot data paths.
- **Point-In-Time Recovery (PITR)**: Automated script or cloud engine capability to restore to a specific target timestamp.

#### D. Application Architectural Assumptions
The Health Center Hub software architecture relies on the following verified database assumptions:
- **PostgreSQL is Canonical**: `packages/database/prisma/schema.prisma` strictly targets `postgresql`. SQLite fallbacks do NOT exist.
- **ORM & Migrations**: Schema updates and database migrations are managed via Prisma (`npx prisma validate`, `npx prisma db push`).
- **Transactional Integrity**: Clinical records, access logs, and provenance metadata execute inside atomic database transactions.
- **Idempotent Import Design**: FHIR imports compute data hash checksums and register `ImportedRecordProvenance` entries. Re-playing imports skips duplicate mutations.
- **Architectural Boundary**: Application-level data consistency does **NOT** replace infrastructure disaster recovery or physical database restoration.

---

### 2. BACKUP VERIFICATION CHECKLIST

- [ ] `[1]` Production/pilot PostgreSQL instance identified.
- [ ] `[2]` Database name and schema verified (`health_center_hub` / `public`).
- [ ] `[3]` Infrastructure backup strategy formally approved by Infrastructure Lead.
- [ ] `[4]` Daily automated full snapshot schedule configured.
- [ ] `[5]` Backup retention policy configured (minimum 30-day retention).
- [ ] `[6]` Primary backup storage location configured (e.g., S3/Blob storage).
- [ ] `[7]` Off-site / cross-region secondary storage replication configured.
- [ ] `[8]` Backup storage encryption at rest verified (KMS managed).
- [ ] `[9]` Backup storage access restricted to authorized backup IAM service role.
- [ ] `[10]` Backup credentials isolated from application connection credentials.
- [ ] `[11]` Backup status monitoring enabled.
- [ ] `[12]` Backup failure alert notifications configured to notify on-call DBA.
- [ ] `[13]` Initial full database physical backup completed successfully.
- [ ] `[14]` Backup file size, checksum, and file integrity verified.

---

### 3. WAL ARCHIVING CHECKLIST

- [ ] `[1]` PostgreSQL WAL archiving enabled (`wal_level = replica`, `archive_mode = on`).
- [ ] `[2]` WAL archive destination storage bucket identified.
- [ ] `[3]` WAL archive retention policy defined (matching target recovery point objective).
- [ ] `[4]` Continuous WAL archival process monitored in real time.
- [ ] `[5]` WAL archival failure alert configured (trigger alert if WAL segment unarchived > 15 mins).
- [ ] `[6]` WAL archive bucket access controls and encryption verified.
- [ ] `[7]` Archived WAL log storage is physically isolated from primary database compute/disk.
- [ ] `[8]` WAL recovery & log replay procedure documented and accessible to DBA.

---

### 4. SAFE BACKUP RESTORE PROCEDURE

> [!CAUTION]
> **CRITICAL SAFETY DIRECTIVE**:  
> A documented restore procedure is **NOT** equivalent to a verified restore test.  
> Restoration tests MUST be performed in a separate, isolated recovery environment.  
> **NEVER** attempt a restore test against the primary database instance or active pilot environment.

#### Safe Restore Verification Workflow:
1. Provision a clean, isolated non-production recovery server or staging database instance.
2. Ensure network isolation prevents the recovery instance from connecting to live hospital integration adapters or external endpoints.
3. Download a verified physical database backup snapshot from the backup storage bucket.
4. Execute physical database restoration into the isolated recovery instance.
5. Inspect database schema tables (`users`, `patients`, `hospitals`, `medical_records`, `consents`, `audit_logs`).
6. Run `npx prisma validate` against the restored database to confirm schema alignment.
7. Execute synthetic read-only queries to verify data record consistency across core tables.
8. Record exact restoration duration (time required from backup retrieval to database operational readiness).
9. Tear down or sanitize the isolated recovery instance upon verification completion.

---

### 5. SAFE POINT-IN-TIME RECOVERY (PITR) TEST PROCEDURE

The DBA should execute the following high-level safe PITR test in an isolated staging environment:

1. **Select Recovery Target**: Choose a specific target timestamp ($T_{target}$) in the past for restoration.
2. **Retrieve Base Backup**: Identify and pull the physical base snapshot taken immediately prior to $T_{target}$.
3. **Provision Isolated Staging Cluster**: Spin up a sandbox/staging PostgreSQL instance.
4. **Configure Recovery Target**: Set recovery target parameters in staging instance (`recovery_target_time = '$T_{target}'`, `recovery_target_action = 'promote'`).
5. **Replay WAL Logs**: Initiate recovery process; PostgreSQL fetches archived WAL logs and replays transactions up to $T_{target}$.
6. **Verify Data State**: Connect to the restored staging instance and verify database state matches expectations at $T_{target}$.
7. **Record Recovery Timestamp & Duration**: Document $T_{target}$, test execution timestamp, and elapsed recovery time.
8. **Evaluate Data-Loss Window**: Calculate difference between $T_{target}$ and latest logged transaction prior to test incident to confirm RPO adherence.
9. **Preserve Evidence**: Export recovery logs, command outputs, and validation metrics to the audit log archive.

---

### 6. RECOVERY OBJECTIVES (RPO & RTO)

The following operational metrics MUST be formally reviewed, filled, and signed off by the Cloud DBA and Infrastructure Sponsor:

- **Recovery Point Objective (RPO)**: `[TO BE DEFINED BY DBA]` *(Target Metric: Maximum acceptable data loss duration, e.g., < 15 minutes)*
- **Recovery Time Objective (RTO)**: `[TO BE DEFINED BY DBA]` *(Target Metric: Maximum acceptable recovery downtime, e.g., < 1 hour)*

*Explanation*: RPO and RTO values represent explicit business and operational agreements between the infrastructure team, clinical pilot leads, and platform leadership. They must be validated through actual restore testing before pilot commencement.

---

### 7. BACKUP SECURITY VERIFICATION CHECKLIST

- [ ] `[1]` Encryption at rest verified for all full backups and WAL archive buckets.
- [ ] `[2]` Public access explicitly blocked (`BlockPublicAccess = true`) on backup storage containers.
- [ ] `[3]` Cloud DBA administrative privileges reviewed according to least-privilege principles.
- [ ] `[4]` Backup storage access keys strictly separated from application `DATABASE_URL` credentials.
- [ ] `[5]` No database passwords, connection strings, or cloud access keys stored in Git.
- [ ] `[6]` No database credentials exposed to frontend browser bundles or client-side assets.
- [ ] `[7]` Database backup execution logs sanitized to prevent plaintext credential leaks.
- [ ] `[8]` Restored staging environment network access strictly restricted to authorized DBA IPs.
- [ ] `[9]` All manual backup and restore operations logged to infrastructure audit logs.

---

### 8. RECOVERY OWNERSHIP & ASSIGNMENT

- **Primary Recovery Owner**: `[TO BE ASSIGNED BY INFRASTRUCTURE TEAM]`
- **Secondary / Backup Recovery Owner**: `[TO BE ASSIGNED BY INFRASTRUCTURE TEAM]`
- **Escalation Contact / Lead DBA**: `[TO BE ASSIGNED BY INFRASTRUCTURE TEAM]`

---

### 9. REQUIRED DBA EVIDENCE FOR SIGN-OFF

To transition the Backup & Recovery gate from `NOT VERIFIED` to `VERIFIED`, the Cloud DBA must provide a non-sensitive audit evidence package containing:

1. **Backup Completion Evidence**: Infrastructure log or cloud console confirmation of successful physical snapshot.
2. **WAL Archiving Log**: Log snippet proving continuous WAL segment archiving over a 24-hour period.
3. **Restore Test Summary**: Documented completion of physical snapshot restoration into an isolated staging environment.
4. **PITR Test Summary**: Documented completion of WAL log replay to a target timestamp.
5. **Execution Timestamps**: Exact date, start time, and completion time of test restoration runs.
6. **Recovery Duration (RTO)**: Total measured downtime during staging restore test.
7. **Calculated RPO**: Measured data-loss window during staging PITR test.
8. **Restoration Environment ID**: Staging cluster identifier used for test execution.
9. **Responsible DBA Signature**: Name, title, and digital signature of the executing DBA.

> **Security Note**: Evidence reports must NEVER include plaintext passwords, connection strings, AWS secret keys, or patient PII.

---

### 10. FINAL DBA SIGN-OFF TEMPLATE

```text
================================================================================
HEALTH CENTER HUB — M12 POSTGRESQL BACKUP & RECOVERY SIGN-OFF FORM
================================================================================

POSTGRESQL PHYSICAL BACKUP:
[ ] VERIFIED

WAL CONTINUOUS ARCHIVING:
[ ] VERIFIED

BACKUP RESTORE TEST (ISOLATED STAGING):
[ ] VERIFIED

POINT-IN-TIME RECOVERY (PITR) TEST:
[ ] VERIFIED

BACKUP SECURITY & ENCRYPTION:
[ ] VERIFIED

OPERATIONAL METRICS VERIFIED:
- MEASURED RPO: [VALUE] (e.g. 5 minutes)
- MEASURED RTO: [VALUE] (e.g. 25 minutes)
- RESTORE TEST ENVIRONMENT: [VALUE] (e.g. staging-restore-node-01)
- TEST EXECUTION DATE: [VALUE] (YYYY-MM-DD)

DBA RESPONSIBILITY & SIGNATURE:
- PRIMARY DBA NAME: [VALUE]
- TITLE / ROLE: [VALUE]
- ORGANIZATIONAL AFFILIATION: [VALUE]

OVERALL BACKUP & RECOVERY GATE RESULT:
[ ] BACKUP/RECOVERY VERIFIED
[x] BACKUP/RECOVERY NOT VERIFIED

================================================================================
```

---

### 11. REAL-PATIENT-DATA GATE & REGULATORY STATEMENT

> [!CAUTION]
> **REAL PATIENT DATA GATE DIRECTIVE**:  
> Real patient data must **NOT** be introduced into the Health Center Hub pilot until all required technical, hospital onboarding, legal/privacy, operational, and backup/recovery gates have been independently approved and signed off.  
>  
> Completion of this documentation package does **NOT** constitute legal HIPAA certification, GDPR compliance approval, ISO 27001 certification, or medical device regulatory clearance.
