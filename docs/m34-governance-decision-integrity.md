# M34 — Clinical Governance Decision Integrity & Controlled Activation Readiness

## Executive Overview

**Milestone 34 (M34)** introduces the **FINAL DECISION INTEGRITY & ACTIVATION READINESS** layer for the Health Center Hub. M34 guarantees that a governance decision or sign-off can only become effective when all 10 decision preconditions are deterministically revalidated server-side, preventing duplicate sign-offs, stale session overwrites, and tampered evidence approvals.

M34 operates under the strict **Critical Governance Boundary**:
- **Zero Real-World Approval Fabrication**: Development and testing must NOT fabricate approvals.
- **Zero Automatic Governance Gate Approval**: M34 evaluates decision preconditions; it does NOT auto-approve gates.
- **Zero Automatic Pilot Activation**: Pilot activation state remains strictly `PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline`.

---

## Technical Architecture & Core Rules

### 1. The 10 Decision Preconditions Inspector (`GovernanceDecisionIntegrityService`)
Before a human decision sign-off can be processed by the authoritative M25 governance engine, M34 evaluates 10 preconditions:
1. `AUTHORIZATION`: Validates gate-specific role permission (`EXECUTIVE_SPONSOR`, `LEGAL_COUNSEL`, `DPO`, `CLINICAL_GOVERNANCE_OFFICER`, `DBA`).
2. `TENANT_SCOPE`: Verifies strict hospital tenant isolation.
3. `EVIDENCE_INTEGRITY`: Recomputes package SHA-256 checksum and compares against stored hash.
4. `EVIDENCE_COMPLETENESS`: Confirms all required evidence items for all 5 gates are present.
5. `EVIDENCE_FRESHNESS`: Verifies no evidence items are expired or past revalidation thresholds.
6. `EVIDENCE_REQUESTS`: Confirms zero open blocking evidence requests exist.
7. `BLOCKING_FINDINGS`: Verifies zero unresolved blocking review findings exist (`EVIDENCE_INSUFFICIENT`, `EVIDENCE_MISSING`, `EVIDENCE_EXPIRED`, `EVIDENCE_CONFLICT`, `REVIEWER_CONCERN`).
8. `REVIEW_STATE`: Validates review state machine consistency.
9. `CONCURRENCY`: Prevents double clicks, duplicate sign-offs, and stale session collisions.
10. `GOVERNANCE_STATE`: Verifies alignment with authoritative M25 gate status.

### 2. Server-Side Final Decision Revalidation & Idempotency
- Re-evaluates all 10 preconditions server-side immediately before decision finalization.
- If any precondition fails (`FAIL`), finalization is blocked with `400 Bad Request` and logged in audit trails (`GOVERNANCE_DECISION_VALIDATION_FAILED`).
- Handles duplicate sign-offs idempotently (`GOVERNANCE_DECISION_DUPLICATE_BLOCKED`).

### 3. Controlled Activation Readiness Evaluator
- Evaluates overall pilot readiness across:
  - 5 M25 Governance Gates (`EXECUTIVE_SPONSOR`, `LEGAL_DSA_DPA`, `DPO_PRIVACY`, `CLINICAL_GOVERNANCE`, `DBA_BACKUP_RECOVERY`)
  - SHA-256 package checksum integrity
  - Technical prerequisites (environment kill-switch, telemetry, database connection, SSRF validator)
  - Emergency suspension status
- Readiness classification: `NOT_READY`, `GATES_INCOMPLETE`, `EVIDENCE_INCOMPLETE`, `REQUIRES_HUMAN_REVIEW`, `READY_FOR_ACTIVATION_REVIEW`.
- **Strict Human Activation Boundary**: Displays notice `"Automated readiness checks do not constitute governance approval. Pilot activation requires explicit authorized human review."`

### 4. AI & Voice Security Boundaries
- **AI Synthesis**: Precondition integrity explanation tagged `[AI-GENERATED — HUMAN REVIEW REQUIRED]`. AI cannot approve, sign, or activate.
- **Voice Commands**: View-only intents (`SHOW_DECISION_READINESS`, `SHOW_GATE_PRECONDITIONS`, `SHOW_BLOCKING_FINDINGS`, `SHOW_ACTIVATION_READINESS`). Voice cannot approve, sign, or activate.

---

## API Endpoints

- `GET /api/v1/governance-integrity/gates/:gateKey/preconditions` - Evaluate 10 decision preconditions
- `POST /api/v1/governance-integrity/reviews/:reviewId/validate` - Server-side validation of preconditions
- `POST /api/v1/governance-integrity/reviews/:reviewId/finalize` - Finalize human decision with revalidation & M25 integration
- `GET /api/v1/governance-integrity/readiness` - Calculate controlled activation readiness
- `POST /api/v1/governance-integrity/activation-check` - Run full activation readiness check
- `POST /api/v1/governance-integrity/packages/:packageId/gates/:gateKey/ai-summary` - Generate AI integrity narrative
- `POST /api/v1/governance-integrity/voice-command` - Process view-only voice commands

---

## Governance & Safety Guarantees

1. **Governance Gate State Invariant**: All 5 gates default to `NOT_VERIFIED` until an authorized human explicitly signs off.
2. **Pilot State Invariant**: `PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline`.
3. **Database Canonical**: PostgreSQL/Supabase canonical. 0 SQLite references.
4. **Tenant Isolation**: Cross-hospital access strictly prohibited (`403 Forbidden`).
