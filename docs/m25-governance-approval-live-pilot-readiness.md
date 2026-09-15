# Milestone 25 — Governance Approval & Live Pilot Readiness Framework

> [!IMPORTANT]
> **CRITICAL MANDATORY PRINCIPLE: SOFTWARE READINESS != REAL-WORLD GOVERNANCE APPROVAL**  
> Milestone 25 (M25) establishes the software data models, state machines, evidence tracking, RBAC, audit logging, atomic revalidation, and race-condition protections for the five required real-world governance gates.  
> **SOFTWARE LOGIC WILL NEVER GENERATE SYNTHETIC APPROVALS OR AUTOMATICALLY ACTIVATE PRODUCTION.** The default operational state remains safely `PILOT ACTIVATION BLOCKED` (`LEVEL_0` — Synthetic Baseline) until actual authorized human stakeholders submit valid evidence references.

---

## 1. Objective & Scope
Milestone 25 (M25) formalizes the governance approval and readiness layer required before Health Center Hub can transition from:

```
[ LEVEL_0: PILOT ACTIVATION BLOCKED ]  ──(5/5 Human Gate Approvals)──►  [ LEVEL_1: CONTROLLED LIVE PILOT ]
```

M25 establishes an auditable, explicit 5-gate framework that bridges software readiness with real-world executive, legal, privacy, clinical, and database sign-offs.

---

## 2. The 5 Required Governance Approval Gates

| Gate Key | Gate Name | Category | Purpose & Evidence Standard |
|---|---|---|---|
| **`EXECUTIVE_SPONSOR`** | Executive & Hospital Sponsor Approval | Executive Authorization | Confirms organizational executive sponsorship and authority for controlled live pilot. Requires formal signed executive mandate. |
| **`LEGAL_DSA_DPA`** | Legal Council Data Sharing & Processing Agreement | Legal Approval | Confirms executed legal data-sharing/data-processing agreements (DSA/DPA). Requires executed legal contract reference. |
| **`DPO_PRIVACY`** | Data Protection Officer Privacy & Consent Review | Privacy Approval | Confirms DPO privacy impact assessment and consent workflow authorization. Requires formal DPO sign-off reference. |
| **`CLINICAL_GOVERNANCE`** | Clinical Lead & Identity Linking SOP Sign-Off | Clinical Safety | Confirms CMO/Clinical Lead approval of anti-merge SOP and identity matching safeguards. Requires clinical safety sign-off reference. |
| **`DBA_BACKUP_RECOVERY`** | DBA PostgreSQL Backup & Staging Restore Verification | Database Verification | Confirms database backup/recovery readiness through authorized staging restore test log. Requires DBA restore test log reference. |

---

## 3. Controlled Gate Status Lifecycle

```
[ NOT_VERIFIED ] ──► [ SUBMITTED ] ──► [ UNDER_REVIEW ] ──► [ APPROVED ]
                                                                 │
                                                   ┌─────────────┴─────────────┐
                                                   ▼                           ▼
                                            [ REJECTED ]                [ EXPIRED ]
```

- **`NOT_VERIFIED`**: Default initial state. No valid evidence reference submitted.
- **`SUBMITTED`**: Safe evidence reference submitted by authorized operator; awaiting review.
- **`UNDER_REVIEW`**: Active review in progress by authorized governance officer.
- **`APPROVED`**: Formally approved by authorized human administrator with valid evidence reference.
- **`REJECTED`**: Governance gate denied with mandatory logged reason.
- **`EXPIRED`**: Approval date exceeded `expiresAt` threshold. Automatically revokes Level 1 eligibility.

---

## 4. Level 0 vs Level 1 Semantics & Eligibility Rules

### `LEVEL_0` (Synthetic Baseline)
- **Status**: `PILOT_ACTIVATION_BLOCKED`
- **Scope**: Internal synthetic test rehearsal only.
- **Rules**: Active while ANY of the 5 required governance gates is `NOT_VERIFIED`, `SUBMITTED`, `UNDER_REVIEW`, `REJECTED`, or `EXPIRED`. Zero real patient data traffic permitted.

### `LEVEL_1_ELIGIBLE`
- **Status**: `LEVEL_1_ELIGIBLE` (Readiness Evaluator Output)
- **Rules**: Evaluated dynamically when all 5 gates are `APPROVED`, valid, unexpired, evidence references exist, environment checks pass, and no emergency suspension is active.
- **Boundary**: `LEVEL_1_ELIGIBLE` does NOT activate production. An explicit authorized human activation action is required.

### `LEVEL_1` (Controlled Live Pilot Activation)
- **Status**: `CONTROLLED_LIVE_PILOT`
- **Rules**: Explicitly triggered via `POST /api/v1/governance/level1/activate` by an authenticated `HOSPITAL_ADMIN` or `SYSTEM_ADMIN` matching the target hospital scope.

---

## 5. Human Approval Boundary & AI / Voice Isolation

> [!CAUTION]
> **STRICT AUTHORIZATION BOUNDARY**:
> 1. **AI Assistants**: Strictly DENIED from approving governance gates or executing Level 1 activation.
> 2. **Voice Interface**: Strictly DENIED from approving governance gates or executing Level 1 activation.
> 3. **Patients & Caregivers**: Strictly DENIED from viewing platform governance controls or approving gates.
> 4. **Hospital Staff**: Read-only access to governance status. Cannot approve gates.
> 5. **Software Automation**: Strictly DENIED from inferring approval from passing tests.

---

## 6. Activation Race Condition Protection & Atomic Double-Check

To prevent activation race conditions (where a gate is revoked or expired during the activation sequence):

```
1. Operator requests Level 1 Activation
                      ↓
2. Atomic Transactional Pre-Check (Re-evaluates 100% of gates, evidence, & kill-switches)
                      ↓
          ┌───────────┴───────────┐
          ▼                       ▼
   [Any Gate Invalid]     [All 5 Gates APPROVED]
          │                       │
          ▼                       ▼
[PILOT_ACTIVATION_BLOCKED] [CONTROLLED_LIVE_PILOT]
```

If ANY gate status changes during activation, the transaction fails safely with `403 Forbidden` and audits a `LEVEL1_ACTIVATION_BLOCKED` event.

---

## 7. M25 Audit Events

All governance actions log PHI-sanitized, secret-sanitized events using `AuditService`:

- `GOVERNANCE_GATE_CREATED`
- `GOVERNANCE_EVIDENCE_SUBMITTED`
- `GOVERNANCE_GATE_REVIEW_STARTED`
- `GOVERNANCE_GATE_APPROVED`
- `GOVERNANCE_GATE_REJECTED`
- `GOVERNANCE_GATE_EXPIRED`
- `LEVEL1_READINESS_EVALUATED`
- `LEVEL1_ACTIVATION_BLOCKED`
- `LEVEL1_ACTIVATION_ELIGIBLE`
- `LEVEL1_ACTIVATION_REQUESTED`
- `LEVEL1_ACTIVATED`

---

## 8. REST API Specifications

- `GET /api/v1/governance/gates?hospitalId=...`: Retrieve all 5 governance gates.
- `GET /api/v1/governance/gates/:id`: Retrieve single gate.
- `POST /api/v1/governance/gates/:id/evidence`: Submit safe evidence reference.
- `POST /api/v1/governance/gates/:id/approve`: Approve gate (`HOSPITAL_ADMIN` / `SYSTEM_ADMIN`).
- `POST /api/v1/governance/gates/:id/reject`: Reject gate with mandatory reason.
- `GET /api/v1/governance/readiness?hospitalId=...`: Evaluate M25 readiness & Level 1 eligibility.
- `POST /api/v1/governance/level1/activate?hospitalId=...`: Execute explicit Level 1 activation.

---

## 9. Known Limitations & Prerequisites
1. Real-world legal documents must be executed offline by authorized human representatives.
2. Software framework provides auditability and enforcement, but real-world signatures remain the authority.
3. Expiry dates on approvals mandate periodic re-evaluation by governance teams.
