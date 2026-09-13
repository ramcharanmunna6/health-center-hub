# Health Center Hub — Smart Patient Timeline Architecture (Milestone 9)

## 1. Smart Patient Timeline Read Model

The **Smart Patient Timeline** (`TimelineService`) provides a unified, normalized, chronological stream of all patient healthcare activities across fragmented modules without mutating or duplicating database storage.

---

## 2. Aggregated Source Entities

| Event Type | Source Table | Default Scope Required | Details Captured |
| :--- | :--- | :--- | :--- |
| `APPOINTMENT` | `Appointment` | `APPOINTMENTS` | Doctor specialization, hospital name, department, slot time, status |
| `PRESCRIPTION` | `Prescription` | `PRESCRIPTIONS` | Doctor license, hospital name, medication count & dosage details |
| `CONSULTATION` | `MedicalRecord` | `MEDICAL_RECORDS` | Clinical summary, notes, consultation title |
| `LAB_REPORT` | `MedicalRecord` / `Document` | `LAB_REPORTS` / `DOCUMENTS` | Diagnostic findings, lab report title, file metadata |
| `DOCUMENT` | `Document` | `DOCUMENTS` | Uploaded health locker file category, filename |
| `REFERRAL` | `Referral` | `PROFILE` / `REFERRALS` | Inter-hospital transfer status, sending/receiving hospitals, clinical reason |

---

## 3. Strict Scope Isolation Matrix

- **Patient Self-Access**: Full access across all event types.
- **Doctor Access**: Restricted exclusively to event types matching active `Consent` granted scopes or active `Referral` approved scopes.
- **Caregiver Access**: Restricted exclusively to event types matching active delegated `CaregiverAccess` granted scopes.
- **Hospital Staff / Admin Access**: Restricted to `APPOINTMENTS` and basic `PROFILE` metadata.

---

## 4. Query Parameters

`GET /api/v1/timeline`

- `patientId` (required for doctors/caregivers; optional for patient self-access)
- `filterType`: `ALL` | `APPOINTMENT` | `PRESCRIPTION` | `MEDICAL_RECORD` | `LAB_REPORT` | `DOCUMENT` | `REFERRAL`
- `startDate` & `endDate`: ISO date string range filters
