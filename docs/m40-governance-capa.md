# Milestone 40 — Governance Corrective Action Planning & Preventive Action (CAPA) Management

## Executive Overview

Milestone 40 (M40) introduces the **HUMAN-OWNED RESPONSE layer** for governance early warnings, evidence change events, safety freezes, incidents, recurring risk trends, and findings.

M40 manages human corrective actions (addressing identified existing problems) and preventive actions (addressing recurring or potential risks before they escalate).

```
WARNING / FINDING / INCIDENT
        ↓
CORRECTIVE ACTION IDENTIFIED
        ↓
ACTION PROPOSED
        ↓
AUTHORIZED HUMAN ASSIGNMENT
        ↓
DUE DATE / PRIORITY SLA
        ↓
ACTION IN PROGRESS
        ↓
EVIDENCE SUBMITTED
        ↓
HUMAN VERIFICATION (Separation of Duties)
        ↓
EFFECTIVENESS REVIEW
        ↓
VERIFIED → CLOSED
```

---

## Authoritative Governance Boundaries

> [!IMPORTANT]
> **Strict Non-Negotiable Governance Boundaries**:
> - **M25** remains authoritative for governance gate approval/rejection and pilot activation.
> - **M36** remains authoritative for safety freezes and evidence-change integrity.
> - **M37** remains authoritative for governance incident lifecycle.
> - **M38** remains authoritative for historical governance analytics.
> - **M39** remains authoritative for early warning generation.
> - **M40** manages human corrective/preventive actions around those systems.
>
> **M40 MUST NOT**:
> - Approve or reject governance gates.
> - Activate the pilot or modify expansion levels.
> - Release or trigger safety freezes.
> - Automatically close governance incidents or clear early warnings.
> - Fabricate evidence or human verification decisions.
> - Perform clinical treatment decisions.
>
> Completing a CAPA does **NOT** constitute governance gate approval or pilot activation.

---

## CAPA Types & Sources

### CAPA Types:
- `CORRECTIVE_ACTION`: Addressed to resolve an identified existing problem (e.g., M37 incident, M33 finding, M36 checksum mismatch).
- `PREVENTIVE_ACTION`: Addressed to resolve recurring or potential risks before they escalate (e.g., M39 early warning, M38 risk trend).

### Supported Source Categories:
- `M33_FINDING`
- `M36_EVIDENCE_CHANGE`
- `M36_SAFETY_FREEZE`
- `M37_GOVERNANCE_INCIDENT`
- `M38_RISK_TREND`
- `M39_EARLY_WARNING`
- `MANUAL_GOVERNANCE_ACTION`

---

## Deterministic Lifecycle & State Machine

```
PROPOSED
  ↓ (assignCapa)
ASSIGNED
  ↓ (startCapa)
IN_PROGRESS
  ↓ (submitEvidence)
AWAITING_VERIFICATION
  ↓ (verifyCapa: VERIFIED)
VERIFIED
  ↓ (reviewEffectiveness)
EFFECTIVENESS_REVIEW
  ↓ (closeCapa)
CLOSED
```

### Operational Transitions:
- If verification decision is `REJECTED`: CAPA transitions back to `IN_PROGRESS`.
- If effectiveness outcome is `INEFFECTIVE`: CAPA transitions back to `IN_PROGRESS` (reopened for remediation).
- Invalid transitions (e.g., `PROPOSED` → `CLOSED` directly) are rejected with `BadRequestException`.

---

## Human Verification & Separation of Duties

- **Self-Verification Guard**: To preserve separation-of-duties governance standards, the user who proposed or owns a CAPA cannot verify their own evidence (`userId !== ownerId && userId !== proposedById`).
- **Server-Side Closure Engine**: Closure is blocked (`CAPA_CLOSURE_BLOCKED`) unless mandatory human evidence verification (`verificationState === 'VERIFIED'`) and effectiveness reviews are completed.

---

## Priority SLAs & Overdue Detection

- **CRITICAL**: 2 hours SLA
- **HIGH**: 6 hours SLA
- **MEDIUM**: 12 hours SLA
- **LOW**: 24 hours SLA

Overdue status (`dueAt < now`) triggers operational notifications and alerts without automatically cancelling or closing the action.

---

## Security, Privacy, RBAC & Tenant Isolation

- **RBAC Enforcement**: `DOCTOR`, `HOSPITAL_STAFF`, `HOSPITAL_ADMIN`, `SYSTEM_ADMIN` authorized. `PATIENT` and `CAREGIVER` explicitly denied (403 Forbidden).
- **Tenant Isolation**: Validates `requestHospitalId === hospitalId`. Cross-hospital queries strictly blocked.
- **Audit Logging**: All actions produce PHI-minimized audit entries (`CAPA_CREATED`, `CAPA_ASSIGNED`, `CAPA_EVIDENCE_SUBMITTED`, `CAPA_VERIFIED`, `CAPA_EFFECTIVENESS_REVIEWED`, `CAPA_CLOSED`).
- **AI Boundary**: Read-only AI summary labeled `[AI-GENERATED — HUMAN REVIEW REQUIRED]`. AI cannot mutate state.
- **Voice Boundary**: Voice assistant supports view-only commands (`SHOW_MY_CAPAS`, `SHOW_OPEN_CAPAS`, etc.) without mutation permissions.

---

## Verification & Baseline

- **M40 Spec Suite**: `apps/backend/src/security/m40-governance-capa.spec.ts` (50 tests passed).
- **Full Regression**: 56 suites, 1,737 tests passing cleanly.
- **Prisma Schema**: `GovernanceCapa`, `GovernanceCapaEvent`, `GovernanceCapaEvidence`, `GovernanceCapaEffectiveness` models added to PostgreSQL/Supabase canonical schema.
- **SQLite References**: 0 references in production code.
