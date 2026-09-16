# Milestone 41 — Governance CAPA Effectiveness, Recurrence Prevention & Continuous Improvement Engine

## Overview
Milestone 41 (M41) introduces the **Continuous Improvement and Effectiveness Intelligence Layer** for the Health Center Hub platform. Building on top of M40's human-controlled CAPA lifecycle management, M41 deterministically measures whether completed corrective and preventive actions actually produced sustained governance improvements or if underlying risk conditions recurred.

---

## Core Chain & Architecture

```
M36: Evidence / Safety Event
          ↓
M37: Governance Incident
          ↓
M38: Risk / Trend Analytics
          ↓
M39: Early Warning Engine
          ↓
M40: Human CAPA Management
          ↓
M41: Effectiveness & Recurrence Prevention (Continuous Improvement)
```

---

## Key Capabilities & Semantics

### 1. Assessment States & Semantics
- `NOT_ASSESSED`: Action created/proposed but pre/post metric calculation not yet executed.
- `INSUFFICIENT_DATA`: Insufficient baseline data (e.g. 0 pre and 0 post records) to calculate a statistically valid metric change.
- `EFFECTIVE`: Post-CAPA observation period demonstrates zero recurrences and metric reduction.
- `SUSTAINED_EFFECTIVENESS`: Zero recurrences confirmed over an extended observation window (>= 30 days).
- `PARTIALLY_EFFECTIVE`: Recurrence count is less than pre-CAPA baseline count, but non-zero.
- `INEFFECTIVE`: Post-CAPA metric or incident recurrence equals or exceeds pre-CAPA baseline count.
- `RECURRENCE_DETECTED`: Materially equivalent source condition reappears post-CAPA completion.

### 2. Recurrence Severity Classification
- `NONE`: 0 post-CAPA occurrences.
- `LOW`: 1 post-CAPA occurrence.
- `MODERATE`: 2 post-CAPA occurrences.
- `HIGH`: 3 to 4 post-CAPA occurrences.
- `CRITICAL`: >= 5 post-CAPA occurrences.

### 3. Human Review & Separation of Duties
- Independent authorized reviewers (`CLINICAL_SAFETY_OFFICER`, `GOVERNANCE_COMMITTEE_MEMBER`, `SYSTEM_ADMIN`, `CHIEF_MEDICAL_OFFICER`) can confirm or reject effectiveness outcomes (`CONFIRM_EFFECTIVE`, `CONFIRM_PARTIALLY_EFFECTIVE`, `CONFIRM_INEFFECTIVE`, `REQUEST_MORE_OBSERVATION`, `REQUEST_NEW_CAPA`).
- **Separation of Duties**: Assigned CAPA owners are strictly prohibited from performing human effectiveness reviews on their own assigned CAPAs.

---

## Non-Negotiable Governance Boundaries

> [!IMPORTANT]
> M41 provides continuous improvement intelligence only.
> It **DOES NOT** determine governance gate approvals or rejections, activate pilot mode, release safety freezes, close incidents, clear early warnings, or close CAPAs automatically.
> 
> - **Effective CAPA ≠ Governance Gate Approval**
> - **No Recurrence ≠ Governance Gate Approval**
> - **Improvement Trend ≠ Governance Gate Approval**

All 5 M25 Governance Gates remain `NOT_VERIFIED`:
1. `EXECUTIVE_SPONSOR`: `NOT_VERIFIED`
2. `LEGAL_DSA_DPA`: `NOT_VERIFIED`
3. `DPO_PRIVACY`: `NOT_VERIFIED`
4. `CLINICAL_GOVERNANCE`: `NOT_VERIFIED`
5. `DBA_BACKUP_RECOVERY`: `NOT_VERIFIED`

Overall Readiness: `GATES_INCOMPLETE`  
Pilot Mode: `BLOCKED — LEVEL_0`

---

## Voice Command Capabilities (View-Only)

Registered 6 view-only continuous improvement voice intents:
- `SHOW_INEFFECTIVE_CAPAS`
- `SHOW_RECURRING_CAPAS`
- `SHOW_SUSTAINED_EFFECTIVENESS`
- `SHOW_GATE_IMPROVEMENT`
- `SHOW_CONTINUOUS_IMPROVEMENT`
- `SHOW_EFFECTIVENESS_REVIEW_QUEUE`

All action/mutation voice commands are explicitly rejected.

---

## API Endpoints

- `GET /api/v1/governance-capa-effectiveness/overview`: Executive overview metrics.
- `GET /api/v1/governance-capa-effectiveness/gates`: 5-gate improvement matrix.
- `GET /api/v1/governance-capa-effectiveness/trends`: Bounded before/after metric comparisons.
- `GET /api/v1/governance-capa-effectiveness/recurrence`: Recurrence monitor queue.
- `GET /api/v1/governance-capa-effectiveness/review-queue`: Human review queue.
- `GET /api/v1/governance-capa-effectiveness/ai-summary`: AI executive summary tagged `[AI-GENERATED — HUMAN REVIEW REQUIRED]`.
- `POST /api/v1/governance-capa-effectiveness/:capaId/assess`: Trigger deterministic calculation.
- `POST /api/v1/governance-capa-effectiveness/:capaId/human-review`: Submit human review decision.
