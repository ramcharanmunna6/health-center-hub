# HEALTH CENTER HUB — M16 PILOT OPERATIONAL METRICS

> [!IMPORTANT]
> **TELEMETRY SPECIFICATION**: Definition of aggregate, PHI-safe operational metrics collected during pilot operation.

---

## 1. PHI-Safe Operational Metrics Specification

All pilot metrics are tracked in aggregate via `MetricsService` and `PilotMetricsService` without capturing patient names, DOBs, SSNs, or clinical text.

| Metric Identifier | Metric Category | Type | Purpose & SLA Target |
|---|---|---|---|
| `enrolled_cohort_patients_total` | Pilot Cohort | Gauge | Count of enrolled synthetic/pilot cohort patients. |
| `identity_links_verified_total` | Identity Governance | Counter | Verified cross-hospital identity links (`VERIFIED`). |
| `identity_links_rejected_total` | Identity Governance | Counter | Rejected or ambiguous identity candidate links. |
| `consent_grants_active_total` | Consent Governance | Gauge | Active patient consent grants (`ACTIVE`). |
| `consent_denials_total` | Consent Governance | Counter | Denied access attempts due to missing/expired consent. |
| `fhir_imports_completed_total` | Interoperability | Counter | Completed FHIR R4 import requests. |
| `fhir_exports_completed_total` | Interoperability | Counter | Completed FHIR R4 export requests. |
| `fhir_operations_failed_total` | Interoperability | Counter | Failed or rejected FHIR import/export requests. |
| `incidents_created_total` | Reliability | Counter | Total operational incidents created by severity (`WARNING`, `CRITICAL`). |
| `webhook_deliveries_failed_total`| Alerting | Counter | Failed or blocked webhook notification deliveries. |
| `http_requests_avg_latency_ms` | Performance | Gauge | Average API response latency (Target SLA `< 500ms`). |
| `system_uptime_seconds` | System Availability | Counter | Total process uptime in seconds. |

---

## 2. Excluded Data

Metrics **MUST NOT** collect or expose:
- Patient Names, DOBs, Phone Numbers, or Emails.
- Medical Record Summaries, Diagnoses, or Prescriptions.
- AI Prompt Text, Completions, or Voice Audio Content.
- Database Passwords, Connection Strings, or API Secrets.
