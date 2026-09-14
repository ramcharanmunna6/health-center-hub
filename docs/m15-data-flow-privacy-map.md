# HEALTH CENTER HUB — M15 DATA FLOW & PRIVACY MAP

> [!IMPORTANT]
> **DISCLAIMER**: This document presents technical and operational data mapping evidence for Health Center Hub. It does NOT constitute legal advice or formal regulatory certification (HIPAA, GDPR, ISO 27001).

---

## 1. Application-Level Data Inventory & Classification

Health Center Hub categorizes all system data into five strict classification tiers to enforce data minimization, access control, and privacy boundaries.

| Data Category | Data Elements | Classification | Storage Location | Privacy Boundary |
|---|---|---|---|---|
| **Account & Authentication** | User ID, Email, Bcrypt Password Hash, User Role, MFA Status | `CONFIDENTIAL` | PostgreSQL `users` table | Password hashes strictly protected. Never logged or exposed in API responses. |
| **Patient Profile** | Full Name, Date of Birth, Gender, Blood Group, Phone, Address, Emergency Contact | `PHI / HEALTH DATA` | PostgreSQL `patients` table | Restricted by RBAC and Patient Isolation. Never logged in HTTP query params or metrics. |
| **Clinical Records & Prescriptions** | Medical Records, Prescriptions, Dosage, Lab Reports, Clinical Notes | `PHI / HEALTH DATA` | PostgreSQL `medical_records`, `prescriptions` | Restricted to authorized Doctors, Patients, and consenting Caregivers. Excluded from logs & webhooks. |
| **Documents & Attachments** | Document Metadata, File Reference Path, File Type, File Size | `PHI / HEALTH DATA` | PostgreSQL `documents`, Isolated Storage | Storage keys and raw file contents excluded from logs, error reports, and webhooks. |
| **Inter-Hospital Referrals** | Source/Target Hospital, Patient ID, Priority, Reason, Clinical Summary | `PHI / HEALTH DATA` | PostgreSQL `referrals` table | Scoped strictly to participating hospitals and assigned doctors. |
| **Caregiver Relationships** | Patient ID, Caregiver User ID, Access Scope, Expiry Date, Approval Status | `CONFIDENTIAL` | PostgreSQL `caregiver_accesses` | Enforces explicit patient-granted authorization scope. |
| **Consent & Access Governance** | Consent ID, Patient ID, Granted To, Scope, Revocation Status, Purpose | `CONFIDENTIAL` | PostgreSQL `consents`, `external_consents` | Authoritative server-side enforcement. Excluded from public logs. |
| **Patient Identity Links** | Patient ID, External Hospital ID, External Patient ID, Confidence Score, Status | `CONFIDENTIAL` | PostgreSQL `external_identifiers` | Anti-merge protection. Excludes raw clinical data. |
| **FHIR Interoperability Payload** | FHIR Bundle (Patient, Observation, DiagnosticReport, MedicationRequest) | `PHI / HEALTH DATA` | Transient Memory / PostgreSQL `fhir_export_requests` | Sanitized during export/import. Filtered by consent scope. |
| **Integration & Secret Credentials** | Database Connection URLs, JWT Secret, API Keys, Webhook Secret Hashes | `SECURITY SECRET` | Environment Variables / Salted Hashes | **NEVER** logged, exported, or exposed to frontend code or API responses. |
| **Security Audit Logs** | Actor ID, Role, Action, Resource, Timestamp, Sanitized Details | `INTERNAL` | PostgreSQL `audit_logs` | Immutable audit trail. Redacts passwords, JWTs, and raw PHI. |
| **Operational System Metrics** | Request Count, Error Count, Latency Histograms, Status Codes, Uptime | `PUBLIC / INTERNAL` | In-Memory `MetricsService` | Aggregate counters only. Zero patient identifiers or PHI. |
| **Incidents & Alert Events** | Incident ID, Rule ID, Severity, Status, Safe Summary, Correlation ID | `INTERNAL` | PostgreSQL `incidents`, `webhook_delivery_logs` | Operational events only. Stripped of all patient identifiers and secrets. |
| **AI / Voice Metadata** | Action Name, Intent Category, Authorization Allowed/Denied, Latency | `INTERNAL` | In-Memory Telemetry | AI prompts, full outputs, and raw voice audio payloads are **NEVER** logged. |

---

## 2. Core End-to-End Data Flows

### Flow 1: Patient Direct Record Access
```
Patient User ──► Authentication (JWT) ──► RolesGuard ──► Patient Isolation Guard ──► PostgreSQL Record ──► Audit Log
```
- **Actor**: Enrolled Patient User.
- **Data**: Own Profile, Appointments, Medical Records, Prescriptions, Documents.
- **Authorization**: Validated JWT + `userId === patient.userId` check.
- **Audit**: Logged as `PATIENT_RECORD_VIEWED`.
- **Privacy Boundary**: Cross-patient access strictly prohibited.

### Flow 2: Inter-Hospital FHIR Interoperability
```
Doctor (Hospital A) ──► Identity Matcher ──► Verified Identity Link ──► External Consent Check ──► FHIR Export/Import ──► Audit Log
```
- **Actor**: Authorized Doctor / Hospital Staff.
- **Data**: FHIR R4 Bundle (Patient, Observation, DiagnosticReport, MedicationRequest).
- **Authorization**: RBAC (`DOCTOR`) + Active External Consent + Verified Identity Link (`VERIFIED`).
- **Audit**: Logged as `FHIR_EXPORT_REQUESTED` / `FHIR_IMPORT_COMPLETED`.
- **Privacy Boundary**: Low-confidence identity links require manual human verification. Unverified links block export.

### Flow 3: AI Clinical Assistance Telemetry
```
Doctor ──► AI Controller ──► Authorization Check ──► Input Minimization ──► AI Engine ──► Output Validation ──► Audit Log
```
- **Actor**: Authorized Doctor User.
- **Data**: Minimized clinical context (zero raw SSN/DOB/Name).
- **Authorization**: `DOCTOR` role + patient consent scope check.
- **Audit**: Logged as `AI_CONSULTATION_REQUESTED`.
- **Privacy Boundary**: AI prompts, completions, and raw patient names are excluded from system logs and metrics. AI cannot grant/revoke consent or modify records autonomously.

### Flow 4: Voice Interface Execution
```
Doctor ──► Voice Controller ──► Intent Parser ──► Authorization Re-Check ──► Explicit Confirmation ──► Execution ──► Audit Log
```
- **Actor**: Authenticated Doctor User.
- **Data**: Structural command intent (`VIEW_TIMELINE`, `CREATE_APPOINTMENT`).
- **Authorization**: JWT + RBAC check executed BEFORE and AFTER confirmation.
- **Audit**: Logged as `VOICE_COMMAND_EXECUTED`.
- **Privacy Boundary**: Raw audio streams and voice recordings are processed transiently and **never** written to disk or logs.

### Flow 5: Operational Incident Alerting & Webhooks
```
System Event ──► AlertRuleService ──► IncidentService (Deduplication) ──► PayloadSanitizer ──► SsrfValidator ──► Webhook Delivery
```
- **Actor**: Operational Alert Engine / Webhook Dispatcher.
- **Data**: Sanitized operational JSON (`incidentId`, `ruleId`, `severity`, `status`, `hospitalReference`, `correlationId`).
- **Authorization**: `EnvironmentSafetyService` + `SsrfValidatorService` (SSRF checks block private IPs/localhost).
- **Audit**: Logged as `INCIDENT_CREATED` / `WEBHOOK_DELIVERY_SUCCEEDED`.
- **Privacy Boundary**: Webhook payloads contain **ZERO** patient identifiers, DOBs, emails, phone numbers, or clinical notes.

---

## 3. Strict Logging & Telemetry Redaction Policies

The following data items are strictly forbidden from appearing in application logs, error stack traces, operational metrics, Prometheus text output, or webhook payloads:
1. `DATABASE_URL` and `DIRECT_URL` connection strings.
2. User passwords and Bcrypt password hashes.
3. JWT secret keys and raw Bearer authentication tokens.
4. OpenAI API keys (`sk-...`) and third-party service credentials.
5. Patient Full Names, Date of Birth, SSN, Phone Numbers, and Email Addresses.
6. Raw Clinical Descriptions, Prescriptions, Lab Results, and Document Storage Paths.
7. AI Prompt Texts, Model Outputs, and Voice Audio Payloads.
