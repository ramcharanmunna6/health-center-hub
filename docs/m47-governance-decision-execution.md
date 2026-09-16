# Milestone 47 — Controlled Governance Decision Execution, Decision Integrity & Activation Readiness Orchestration

## 1. Executive Summary & Objective

Milestone 47 (M47) introduces the **Controlled Governance Decision Execution, Decision Integrity & Activation Readiness Orchestration Engine** for Health Center Hub.

M47 bridges the gap between passive governance visibility (M45 trace graph, M46 workspace) and authoritative gate status mutations (M25/M33). Before M47, human governance sign-offs were recorded without formal transaction-safe precondition revalidation, state hash checksum matching, or machine-readable 18-point precheck verification.

M47 establishes:
- **18-Point Precondition Verification Engine**: Deterministic evaluation of control health, evidence status, safety freeze presence, and open assurance gaps.
- **SHA-256 State Hashing & Pre-Execution Revalidation**: Transaction-safe state hash calculation that flags out-of-date prechecks (`DECISION_STATE_STALE`) before any decision attempt.
- **Idempotent Decision Execution & Tenant Isolation**: Strict unique idempotency keys per context within multi-tenant boundaries (`hospitalId`).
- **Separation of Duties & Gate Authorization Matrix**: Explicit RBAC (`PATIENT` & `CAREGIVER` denied with 403 Forbidden).
- **Authoritative M33 Routing**: Direct invocation of M33 `GovernanceReviewService.submitHumanDecision`, ensuring M25 remains the **ONLY** authoritative gate state model.
- **Audit Trail Integrity & IP Redaction**: Automated audit logging with sanitization of client IP addresses to `[REDACTED_IP]`.
- **Advisory AI & Voice Boundaries**: AI summary narratives strictly labeled `[AI-GENERATED — HUMAN REVIEW REQUIRED]`, and 5 read-only voice commands with zero mutation capabilities.

---

## 2. Architecture & Systems Diagram

```
+-----------------------------------------------------------------------------------+
|                            M47 Governance Console                                 |
|               (Frontend Workspace / REST Controller Endpoints)                   |
+-----------------------------------------------------------------------------------+
                                         |
                                         v
+-----------------------------------------------------------------------------------+
|               GovernanceDecisionExecutionService (M47 Core)                      |
|                                                                                   |
|  1. Check 18-Point Preconditions  -->  2. Compute SHA-256 State Hash              |
|  3. Pre-Execution Revalidation    -->  4. Enforce Idempotency & RBAC               |
+-----------------------------------------------------------------------------------+
                                         |
                                         v
+-----------------------------------------------------------------------------------+
|               M33 GovernanceReviewService (Authoritative Sign-Off)                |
|                                                                                   |
|  - getOrCreateReview(hospitalId, packageId, gateKey, actorId, actorRole)          |
|  - submitHumanDecision(hospitalId, reviewId, decision, rationale, ...)            |
+-----------------------------------------------------------------------------------+
                                         |
                                         v
+-----------------------------------------------------------------------------------+
|              M25 Governance Gate Engine (Authoritative Gate State)               |
|                                                                                   |
|  Baseline: 5/5 NOT_VERIFIED | Readiness: GATES_INCOMPLETE | Pilot: LEVEL_0 BLOCKED  |
+-----------------------------------------------------------------------------------+
```

---

## 3. 18-Point Deterministic Precondition Engine & Reason Codes

The precheck engine evaluates 18 distinct deterministic rules grouped into 5 categories:

1. **Gate Key Validity**: Gate key must be one of the 5 canonical M25 gates (`EXECUTIVE_SPONSOR`, `LEGAL_DSA_DPA`, `DPO_PRIVACY`, `CLINICAL_GOVERNANCE`, `DBA_BACKUP_RECOVERY`).
2. **Control Health**: All controls associated with the gate must have status `HEALTHY` and meet minimum target maturity levels.
3. **Evidence Status & Freshness**: All evidence items must be present, `VERIFIED`, and fresh (`CURRENT`).
4. **Safety Freeze Status**: Zero active safety freezes (`isFrozen = false`).
5. **Assurance Gap Status**: Zero open high/critical assurance gaps.

### Machine-Readable Reason Codes

| Reason Code | Condition | Precheck Result |
|---|---|---|
| `HUMAN_REVIEW_REQUIRED` | All preconditions pass cleanly; awaiting explicit human review | `PASS` |
| `ACTIVE_SAFETY_FREEZE` | Active safety freeze detected for tenant/gate | `BLOCKED` |
| `EVIDENCE_EXPIRED` | One or more evidence items expired | `FAIL` |
| `EVIDENCE_UNVERIFIED` | Evidence present but unverified | `FAIL` |
| `CONTROL_DEGRADED` | Control health is degraded or below maturity target | `FAIL` |
| `OPEN_ASSURANCE_GAP` | Unresolved assurance gaps present | `FAIL` |
| `INVALID_GATE_KEY` | Unrecognized gate key | `FAIL` |

---

## 4. SHA-256 State Hashing & Pre-Execution Revalidation

To prevent race conditions, dirty reads, or decision-making against stale evidence:
1. `computeStateHash(...)` calculates a deterministic SHA-256 hash over the sorted JSON payload of relevant controls, evidence items, and safety freezes.
2. During `revalidateContext(...)`, immediately preceding decision execution, the live hash is recomputed and compared against `context.stateHash`.
3. If any evidence, control, or freeze state has changed since precheck, the service marks the context status as `STALE`, updates `precheckResult` to `STALE`, and throws a `BadRequestException` (`DECISION_STATE_STALE: Underlying governance context changed since precheck. Revalidation required.`).

---

## 5. Separation of Duties & RBAC Authorization Matrix

| Role | Access Level | Multi-Tenant Scoping |
|---|---|---|
| `SYSTEM_ADMIN` | Full Execution & Precheck Access | Multi-Tenant / Scoped to `hospitalId` |
| `HOSPITAL_ADMIN` | Full Execution & Precheck Access | Strict Tenant (`hospitalId`) |
| `CLINICAL_GOVERNANCE_OFFICER` | Gate-Specific Execution & Precheck | Strict Tenant (`hospitalId`) |
| `DOCTOR` | Gate-Specific Execution & Precheck | Strict Tenant (`hospitalId`) |
| `LEGAL_COUNSEL` | Gate-Specific Execution & Precheck | Strict Tenant (`hospitalId`) |
| `DPO` | Gate-Specific Execution & Precheck | Strict Tenant (`hospitalId`) |
| `DBA` | Gate-Specific Execution & Precheck | Strict Tenant (`hospitalId`) |
| `HOSPITAL_STAFF` | Precheck & Status Viewing | Strict Tenant (`hospitalId`) |
| `PATIENT` | **DENIED (403 Forbidden)** | N/A |
| `CAREGIVER` | **DENIED (403 Forbidden)** | N/A |

---

## 6. Audit Trail Integrity & Redaction Policy

All M47 operations emit structured audit logs via NestJS AuditService:
- **Client IP Redaction**: All IP addresses in audit trail queries are sanitized to `[REDACTED_IP]`.
- **Correlation IDs**: All execution contexts and records share immutable correlation IDs (`corr-m47-xxx`) linked across M34 (Integrity), M35 (Ledger), M36 (Freeze), M45 (Traceability), and M46 (Workspace).

---

## 7. Advisory AI Summary Narrative & Voice Command Boundaries

### Advisory AI Narrative
`getAiExecutionSummary` provides an automated advisory narrative for human reviewers. All AI-generated outputs MUST include the non-negotiable header/disclaimer:
`[AI-GENERATED — HUMAN REVIEW REQUIRED]`

### Voice Command Boundaries
M47 extends `VoiceIntent` and `VoiceCommandParser` with 5 read-only voice intents:
1. `SHOW_DECISION_STATUS` ("show decision status", "governance decision status")
2. `SHOW_DECISION_PRECONDITIONS` ("show decision preconditions")
3. `SHOW_DECISION_EVIDENCE` ("show decision evidence")
4. `SHOW_DECISION_AUDIT` ("show decision audit")
5. `SHOW_READINESS_STATUS` ("show readiness status")

**Boundary Rule**: Voice intents are strictly read-only. Voice input CANNOT trigger decision executions, gate state mutations, or safety freeze overrides.

---

## 8. REST API Specifications

| Method | Route | Description | RBAC Roles |
|---|---|---|---|
| `GET` | `/api/v1/governance-decision-execution/overview` | Fetch overview context for main dashboard | All authorized roles |
| `GET` | `/api/v1/governance-decision-execution/gate/:gateKey` | Fetch context by gate key | All authorized roles |
| `GET` | `/api/v1/governance-decision-execution/context/:contextId` | Fetch context by ID | All authorized roles |
| `POST` | `/api/v1/governance-decision-execution/context` | Create new execution context | Authorized reviewers |
| `POST` | `/api/v1/governance-decision-execution/context/:contextId/precheck` | Run 18-point precheck engine | Authorized reviewers |
| `POST` | `/api/v1/governance-decision-execution/context/:contextId/revalidate` | Revalidate state hash | Authorized reviewers |
| `POST` | `/api/v1/governance-decision-execution/context/:contextId/execute` | Execute human decision (`APPROVE`/`REJECT`/`REQUEST_CHANGES`) | Authorized gate signers |
| `GET` | `/api/v1/governance-decision-execution/context/:contextId/audit` | Fetch sanitized audit trail | Authorized roles |
| `GET` | `/api/v1/governance-decision-execution/context/:contextId/result` | Fetch final execution result | Authorized roles |
| `GET` | `/api/v1/governance-decision-execution/ai-summary` | Fetch AI advisory summary | Authorized roles |

---

## 9. Verification & Quality Metrics

- **M47 Unit/Security Test Suite**: 50/50 PASS
- **Full Regression Test Suite**: 2,037/2,037 PASS across 63 test suites
- **Backend Build (`nest build`)**: PASS
- **Frontend Build (`next build`)**: PASS
- **TypeScript Strict Checking**: PASS
- **Database Engine**: PostgreSQL / Supabase canonical
- **SQLite Dependencies**: 0 (ZERO runtime/build dependencies)

---

## 10. Permanent Authoritative Baseline & Safety Disclaimer

> [!IMPORTANT]
> **AUTHORITATIVE BASELINE**:
> - Gate Verification Status: **5/5 NOT_VERIFIED** (`EXECUTIVE_SPONSOR`, `LEGAL_DSA_DPA`, `DPO_PRIVACY`, `CLINICAL_GOVERNANCE`, `DBA_BACKUP_RECOVERY`).
> - System Activation Readiness: **GATES_INCOMPLETE**.
> - Pilot Activation Level: **LEVEL_0 BLOCKED**.
> - All gate state mutations MUST route authoritatively through M33 `GovernanceReviewService.submitHumanDecision`. Zero auto-approval, zero auto-activation, zero voice-triggered mutations.
