# Health Center Hub — Data Inventory & Privacy Map (Milestone 10)

## 1. Data Classification Matrix

| Data Category | Examples | Sensitivity | Storage Location | Access Control |
| :--- | :--- | :--- | :--- | :--- |
| **Identity Data** | Email, Password Hash, Role | HIGH | PostgreSQL (`users`) | Self / System Auth |
| **Patient Profile** | Name, DOB, Blood Group, Phone | HIGH | PostgreSQL (`patients`) | Patient, Doctor with Consent, Caregiver |
| **Clinical Records** | Consultations, Diagnoses, Labs | CRITICAL | PostgreSQL (`medical_records`) | Consent Scope Isolated |
| **Prescriptions** | Medications, Dosage, Schedule | CRITICAL | PostgreSQL (`prescriptions`) | Consent Scope Isolated |
| **Documents** | Health Locker PDFs/Images | CRITICAL | Private Storage (`./uploads/private`) | Consent & Ownership Authorization |
| **Consent & Access** | Granted Scopes, Expiration | HIGH | PostgreSQL (`consents`, `access_requests`) | Patient Control |
| **Audit Trail** | Action, Actor, Timestamp, Resource | CRITICAL | PostgreSQL (`audit_logs`) | Append-Only System / Admin Audit |
| **Operational Data** | Department Queues, Bed Count | MEDIUM | PostgreSQL (`queue_entries`, `resources`) | Hospital Personnel |
| **AI Interactions** | Operation, Disclaimer, Language | MEDIUM | PostgreSQL (`ai_interactions`) | Self / Doctor |

---

## 2. Retention & Data Lifecycle Policy

1. **User Account vs Healthcare Records**: Deleting a user account deactivates login credentials, but underlying clinical records and audit logs are retained in accordance with medical record retention regulations.
2. **Audit Log Retention**: Audit logs are immutable, append-only records retained for compliance verification.
3. **Health Locker Temporary Downloads**: Temporary file buffers are garbage-collected immediately upon stream delivery.
