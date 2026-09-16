# Milestone 42 — Governance Continuous Improvement Planning, Control Validation & Institutional Learning Engine

## Executive Overview

Milestone 42 (M42) introduces the **Institutional Learning & Systemic Resilience engine** for the Health Center Hub governance stack. While M40 manages corrective/preventive action execution (CAPA lifecycle) and M41 evaluates CAPA effectiveness and residual risk, M42 aggregates systemic findings, root-cause themes, control validation results, and institutional lessons learned into structured, continuous improvement plans.

```
M36/M37/M38/M39/M40/M41 (Telemetry, Incidents, Trends, Warnings, CAPAs, Effectiveness)
                                ↓
                 DETERMINISTIC OPPORTUNITY DETECTION
                                ↓
                    ROOT-CAUSE THEME SYNTHESIS
                                ↓
               CONTINUOUS IMPROVEMENT PLAN DRAFTING
                                ↓
           HUMAN AUTHORIZATION (Separation-of-Duties Guard)
                                ↓
                PERIODIC CONTROL VALIDATION MATRIX
                                ↓
              INSTITUTIONAL LESSONS LEARNED REPOSITORY
                                ↓
                   SYSTEMIC RESILIENCE MATURITY
```

---

## Authoritative Governance Boundaries

> [!IMPORTANT]
> **Strict Non-Negotiable Governance Boundaries**:
> - **M25** remains authoritative for governance gate approval/rejection and pilot activation.
> - **M36** remains authoritative for safety freezes and evidence-change integrity.
> - **M37** remains authoritative for governance incident lifecycle.
> - **M38** remains authoritative for historical governance analytics and risk trends.
> - **M39** remains authoritative for early warning generation.
> - **M40** remains authoritative for CAPA execution lifecycle.
> - **M41** remains authoritative for CAPA effectiveness review.
>
> **M42 MUST NOT**:
> - Approve or reject governance gates (All 5 gates remain `NOT_VERIFIED`, readiness `GATES_INCOMPLETE`, pilot status `BLOCKED — LEVEL_0`).
> - Activate the pilot or alter expansion levels.
> - Release or trigger safety freezes automatically.
> - Automatically close governance incidents or clear early warnings.
> - Automatically verify CAPAs or mark effectiveness checks complete without human review.
> - Perform clinical treatment decisions.
>
> Continuous improvement plans and institutional lessons do **NOT** grant gate verification or pilot authorization.

---

## Key Components & Architecture

### 1. Continuous Improvement Service (`governance-improvement.service.ts`)
- **Opportunity Detector**: Scans open findings, recurring incidents, ineffective CAPAs, and stale control checks to synthesize deterministic improvement opportunities.
- **Root Cause Themes**: Groups opportunities into operational categories (`SYSTEMIC_RECURRING_INCIDENTS`, `INEFFECTIVE_PREVENTIVE_CONTROLS`, `STALE_GOVERNANCE_CHECKS`, `UNADDRESSABLE_RISK_PATTERNS`, `CLINICAL_WORKFLOW_FRICTION`).
- **Improvement Plan Lifecycle**: `DRAFT` -> `PLAN_APPROVED` -> `IN_PROGRESS` -> `COMPLETED` / `REJECTED` / `ABANDONED`.
- **Human Approval & Separation of Duties**: Plan creator cannot approve their own improvement plan (`SELF_APPROVAL_FORBIDDEN`).
- **Control Validation Matrix**: Schedules and records validation checks for governance controls (`PASS`, `FAIL`, `DEGRADED`, `EXPIRED`, `NOT_TESTED`).
- **Institutional Lessons Learned**: Repositories post-incident and post-CAPA learnings (`DRAFT` -> `PUBLISHED` / `ARCHIVED`).

### 2. Controller REST Endpoints (`governance-improvement.controller.ts`)
- `GET /api/governance/improvement/overview`
- `GET /api/governance/improvement/opportunities`
- `POST /api/governance/improvement/opportunities/detect`
- `GET /api/governance/improvement/themes`
- `POST /api/governance/improvement/opportunities/:id/root-cause`
- `GET /api/governance/improvement/plans`
- `GET /api/governance/improvement/plans/:id`
- `POST /api/governance/improvement/plans`
- `POST /api/governance/improvement/plans/:id/approve`
- `POST /api/governance/improvement/plans/:id/reject`
- `POST /api/governance/improvement/plans/:id/tasks`
- `GET /api/governance/improvement/controls`
- `POST /api/governance/improvement/controls/:id/validate`
- `GET /api/governance/improvement/lessons`
- `POST /api/governance/improvement/lessons`
- `POST /api/governance/improvement/lessons/:id/review`
- `GET /api/governance/improvement/ai-summary`
- `GET /api/governance/improvement/gates`

### 3. Voice Command Parser (`voice-command-parser.ts`)
Supports 7 view-only continuous improvement commands:
- `SHOW_IMPROVEMENT_OVERVIEW`
- `SHOW_RECURRING_PROBLEMS`
- `SHOW_IMPROVEMENT_PLANS`
- `SHOW_CONTROL_VALIDATION`
- `SHOW_INSTITUTIONAL_LESSONS`
- `SHOW_SYSTEMIC_REVIEW`
- `SHOW_GATE_IMPROVEMENTS`

### 4. Continuous Improvement UI Dashboard (`GovernanceContinuousImprovementPlanningDashboard.tsx`)
Interactive component integrated into the `PilotDecisionDashboard.tsx` under the "Continuous Improvement (M42)" tab. Provides visual cards, control matrices, draft workflow modals, theme breakdowns, and gate status banners.

---

## Verification & Test Suite

The module is verified via `apps/backend/src/security/m42-continuous-improvement.spec.ts` (50 test cases covering multi-tenant isolation, RBAC, separation-of-duties enforcement, control status calculation, opportunity detection, and voice intent parsing).
