# Milestone 20 — Continuation, Expansion & Closure Protocol

**Project**: Health Center Hub  
**Milestone**: M20  

## 1. Controlled Expansion Protocol
If human steering committee decides to expand the pilot cohort:
- **No Automatic Expansion**: Software will NEVER automatically enroll additional cohorts.
- **Requirements for Expansion**:
  1. Call `POST /api/v1/interoperability/pilot/expand` with detailed business justification.
  2. Verify 100% of governance approvals remain `APPROVED`.
  3. Formally approve new cohort capacity in steering committee review.

## 2. Controlled Closure Protocol
If human steering committee decides to close the pilot:
- **Call `POST /api/v1/interoperability/pilot/close`**.
- **Data Preservation Guarantee**:
  - **0** patient records deleted.
  - **0** consent records revoked silently.
  - **100%** audit trails, evaluation metrics, and incident histories retained intact.
- **Standby Transition**: All integrations shift to `SUSPENDED` / `DISABLED` standby state.
