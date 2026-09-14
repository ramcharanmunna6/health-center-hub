# Health Center Hub — Privacy & Data Flow Map (M11.8)

## 1. Overview

This document maps the flow of Personally Identifiable Information (PII) and Protected Health Information (PHI) across the Health Center Hub Interoperability Module (M11).

---

## 2. Privacy & Minimization Principles

1. **Canonical Patient Profile Isolation**: Raw external FHIR `Patient` payloads NEVER overwrite internal patient demographics (`fullName`, `dob`, `phone`).
2. **Resource-Level Consent Scope**: FHIR resources are exported/imported ONLY if explicit consent granted for that scope category (`PROFILE`, `MEDICAL_RECORDS`, `LAB_REPORTS`, `PRESCRIPTIONS`, `DOCUMENTS`).
3. **Disk Path Sanitization**: Internal file keys (e.g., `/var/secret/private_key.pdf`) are sanitized into opaque references (`fhir://export/document/{id}/attachment`).
4. **AI Processing Boundary**: AI operations are strictly read-only and scoped to authorized patient records.

---

## 3. Data Flow Diagram

```text
[EXTERNAL HOSPITAL]
       |
       v (TLS 1.3 / NetworkSafety Check)
[INTEGRATION LIFECYCLE SERVICE]
       |
       v (SSRF & Size Validation)
[FHIR VALIDATOR SERVICE]
       |
       v (M11.4 Verified Identity Link Check)
[IDENTITY MATCHER SERVICE]
       |
       v (M11.3 Active Consent Check)
[CONSENT SERVICE]
       |
       v (Pre-Persistence Race Condition Guard)
[FHIR IMPORT / EXPORT SERVICE]
       |
       +---> [AUDIT SERVICE (Immutable Log)]
       |
       v (Prisma Transaction)
[CANONICAL POSTGRESQL DB]
```

---

## 4. Resource Scope Mapping

| FHIR Resource Type | Consent Scope Required | Internal Entity Mapped |
|---|---|---|
| `Patient` | `PROFILE` | Recorded as Metadata Provenance |
| `Observation` | `LAB_REPORTS` / `MEDICAL_RECORDS` | `MedicalRecord` (LAB_RESULT / CLINICAL_NOTE) |
| `DiagnosticReport` | `LAB_REPORTS` | `MedicalRecord` (LAB_RESULT) |
| `MedicationRequest` | `PRESCRIPTIONS` | `Prescription` + `Medication` |
| `DocumentReference` | `DOCUMENTS` | `Document` (Sanitized attachment URL) |
| `Appointment` | `APPOINTMENTS` | `Appointment` |
