# M24 Pilot Daily Health Check Protocol

## 1. Executive Summary
The Daily Health Check is an automated, zero-PHI server-side health assessment evaluating operational readiness across 10 system components.

## 2. Health Assessment States

| Health State | Definition / Trigger Condition | Action Required |
| :--- | :--- | :--- |
| **HEALTHY** | All 10 components operating normally; 5/5 gates approved; 0 critical incidents | Normal operation |
| **DEGRADED** | Minor telemetry anomaly or unverified DBA restore log; 0 open critical incidents | Operator investigation |
| **BLOCKED** | Gate approvals pending (< 5 gates approved); pilot activation blocked | Complete gate approvals |
| **CRITICAL** | 1+ open P1/P2 critical security or safety incident present | Immediate pilot pause |

## 3. Evaluated Components & Safety Boundaries
- **API Health**: Latency < 500ms target SLA.
- **Database Health**: PostgreSQL connection pool stability & query performance.
- **Integration Health**: Sandbox / PILOT mode active; `DISABLED_BY_DEFAULT` in production.
- **Authorization / Consent / Identity Rates**: Zero uncaught auth bypasses.
- **Incident Status**: Evaluates open P1-P4 incident queue.
- **Backup / Recovery**: Verifies presence of signed DBA restore execution log.
