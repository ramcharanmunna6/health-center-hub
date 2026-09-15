# Milestone 27 — Clinical Decision Support (CDS), Drug-Vital Interaction & Adverse Event Surveillance Engine

> [!IMPORTANT]
> **SAFETY & PRIVACY GUARANTEES**:
> 1. **Dynamic Patient Consent Required**: Access to patient safety records, Clinical Decision Support (CDS) alerts, or adverse event reports strictly mandates active patient consent or delegated caregiver scope (`MEDICAL_RECORDS` or `PRESCRIPTIONS`).
> 2. **WHO & HL7 Standardized Adverse Event Taxonomy**: Adverse safety incidents follow WHO ICSR severity classifications (`MILD`, `MODERATE`, `SEVERE`, `LIFE_THREATENING`) and convert directly into FHIR R4 `AdverseEvent` collection bundles.
> 3. **AI & Voice Authorization Boundary**: AI CDS safety summaries minimize PII (stripping UUIDs/names). AI and Voice interfaces are strictly denied authority to grant consent, alter safety rules, auto-resolve incidents, or prescribe medications.

---

## 1. Objective & Scope
Milestone 27 (M27) establishes the Clinical Decision Support (CDS), Drug-Vital Interaction, and Adverse Event Surveillance Engine for Health Center Hub.

M27 bridges:
- Remote Patient Monitoring vital sign telemetry (M26) and active prescriptions (M2).
- Real-time Clinical Decision Support (CDS) rule evaluation (e.g. Beta-Blocker + Bradycardia, Antihypertensive + Hypotension, Polypharmacy).
- WHO/HL7 standardized Clinical Adverse Event reporting (`ClinicalAdverseEvent`).
- Consent-bound AI clinical safety advisories (`AiAuthorizationService`).
- FHIR R4 `AdverseEvent` bundle generation for inter-hospital sharing.
- Next.js frontend Clinical Safety Dashboard (`CdsSafetyPanel.tsx`).

---

## 2. CDS Rule & Adverse Event Taxonomy

| Safety Event Type | WHO / Severity | Trigger Criteria / LOINC | Clinical Recommendation |
|---|---|---|---|
| **`DRUG_VITAL_INTERACTION`** | `CRITICAL` | Beta-Blocker + Heart Rate < 50 bpm (`8867-4`) | Withhold dose; request immediate attending clinician evaluation. |
| **`DRUG_VITAL_INTERACTION`** | `HIGH` | Antihypertensive + Systolic BP < 90 mmHg (`85354-9`) | Re-assess blood pressure trajectory and titrate dosage. |
| **`POLYPHARMACY`** | `MEDIUM` | $\ge 5$ Active Prescriptions | Perform formal medication reconciliation. |
| **`VITAL_THRESHOLD`** | `CRITICAL` | SpO2 < 90% (`2708-6`) or Glucose < 54 mg/dL (`2339-0`) | Trigger immediate bedside/telemetry clinical response. |
| **`ADVERSE_EVENT`** | `MILD` – `LIFE_THREATENING` | Patient/Doctor reported drug reaction | Review suspect medication and record resolution notes. |

---

## 3. Data Schema Models (Prisma / Supabase PostgreSQL)

- **`ClinicalAdverseEvent`**: Stores patient/clinician reported safety incidents, suspect medications, correlated vitals, WHO severity, and status (`REPORTED`, `UNDER_REVIEW`, `ACTION_TAKEN`, `RESOLVED`, `CLOSED`).
- **`DrugVitalInteractionRule`**: Configurable rules linking active drug keywords with vital threshold bounds.
- **`CdsAlertLog`**: Records triggered Clinical Decision Support alerts for clinician review.

---

## 4. Authorization & Consent Matrix

| Role | Report Incident | View Patient Safety | View Cohort Incidents | Resolve Incident | View AI Safety Advisory | FHIR Export |
|---|---|---|---|---|---|---|
| **`PATIENT`** | ✅ (Own) | ✅ (Own) | ❌ | ❌ | ✅ (Own) | ✅ (Own) |
| **`CAREGIVER`** | ✅ (Active Scope) | ✅ (Active Scope) | ❌ | ❌ | ✅ (Active Scope) | ❌ |
| **`DOCTOR`** | ✅ | ✅ (Active Consent) | ✅ (Hospital Scope) | ✅ (Active Consent) | ✅ (Active Consent) | ✅ |
| **`HOSPITAL_STAFF`**| ✅ | ✅ (Hospital Scope) | ✅ (Hospital Scope) | ✅ (Hospital Scope) | ✅ | ✅ |
| **`HOSPITAL_ADMIN`**| ✅ | ✅ (Hospital Scope) | ✅ (Hospital Scope) | ✅ (Hospital Scope) | ✅ | ✅ |
| **`AI_SYSTEM`** | ❌ | ❌ (Advisory Only) | ❌ | ❌ | ✅ (Minimized PII) | ❌ |
| **`VOICE`** | ❌ (View Only) | ✅ (Auth Guarded) | ❌ | ❌ | ❌ | ❌ |

---

## 5. REST API Specifications (`/api/v1/cds`)

- `POST /api/v1/cds/adverse-events`: Report new clinical adverse safety incident.
- `GET /api/v1/cds/adverse-events/patient/:patientId`: Query patient adverse event history (Consent / RBAC guarded).
- `GET /api/v1/cds/adverse-events/hospital/:hospitalId`: Query hospital cohort adverse event summary (Doctor / Admin).
- `PATCH /api/v1/cds/adverse-events/:id/resolve`: Resolve adverse event status with clinical resolution notes.
- `POST /api/v1/cds/evaluate-patient/:patientId`: Run real-time CDS safety rule check over active prescriptions & vitals.
- `GET /api/v1/cds/patient/:patientId/ai-advisory`: Consent-bound AI clinical safety advisory summary.
- `GET /api/v1/cds/patient/:patientId/fhir`: Map adverse events to FHIR R4 `AdverseEvent` collection bundle.

---

## 6. Security & Audit Logging

Audit events recorded for compliance:
- `CLINICAL_ADVERSE_EVENT_REPORTED`
- `CLINICAL_ADVERSE_EVENT_RESOLVED`
- `CDS_SAFETY_EVALUATED`
- `AI_CDS_SUMMARY_GENERATED`

---

## 7. Pilot Readiness & Governance State

- **Governance Gates**: M25 governance approval gates (`EXECUTIVE_SPONSOR`, `LEGAL_DSA_DPA`, `DPO_PRIVACY`, `CLINICAL_GOVERNANCE`, `DBA_BACKUP_RECOVERY`) remain `NOT_VERIFIED`.
- **Pilot Activation State**: `PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline`.

---

## 8. Next Recommended Milestone

- **Milestone 28 (M28) — Clinical AI Consultation Co-Pilot & Dynamic Care Plan Orchestration Engine**: Advanced clinical co-pilot assisting clinicians with dynamic care plan orchestration, structured clinical notes, and multi-disciplinary referral syntheses while maintaining 100% human-in-the-loop authorization boundaries.
