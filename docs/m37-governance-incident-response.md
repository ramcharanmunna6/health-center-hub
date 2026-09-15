# Milestone 37 — Governance Incident Response, Escalation & Executive Safety Dashboard

## Executive Summary

Milestone 37 introduces an **Operational Governance Incident Management** layer on top of Milestone 36's evidence change detection and safety freeze engine. When material change events occur (e.g. checksum tampering, expired legal evidence, or unvalidated DBA packages), M37 transforms those events into auditable governance incidents. Authorized human officers can acknowledge, assign, escalate, investigate, revalidate, and close these incidents.

> [!IMPORTANT]
> **GOVERNANCE BOUNDARY STIPULATION**  
> Operational incident response controls do NOT constitute governance gate approvals, freeze releases, or pilot activations. Closing an incident does NOT automatically approve any of the five governance gates, nor does it override M36 freeze states or M25 pilot activation rules.

---

## Baseline & Governance Status

```yaml
M37 Baseline Status:
  Executive Sponsor: NOT_VERIFIED
  Legal DSA/DPA: NOT_VERIFIED
  DPO Privacy: NOT_VERIFIED
  Clinical Governance: NOT_VERIFIED
  DBA Backup/Recovery: NOT_VERIFIED
  Overall Readiness: GATES_INCOMPLETE
  Pilot Activation State: PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline
```

---

## Core Operational Incident Lifecycle

```
M36 CHANGE DETECTED
        ↓
INCIDENT CREATED (Idempotent Deduplication)
        ↓
SEVERITY CLASSIFIED (CRITICAL / HIGH / MEDIUM / LOW)
        ↓
AUTHORIZED HUMAN ACKNOWLEDGEMENT
        ↓
ASSIGNMENT (Role & Gate Responsibility Matched)
        ↓
INVESTIGATION / RESPONSE
        ↓
ESCALATION IF OVERDUE (Deterministic SLA Tracking)
        ↓
REVALIDATION / REMEDIATION (M36 / M32 / M33 Integration)
        ↓
HUMAN VERIFICATION
        ↓
SERVER-SIDE CLOSURE VERIFICATION (Active Freezes & Changes Verified)
        ↓
RESOLUTION & AUDITABLE CLOSURE
```

---

## Incident Severity & Deterministic SLA Matrix

| Severity Level | Trigger Types | Operational SLA | SLA Escalation Policy |
| :--- | :--- | :--- | :--- |
| **CRITICAL** | Checksum tampering, evidence removal, provenance mismatch, active safety freeze | 2 Hours | Level 1 Escalation → Executive Sponsor & System Admin Notification |
| **HIGH** | Required evidence expired, required evidence unavailable, governance state conflict | 6 Hours | Level 1 Escalation → Assigned Gate Owner & Hospital Admin Notification |
| **MEDIUM** | Stale evidence, non-critical revalidation requirement | 12 Hours | Overdue Flagged in Executive Dashboard |
| **LOW** | Informational / non-blocking governance requirement change | 24 Hours | Overdue Flagged in Executive Dashboard |

---

## Incident State Machine

1. **OPEN**: Auto-created upon M36 change event detection.
2. **ACKNOWLEDGED**: Authorized human reviewer explicitly acknowledges receipt.
3. **ASSIGNED**: Assigned to an owner whose role matches the gate responsibility.
4. **ESCALATED**: Overdue SLA or manual escalation.
5. **RESOLVED**: Corrective action summary & revalidation reference attached.
6. **CLOSED**: Server-side verified clean (no active freeze or change event remaining) and closed.

---

## Server-Side Closure Verification Requirements

Before an incident can transition to `CLOSED`, `closeIncident` performs 5 mandatory server-side checks:

1. **Authorization**: User role must match allowed governance role.
2. **Tenant Scope**: `requestHospitalId` must match target `hospitalId`.
3. **M36 Safety Freeze Status**: Zero active safety freezes affecting the gate.
4. **M36 Change Events**: Zero active unresolved change events for the gate.
5. **Ledger Revalidation Status**: Ledger entry must be `REVALIDATED`.

If any condition fails, closure is rejected with a `400 BadRequestException` detailing the exact blocking reasons.

---

## Multi-Gate Readiness Impact & Executive Dashboard

The Executive Safety Dashboard (`/api/v1/governance-incidents/dashboard`) provides real-time visibility across:

- Total Open Incidents
- Critical & High Severity Counts
- Overdue Incidents
- Active Safety Freezes
- Five Governance Gate Status Matrix
- Real-time Readiness Impact Summary
- Explicit Human Boundary Disclaimer: `"Operational incident status does not constitute governance approval."`

---

## Security, RBAC & Tenant Isolation

- **Role-Based Access Control**: Only authorized role combinations (`EXECUTIVE_SPONSOR`, `LEGAL_DSA_DPA`, `DPO_PRIVACY`, `CLINICAL_GOVERNANCE`, `DBA_BACKUP_RECOVERY`, `HOSPITAL_ADMIN`, `SYSTEM_ADMIN`) can execute lifecycle actions.
- **Tenant Isolation**: Strictly enforced via `requestHospitalId` validation against resource `hospitalId`. Cross-tenant IDOR access is blocked.
- **Audit Logging**: All actions write PHI-minimized audit events to `AuditService` with append-only event records in `GovernanceIncidentEvent`.
- **AI & Voice Boundaries**: AI subagents provide read-only summaries with `[AI-GENERATED — HUMAN REVIEW REQUIRED]`. Voice interface is strictly restricted to view-only queries (`SHOW_GOVERNANCE_INCIDENTS`). State modifications are rejected with `403 ForbiddenException`.

---

## Verification & Test Coverage

- **M37 Test Suite**: 45 / 45 passing in `apps/backend/src/security/m37-governance-incident-response.spec.ts`
- **Full Backend Suite**: 1,597 / 1,597 passing across 53 test suites
- **Backend Build**: PASS (`nest build`)
- **Frontend Build**: PASS (`next build`)
- **TypeScript**: PASS
- **Database**: PostgreSQL / Supabase canonical
- **SQLite References**: 0
