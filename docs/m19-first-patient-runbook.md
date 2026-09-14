# Milestone 19 — First-Patient Operational Runbook

**Project**: Health Center Hub  
**Milestone**: M19  
**Target User**: Hospital System Administrator & Clinical Lead  

## 1. Objective
This runbook provides step-by-step procedures for safely executing the First-Patient Operational Workflow once all 16 governance and technical gates have achieved `APPROVED` / `VERIFIED` status.

## 2. Step-by-Step Execution Sequence

1. **Verify Gate Readiness**:
   - Query `GET /api/v1/interoperability/pilot/first-patient-gate?hospitalId=<HOSPITAL_ID>`
   - Confirm `overallStatus` is `PILOT ACTIVATION READY` and `lifecycleState` is `FIRST_PATIENT_READY`.

2. **Authenticate Authorized Staff**:
   - Ensure operator possesses valid JWT credentials with `HOSPITAL_ADMIN`, `DOCTOR`, or `HOSPITAL_STAFF` role.

3. **Execute First-Patient Workflow Endpoint**:
   - Call `POST /api/v1/interoperability/pilot/first-patient/execute`
   - Request Body:
     ```json
     {
       "hospitalId": "hosp-101",
       "patientId": "pat-synthetic-001",
       "notes": "First patient controlled pilot onboarding rehearsal."
     }
     ```

4. **Verify Workflow Response**:
   - Confirm return status is `SUCCESS`.
   - Confirm all 10 workflow verification flags (`pilotActiveCheck`, `hospitalVerification`, `staffAuthentication`, `identityVerification`, `antiAutoMergeCheck`, `consentVerification`, `auditTrailRecorded`, `dataAccessBoundariesEnforced`, `emergencyControlsActive`, `aiVoiceBoundariesEnforced`) return `VERIFIED` / `true`.

5. **Verify Audit Trail**:
   - Confirm event `PILOT_FIRST_PATIENT_ENROLLED` is logged in the immutable audit registry.
