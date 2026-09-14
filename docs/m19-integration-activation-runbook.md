# Milestone 19 — Integration Activation Runbook

**Project**: Health Center Hub  
**Milestone**: M19  

## 1. Controlled Activation Safeguards
Activation of an interoperability integration for live or rehearsal data exchange requires 100% verification of the 16 First-Patient Gate checks.

## 2. Activation Request Procedure
1. Call `POST /api/v1/interoperability/pilot/activate-first-patient` with payload:
   ```json
   {
     "hospitalId": "hosp-101",
     "integrationId": "int-m18"
   }
   ```
2. The server re-evaluates every gate immediately prior to state transition.
3. If all gates are `APPROVED` / `VERIFIED`:
   - Integration status transitions to `ACTIVE`.
   - Audit events `PILOT_ACTIVATION_REQUESTED`, `PILOT_ACTIVATION_APPROVED`, and `PILOT_ACTIVATED` are emitted.
4. If ANY gate fails:
   - Exception `ForbiddenException` is thrown.
   - Audit event `PILOT_ACTIVATION_BLOCKED` is recorded with blocking reasons.
   - Status remains `PILOT ACTIVATION BLOCKED`.
