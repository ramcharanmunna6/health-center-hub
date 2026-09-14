# Milestone 19 — Monitoring & Telemetry Runbook

**Project**: Health Center Hub  
**Milestone**: M19  

## 1. Metrics Tracked
The platform reuses M13/M14 Prometheus and OpenTelemetry infrastructure to monitor:
- Pilot activation status & lifecycle state.
- Enrolled cohort patient counts per hospital.
- Successful vs blocked enrollment attempts.
- Identity match verification rates.
- Dynamic consent grant & revocation events.
- FHIR import/export pipeline request latency.
- Emergency break-glass access frequency.
- Security boundary violation attempts.

## 2. Telemetry Endpoints
- `GET /api/v1/interoperability/analytics`: Pilot operational metrics summary.
- Prometheus exporter metric: `pilot_activation_status{hospital_id="..."}`.
- OpenTelemetry traces tagged with `correlationId` and `hospitalId`.

## 3. Privacy Assurance
Telemetry payloads and metric labels NEVER include patient names, contact info, SSN, DOB, or clinical diagnosis text (PHI-free telemetry).
