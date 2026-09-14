# M24 Patient Safety Telemetry & Measurement Framework

## 1. Overview & Principles
Patient safety telemetry collects aggregate counters representing cohort enrollment, identity verification, dynamic consent enforcement, emergency access events, and safety incidents.

> [!IMPORTANT]
> **No Fake Clinical Outcomes**: Telemetry tracks system execution metrics (e.g., enrollment attempts, identity match score distribution, consent status). It **NEVER** fabricates fake patient health outcomes or clinical efficacy claims.

## 2. Tracked Aggregate Safety Metrics

| Metric Key | Description | Target SLA | Current Rehearsal Baseline |
| :--- | :--- | :--- | :--- |
| `ENROLLMENT_ATTEMPTS` | Total cohort enrollment requests | N/A | 0 (Synthetic) |
| `BLOCKED_ENROLLMENTS` | Enrollments rejected by safety check | 0 unexpected | 0 |
| `IDENTITY_FAILURES` | Low-confidence (< 0.95) or ambiguous identity links | 0 | 0 |
| `CONSENT_DENIALS` | Expired, revoked, or missing consent blocks | 0 unexpected | 0 |
| `AUTHORIZATION_DENIALS` | Unauthorized role attempts (Patient, Caregiver, AI) | 0 unexpected | 0 |
| `EMERGENCY_ACCESS_EVENTS` | Break-glass emergency overrides logged | Audit logged | 0 |
| `SAFETY_INCIDENTS` | Reported P1-P4 safety anomalies | 0 open P1/P2 | 0 |
