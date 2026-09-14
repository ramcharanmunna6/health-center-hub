# M24 Incident Management & Operational Summary

## 1. Incident Management Infrastructure
Reuses the M14 incident alerting architecture and supports tenant-isolated P1-P4 tracking.
- **Incident States**: `OPEN` ──► `ACKNOWLEDGED` ──► `RESOLVED`
- **Zero Auto-Resolution**: Incidents must be manually acknowledged and resolved by an authorized administrator.

## 2. Severity Classification & Handling SLA

| Severity | Definition | Target MTTA / MTTR | Escalation Trigger |
| :--- | :--- | :--- | :--- |
| **P1 — Critical** | Security breach, data loss risk, or system outage | MTTA < 15m / MTTR < 2h | Triggers immediate pilot pause |
| **P2 — Major** | Degraded feature or gate verification failure | MTTA < 1h / MTTR < 8h | Operator notification |
| **P3 — Moderate** | Non-blocking telemetry or UI issue | MTTA < 4h / MTTR < 24h | Standard backlog |
| **P4 — Minor** | Minor documentation or cosmetic inquiry | MTTA < 24h / MTTR < 72h | Low priority |
