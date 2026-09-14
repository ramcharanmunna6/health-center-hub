# Milestone 19 — Operational Incident Response & Kill-Switch Procedure

**Project**: Health Center Hub  
**Milestone**: M19  

## 1. Incident Triggers & Alert Severity
1. **P1 — Safety / Data Isolation Incident**: Attempted cross-tenant access, unauthorized patient auto-merge attempt, or raw PHI in logs.
2. **P2 — Consent / Auth Failure**: Sudden surge in invalid authorization attempts or consent scope mismatches.
3. **P3 — Integration Degradation**: High error rate on FHIR validation or adapter connection timeout.

## 2. Kill-Switch & Pilot Suspension Execution
In the event of a P1 or P2 incident, authorized administrators (`HOSPITAL_ADMIN` or `SYSTEM_ADMIN`) execute immediate pilot suspension:
```bash
POST /api/v1/interoperability/pilot/suspend
{
  "hospitalId": "hosp-101",
  "integrationId": "int-m18",
  "reason": "Operational safety suspension triggered due to incident INC-2026-0914."
}
```

### Suspension Guarantees
- Immediately blocks all new cohort enrollments and external data exchanges.
- Preserves 100% of existing patient clinical records and consent audit trails.
- Emits audit event `PILOT_SUSPENDED`.
- Sets lifecycle state to `PILOT_SUSPENDED`.
