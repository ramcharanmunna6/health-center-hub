# M30 — Automated Clinical Risk Stratification, Patient Deterioration Early Warning & Safety Alert Orchestration Engine

## Executive Overview

**Milestone 30 (M30)** introduces automated patient risk stratification, physiological deterioration early warning scoring (National Early Warning Score - NEWS2 & Modified Early Warning Score - MEWS), safety escalation alert orchestration, consent-bound AI triage advisories, and FHIR R4 `RiskAssessment` resource bundle exports.

M30 bridges population health quality metrics (M29), remote vital telemetry (M26), clinical decision support rules (M27), and dynamic care plan management (M28) into a real-time proactive patient safety engine.

---

## Key Capabilities

### 1. Physiological Deterioration Early Warning Evaluator (`ClinicalRiskService`)
- Standardized **NEWS2** (0 to 20 score) and **MEWS** (0 to 14 score) evaluation engines.
- Evaluates real-time physiological telemetry (Systolic BP, Pulse/Heart Rate, SpO2, Temperature, Consciousness/AVPU), active CDS safety alert logs, and adverse event reports.
- Stratifies patient cohorts into 4 distinct risk tiers:
  - `CRITICAL` (NEWS2 &ge; 7 or MEWS &ge; 5): Immediate emergency escalation alert & continuous vital monitoring.
  - `HIGH` (NEWS2 5-6 or MEWS 3-4): Urgent nursing evaluation within 30 minutes, 1-hour vital checks.
  - `MEDIUM` (NEWS2 3-4 or MEWS 2): 4-hour vital checks, care plan task review.
  - `LOW` (NEWS2 0-2 or MEWS 0-1): Routine remote vital telemetry monitoring.

### 2. Automated Safety Escalation Protocol Orchestrator
- Triggers `ClinicalEscalationProtocol` records automatically when patient risk escalates to `HIGH` or `CRITICAL`.
- Tracks escalation action statuses (`ACTIVE` &rarr; `ACKNOWLEDGED` &rarr; `IN_PROGRESS` &rarr; `RESOLVED`).
- Requires explicit clinician identification, role verification, and timestamped audit logs for resolution.

### 3. Consent-Bound AI Deterioration Triage Advisory
- Integrates with `AiAuthorizationService` to generate PII-minimized patient triage summaries for shift handovers or acute deterioration alerts.
- Labeled explicitly with `REQUIRES CLINICIAN REVIEW`. AI output is strictly advisory and cannot alter care plans or prescribe treatment autonomously.

### 4. FHIR R4 `RiskAssessment` Export Engine
- Generates standardized FHIR R4 `RiskAssessment` resource bundles containing qualitative risk predictions, NEWS2/MEWS rationale, and occurrence timestamps for inter-hospital transfers or referrals.

### 5. Integrated UI Component (`ClinicalRiskStratificationPanel.tsx`)
- Renders real-time risk stratification KPIs, interactive triage evaluator, active escalation protocol queue, AI triage advisory generator, and FHIR export inspector.
- Embedded inside `PilotDecisionDashboard.tsx` for pilot decision-makers and clinical leadership.

---

## Technical Architecture

### Backend Stack
- **Service**: `apps/backend/src/clinical/clinical-risk.service.ts`
- **Controller**: `apps/backend/src/clinical/clinical-risk.controller.ts`
- **Module**: `apps/backend/src/clinical/clinical.module.ts`
- **Database Models**: `ClinicalRiskAssessment`, `ClinicalEscalationProtocol` in Supabase PostgreSQL

### Frontend Stack
- **Component**: `apps/frontend/src/components/ClinicalRiskStratificationPanel.tsx`
- **Container**: `apps/frontend/src/components/PilotDecisionDashboard.tsx`

---

## Safety & Security Guarantees

1. **Synthetic Data**: Uses synthetic/demo vital telemetry and patient records exclusively.
2. **Tenant Isolation**: Hospital scope is strictly bounded. Cross-hospital access queries return `403 Forbidden`.
3. **Role Authorization**: Triage operations and escalation management require authorized staff roles (`DOCTOR`, `HOSPITAL_STAFF`, `HOSPITAL_ADMIN`, `SYSTEM_ADMIN`). Non-staff roles (`PATIENT`, `CAREGIVER`) are denied with `403 Forbidden`.
4. **Governance Invariants**: All 5 human governance gates (`EXECUTIVE_SPONSOR`, `LEGAL_DSA_DPA`, `DPO_PRIVACY`, `CLINICAL_GOVERNANCE`, `DBA_BACKUP_RECOVERY`) remain `NOT_VERIFIED`. Pilot status remains `PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline`.
5. **Zero SQLite References**: 100% PostgreSQL canonical database operations.
