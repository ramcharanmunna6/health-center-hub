# HEALTH CENTER HUB — M15 FHIR INTEROPERABILITY GOVERNANCE

> [!IMPORTANT]
> **DISCLAIMER**: This document details the FHIR Release 4 (R4) interoperability capabilities, mapping rules, and payload sanitization controls implemented in Health Center Hub.

---

## 1. Supported FHIR R4 Resources

Health Center Hub supports the following FHIR Release 4 (R4) resource types for inter-hospital exchange:

| FHIR Resource Type | Application Entity Mapping | Import Support | Export Support | Scope Required |
|---|---|---|---|---|
| **`Patient`** | `Patient` Model | `YES` | `YES` | `PROFILE` |
| **`Observation`** | `MedicalRecord` Model (Vitals, Lab Results) | `YES` | `YES` | `MEDICAL_RECORDS` / `LAB_REPORTS` |
| **`DiagnosticReport`** | `MedicalRecord` / `Document` Model | `YES` | `YES` | `LAB_REPORTS` / `DOCUMENTS` |
| **`MedicationRequest`** | `Prescription` Model | `YES` | `YES` | `PRESCRIPTIONS` |
| **`DocumentReference`** | `Document` Metadata Model | `YES (Metadata)` | `YES (Metadata)` | `DOCUMENTS` |
| **`Appointment`** | `Appointment` Model | `YES` | `YES` | `APPOINTMENTS` |

---

## 2. Import & Export Governance Controls

1. **Prerequisite Authorization**:
   - Every FHIR Import (`FhirImportRequest`) or Export (`FhirExportRequest`) requires:
     - Active External Consent (`ExternalConsent.status === 'ACTIVE'`).
     - Verified Identity Link (`ExternalIdentifier.verificationStatus === 'VERIFIED'`).
     - Hospital Integration Active (`HospitalIntegration.status === 'ACTIVE'`).

2. **Data Minimization**:
   - Payloads contain ONLY resources corresponding to granted consent scopes. Unrequested or unconsented resource types are filtered out before payload bundle construction.

3. **Provenance Tracking**:
   - Every imported resource creates an `ImportedRecordProvenance` entry recording `sourceHospitalId`, `externalResourceId`, `importedAt`, and `importRequestId`.

4. **DocumentReference Security**:
   - File attachment binaries are **NOT** embedded directly in FHIR JSON bundles. Only sanitized metadata (file size, MIME type, hash) and secure pre-signed URLs are transmitted.
