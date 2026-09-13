# Caregiver & Family Access Architecture

## Core Architectural Principle

> **A caregiver is a delegated user, NOT a replacement patient.**

A caregiver account is granted access only through explicit, patient-controlled consent. Relationship types (such as `PARENT`, `SPOUSE`, or `GUARDIAN`) define the personal/legal context but **never grant automatic access**. All delegated healthcare authorizations derive exclusively from explicit consent grants issued by the patient.

---

## 1. Delegated Access Flow

```text
Patient
   ↓
Invites caregiver (Email / Phone + Relationship + Scopes + Duration)
   ↓
Caregiver accepts invitation (Authenticated account verification)
   ↓
Active Delegated Relationship (CaregiverAccess status = ACTIVE)
   ↓
Dynamic Consent Evaluation on EVERY Request (Active, Expiration, Non-Revoked, Scope Check)
   ↓
Delegated Access Granted / Restricted
   ↓
Audited by AuditService & Notifications Sent
```

---

## 2. Granular Caregiver Scopes

The system defines 10 granular caregiver scopes:

| Scope | Description |
| :--- | :--- |
| `PROFILE` | Basic patient profile details |
| `APPOINTMENTS` | View authorized appointments & schedules |
| `PRESCRIPTIONS` | View prescribed medications, dosages & instructions |
| `MEDICATION_REMINDERS` | View medication reminder schedules |
| `MEDICAL_RECORDS` | View authorized medical records (Sensitive) |
| `DOCUMENTS` | View Health Locker documents (Sensitive) |
| `LAB_REPORTS` | View laboratory report summaries |
| `REFERRALS` | View inter-hospital referrals |
| `INSURANCE` | View insurance coverage documents (Sensitive) |
| `EMERGENCY_INFORMATION` | View emergency medical profile details |

---

## 3. Dynamic Real-Time Authorization Engine

Authorization is evaluated dynamically on **every API & AI request** against:

```ts
status === 'ACTIVE'
AND revokedAt === null
AND (expiresAt === null OR expiresAt > now)
AND scope IN grantedScopes
```

If any condition fails, access is denied immediately with `403 Forbidden`. No background cleanup jobs are required for access enforcement.

---

## 4. Role & Scope Isolation Security Guards

1. **Role Isolation**:
   - `CAREGIVER` accounts NEVER inherit `DOCTOR`, `HOSPITAL_STAFF`, or `HOSPITAL_ADMIN` privileges.
   - Caregivers cannot create medical records, issue prescriptions, or execute clinical emergency overrides.

2. **Scope Isolation**:
   - `APPOINTMENTS` scope grants access strictly to appointments; access to `MEDICAL_RECORDS` or `PRESCRIPTIONS` is blocked with `403 Forbidden`.
   - `PRESCRIPTIONS` scope grants access strictly to prescriptions; access to `DOCUMENTS` or `MEDICAL_RECORDS` is blocked with `403 Forbidden`.

3. **Cross-Patient & Cross-Caregiver Isolation**:
   - Caregiver A cannot access Patient B's data without explicit patient consent.
   - Patient identity is derived strictly from the authenticated JWT session; patients cannot modify another patient's caregiver relationships.
   - Caregivers cannot self-grant access or modify their own scopes.

4. **AI Bounding**:
   - Caregiver AI calls route through `AiAuthorizationService`, ensuring AI receives only sanitized data covered by active caregiver consent scopes.

---

## 5. Child / Dependent & Legal Guardianship Disclaimer

This milestone establishes a safe technical model for dependent care management (`Primary Patient` ➔ `Dependent` ➔ `Caregiver/Guardian`). However:

> **Production Disclaimer**: Real-world legal guardianship verification requires formal legal, identity, and compliance verification workflows. This implementation represents a technical demonstration prototype.
