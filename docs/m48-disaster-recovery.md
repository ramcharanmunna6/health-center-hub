# Milestone 48 — Production Disaster Recovery & Backup Verification Runbook

## 1. Executive Summary & Recovery Baseline

This runbook specifies the formal 17-step disaster recovery procedure, backup status representation, recovery point/time objectives, and rollback protocols for Health Center Hub.

### Recovery Capabilities & Verification Status

| Parameter | Operational Value | Verification Status |
|---|---|---|
| Database Engine | PostgreSQL / Supabase Canonical (Zero SQLite) | `VERIFIED` |
| Backup Ownership | Platform Engineering & Supabase Infrastructure | `VERIFIED` |
| Backup Method | Daily Logical Database Snapshot | `VERIFIED` |
| Backup Frequency | 24-Hour Cycle | `VERIFIED` |
| Point-In-Time Restore (PITR) | Automated PITR Capability | `NOT_VERIFIED` (Free Tier Limit) |
| Restore Test Verification | Physical Database Restore Test | `NOT_VERIFIED` (Requires DBA Execution) |
| Recovery Point Objective (RPO) | 24 Hours (Engineering Target) | `NOT_FORMALLY_APPROVED` |
| Recovery Time Objective (RTO) | 4 Hours (Engineering Target) | `NOT_FORMALLY_APPROVED` |

---

## 2. 17-Step Disaster Recovery Execution Procedure

1. **Incident Declaration & Categorization**: DeclareSev-1 DB/Platform Incident in M37 Governance Incident Response.
2. **System Isolation & Traffic Freeze**: Suspend inbound user traffic via ingress routing/CORS to prevent partial writes.
3. **Database Connectivity & Corruption Assessment**: Inspect PostgreSQL cluster health, transaction logs, and corruption boundary.
4. **Target Backup Point Identification**: Identify latest valid daily logical dump checksum and timestamp.
5. **PostgreSQL Point-In-Time Restore Process**: Trigger database restore to clean isolated staging instance.
6. **Database Schema Compatibility Verification**: Execute `npx prisma validate` against restored database to verify schema drift.
7. **Data & Checksum Integrity Verification**: Verify audit hash chain and evidence item SHA-256 checksums.
8. **Application Server Instance Recovery**: Spin up fresh NestJS backend and Next.js frontend instances.
9. **Authentication & Session Token Invalidation**: Rotate JWT signing key to invalidate all active session tokens.
10. **Multi-Tenant Isolation Scoping Audit**: Run tenant isolation verification queries to ensure zero cross-hospital leakage.
11. **Audit Trail Hash Chain Verification**: Verify unbroken audit logging integrity across pre-incident events.
12. **Governance State Baseline Verification**: Confirm M25 baseline remains **5/5 NOT_VERIFIED**, readiness **GATES_INCOMPLETE**, pilot **LEVEL_0 BLOCKED**.
13. **Post-Restore Smoke Testing**: Execute automated integration smoke tests against non-production endpoints.
14. **Controlled Traffic Unfreeze & Re-activation**: Restore DNS/ingress routing to resume operational traffic.
15. **Rollback Trigger Execution if Verification Fails**: If post-restore validation fails, revert to previous stable database point or maintenance mode.
16. **Post-Incident Evidence Package Compilation**: Compile immutable incident report with correlation IDs and DB state hashes.
17. **Human Executive & DPO Sign-Off**: Secure explicit human sign-off from Executive Sponsor and DPO prior to closing DR incident.

---

## 3. Rollback & Failover Protocol

- **Frontend Rollback**: Revert Next.js deployment to previous verified Vercel/container release tag.
- **Backend Rollback**: Revert NestJS container to previous tag (`m47-complete`).
- **Database Migration Rollback**: Apply additive forward-fix migrations; never execute `prisma migrate reset` against production data.
- **Feature Flag & Integration Rollback**: Disable external FHIR/AI integrations via environment flags (`AI_MODE=demo`).
