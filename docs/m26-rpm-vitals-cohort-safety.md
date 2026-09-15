# Milestone 26 — Clinical Remote Patient Monitoring (RPM), Vital Telemetry & Cohort Safety Intelligence Engine

> [!IMPORTANT]
> **SAFETY & PRIVACY GUARANTEES**:
> 1. **Dynamic Patient Consent Required**: Access to patient vital sign telemetry and medication adherence logs by doctors, caregivers, or hospital staff strictly mandates active patient consent or delegated caregiver scope (`MEDICAL_RECORDS` or `MEDICATION_REMINDERS`).
> 2. **LOINC & FHIR R4 Standardized**: All vital sign types map to standardized LOINC codes (e.g. BP: `85354-9`, HR: `8867-4`, SpO2: `2708-6`, Glucose: `2339-0`) and convert directly to FHIR R4 `Observation` collection bundles.
> 3. **AI & Voice Authorization Boundary**: AI clinical trend analysis minimizes PII (strips UUIDs/names) before summarization. AI and Voice interfaces are strictly prohibited from granting consent, modifying threshold rules, or approving clinical actions.

---

## 1. Objective & Scope
Milestone 26 (M26) establishes the Clinical Remote Patient Monitoring (RPM), Vital Telemetry, and Cohort Safety Intelligence layer for Health Center Hub.

M26 bridges:
- Patient-reported and device-captured vital signs (Blood Pressure, Heart Rate, SpO2, Blood Glucose, Body Temperature, Weight).
- Threshold alert evaluation engine (`NORMAL`, `WARNING`, `CRITICAL`).
- Medication adherence tracking (`TAKEN`, `MISSED`, `SKIPPED`).
- Consent-bound AI clinical trend summarization.
- FHIR R4 `Observation` bundle generation for inter-hospital sharing.
- Next.js frontend Remote Patient Monitoring (RPM) Dashboard (`RpmVitalsPanel.tsx`).

---

## 2. LOINC Standardized Vital Sign Types

| Vital Type | LOINC Code | Standard Unit | Normal Range | Critical Alert Threshold |
|---|---|---|---|---|
| **`BLOOD_PRESSURE`** | `85354-9` | `mmHg` | 90–120 / 60–80 | Systolic ≥ 180 or Diastolic ≥ 120 |
| **`HEART_RATE`** | `8867-4` | `bpm` | 60–100 | < 40 or > 130 |
| **`SPO2`** | `2708-6` | `%` | 95–100 | < 90 |
| **`BLOOD_GLUCOSE`** | `2339-0` | `mg/dL` | 70–180 | < 54 or > 250 |
| **`TEMPERATURE`** | `8310-5` | `°C` | 36.0–37.8 | > 39.5 or < 35.0 |
| **`WEIGHT`** | `29463-7` | `kg` | N/A | N/A |

---

## 3. Data Schema Models (Prisma / Supabase PostgreSQL)

- **`PatientVital`**: Stores individual vital telemetry records with LOINC coding, recorder role, numeric/text value, and threshold status.
- **`VitalThresholdRule`**: Hospital-configurable threshold bounds per vital type.
- **`MedicationAdherenceLog`**: Tracks scheduled vs actual medication consumption logs.

---

## 4. Authorization & Consent Matrix

| Role | Record Vitals | View Patient Vitals | View Cohort Alerts | Log Adherence | View AI Summary | FHIR Export |
|---|---|---|---|---|---|---|
| **`PATIENT`** | ✅ (Own) | ✅ (Own) | ❌ | ✅ (Own) | ✅ (Own) | ✅ (Own) |
| **`CAREGIVER`** | ❌ | ✅ (Active Scope) | ❌ | ✅ (Active Scope) | ✅ (Active Scope) | ❌ |
| **`DOCTOR`** | ✅ | ✅ (Active Consent) | ✅ (Hospital Scope) | ✅ (Active Consent) | ✅ (Active Consent) | ✅ |
| **`HOSPITAL_STAFF`**| ✅ | ✅ (Hospital Scope) | ✅ (Hospital Scope) | ✅ (Hospital Scope) | ✅ | ✅ |
| **`HOSPITAL_ADMIN`**| ✅ | ✅ (Hospital Scope) | ✅ (Hospital Scope) | ✅ (Hospital Scope) | ✅ | ✅ |
| **`AI_SYSTEM`** | ❌ | ❌ (Advisory Only) | ❌ | ❌ | ✅ (Minimized PII) | ❌ |
| **`VOICE`** | ❌ (View Only) | ✅ (Auth Guarded) | ❌ | ❌ | ❌ | ❌ |

---

## 5. REST API Specifications (`/api/v1/vitals`)

- `POST /api/v1/vitals`: Record new patient vital sign (Patient / Doctor / Staff).
- `GET /api/v1/vitals/patient/:patientId`: Query patient vital sign history (Consent / RBAC guarded).
- `GET /api/v1/vitals/alerts`: Query active clinical threshold alerts for hospital cohort (Doctor / Admin).
- `POST /api/v1/vitals/adherence`: Log medication adherence (`TAKEN`, `MISSED`, `SKIPPED`).
- `GET /api/v1/vitals/adherence/patient/:patientId`: Query medication adherence history.
- `GET /api/v1/vitals/patient/:patientId/ai-summary`: Consent-bound AI clinical trend analysis.
- `GET /api/v1/vitals/patient/:patientId/fhir`: Map patient vitals to FHIR R4 `Observation` Bundle.

---

## 6. Audit Events

- `VITAL_RECORDED`
- `VITAL_THRESHOLD_ALERT`
- `MEDICATION_ADHERENCE_LOGGED`
- `AI_VITALS_SUMMARY_GENERATED`
- `VITAL_ACCESS_DENIED`
