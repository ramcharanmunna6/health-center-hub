# HEALTH CENTER HUB — M15 CONSENT & AUTHORIZATION GOVERNANCE

> [!IMPORTANT]
> **DISCLAIMER**: This document details the server-side consent enforcement architecture of Health Center Hub. Internal authorization logic is authoritative; FHIR Consent resources serve purely as interoperability representations.

---

## 1. Governance Architecture & Lifecycle

Consent in Health Center Hub follows a strict, multi-stage lifecycle:

```
[Identify Patient & Scope]
            │
            ▼
 [Verify Identity & Role]
            │
            ▼
  [Request Authorization]
            │
            ▼
[Server-Side Evaluation] ──► (Denied) ──► Audit Log & 403 Forbidden
            │
        (Allowed)
            ▼
 [Resource Access Grant]
            │
            ▼
[Security Audit Record]
```

### Core Lifecycle Rules:
1. **Patient Sovereignty**: Patients retain sole authority over internal and external consent grants. Hospital staff cannot grant consent on behalf of a patient.
2. **Explicit Granular Scopes**: Consent is never blanket. Scopes are explicitly specified: `PROFILE`, `MEDICAL_RECORDS`, `LAB_REPORTS`, `PRESCRIPTIONS`, `DOCUMENTS`, `APPOINTMENTS`.
3. **Time-Bounded Expiry**: Consents are time-limited (`validUntil`). Expired consents are automatically treated as invalid by server-side query filters.
4. **Revocation Primacy**: Patients can revoke consent at any time. Revoked consents take effect immediately server-side.

---

## 2. Special Authorization Mechanisms

### 2.1 Caregiver Authorization Governance
- **Grant Mechanism**: Created by patient defining `caregiverUserId`, `scope`, and `expiresAt`.
- **Approval Lifecycle**: Status transitions from `PENDING` to `APPROVED` or `REVOKED`.
- **Enforcement**: `CaregiversService` evaluates active approval status and scope before returning patient records to a caregiver.

### 2.2 External Hospital Consent Governance
- **Grant Mechanism**: Enrolled patient authorizes external hospital (`externalOrganizationId`) for inter-hospital sharing.
- **Enforcement**: `ExternalConsent` record with `status === 'ACTIVE'` required before any FHIR import/export operation is authorized between hospitals.

### 2.3 Emergency Break-Glass Governance
- **Authorization Boundary**: Restricted strictly to `DOCTOR` role in acute emergency situations.
- **Enforcement**: `EmergencyService` grants temporary 24-hour override access to critical health data.
- **Audit Mandate**: Automatically emits `EMERGENCY_ACCESS_OVERRIDE` audit event recording doctor ID, patient ID, timestamp, and clinical justification.

---

## 3. Security & Non-Bypass Invariants

1. **AI Security Boundary**:
   - AI assistants (`AiService`) **CANNOT** grant, revoke, or bypass patient consent.
   - AI services cannot access patient records unless the requesting doctor is already authorized.

2. **Voice Interface Boundary**:
   - Voice commands (`VoiceService`) **CANNOT** bypass consent or authorization.
   - Voice actions require explicit confirmation, and server-side RBAC and consent checks are executed before and after confirmation.

3. **Revocation & Expiry Enforcement**:
   - Consent checks are evaluated dynamically on every request. No cached or stale consent states are honored.
