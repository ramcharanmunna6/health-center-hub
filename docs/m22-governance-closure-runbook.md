# M22 Governance Closure Runbook

## 1. Overview & Purpose
This runbook details the controlled governance closure procedure for the Health Center Hub pilot program. When a pilot reaches its intended endpoint, or when human stakeholders determine that pilot operations should cease, a formal governance closure must be executed.

> [!CAUTION]
> Governance closure is a non-destructive administrative state change. It **NEVER** deletes patient records, consent histories, or audit logs.

## 2. Prerequisites for Governance Closure
1. **Human Authorization**: An authorized `HOSPITAL_ADMIN` or `SYSTEM_ADMIN` must explicitly initiate the closure. AI, voice agents, or automated triggers CANNOT initiate closure.
2. **Justification Record**: A mandatory, non-empty text rationale (minimum 10 characters) detailing the operational or strategic reason for closure must be recorded.
3. **Scope Verification**: Closure applies strictly to the specified target hospital (`hospitalId`). It does not affect other independent hospital instances.

## 3. Step-by-Step Closure Procedure

### Step 1: Submit Governance Closure Request
An authorized administrator submits a request to the governance closure endpoint:
```http
POST /api/v1/interoperability/pilot/continuation/closure
Content-Type: application/json
Authorization: Bearer <ADMIN_JWT_TOKEN>

{
  "hospitalId": "hosp-001",
  "reason": "Pilot trial successfully completed initial evaluation window.",
  "preserveEvidence": true
}
```

### Step 2: Automated System Safety Actions
Upon receiving an authorized closure command, `PilotContinuationService` executes the following atomic operations:
1. **State Update**: Updates pilot operational status to `CLOSED` and readiness state to `CLOSURE_APPROVED`.
2. **Integration Shutdown**: Sets all external FHIR and hospital integration adapters for `hosp-001` to `DISABLED_BY_DEFAULT`.
3. **Enrollment Freeze**: Prevents any new patient enrollment or cohort expansion.
4. **Data Preservation**: Retains all patient records, synthetic datasets, consent records, and telemetry unchanged.
5. **Audit Logging**: Emits a `PILOT_CLOSURE_EXECUTED` structured audit log event with actor details, timestamp, redacted payload, and rationale.

### Step 3: Verification Post-Closure
Inspect the continuation readiness status to confirm state transition:
```http
GET /api/v1/interoperability/pilot/continuation/readiness?hospitalId=hosp-001
```
Expected Response:
- `operationalStatus`: `"CLOSED"`
- `readinessState`: `"CLOSURE_APPROVED"`
- `nextAction`: `"PILOT_CLOSED_DATA_PRESERVED"`

## 4. Rollback & Post-Closure Governance
- After closure, any attempt to activate the pilot or register first patients will be rejected with HTTP 400 (`PILOT_CLOSED`).
- Re-opening a closed pilot requires full re-verification of all 5 real-world governance gates and a new explicit human decision.
