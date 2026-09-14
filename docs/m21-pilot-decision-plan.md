# M21 Pilot Decision Plan & Governance Framework

## 1. Executive Summary & Objective
Milestone 21 (M21) provides a formal, auditable human decision workflow and controlled multi-level expansion framework for Health Center Hub. M21 evaluates operational evidence produced during M20 (Controlled Pilot Operations, Measurement & Formal Evaluation) to support an explicit human governance decision:
- **CONTINUE**: Maintain existing cohort, hospital, and integration scope.
- **PAUSE**: Freeze new patient enrollments while preserving existing records, audit logs, and consent.
- **EXPAND**: Authorize controlled expansion through strict sequential level escalation.
- **ROLLBACK**: Suspend external integration activity and revert pilot parameters safely.
- **CLOSE**: Formally deactivate pilot operations while preserving 100% of clinical and audit records.

## 2. Core Governance Principles
1. **Human-in-the-Loop Authority**: Software algorithms and AI models generate recommendations (`CONTINUE_RECOMMENDED`, `EXPANSION_RECOMMENDED`, etc.). Recommendations **NEVER** automatically transform into approved decisions.
2. **Explicit Authorization**: Only authenticated users with explicit governance roles (`HOSPITAL_ADMIN` or `SYSTEM_ADMIN`) matching the hospital scope can record decisions.
3. **Sequential Expansion Levels**: Expansion follows strict levels (`LEVEL_0` through `LEVEL_4`). Skipping levels automatically is prohibited.
4. **Independent Hospital Sign-Off**: Approval for Hospital A **NEVER** unlocks Hospital B. Every additional hospital requires separate governance and safety gate verification.
5. **Zero Record Deletion**: Pausing, rolling back, or closing a pilot maintains complete immutability of clinical records, FHIR logs, and audit trails.

## 3. Decision State Machine Architecture
```
                                +-----------------------+
                                |  EVALUATION_PENDING   |
                                +-----------+-----------+
                                            |
                         +------------------+------------------+
                         |  M20 Operational Evidence Recheck   |
                         +------------------+------------------+
                                            |
               +----------------------------+----------------------------+
               |                            |                            |
    +----------v----------+      +----------v----------+      +----------v----------+
    | CONTINUE_RECOMMENDED|      |  PAUSE_RECOMMENDED  |      |EXPANSION_RECOMMENDED|
    +----------+----------+      +----------+----------+      +----------+----------+
               |                            |                            |
               +----------------------------+----------------------------+
                                            |
                             +--------------v--------------+
                             | Explicit Human RBAC Sign-off|
                             +--------------+--------------+
                                            |
         +----------------------------------+----------------------------------+
         |                                  |                                  |
+--------v---------+               +--------v---------+               +--------v---------+
|CONTINUE_APPROVED |               |  PAUSE_APPROVED  |               |EXPANSION_APPROVED|
+------------------+               +------------------+               +------------------+
```

## 4. Operational Actions
- **CONTINUE_APPROVED**: Retains initial pilot cohort (n=5-20), existing hospital adapter, and continuous monitoring.
- **PAUSE_APPROVED**: Blocks new patient onboarding, keeps active consent state valid, maintains alert monitoring.
- **ROLLBACK_APPROVED**: Deactivates active integration adapters, reverts deployment level to `LEVEL_0`, logs security events.
- **CLOSURE_APPROVED**: Marks pilot lifecycle status as CLOSED, deactivates active integrations, archives report.

## 5. Security & Isolation
- **Tenant Isolation**: Cross-tenant decision submissions trigger immediate `PILOT_DECISION_ACCESS_DENIED` security audit logs and return `403 Forbidden`.
- **Response Sanitization**: All REST API responses strip sensitive tokens, passwords, JWTs, and PHI.
