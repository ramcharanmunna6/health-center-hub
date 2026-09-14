# M23 First-Patient Pre-Enrollment Safety Checklist

## 1. Overview
The First-Patient Pre-Enrollment Safety Transaction is an atomic server-side evaluation executed immediately prior to enrolling any patient into the controlled pilot cohort.

## 2. 10-Point Pre-Enrollment Verification Matrix

| Checklist Item | Description | Mandatory Pass Requirement | Verification Mechanism |
| :--- | :--- | :--- | :--- |
| **1. Pilot State** | Confirm target hospital pilot status | `PILOT ACTIVATION READY` / `ACTIVE` | Server-side gate evaluation |
| **2. Hospital Scope** | Confirm tenant isolation boundary | Matching `hospitalId` on record | Server-side JWT role inspection |
| **3. Governance Gates** | Verify 5 real-world gate approvals | All 5 gates `APPROVED` | Server-side database query |
| **4. Identity Match** | Identity linking & anti-merge | Unambiguous match; score ≥ 0.95 | Identity service check |
| **5. Anti-Auto-Merge** | Prohibit automated record merging | Zero automated identity merges | Server-side boundary check |
| **6. Patient Consent** | Dynamic consent status | Status = `ACTIVE` (not expired/revoked) | `ConsentService` status query |
| **7. Consent Scope** | Authorized data scope | Granted scope covers requested action | Purpose & scope match |
| **8. Staff Role** | Authenticated actor authorization | Role in `[HOSPITAL_ADMIN, DOCTOR, STAFF]` | Server-side RBAC guard |
| **9. Integration Endpoint** | Integration adapter status | Enabled & healthy (sandboxed) | Adapter lifecycle check |
| **10. AI / Voice Guard** | Assistant-only boundary | 0 decision privileges granted to AI/Voice | Server-side role guard |

> [!CAUTION]
> If ANY item fails, the pre-enrollment transaction fails closed. Enrollment is blocked, an audit event `PATIENT_ENROLLMENT_SAFETY_BLOCKED` is emitted, and zero data is mutated.
