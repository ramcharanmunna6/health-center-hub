# HEALTH CENTER HUB — M15 BACKUP & RECOVERY GOVERNANCE

> [!IMPORTANT]
> **DISCLAIMER**: This document details application-level backup/recovery verification. Physical database backups, WAL archivity, and Point-in-Time Recovery (PITR) are managed at the Supabase platform tier and require external DBA/operator execution.

---

## 1. Application-Level vs Provider-Level Matrix

| Backup Domain | Verification Level | Implementation | Responsible Party |
|---|---|---|---|
| **Prisma Schema & Migrations** | `VERIFIED` | Canonical `schema.prisma` in version control | Application Developers |
| **Synthetic Demo Seed** | `VERIFIED` | `seed.ts` synthetic data generator | Application Developers |
| **PostgreSQL Database Engine** | `VERIFIED` | Supabase PostgreSQL (Port 6543 / 5432) | Platform Provider / DBA |
| **Automated Daily Backups** | `NOT VERIFIED (Platform Managed)` | Supabase Managed Daily Backups | Supabase Platform DBA |
| **Point-in-Time Recovery (PITR)** | `NOT VERIFIED (Requires Paid Plan)` | Supabase WAL Archiving (Pro Tier) | Supabase Platform DBA |
| **Restore Procedure Testing** | `PROCEDURAL SPECIFICATION ONLY` | Non-production target restore procedure | Designated Lead DBA |

---

## 2. Target Non-Production Restore Procedure

To test database recovery safely without risking production/pilot data:
1. Provision an isolated, non-production target Supabase database instance.
2. Obtain latest verified database dump or export.
3. Execute schema initialization: `npm run db:push` or apply Prisma migrations.
4. Import data dump into the target staging database.
5. Update `DATABASE_URL` in non-production test environment to point to target staging database.
6. Execute full backend test suite (`npm run test`) to verify table integrity, relationships, and user logins.

---

## 3. Operational Objectives

- **Recovery Point Objective (RPO)**: `[TO BE DEFINED BY DBA / OPERATIONS]`
- **Recovery Time Objective (RTO)**: `[TO BE DEFINED BY DBA / OPERATIONS]`
- **Offsite Backup Retention Policy**: `[POLICY DECISION REQUIRED]`
