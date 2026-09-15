# M31 — Closed-Loop Clinical Audit Handover & Automated Safety Incident Remediation Protocol

## Executive Overview

**Milestone 31 (M31)** completes the clinical safety feedback loop by transforming identified safety events (M27 CDS alerts, adverse events, M26 vital anomalies, M30 deterioration risk scores) into a controlled, auditable, human-verified remediation lifecycle and shift handover protocol.

M31 automates workflow tracking, assignment SLAs, overdue detection, shift handover sign-offs, and SHA-256 checksummed audit evidence packages **without automating clinical treatment decisions**.

---

## Key Capabilities

### 1. Incident Remediation Lifecycle (`SafetyRemediationService`)
- Enforces strict state transitions across 8 formal lifecycle states:
  `DETECTED` &rarr; `TRIAGED` &rarr; `REMEDIATION_ASSIGNED` &rarr; `ACKNOWLEDGED` &rarr; `IN_PROGRESS` &rarr; `AWAITING_VERIFICATION` &rarr; `VERIFIED` &rarr; `RESOLVED`.
- **Human Verification Guard**: Verification (`AWAITING_VERIFICATION` &rarr; `VERIFIED`) requires explicit human clinician sign-off (`DOCTOR`, `HOSPITAL_STAFF`, `HOSPITAL_ADMIN`, `SYSTEM_ADMIN`). AI agents are strictly forbidden from verifying tasks.
- **Idempotency & Concurrency**: Duplicate status transitions return the current state safely without creating redundant side-effects.

### 2. Risk-Based SLA & Overdue Escalation
- Calculates SLA due dates based on M30 risk stratification:
  - `CRITICAL`: 2-hour SLA deadline.
  - `HIGH`: 6-hour SLA deadline.
  - `MEDIUM`: 12-hour SLA deadline.
  - `LOW`: 24-hour SLA deadline.
- Evaluates overdue tasks deterministically. Overdue tasks elevate workflow priority and trigger escalation alerts to care teams without auto-resolving or auto-prescribing.

### 3. Clinical Shift Handover Protocol
- Outgoing shift clinicians prepare & digitally sign shift handovers (`status` &rarr; `SIGNED_OUTGOING`).
- Incoming shift clinicians review unresolved safety remediation items and acknowledge receipt (`status` &rarr; `ACKNOWLEDGED_INCOMING`).

### 4. Audit Evidence Package & SHA-256 Integrity Checksum
- Generates structured, PHI-minimized audit metadata packages for hospital safety reviewers and compliance directors.
- Computes deterministic SHA-256 checksums (`checksumSha256`) of package contents to guarantee data integrity against tampering.
- Leaves all 5 human M25 governance gates as `NOT_VERIFIED`.

### 5. Consent-Bound AI Handover Narrative (Advisory Only)
- Integrates with `AiAuthorizationService` to generate PII-minimized shift handover summaries.
- Labeled explicitly as `AI-GENERATED — HUMAN REVIEW REQUIRED`. AI cannot sign handovers or verify clinical tasks.

### 6. Integrated Safety Workspace UI (`SafetyIncidentRemediationDashboard.tsx`)
- Renders open remediation task queues, state machine step visualizers, clinician verification controls, shift handover center, and SHA-256 audit package inspector.
- Embedded inside `PilotDecisionDashboard.tsx`.

---

## Technical Architecture

### Backend Stack
- **Service**: `apps/backend/src/clinical/safety-remediation.service.ts`
- **Controller**: `apps/backend/src/clinical/safety-remediation.controller.ts`
- **Module**: `apps/backend/src/clinical/clinical.module.ts`
- **Database Models**: `SafetyRemediationTask`, `ClinicalShiftHandover`, `AuditEvidencePackage` in Supabase PostgreSQL

### Frontend Stack
- **Component**: `apps/frontend/src/components/SafetyIncidentRemediationDashboard.tsx`
- **Container**: `apps/frontend/src/components/PilotDecisionDashboard.tsx`

---

## Safety & Governance Guarantees

1. **Synthetic Baseline**: All records are synthetic/demonstration data.
2. **Human Boundaries**: Software automates workflow tracking only. Treatment decisions, task verification, shift sign-offs, and governance reviews remain strictly human.
3. **Tenant Isolation**: Hospital scope is strictly enforced. Cross-hospital access returns `403 Forbidden`.
4. **Governance Invariants**: All 5 governance gates remain `NOT_VERIFIED`. Pilot state remains `PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline`.
5. **Zero SQLite References**: 100% PostgreSQL canonical database operations.
