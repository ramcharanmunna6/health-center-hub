# M18 First-Patient Activation & Governance Runbook

## Objective
Defines the authoritative operational procedure for administrative operators to record stakeholder approvals, evaluate the First-Patient Gate, and execute controlled pilot activation.

---

## Operational Execution Steps

### Phase 1: Record Stakeholder Approvals
Hospital Administrators submit verified evidence for each gate to POST `/api/v1/interoperability/pilot/approvals`:
```json
{
  "hospitalId": "hosp-101",
  "gateKey": "EXECUTIVE_SPONSOR",
  "status": "APPROVED",
  "approverName": "Dr. Sarah Jenkins",
  "approverRole": "Chief Executive Officer",
  "evidenceReference": "docs/exec-authorization-hosp101.pdf"
}
```

### Phase 2: First-Patient Gate Re-Evaluation
Execute GET `/api/v1/interoperability/pilot/first-patient-gate?hospitalId=hosp-101`
- Confirm `overallStatus: "PILOT ACTIVATION READY"`
- Confirm `lifecycleState: "FIRST_PATIENT_READY"`

### Phase 3: Controlled Activation Execution
Execute POST `/api/v1/interoperability/pilot/activate-first-patient`:
```json
{
  "hospitalId": "hosp-101",
  "integrationId": "int-fhir-01"
}
```
- Verify status becomes `ACTIVATED`.
- Verify audit log: `PILOT_ACTIVATED`.
