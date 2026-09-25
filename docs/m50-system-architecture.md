# Milestone 50 — Final System Architecture Documentation

## 1. System High-Level Architecture Diagram

```
                              ┌─────────────────────────────────────────────────────────┐
                              │                    NEXT.JS FRONTEND                     │
                              │ (Patient, Doctor, Caregiver, Hospital, Ops Dashboards)  │
                              └───────────────────────────┬─────────────────────────────┘
                                                          │ REST API / HTTPS
                                                          ▼
                              ┌─────────────────────────────────────────────────────────┐
                              │                     NESTJS BACKEND                      │
                              │ RequestIdMiddleware → SafeLoggerMiddleware → RateLimiter│
                              └─────┬─────────────────────┬──────────────────────┬──────┘
                                    │                     │                      │
       ┌────────────────────────────┴────────┐   ┌────────┴─────────────┐ ┌──────┴──────────────┐
       │     AUTH & SECURITY SERVICES        │   │  CLINICAL & AI SVCS  │ │ GOVERNANCE & OPS SVCS│
       │ AuthService, ConsentService,        │   │ AiService, VoiceSvc, │ │ GovDecisionService,  │
       │ TenantIsolationGuard, AuditService  │   │ CDS, ClinicalCopilot │ │ Readiness, DR, Telem │
       └────────────────────────────┬────────┘   └────────┬─────────────┘ └──────┬──────────────┘
                                    │                     │                      │
                                    └─────────────────────┼──────────────────────┘
                                                          │ Prisma ORM
                                                          ▼
                                          ┌────────────────────────────────┐
                                          │      SUPABASE POSTGRESQL       │
                                          │ (Canonical DB, Zero SQLite)    │
                                          └────────────────────────────────┘
```

---

## 2. Core Architectural Subsystems

### A. Authentication & Role-Based Access Control (RBAC)
- **Roles**: `PATIENT`, `DOCTOR`, `CAREGIVER`, `HOSPITAL_STAFF`, `HOSPITAL_ADMIN`, `CLINICAL_GOVERNANCE_OFFICER`, `LEGAL_COUNSEL`, `DPO`, `DBA`, `SYSTEM_ADMIN`.
- **JWT Architecture**: Stateless bearer token verification with high-entropy secret validation and explicit expiration handling.

### B. Patient Consent Engine
- **Scopes**: `READ_MEDICAL_RECORDS`, `READ_PRESCRIPTIONS`, `SCHEDULE_APPOINTMENTS`, `EMERGENCY_ONLY`, `FULL_ACCESS`.
- **Lifecycle**: Patients control access grant, scope limitation, duration, and instant revocation. Consent checks precede every doctor, caregiver, or interoperability data access query.

### C. Multi-Tenant Institutional Isolation
- All institutional data models (`Doctor`, `HospitalStaff`, `Appointment`, `MedicalRecord`, `Prescription`, `GovernanceIncident`, `Capa`) carry mandatory `hospitalId` scoping.
- Access attempts cross-tenant without `SYSTEM_ADMIN` privilege throw `ForbiddenException`.

### D. Clinical AI Advisory Subsystem
- **Provider Abstraction**: Dual provider setup supporting `DemoAiProvider` (default offline safe mode) and `OpenAiProvider` (optional cloud integration).
- **Advisory Guardrails**: Read-only output, strict prompt injection sanitization, rate-limited execution, and mandatory `[AI-GENERATED — HUMAN REVIEW REQUIRED]` tagging.

### E. Voice Command Subsystem
- Interface layer parsing natural language speech intents (`SHOW_APPOINTMENTS`, `SHOW_VITALS`, `SHOW_CAPA_OVERVIEW`).
- Voice commands remain strictly read-only for governance, subject to full RBAC, and store ZERO raw audio files.

### F. FHIR R4 Interoperability Subsystem
- **Resources**: `Patient`, `Observation`, `Condition`, `MedicationRequest`, `DocumentReference`, `Bundle`.
- **Integrity**: Deterministic patient identity matching, consent verification, bundle validation, and SHA-256 provenance header tracking.

### G. M25–M49 Governance & Operations Chain
- Five-gate baseline model (`EXECUTIVE_SPONSOR`, `LEGAL_DSA_DPA`, `DPO_PRIVACY`, `CLINICAL_GOVERNANCE`, `DBA_BACKUP_RECOVERY`) preserved as **5/5 NOT_VERIFIED**.
- Complete governance traceability chain connecting controls, evidence items, reviews, decision integrity ledgers, safety revalidations, incidents, CAPAs, assurance scores, and execution workspace.
