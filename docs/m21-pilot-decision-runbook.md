# M21 Pilot Decision Runbook

## 1. Operational Workflow
This runbook guides authorized governance operators (`HOSPITAL_ADMIN`, `SYSTEM_ADMIN`) through evaluating pilot evidence and recording formal human decisions.

## 2. Step-by-Step Operator Instructions

### Step 1: Inspect M20 Operational Evaluation Evidence
- Execute `GET /api/v1/interoperability/pilot/decision?hospitalId={hospitalId}`.
- Verify that `recommendationVsDecision.recommendation` has evaluated out of `EVALUATION_PENDING`.
- Review the 12 evaluation categories in the attached M20 report.

### Step 2: Convene Governance Steering Committee
- Present evidence to Executive Lead, Legal Counsel, DPO, Clinical Lead, and Lead DBA.
- Confirm all 5 governance approval gates remain valid and unexpired.

### Step 3: Record Formal Human Decision
- Submit REST call: `POST /api/v1/interoperability/pilot/decision/approve`
```json
{
  "hospitalId": "default-hospital-1",
  "decision": "EXPANSION_APPROVED",
  "decisionReason": "Steering committee approved Level 2 expansion based on 100% compliance during M20 initial cohort execution."
}
```

### Step 4: Handle Operational Exceptions

#### Scenario A: Unresolved Blocker Identified -> Select PAUSE
- Call `POST /api/v1/interoperability/pilot/decision/approve` with `decision: "PAUSE_APPROVED"`.
- System instantly blocks new patient enrollments while maintaining active audit logs and clinical records.

#### Scenario B: Integration Vulnerability -> Select ROLLBACK
- Call `POST /api/v1/interoperability/pilot/decision/approve` with `decision: "ROLLBACK_APPROVED"`.
- System suspends active FHIR adapters and reverts expansion level to `LEVEL_0`.

#### Scenario C: Pilot Completion -> Select CLOSURE
- Call `POST /api/v1/interoperability/pilot/decision/approve` with `decision: "CLOSURE_APPROVED"`.
- System deactivates pilot flags and locks status while retaining 100% of historical audit records.

## 3. Emergency Override & Kill-Switch Procedure
- Global emergency kill-switch (`POST /api/v1/interoperability/pilot/deactivate`) overrides any decision state immediately, freezing all interoperability activities across all levels.
