# Milestone 38 — Governance Incident Analytics, Safety Trends & Executive Risk Intelligence

## Executive Summary

Milestone 38 introduces an **Operational Risk Intelligence & Safety Analytics** layer on top of Milestones 25 through 37. It aggregates M37 governance incidents, M36 evidence change events and safety freezes, M35 decision ledger entries, and M25 governance gate statuses across bounded time windows (`24H`, `7D`, `30D`, `90D`).

M38 transforms operational governance events into actionable risk intelligence: identifying recurring risk patterns, tracking response SLAs (MTTA, MTTR, MTTC), calculating gate-level operational risk levels, and displaying comparative trends across time windows.

> [!IMPORTANT]
> **GOVERNANCE BOUNDARY STIPULATION**  
> Operational risk intelligence metrics are strictly advisory. M38 does NOT approve/reject governance gates, release M36 safety freezes, or activate the pilot. All five M25 governance gates remain strictly `NOT_VERIFIED`, overall readiness remains `GATES_INCOMPLETE`, and pilot activation state remains `PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline`.

---

## Baseline Governance & Readiness State

```yaml
M38 Baseline Status:
  Executive Sponsor Gate: NOT_VERIFIED
  Legal DSA/DPA Gate: NOT_VERIFIED
  DPO Privacy Gate: NOT_VERIFIED
  Clinical Governance Gate: NOT_VERIFIED
  DBA Backup & Recovery Gate: NOT_VERIFIED
  Overall Readiness: GATES_INCOMPLETE
  Pilot Activation State: PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline
```

---

## Time Windows & Deterministic Bounding

M38 supports 4 bounded time windows:
- **`24H`**: Last 24 hours
- **`7D`**: Last 7 days
- **`30D`**: Last 30 days (default)
- **`90D`**: Last 90 days

All time windows use deterministic server-side `Date` calculations. Unbounded or invalid window parameters are rejected with HTTP 400 `BadRequestException`.

---

## Operational Risk Score & Level Algorithm

Operational Risk Score (0 - 100) is calculated deterministically from observable governance metrics:

$$\text{Risk Score} = \min(100, (\text{Critical Incidents} \times 25) + (\text{High Incidents} \times 10) + (\text{Active Freezes} \times 20) + (\text{Overdue Incidents} \times 10) + (\text{Escalations} \times 15) + (\text{Recurring Patterns} \times 5))$$

| Score Range | Risk Level | Meaning |
| :--- | :--- | :--- |
| **0 – 24** | **`LOW`** | Normal operational baseline; minimal governance pressure |
| **25 – 49** | **`MEDIUM`** | Moderate incident volume or non-critical revalidation requirements |
| **50 – 74** | **`HIGH`** | High severity incidents or active safety freezes present |
| **75 – 100** | **`CRITICAL`** | Multiple critical incidents, active freezes, or unhandled escalations |

---

## Five-Gate Risk Matrix Analytics

All 5 M25 governance gates are monitored continuously regardless of incident count:
1. `EXECUTIVE_SPONSOR`
2. `LEGAL_DSA_DPA`
3. `DPO_PRIVACY`
4. `CLINICAL_GOVERNANCE`
5. `DBA_BACKUP_RECOVERY`

> [!NOTE]
> Zero incidents on a gate indicate zero open operational issues, but do **NOT** constitute gate approval. Gate approval requires explicit human sign-off via M25/M33 workflows.

---

## Incident Response Performance Metrics

| Metric | Calculation | Insufficient Data Handling |
| :--- | :--- | :--- |
| **Mean Time to Acknowledge (MTTA)** | Average minutes between `createdAt` and `acknowledgedAt` | Returns `INSUFFICIENT_DATA` if count < 1 |
| **Mean Time to Assignment** | Average minutes between `createdAt` and `assignedAt` | Returns `INSUFFICIENT_DATA` if count < 1 |
| **Mean Time to Resolution (MTTR)** | Average minutes between `createdAt` and `resolvedAt` | Returns `INSUFFICIENT_DATA` if count < 1 |
| **Mean Time to Closure (MTTC)** | Average minutes between `createdAt` and `closedAt` | Returns `INSUFFICIENT_DATA` if count < 1 |
| **SLA Compliance Rate** | Percent of incidents created within SLA target | Returns `INSUFFICIENT_DATA` if count < 1 |

---

## Recurring Pattern Detection Algorithm

Deterministic pattern analysis identifies operational friction when occurrences meet or exceed the configurable threshold ($\ge 3$):
- **Same Gate Pattern**: 3+ incidents on the same governance gate within the active window.
- **Same Category Pattern**: 3+ incidents of the same change category (e.g. `CHECKSUM_INTEGRITY_FAILURE`, `EVIDENCE_EXPIRED`).
- **Repeated Safety Freeze Pattern**: Multiple safety freeze events impacting the same gate.

---

## Security, RBAC & Privacy

- **Server-Side RBAC**: Access permitted only to authorized roles (`DOCTOR`, `HOSPITAL_STAFF`, `HOSPITAL_ADMIN`, `SYSTEM_ADMIN`). Access denied to `PATIENT` and `CAREGIVER` roles with `403 ForbiddenException`.
- **Tenant Isolation**: Strictly enforced via `requestHospitalId` validation against resource `hospitalId`.
- **Privacy Guard / Small Cohort Guard**: Aggregates output strictly non-PHI summaries. Small cohort suppression applied where applicable.
- **Audit Logging**: All analytics access writes PHI-minimized audit events (`GOVERNANCE_RISK_DASHBOARD_VIEWED`).
- **AI Boundary**: Read-only AI summary endpoint (`/ai-summary`) includes mandatory `[AI-GENERATED — HUMAN REVIEW REQUIRED]` tag. No state mutation authority.
- **Voice Boundary**: Read-only voice intents (`SHOW_GOVERNANCE_RISK`, `SHOW_GATE_RISK`, etc.) supported. State mutations rejected.

---

## Test Verification Summary

- **M38 Security & Analytics Test Spec**: 45 / 45 passing (`apps/backend/src/security/m38-governance-risk-intelligence.spec.ts`)
- **Full Backend Test Suite**: 1,642 / 1,642 passing across 54 test suites
- **Backend Build**: PASS (`nest build`)
- **Frontend Build**: PASS (`next build`)
- **TypeScript**: PASS (Strict mode clean)
- **Database**: PostgreSQL / Supabase canonical
- **SQLite References**: 0
