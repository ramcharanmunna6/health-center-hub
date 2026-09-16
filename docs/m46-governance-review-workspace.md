# Milestone 46 — Governance Decision Evidence Workspace & Human Review Console

## 1. M46 Objective & Purpose

Milestone 46 introduces the **Governance Decision Evidence Workspace & Human Review Console** for Health Center Hub. Building upon the explainable traceability graph introduced in Milestone 45, M46 creates a secure, human-centered review console.

The workspace allows authorized human reviewers to select any governance gate or control and inspect a unified evidence workspace containing:
- Authoritative governance gate state (M25)
- Control assurance metrics & deterministic reason codes (M43, M45)
- Evidence version lineage & SHA-256 integrity checksums (M44, M45)
- Audit history with sanitized IP addresses and PHI redaction (M32, M45)
- Active findings, open assurance gaps, warnings, incidents, safety freezes, and CAPA effectiveness (M36–M42)
- Human review activity logs and structured evidence requests
- Decision handoff redirect to the authoritative M33 human sign-off process

---

## 2. Architecture & Data Model

M46 adds three database models in canonical PostgreSQL via Prisma:

### A. GovernanceReviewWorkspace
- `id` (UUID Primary Key)
- `hospitalId` (Foreign Key to Hospital)
- `reviewerId` / `reviewerRole` (Reviewer attribution)
- `subjectType` (`GATE`, `CONTROL`, `EVIDENCE`, `INCIDENT`, `CAPA`, `ASSURANCE`, `HOSPITAL`)
- `subjectId` (Target entity identifier)
- `status` (`OPEN`, `UNDER_REVIEW`, `READY_FOR_DECISION`, `COMPLETED`, `CLOSED`)
- `openedAt` / `lastViewedAt` / `closedAt`
- `correlationId` (Cross-module audit correlation identifier)
- `metadataJson` (Stores state hash for stale context detection)
- `createdAt` / `updatedAt`

### B. GovernanceReviewWorkspaceEvent
- `id` (UUID Primary Key)
- `workspaceId` (Foreign Key to GovernanceReviewWorkspace)
- `eventType` (`WORKSPACE_OPENED`, `WORKSPACE_REFRESHED`, `EVIDENCE_VIEWED`, `LINEAGE_VIEWED`, `AUDIT_VIEWED`, `GAP_REVIEWED`, `ISSUE_ACKNOWLEDGED`, `EVIDENCE_REQUESTED`, `REVIEW_NOTE_ADDED`, `DECISION_REDIRECTED`, `WORKSPACE_CLOSED`)
- `actorId` / `actorRole`
- `detailsJson` (Sanitized event payload details)
- `createdAt`

### C. GovernanceEvidenceReviewRequest
- `id` (UUID Primary Key)
- `workspaceId` (Optional Foreign Key to GovernanceReviewWorkspace)
- `hospitalId` (Foreign Key to Hospital)
- `subjectType` / `subjectId`
- `requirementCategory` / `rationale`
- `requestedFromId` / `requestedFromRole`
- `requestedById` / `requestedByRole`
- `status` (`REQUESTED`, `ACKNOWLEDGED`, `SUBMITTED`, `UNDER_REVIEW`, `FULFILLED`, `CANCELLED`)
- `dueAt`
- `createdAt` / `updatedAt`

---

## 3. Data Aggregation & Review Capabilities

### Aggregated Workspace Payload
The workspace aggregates authoritative state across M25–M45:
- **Authoritative Governance Context**: M25 5 gates (0/5 `NOT_VERIFIED`), readiness (`GATES_INCOMPLETE`), pilot status (`LEVEL_0 BLOCKED`).
- **Control Assurance**: Target maturity, current health, evidence freshness, and deterministic M45 reason codes (`CONTROL_HEALTHY_AND_VERIFIED`, `EVIDENCE_MISSING`, `EVIDENCE_EXPIRED`, `EVIDENCE_UNVERIFIED`, `OPEN_ASSURANCE_GAP`, `ACTIVE_SAFETY_FREEZE`).
- **Evidence Inspection**: Version history, freshness, verification status, and SHA-256 checksum integrity verification.
- **Traceability Graph**: M45 13-tier lineage completeness and broken link summaries.
- **Sanitized Audit Timeline**: IP address redaction (`[REDACTED_IP]`) and PHI protection.
- **Review Activity History**: Immutable record of human review notes, requests, and views.

---

## 4. Human Review Actions & Non-Mutation Boundaries

M46 allows authorized human reviewers to perform informational actions:
1. **Add Review Note**: Records human observations with HTML/script sanitization and length validation (max 2000 chars).
2. **Create Evidence Request**: Creates structured request (`GovernanceEvidenceReviewRequest`).
3. **Mark Item Reviewed**: Records informational human view event (`EVIDENCE_VIEWED` / `GAP_REVIEWED`). Does **NOT** verify evidence or approve gates.
4. **Refresh Workspace**: Recalculates state checksum and clears stale warnings.
5. **Decision Handoff**: Revalidates prerequisite state (M25/M34/M35/M36/M44/expiry) and redirects the reviewer to the **authoritative M33 human sign-off workflow**.

> [!IMPORTANT]
> **Non-Negotiable Boundary**: `reviewPermissions.canApproveGatesAutomatically` is strictly **FALSE**. M46 workspace DOES NOT issue automatic gate approvals or pilot activations.

---

## 5. Stale-State & Concurrency Protection

- **State Hash Calculation**: On creation and refresh, a SHA-256 hash of controls, evidence items, and safety freezes is generated.
- **Stale Detection**: If underlying governance data changes during a review session, `isStale` becomes `true` and the UI alerts: `"Governance workspace context has changed since last review session. Refresh required."`
- **Consequential Action Block**: Consequential operations (such as decision handoff) revalidate state and reject with `REVIEW_STATE_STALE` if context is outdated.

---

## 6. Security, RBAC & Multi-Tenant Isolation

### Role-Based Access Control (RBAC)
- **Authorized Roles**: `SYSTEM_ADMIN`, `HOSPITAL_ADMIN`, `HOSPITAL_STAFF`, `DOCTOR`.
- **Denied Roles**: `PATIENT` and `CAREGIVER` requests are rejected with `403 Forbidden`.

### Multi-Tenant Isolation
- All database queries and mutations enforce server-side `hospitalId` filtering.
- Cross-hospital workspace access is strictly blocked on the backend.

---

## 7. AI & Voice Boundaries

### Executive AI Workspace Narrative
- Advisory narrative generation only.
- Output explicitly tagged: `[AI-GENERATED — HUMAN REVIEW REQUIRED]`.
- Cannot approve gates, modify control health, close CAPAs, or alter readiness states.

### Read-Only Voice Intents
Extends `VoiceCommandParser` with 5 read-only intents:
- `SHOW_GOVERNANCE_REVIEW`
- `SHOW_OPEN_GOVERNANCE_ISSUES`
- `SHOW_REVIEW_HISTORY`
- `SHOW_AUDIT_TIMELINE`
- `SHOW_REVIEW_STATUS`

Voice commands CANNOT mutate governance state.

---

## 8. REST API Endpoints

All endpoints are hosted under `/api/v1/governance-review-workspace`:

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/overview` | Overview review workspace for hospital root |
| GET | `/gates` | Gate review workspace across all 5 gates |
| GET | `/gates/:id` | Gate-specific review workspace |
| GET | `/controls/:id` | Control-specific review workspace |
| GET | `/evidence/:id` | Evidence item review workspace |
| GET | `/ai-summary` | Advisory AI summary narrative |
| POST | `/` | Create or retrieve active workspace |
| POST | `/:id/refresh` | Refresh workspace & verify stale state |
| POST | `/:id/notes` | Record human review note |
| POST | `/:id/evidence-request` | Create structured evidence request |
| POST | `/:id/mark-reviewed` | Record informational human view |
| POST | `/:id/decision-handoff` | Revalidate prerequisites & handoff to M33 sign-off |

---

## 9. Frontend Integration

`GovernanceDecisionEvidenceWorkspace.tsx` is integrated into `PilotDecisionDashboard.tsx`:
- Overview statistic cards.
- 7 tab panels:
  1. Decision Context
  2. Control Assurance
  3. Evidence Review
  4. Traceability Graph
  5. Audit History
  6. Open Issues
  7. Review Actions & Notes
- Stale Workspace Context Warning Banner.
- Authoritative M25 Governance Boundary Notice.

---

## 10. Test Coverage

M46 includes 50 unit and security tests in `m46-governance-review-workspace.spec.ts`:
- Workspace creation and 13-tier aggregation.
- Preserved M25 baseline gates (0/5 NOT_VERIFIED, LEVEL_0 BLOCKED).
- Deterministic state checksum calculation & stale workspace detection.
- Human review notes input sanitization and length validation.
- Evidence request creation.
- Informational item review marking.
- Decision handoff to M33 revalidation.
- RBAC enforcement (PATIENT / CAREGIVER rejection).
- Multi-tenant isolation enforcement.
- IP address redaction (`[REDACTED_IP]`).
- Voice parser read-only intent matching.
- Zero runtime SQLite dependencies.

---

## 11. Authoritative Governance Disclaimer

> [!IMPORTANT]
> **M46 DOES NOT CONSTITUTE REGULATORY CERTIFICATION.**
> **M46 DOES NOT APPROVE GOVERNANCE GATES.**
> **M46 DOES NOT AUTHORIZE PILOT ACTIVATION.**
> **M46 DOES NOT REPLACE M25 / M33 / M34 / M35 / M36 AUTHORITATIVE ENGINES.**
>
> Baseline state remains strictly:
> - M25 Gates: **5/5 NOT_VERIFIED**
> - Readiness: **GATES_INCOMPLETE**
> - Pilot Status: **LEVEL_0 BLOCKED**
