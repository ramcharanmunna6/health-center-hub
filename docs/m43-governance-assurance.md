# Milestone 43 — Governance Assurance, Control Maturity & Continuous Compliance Monitoring Engine

## Executive Overview

Milestone 43 (M43) introduces the **Governance Assurance, Control Maturity & Continuous Compliance Monitoring Engine** for Health Center Hub. Building on M42's continuous improvement planning and institutional learning engine, M43 provides deterministic control health tracking, maturity assessments (Level 0–5), evidence freshness monitoring, automated assurance gap detection, structured human control reviews, and a 5-gate assurance matrix.

```
M36 (Integrity/Freezes) + M37 (Incidents) + M38 (Trends) + M39 (Warnings) + M40 (CAPA) + M41 (Effectiveness) + M42 (Improvement)
                                                                 ↓
                                             GOVERNANCE CONTROL REGISTER & MATURITY
                                                                 ↓
                                            EVIDENCE FRESHNESS & HEALTH EVALUATOR
                                                                 ↓
                                               DETERMINISTIC ASSURANCE GAP ENGINE
                                                                 ↓
                                            HUMAN CONTROL REVIEW (Separation of Duties)
                                                                 ↓
                                                FIVE-GATE ASSURANCE MATRIX VIEW
                                                                 ↓
                                                CONTINUOUS COMPLIANCE MONITORING
```

---

## Authoritative Governance Boundaries

> [!IMPORTANT]
> **Strict Non-Negotiable Governance Boundaries**:
> - **M25** remains authoritative for governance gate approval/rejection and pilot activation.
> - **M36** remains authoritative for safety freezes, freeze release, and evidence-change integrity.
> - **M37** remains authoritative for governance incident lifecycle.
> - **M38** remains authoritative for historical risk intelligence.
> - **M39** remains authoritative for early warnings.
> - **M40** remains authoritative for CAPA lifecycle.
> - **M41** remains authoritative for CAPA effectiveness.
> - **M42** remains authoritative for continuous improvement plans and institutional lessons learned.
>
> **M43 MUST NOT**:
> - Approve or reject governance gates (All 5 gates remain `NOT_VERIFIED`, readiness status `GATES_INCOMPLETE`, pilot status `BLOCKED — LEVEL_0`).
> - Activate the pilot or modify expansion levels.
> - Release or trigger safety freezes automatically.
> - Automatically close governance incidents or clear early warnings.
> - Automatically approve improvement plans or resolve CAPAs.
> - Declare legal compliance or claim regulatory certification.
> - Fabricate evidence or human verification decisions.
> - Perform clinical treatment decisions.
>
> Continuous compliance monitoring provides **operational assurance evidence** and does **NOT** grant legal certification or gate authorization.

---

## Technical Architecture & Core Components

### 1. Database Schema (`schema.prisma`)
- `GovernanceControl`: Core control register tracking code, category, gate, criticality, target & current maturity (Level 0–5), health state (`HEALTHY`, `ATTENTION_REQUIRED`, `DEGRADED`, `FAILED`, `NOT_ASSESSED`), evidence freshness (`CURRENT`, `DUE_SOON`, `EXPIRED`, `MISSING`), and review schedules.
- `GovernanceControlEvidence`: Links controls to verified evidence sources across M32–M42 telemetry.
- `GovernanceControlAssessment`: Historical records of control maturity and health evaluations.
- `GovernanceAssuranceGap`: Tracks detected gaps (`MISSING_EVIDENCE`, `STALE_EVIDENCE`, `OVERDUE_REVIEW`, `CONTROL_FAILURE`, `RECURRING_CONTROL_FAILURE`, `INEFFECTIVE_CAPA`, `FAILED_VALIDATION`, `OPEN_FINDING`, `ACTIVE_SAFETY_FREEZE`, `REVALIDATION_FAILURE`, `INSUFFICIENT_ASSURANCE`) with lifecycle (`DETECTED` -> `ACKNOWLEDGED` -> `ASSIGNED` -> `REMEDIATION_PLANNED` -> `EVIDENCE_PENDING` -> `UNDER_REVIEW` -> `RESOLVED` -> `CLOSED`).
- `GovernanceAssuranceReview`: Audit trail of human gap review decisions.
- `GovernanceControlReview`: Audit log of periodic human control reviews.

### 2. Backend Service (`governance-assurance.service.ts`)
- **Default Control Seeder**: Auto-populates 16 baseline operational controls across categories (`SAFETY`, `INTEROPERABILITY`, `CLINICAL`, `OPERATIONAL`, `GOVERNANCE`, `PRIVACY`, `SECURITY`, `BACKUP_RECOVERY`, `EVIDENCE_MANAGEMENT`, `INCIDENT_MANAGEMENT`, `CAPA`, `ACCESS_CONTROL`, `AUDIT`, `MONITORING`, `TRAINING`, `CHANGE_MANAGEMENT`).
- **Maturity & Health Evaluator**: Calculates maturity levels 0–5 and health states deterministically.
- **Assurance Gap Engine**: Automated detection and lifecycle state machine for assurance gaps.
- **Separation-of-Duties Guard**: `SELF_REVIEW_FORBIDDEN` prevents control owners or gap assignees from self-verifying or resolving their assigned controls or gaps.
- **Explainable Assurance Score**: Categorical score (0–100) combining Freshness (25%), Health (25%), Validation (25%), and Recurrence Guard (25%) weights.
- **Five-Gate Assurance Matrix View**: Summarizes control health per M25 gate while strictly keeping all 5 gates as `NOT_VERIFIED`.

### 3. Controller REST API (`governance-assurance.controller.ts`)
- `GET /api/v1/governance-assurance/overview`
- `GET /api/v1/governance-assurance/controls`
- `GET /api/v1/governance-assurance/controls/:id`
- `POST /api/v1/governance-assurance/controls`
- `POST /api/v1/governance-assurance/controls/:id/review`
- `GET /api/v1/governance-assurance/gaps`
- `POST /api/v1/governance-assurance/gaps/detect`
- `POST /api/v1/governance-assurance/gaps/:id/acknowledge`
- `POST /api/v1/governance-assurance/gaps/:id/assign`
- `POST /api/v1/governance-assurance/gaps/:id/review`
- `POST /api/v1/governance-assurance/gaps/:id/resolve`
- `GET /api/v1/governance-assurance/gates`
- `GET /api/v1/governance-assurance/trends`
- `GET /api/v1/governance-assurance/ai-summary`

### 4. Voice Intent Integration (`voice-command-parser.ts`)
Supports 9 view-only continuous compliance voice commands:
- `SHOW_ASSURANCE_OVERVIEW`
- `SHOW_CONTROL_HEALTH`
- `SHOW_CONTROL_MATURITY`
- `SHOW_ASSURANCE_GAPS`
- `SHOW_EVIDENCE_FRESHNESS`
- `SHOW_GATE_ASSURANCE`
- `SHOW_ASSURANCE_TRENDS`
- `SHOW_FAILED_CONTROLS`
- `SHOW_OVERDUE_REVIEWS`

### 5. Frontend Executive Dashboard (`GovernanceAssuranceDashboard.tsx`)
Interactive component integrated into `PilotDecisionDashboard.tsx`. Includes overview metrics, control register & maturity inspector, assurance gap center, human review modal, and five-gate matrix.

---

## Verification & Testing

Module verified via `apps/backend/src/security/m43-governance-assurance.spec.ts` (50 test cases covering control seeding, health state calculation, gap lifecycle, separation-of-duties enforcement, multi-tenant isolation, RBAC, and voice command parsing).
