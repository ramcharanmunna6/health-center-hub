# HEALTH CENTER HUB — M15 PILOT EVIDENCE PACKAGE

> [!IMPORTANT]
> **COMPLIANCE MANDATE**: This document defines the technical and operational evidence artifacts required for audit retention during pilot operation.

---

## 1. Required Evidence Artifacts

| Evidence Domain | Artifact Description | Location / Generator | Verification Status |
|---|---|---|---|
| **Software Baseline** | Frozen Tag `m14-complete` (Commit `f9408e6b5b529aae6dc2c6580ed96ceee7a01a8f`) | Git Repository | `VERIFIED` |
| **Unit & Integration Tests** | Full Jest Test Report (680 tests passed, 31 suites) | `npm run test --workspace=apps/backend` | `VERIFIED` |
| **Build Artifacts** | Clean NestJS backend & Next.js frontend builds | `npm run build` | `VERIFIED` |
| **Database Schema** | Prisma Schema (33 PostgreSQL models synchronized) | `packages/database/prisma/schema.prisma` | `VERIFIED` |
| **Security Tests** | SSRF, RBAC, Patient Isolation, and Secret Redaction Spec | `apps/backend/src/security/` | `VERIFIED` |
| **Audit Logs** | Immutable System Audit Trail for Security Events | PostgreSQL `audit_logs` | `VERIFIED` |
| **Hospital Sign-off** | Executed Data Sharing & Data Processing Agreements | Legal Repository | `NOT VERIFIED (Pending Sign-off)` |
| **First-Patient Gate** | Completed First-Patient Governance Checklist | `docs/m15-first-patient-governance-gate.md` | `NOT VERIFIED (Pending Sign-off)` |
| **Database Restore Evidence** | Non-production Staging Restore Execution Log | Operations Log | `NOT VERIFIED (Pending DBA Execution)` |
| **Staff Training Logs** | Hospital Staff SOP & Incident Response Training Sign-off | Training System | `NOT VERIFIED (Pending Execution)` |

---

## 2. Evidence Retention Policy

1. **Storage Security**: Audit evidence artifacts must be stored in access-controlled, encrypted repositories with immutable logging.
2. **Synthetic Data Rule**: Publicly shared evidence artifacts **MUST NOT** contain real patient identifiers or secrets.
