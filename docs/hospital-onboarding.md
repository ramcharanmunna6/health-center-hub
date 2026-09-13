# Health Center Hub — Hospital Onboarding & Verification Specification (Milestone 10)

## 1. Onboarding Workflow Lifecycle

```text
  [1. Hospital Register]
            │
            ▼
  [Status: PENDING_VERIFICATION]
            │
            ▼
  [2. Verification Request Submitted]
            │
            ▼
  [Status: UNDER_REVIEW]
            │
            ▼
  [3. Administrative Review]
       ├── APPROVED  ──> [Hospital Status: ACTIVE]  ──> Pilot Enabled
       └── REJECTED  ──> [Hospital Status: INACTIVE]
```

---

## 2. Verification Data Schema (`HospitalVerification`)

- `hospitalId`: Unique reference to Hospital entity.
- `status`: `PENDING` | `UNDER_REVIEW` | `APPROVED` | `REJECTED` | `SUSPENDED`.
- `submittedAt`: Timestamp of initial onboarding submission.
- `reviewedAt`: Timestamp of platform administrative review decision.
- `reviewedBy`: User ID of reviewing administrator.
- `notes`: Administrative notes or reason for rejection.

---

## 3. Administrative Privileges Boundary

- **Hospital Administrators** manage hospital profile, departments, doctor schedules, staff invitations, and queue operational settings.
- Hospital Administrators do **NOT** automatically receive unrestricted access to patient clinical records or prescriptions unless explicit consent is granted.
