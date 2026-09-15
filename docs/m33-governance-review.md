# M33 — Clinical Governance Evidence Review & Human Sign-Off Workflow

## Executive Overview

**Milestone 33 (M33)** implements the controlled **HUMAN REVIEW** layer for Health Center Hub governance evidence packages and M25 governance gates.

M33 establishes a strict boundary between automated evidence verification and human governance approval:
- **M32 INTEGRITY VERIFICATION**: Automates SHA-256 package checksum recomputation and 5-gate evidence matrix inspection.
- **M33 HUMAN REVIEW WORKFLOW**: Provides the secure, role-restricted human workbench where authorized reviewers inspect evidence, record findings, request additional evidence, and execute digital sign-offs.

---

## Technical Architecture & Core Rules

### 1. Separation of Duties / Gate-Specific Authorization (Least Privilege)
A reviewer may only perform reviews and sign-offs on governance gates for which they are explicitly authorized:
- `EXECUTIVE_SPONSOR`: `EXECUTIVE_SPONSOR`, `HOSPITAL_ADMIN`, `SYSTEM_ADMIN`
- `LEGAL_DSA_DPA`: `LEGAL_COUNSEL`, `HOSPITAL_ADMIN`, `SYSTEM_ADMIN`
- `DPO_PRIVACY`: `DPO`, `SYSTEM_ADMIN`
- `CLINICAL_GOVERNANCE`: `CLINICAL_GOVERNANCE_OFFICER`, `DOCTOR`, `SYSTEM_ADMIN`
- `DBA_BACKUP_RECOVERY`: `DBA`, `SYSTEM_ADMIN`

Clinical reviewers cannot approve legal or DPO gates; legal reviewers cannot approve clinical gates.

### 2. Review State Lifecycle (`GovernanceReview`)
Reviews progress through a deterministic state machine:
`NOT_STARTED` &rarr; `IN_REVIEW` &rarr; `EVIDENCE_QUERY` &rarr; `READY_FOR_DECISION` &rarr; `APPROVED` | `REJECTED`

*Note*: M33 `REVIEW_APPROVED` state is separate from underlying M25 governance status.

### 3. Server-Side Final Revalidation & Tamper Protection
Before executing a human sign-off:
- The server re-verifies package SHA-256 integrity using `AuditVerificationService`.
- If the checksum has been tampered with or evidence has expired, the sign-off is blocked with a `400 Bad Request`.
- Stale frontend sessions cannot execute sign-offs against altered evidence packages.

### 4. Authoritative M25 Governance Engine Integration
When an authorized human reviewer submits an `APPROVE` decision with mandatory rationale:
- `GovernanceReviewService` invokes `FirstPatientGateService.recordApproval(...)`.
- Updates the authoritative M25 gate status from `NOT_VERIFIED` to `APPROVED`.
- Creates a `GovernanceSignoff` record and emits a PHI-minimized audit log event (`GOVERNANCE_DECISION_APPROVED`).

### 5. AI & Voice Boundaries
- **AI Synthesis**: Administrative summary generation only (`[AI-GENERATED — HUMAN REVIEW REQUIRED]`). AI cannot approve, reject, or sign off.
- **Voice Commands**: View-only intents (`SHOW_GOVERNANCE_REVIEW`, `SHOW_GATE_REVIEW_STATUS`, `SHOW_EVIDENCE_FINDINGS`, `SHOW_OPEN_EVIDENCE_REQUESTS`). Voice cannot make decisions or execute sign-offs.

---

## API Endpoints

- `GET /api/v1/governance-review/packages/:packageId` - Get review status summary for all 5 gates
- `GET /api/v1/governance-review/packages/:packageId/gates/:gateKey` - Get or initialize gate review
- `POST /api/v1/governance-review/reviews/:reviewId/findings` - Record structured finding
- `POST /api/v1/governance-review/reviews/:reviewId/evidence-requests` - Request additional evidence
- `PATCH /api/v1/governance-review/evidence-requests/:requestId` - Fulfill open evidence request
- `POST /api/v1/governance-review/reviews/:reviewId/decision` - Submit human decision & execute digital sign-off
- `POST /api/v1/governance-review/packages/:packageId/gates/:gateKey/ai-summary` - Generate AI review narrative
- `POST /api/v1/governance-review/voice-command` - View-only voice commands

---

## Safety & Governance Guarantees

1. **Governance Gate Preservation**: Gates default to `NOT_VERIFIED` until an authorized human explicitly signs off.
2. **Pilot State Invariant**: Pilot activation remains `PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline`.
3. **Tenant Isolation**: Strict cross-hospital access prohibition (`403 Forbidden`).
4. **Database Canonical**: PostgreSQL/Supabase canonical. 0 SQLite references.
