# Milestone 20 — Pilot Operational Metrics Specification

**Project**: Health Center Hub  
**Milestone**: M20  

## 1. Metrics Tiers & Privacy Rules
All metrics collected by `PilotMetricsService` and Prometheus/OpenTelemetry instrumentation strictly observe PHI sanitization rules:
- **No Patient Identifiers**: Names, SSN, DOB, phone, email, and clinical notes are excluded.
- **Aggregate Counts Only**: Counts of total requests, success rates, latency histograms, and status codes.

## 2. Core Operational Telemetry
| Metric Name | Type | Description | Target SLA |
| :--- | :--- | :--- | :--- |
| `pilot_api_availability_pct` | Gauge | API uptime percentage across gateway routes | >= 99.9% |
| `pilot_db_availability_pct` | Gauge | PostgreSQL database connection health | 100% |
| `pilot_integration_health_status` | Enum | Health check status (`HEALTHY` / `DEGRADED` / `DISABLED`) | `HEALTHY` |
| `pilot_fhir_import_success_pct` | Gauge | Percentage of completed FHIR import requests | >= 80% |
| `pilot_fhir_export_success_pct` | Gauge | Percentage of completed FHIR export requests | >= 80% |
| `pilot_authorization_denials_total` | Counter | Total RBAC & tenant isolation access denials | Audited |
| `pilot_emergency_access_events_total` | Counter | Total break-glass emergency access invocations | Audited |
| `pilot_avg_latency_ms` | Histogram | End-to-end processing latency | < 500ms |
