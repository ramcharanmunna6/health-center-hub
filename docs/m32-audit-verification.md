# M32 — Clinical Audit Package Verification & Automated Compliance Inspection Workbench

## Executive Overview

**Milestone 32 (M32)** introduces a secure, auditable, SHA-256 verification and automated compliance inspection workbench for the Health Center Hub. M32 inspects and verifies M31 audit evidence packages and evaluates evidence completeness across the 5 M25 governance gates to determine whether the available evidence is sufficient for **HUMAN GOVERNANCE REVIEW**.

M32 operates strictly under the **Critical Governance Boundary**:
- **M32 DOES NOT approve governance gates.**
- **M32 DOES NOT activate the live pilot.**
- **M32 DOES NOT convert evidence presence into human approval.**
- **M32 DOES NOT promote Level 0 to Level 1.**

The workflow pipeline is:
`AUDIT PACKAGE` &rarr; `CHECKSUM VERIFICATION` &rarr; `EVIDENCE INTEGRITY CHECK` &rarr; `GOVERNANCE EVIDENCE COMPLETENESS CHECK` &rarr; `EXPIRY/STATUS VALIDATION` &rarr; `READINESS ASSESSMENT` &rarr; `HUMAN REVIEW`

---

## Technical Architecture

### 1. SHA-256 Checksum Integrity Verification (`AuditVerificationService`)
- Recomputes canonical SHA-256 checksums over raw audit package contents (`packageDataJson`).
- Compares calculated SHA-256 checksums directly against stored package checksums without trusting supplied hashes.
- Classifies package integrity status as:
  - `VALID`: Recomputed hash matches stored hash exactly.
  - `MISMATCH`: Recomputed hash does not match stored hash (treated as an evidence integrity failure).
  - `MISSING_CHECKSUM`: Package lacks stored hash.
  - `INVALID_PACKAGE`: Package data is malformed or unparseable.
  - `UNVERIFIABLE`: Package or tenant context is unavailable.

### 2. M25 Five-Gate Evidence Matrix Evaluation
For each of the 5 required M25 governance gates, M32 inspects corresponding evidence:
1. `EXECUTIVE_SPONSOR` (Required: Executive charter & sponsorship sign-off)
2. `LEGAL_DSA_DPA` (Required: Data Sharing Agreement & Data Processing Addendum)
3. `DPO_PRIVACY` (Required: Data Protection Impact Assessment & Privacy review)
4. `CLINICAL_GOVERNANCE` (Required: Clinical safety & protocol review)
5. `DBA_BACKUP_RECOVERY` (Required: Database backup, RTO/RPO recovery verification)

For each gate, the matrix reports:
- Governance gate name
- Current human governance status (strictly `NOT_VERIFIED`)
- Evidence status (`PRESENT` | `MISSING` | `INCOMPLETE`)
- Evidence integrity (`VALID` | `MISMATCH` | `UNVERIFIABLE`)
- Expiry / Stale status (`VALID` | `EXPIRED` | `STALE`)
- Reviewer readiness (`AVAILABLE_FOR_HUMAN_REVIEW` | `BLOCKED`)

### 3. Compliance Readiness Assessment Model
Evaluates total evidence status and assigns a deterministic overall readiness state:
- `NOT_READY`: Critical evidence is missing, expired, conflicting, or integrity verification failed.
- `INCOMPLETE`: Partial evidence exists, but complete required package is unavailable.
- `READY_FOR_HUMAN_REVIEW`: Required evidence package is present, valid, and integrity-verified for human inspection.

**IMPORTANT**: `READY_FOR_HUMAN_REVIEW` strictly indicates that evidence is intact for human review, and does **NOT** equal `APPROVED` or `PILOT ACTIVATED`.

### 4. Administrative AI Synthesis & Voice Boundaries
- **AI Synthesis**: Generates administrative summaries of verification results labeled explicitly as `[AI-GENERATED — HUMAN REVIEW REQUIRED]`. AI cannot approve gates or alter evidence.
- **Voice Commands**: Supports view-only voice intents (`SHOW_AUDIT_VERIFICATION`, `SHOW_GOVERNANCE_EVIDENCE_STATUS`, `SHOW_MISSING_EVIDENCE`, `SHOW_COMPLIANCE_READINESS`). Voice commands are prohibited from making approval decisions or mutating evidence.

### 5. Audit Logging & Security
- Emits PHI-minimized audit events (`AUDIT_PACKAGE_RETRIEVED`, `AUDIT_PACKAGE_VERIFICATION_COMPLETED`, `AUDIT_PACKAGE_CHECKSUM_VALID`, `AUDIT_PACKAGE_CHECKSUM_MISMATCH`, `AUDIT_GOVERNANCE_READINESS_GENERATED`).
- Enforces strict tenant/hospital isolation and RBAC (`CLINICAL_GOVERNANCE_OFFICER`, `DPO`, `HOSPITAL_ADMIN`, `SYSTEM_ADMIN`).
- Zero raw secrets or tokens logged.

### 6. Frontend Inspection Workbench (`AuditVerificationWorkbench.tsx`)
- Displays package integrity status badge, canonical SHA-256 hash comparison, 5-gate evidence matrix table, readiness assessment state, and AI compliance synthesis.
- Embedded inside `PilotDecisionDashboard.tsx`.

---

## API Endpoints

- `GET /api/v1/audit-verification/packages/:packageId` - Retrieve audit package metadata
- `POST /api/v1/audit-verification/packages/:packageId/verify` - Perform SHA-256 package checksum verification
- `POST /api/v1/audit-verification/packages/:packageId/compliance-check` - Execute full 5-gate compliance check
- `GET /api/v1/audit-verification/packages/:packageId/readiness` - Get compliance readiness assessment
- `POST /api/v1/audit-verification/packages/:packageId/report` - Generate persistent audit verification report
- `POST /api/v1/audit-verification/packages/:packageId/ai-summary` - Generate administrative AI summary
- `POST /api/v1/audit-verification/voice-command` - Process view-only voice commands

---

## Governance & Safety Guarantees

1. **Governance Gate States**:
   - `EXECUTIVE_SPONSOR`: `NOT_VERIFIED`
   - `LEGAL_DSA_DPA`: `NOT_VERIFIED`
   - `DPO_PRIVACY`: `NOT_VERIFIED`
   - `CLINICAL_GOVERNANCE`: `NOT_VERIFIED`
   - `DBA_BACKUP_RECOVERY`: `NOT_VERIFIED`
2. **Pilot State**: `PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline`
3. **Database Canonical**: PostgreSQL/Supabase canonical. 0 SQLite references in production code.
4. **Tenant Isolation**: Cross-hospital access strictly prohibited.
