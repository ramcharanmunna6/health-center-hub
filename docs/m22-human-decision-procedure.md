# M22 Human Decision Procedure & Governance Safeguards

## 1. Core Rule: No Automated Approval
Software, AI agents, voice assistants, background cron jobs, and automated test scripts are **EXPLICITLY PROHIBITED** from generating human approvals or transitioning governance states automatically.

> [!CAUTION]
> A software recommendation (e.g., `CONTINUE_RECOMMENDED`, `EXPANSION_RECOMMENDED`) is purely advisory telemetry for human review. The software CANNOT execute a decision on its own.

## 2. Role-Based Access Control (RBAC) Governance Matrix

| Action | Allowed Roles | Prohibited Roles |
| :--- | :--- | :--- |
| View Readiness & Evidence Status | `SYSTEM_ADMIN`, `HOSPITAL_ADMIN`, `DOCTOR`, `AUDITOR` | Unauthenticated users |
| Submit Governance Decision (`CONTINUE`, `PAUSE`, `ROLLBACK`, `EXPAND`) | `SYSTEM_ADMIN`, `HOSPITAL_ADMIN` | `DOCTOR`, `PATIENT`, `CAREGIVER`, AI / Voice agents |
| Execute Pilot Closure | `SYSTEM_ADMIN`, `HOSPITAL_ADMIN` | `DOCTOR`, `PATIENT`, `CAREGIVER`, AI / Voice agents |
| Level Promotion | `SYSTEM_ADMIN`, `HOSPITAL_ADMIN` | `DOCTOR`, `PATIENT`, `CAREGIVER`, AI / Voice agents |

## 3. Human Decision Workflow

```
               +-------------------------------------------------+
               |  Software Evaluation Dashboard & Evidence Review|
               +-----------------------+-------------------------+
                                       |
                                       v
               +-------------------------------------------------+
               |  Authorized Human Operator Review (5 Gates)     |
               +-----------------------+-------------------------+
                                       |
                     +-----------------+-----------------+
                     |                                   |
         [Gates Missing / 0-4/5]                 [All 5 Gates Approved]
                     |                                   |
                     v                                   v
         +-----------------------+               +-----------------------+
         |  Decision: PAUSE /    |               |  Decision: CONTINUE / |
         |  ROLLBACK / CLOSE     |               |  EXPAND / CLOSE       |
         +-----------+-----------+               +-----------+-----------+
                     |                                   |
                     +-----------------+-----------------+
                                       |
                                       v
               +-------------------------------------------------+
               |  Explicit REST API Submission with Payload      |
               |  - User Role & ID Logged                        |
               |  - Justification Text Required                  |
               |  - Redacted Audit Event Recorded                |
               +-------------------------------------------------+
```

## 4. Audit & PHI Protection Safeguards
Every submitted human decision generates an immutable audit record:
- **Logged Attributes**: Actor ID, User Role, Action, Hospital ID, Timestamp, Rationale Text.
- **Redaction Protocol**: Strict zero-PHI redaction ensures no patient names, identifiers, credentials, or secrets enter audit payloads.
