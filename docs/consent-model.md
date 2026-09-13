# Consent Model - Health Center Hub

Health Center Hub empowers patients to be the sole custodians of their medical data.

---

## 🔁 Consent Flow Lifecycle

```
[Hospital / Doctor]
        │ (1. Identify Patient & Request Access)
        ▼
  Access Request Created
        │ (2. Patient Review Notification)
        ▼
   [Patient Portal]
  - Review requested scope (e.g. Prescriptions, Lab Reports)
  - Select duration (Current Visit, 1 hr, 24 hrs, Custom)
  - Approve or Reject
        │ (3. Granular Authorization)
        ▼
   Temporary Access Granted
        │ (4. Audit Event Recorded)
        ▼
  [Doctor Access Authorized Records]
```

---

## 📜 Principles

- **Zero Automatic Access:** A hospital knowing a patient's phone number or email does NOT automatically grant access to medical records.
- **Granular Scopes:** Patients approve specific categories (e.g. Prescriptions approved, Complete Medical History excluded).
- **Time-Limited:** Authorizations expire automatically after the chosen timeframe.
- **Revocable:** Patients can revoke active access grants at any time.
