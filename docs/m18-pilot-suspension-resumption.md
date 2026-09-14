# M18 Pilot Suspension & Resumption Runbook

## Purpose
Defines safe operational procedures for emergency suspension (kill-switch) and re-evaluation-based resumption of active controlled pilots.

---

## Controlled Pilot Suspension
Administrators can trigger immediate suspension via POST `/api/v1/interoperability/pilot/suspend`:
```json
{
  "hospitalId": "hosp-101",
  "integrationId": "int-fhir-01",
  "reason": "Emergency security review."
}
```
- Sets integration status to `SUSPENDED`.
- Sets lifecycleState to `PILOT_SUSPENDED`.
- Emits audit log: `PILOT_SUSPENDED`.
- **Data Integrity Guarantee**: 0 patient clinical records deleted, 0 consent records altered.

---

## Controlled Pilot Resumption
Resumption requires POST `/api/v1/interoperability/pilot/resume`:
- Re-evaluates First-Patient Gate dynamically.
- If ANY gate is no longer `APPROVED`, resumption is BLOCKED and throws `ForbiddenException`.
- If all gates pass, status becomes `ACTIVE` and emits `PILOT_RESUMED`.
