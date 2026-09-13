# Health Center Hub — FHIR R4 Architecture

## Supported FHIR Resources (Release 4)

| FHIR Resource | Health Center Hub Entity | Operations |
|---|---|---|
| `Patient` | `Patient` | Mapping, Export |
| `Practitioner` | `Doctor` | Mapping, Export |
| `Organization` | `Hospital` | Mapping, Export |
| `Encounter` | `MedicalRecord` (Consultation/Visit) | Mapping, Import, Export |
| `Observation` | `MedicalRecord` (Clinical Observation) | Mapping, Import, Export |
| `DiagnosticReport` | `MedicalRecord` (Lab Result) | Mapping, Import, Export |
| `MedicationRequest` | `Prescription` | Mapping, Import, Export |
| `DocumentReference` | `Document` | Mapping, Import, Export |
| `Appointment` | `Appointment` | Mapping, Import, Export |
| `Consent` | `Consent` / `ExternalConsent` | Mapping, Import, Export |

## Security & Minimization

- **No Secrets Exposure**: Internal database UUIDs, password hashes, JWTs, storage keys, and database credentials are explicitly excluded from FHIR exports.
- **Validation**: Incoming and outgoing payloads pass through `FhirValidatorService`. Malformed payloads return structured HTTP 400 errors without corrupting database state.
- **Idempotency**: `ImportedRecordProvenance` checks `(sourceOrganizationId, resourceType, externalResourceId)` to prevent duplicate record insertion.
