# M17 Controlled Pilot Deactivation & Stop-Rollback Runbook

## Objective
Defines safe emergency stop and deactivation procedures for the Health Center Hub controlled pilot.

---

## Controlled Deactivation Guarantees
- **Zero Data Deletion**: Deactivating or suspending a pilot NEVER deletes patient clinical records, prescriptions, appointments, or medical notes.
- **Consent Preservation**: Patient consent grants and revocations remain untouched.
- **Identity Link Preservation**: External identity links and provenance records are preserved for auditability.
- **Immediate Traffic Halt**: All active integration adapters are set to `SUSPENDED` / `DISABLED` status.

---

## Deactivation Procedure
Execute HTTP POST `/api/v1/interoperability/pilot/deactivate`:
```json
{
  "hospitalId": "hosp-101",
  "integrationId": "int-fhir-01",
  "reason": "Emergency operational pause for governance review."
}
```

Audit Event Emitted:
`PILOT_DEACTIVATED`
Details: Controlled pilot DEACTIVATED. Safe deactivation executed: 0 clinical records deleted, 0 consent records altered.
