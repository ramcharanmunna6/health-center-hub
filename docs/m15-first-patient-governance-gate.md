# HEALTH CENTER HUB — M15 FIRST-PATIENT GOVERNANCE GATE

> [!IMPORTANT]
> **GOVERNANCE MANDATE**: This checklist must be completed and formally signed off by designated human authorities BEFORE enrolling the first real patient or handling live PHI.

---

## 1. Governance Sign-Off Checklist

| Category | Requirement | Status | Verification Evidence / Action Required |
|---|---|---|---|
| **Hospital Approval** | Hospital identity verified & registered | `NOT VERIFIED` | Requires formal sign-off by Hospital CEO/Admin. |
| **Hospital Approval** | Data Sharing Agreement (DSA) executed | `NOT VERIFIED` | Requires legal execution between participating entities. |
| **Hospital Approval** | Data Processing Agreement (DPA) signed | `NOT VERIFIED` | Requires legal execution between platform operator & hospital. |
| **Hospital Approval** | Named Responsible Contacts designated | `NOT VERIFIED` | Requires naming IT, Privacy, and Clinical leads. |
| **Technical** | Pilot Environment Tier enforced | `PASS` | Software enforced (`EnvironmentSafetyService`). |
| **Technical** | Approved FHIR R4 Endpoint verified | `NOT VERIFIED` | Requires live sandbox/pilot FHIR endpoint verification. |
| **Technical** | Identity Link workflow tested | `PASS` | `IdentityMatcherService` unit & integration tests pass. |
| **Technical** | Consent workflow tested | `PASS` | Server-side consent engine tests pass (`680/680`). |
| **Technical** | FHIR Import/Export tested | `PASS` | `FhirImportService` & `FhirExportService` tests pass. |
| **Technical** | Observability & Alerting active | `PASS` | `MetricsService`, `ErrorReporterService`, `AlertRuleService` active. |
| **Technical** | Emergency Suspension (Kill-Switch) tested | `PASS` | Integration suspension verified in unit tests. |
| **Data Protection** | Backup Plan & Restore SOP approved | `NOT VERIFIED` | Requires DBA sign-off on non-production restore test. |
| **Data Protection** | Access Control & Tenant Isolation reviewed | `PASS` | `m15-access-control-matrix.md` verified. |
| **Data Protection** | Secrets configured securely in env | `NOT VERIFIED` | Requires operator injection of high-entropy JWT/DB secrets. |
| **Data Protection** | Log & Webhook PHI Redaction audit completed | `PASS` | Verified by `SafeLoggerMiddleware` & `PayloadSanitizer`. |
| **Staff Training** | Clinical & Admin Staff training completed | `NOT VERIFIED` | Requires hospital staff training execution. |
| **Staff Training** | Incident Response SOP understood | `NOT VERIFIED` | Requires operational triage rehearsal. |
| **Patient Notices** | Patient Enrollment process approved | `NOT VERIFIED` | Requires Ethics/Privacy Board approval. |
| **Patient Notices** | Patient Consent & Privacy Notices approved | `NOT VERIFIED` | Requires DPO approval of consent text. |

---

## 2. Gate Clearance Protocol

Enrollment of real patients remains **BLOCKED** until all `NOT VERIFIED` checklist items are updated to `PASS` with attached signed evidence.
