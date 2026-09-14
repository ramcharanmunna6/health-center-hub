# M17 Controlled Pilot Activation Runbook

## Objective
Step-by-step operational procedure for hospital administrators and platform engineers to evaluate gates and execute controlled pilot activation once all approvals have been formally recorded.

---

## Step-by-Step Activation Procedure

### Step 1: Pre-Activation Gate Evaluation
Run HTTP GET `/api/v1/interoperability/pilot/first-patient-gate?hospitalId={hospitalId}`
Verify response:
- If `overallStatus: "PILOT ACTIVATION BLOCKED"`, review `blockingReasons` and stop.
- Do NOT attempt activation while any approval is missing or unverified.

### Step 2: Verification of External Approvals
Ensure the 5 stakeholder sign-offs are submitted to `/api/v1/interoperability/pilot/approvals` by authorized personnel:
1. Executive Approval
2. Legal DSA/DPA Execution
3. DPO Privacy Review
4. Clinical Identity SOP Sign-off
5. DBA Restore Verification

### Step 3: Trigger Controlled Activation
Execute HTTP POST `/api/v1/interoperability/pilot/activate-first-patient` with payload:
```json
{
  "hospitalId": "hosp-101",
  "integrationId": "int-fhir-01"
}
```

### Step 4: Verification of Activation Audit Log
Verify audit events generated:
- `PILOT_ACTIVATION_REQUESTED`
- `PILOT_GATE_EVALUATED`
- `PILOT_ACTIVATION_APPROVED`
- `PILOT_ACTIVATED`
