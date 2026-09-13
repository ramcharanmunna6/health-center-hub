# Health Center Hub — Pilot Environment & Feature Flags

## Controlled Pilot Classification

Health Center Hub is configured for a **controlled real-hospital pilot environment**. 

> **Disclaimer**: This classification denotes technical, operational, security, and architectural pilot readiness for a controlled review environment with healthcare organizations. It does NOT constitute legal HIPAA/GDPR/ISO 27001 certification or medical-device approval.

## Pilot Feature Flags

Feature flags are controlled server-side:

| Flag Name | Default | Description |
|---|---|---|
| `FHIR_IMPORT_ENABLED` | `true` | Enables controlled FHIR R4 import pipeline |
| `FHIR_EXPORT_ENABLED` | `true` | Enables scoped FHIR R4 export pipeline |
| `EXTERNAL_DATA_EXCHANGE_ENABLED` | `true` | Master switch for external hospital data exchange |
| `PILOT_MODE` | `true` | Enforces pilot logging, rate limits, and audit tracking |
| `INTEROPERABILITY_AUDIT_ENABLED` | `true` | Enforces mandatory correlation ID and audit logging |

Disabled feature flags return HTTP 503 / 403 server-side. Frontend hiding is never used as a security boundary.
