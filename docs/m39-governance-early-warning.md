# Milestone 39 — Governance Early-Warning, Preventive Safety Intelligence & Risk Trajectory Engine

## Executive Overview

Milestone 39 (M39) introduces a **PREVENTIVE EARLY-WARNING layer** on top of the established M25–M38 governance architecture. M39 continuously evaluates observable warning conditions (e.g., approaching evidence expiry, degrading freshness, worsening incident rates, critical incident repetition, SLA compliance drops, repeated safety freezes, upcoming revalidation deadlines, unresolved findings, operational risk worsening) before they escalate into major governance incidents.

M39 operates as a deterministic early-warning system and is **NOT a future-outcome predictor**.

---

## Authoritative Governance Boundaries

> [!IMPORTANT]
> **Strict Non-Negotiable Governance Boundaries**:
> - **M25** remains authoritative for governance gate approval.
> - **M36** remains authoritative for safety freezes.
> - **M37** remains authoritative for governance incident lifecycle.
> - **M38** remains authoritative for historical governance risk analytics.
>
> **M39 MUST NOT**:
> - Approve or reject governance gates.
> - Activate the pilot or modify expansion stages.
> - Release or trigger safety freezes.
> - Close governance incidents.
> - Alter readiness states or governance signoff records.
> - Perform clinical or treatment decisions.
>
> A warning is NOT an approval or rejection. Early warnings are strictly advisory for human governance reviews.

---

## Data Sources & Signals

M39 derives warning signals dynamically from canonical source records:
1. **M32 Evidence Verification**: Package checksums and provenance status.
2. **M33 Governance Review Findings**: Evidence gaps, process findings, unresolved blocking findings.
3. **M34 Decision Integrity & Readiness Snapshots**: Technical prerequisite checks.
4. **M35 Governance Ledger**: Approval decision entries, freshness status, expiry dates.
5. **M36 Evidence Changes & Safety Freezes**: Checksum change events, active freezes, freeze durations.
6. **M36 Revalidation Records**: Upcoming deadlines, failed revalidations, outstanding requirements.
7. **M37 Governance Incidents**: Open incidents, critical incidents, categories, overdue incidents.
8. **M37 SLA Performance & Escalations**: Response/investigation/resolution SLAs, escalation levels.
9. **M38 Historical Trends & Recurring Patterns**: Multi-window incident trends and pattern detections.

---

## Warning Categories & Severity Rules

### Deterministic Warning Categories:
- `EVIDENCE_EXPIRY_APPROACHING`: Evidence package nearing expiry date.
- `EVIDENCE_FRESHNESS_DEGRADING`: Freshness status transitioning to `EXPIRING` or `EXPIRED`.
- `EVIDENCE_INTEGRITY_REPETITION`: Recurring evidence checksum mismatch or tamper events.
- `REVALIDATION_DEADLINE_APPROACHING`: Upcoming continuous revalidation requirement.
- `REVALIDATION_FAILURE_REPETITION`: Multiple failed revalidation attempts.
- `INCIDENT_RATE_INCREASING`: Current window incident count exceeds previous window baseline.
- `CRITICAL_INCIDENT_REPETITION`: ≥ 3 critical governance incidents in window.
- `ESCALATION_RATE_INCREASING`: Escalated incident rate rising.
- `SLA_COMPLIANCE_DEGRADING`: SLA compliance percentage drops compared to previous window.
- `OVERDUE_INCIDENT_REPETITION`: Multiple incidents exceeding SLA resolution deadlines.
- `SAFETY_FREEZE_REPETITION`: Multiple safety freeze events recorded.
- `SAFETY_FREEZE_DURATION_INCREASING`: Active safety freeze exceeding 48 hours.
- `GOVERNANCE_FINDING_REPETITION`: Recurring blocking findings across reviews.
- `GOVERNANCE_FRICTION_RECURRING`: Recurring operational friction in gate reviews.
- `OPERATIONAL_RISK_WORSENING`: Operational Risk Score increasing between windows.

### Transparent Severity Rules:
- **INFO**: Condition worth monitoring (> 30 days evidence expiry).
- **WARNING**: Condition requires attention (≤ 30 days expiry, incident rate increasing).
- **HIGH**: Condition requires timely human action (≤ 7 days expiry, active freeze > 48h, SLA drop).
- **CRITICAL**: Condition indicates immediate governance/safety attention is warranted (Expired evidence, ≥ 3 critical incidents, checksum integrity repetition).

---

## Evidence Expiry Logic

Evidence expiry evaluation uses exact metadata from `GovernanceDecisionLedgerEntry`:
- **> 30 days remaining**: `INFO`
- **≤ 30 days remaining**: `WARNING`
- **≤ 7 days remaining**: `HIGH`
- **Expired (≤ 0 days)**: `CRITICAL`
- **Missing Expiry Metadata**: Returns `NO_EXPIRY_DATA` status without inferring dates.

---

## Risk Trajectory & Horizons

### Operational Risk Trajectory:
Derived deterministically from observable metric deltas:
- `IMPROVING`: Decreasing incidents, rising SLA rates.
- `STABLE`: Consistent metric trends across windows.
- `WORSENING`: Increasing incidents, rising freeze frequency, SLA degradation.
- `INSUFFICIENT_DATA`: Absence of historical baseline.

### Attention Horizons:
- **NOW**: Immediate attention required.
- **7D**: Action required within 7 days.
- **30D**: Action required within 30 days.

---

## Early Warning Lifecycle & Deduplication

### Persistent Warning Model (`GovernanceEarlyWarning`):
- Lifecycle States: `ACTIVE` → `ACKNOWLEDGED` → `CLEARED` (or `EXPIRED`).
- Human acknowledgement is recorded with timestamp and actor ID (`acknowledgedAt`, `acknowledgedBy`).
- Warnings that resolve naturally transition to `CLEARED` while preserving audit history.

### Deduplication Key:
- Format: `${hospitalId}:${governanceGate}:${warningType}:${sourceReference}`
- Ensures repeated analytics runs update existing records without creating duplicates.

---

## Security, Privacy, RBAC & Tenant Isolation

- **RBAC Enforcement**: `DOCTOR`, `HOSPITAL_STAFF`, `HOSPITAL_ADMIN`, `SYSTEM_ADMIN` authorized. `PATIENT` and `CAREGIVER` explicitly denied (403 Forbidden).
- **Tenant Isolation**: Validates `requestHospitalId === hospitalId`. Cross-hospital access strictly prohibited.
- **Privacy Suppression**: All data outputs are aggregate metrics. Zero PHI or patient identity exposed.
- **AI Boundary**: Read-only AI summaries require `[AI-GENERATED — HUMAN REVIEW REQUIRED]`. AI cannot alter warning or governance state.
- **Voice Boundary**: Voice assistant supports view-only commands (`SHOW_GOVERNANCE_EARLY_WARNINGS`, `SHOW_RISK_TRAJECTORY`, etc.) without mutation permissions.

---

## Verification & Final Baseline

- **M39 Spec Suite**: `apps/backend/src/security/m39-governance-early-warning.spec.ts` (45 tests passed).
- **Full Regression**: 55 suites, 1,687 tests passing cleanly.
- **Prisma Schema**: `GovernanceEarlyWarning` model added to PostgreSQL/Supabase canonical schema.
- **SQLite References**: 0 references in production code.
