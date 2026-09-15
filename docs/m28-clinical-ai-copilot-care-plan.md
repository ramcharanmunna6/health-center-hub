# Milestone 28 — Clinical AI Consultation Co-Pilot & Dynamic Care Plan Orchestration Engine

> [!IMPORTANT]
> **HUMAN-IN-THE-LOOP CLINICAL BOUNDARY**:
> 1. **AI Recommends $\rightarrow$ Clinician Decides**: The AI Co-Pilot functions strictly as an advisory assistant. AI-generated notes, care plans, and referral syntheses remain in `AI_DRAFT` / `PROPOSED` state until explicitly reviewed and approved by an authorized clinician.
> 2. **Zero Autonomous Clinical Actions**: AI systems are strictly denied authority to finalize clinical notes, prescribe medications, change dosages, activate care plans, modify CDS rules, or resolve adverse events.
> 3. **Dynamic Consent & Scope Enforcement**: AI context assembly minimizes PII (strips UUIDs and names) and requires active dynamic patient consent or delegated caregiver scopes (`MEDICAL_RECORDS`, `PRESCRIPTIONS`, or `REFERRALS`).

---

## 1. Objective
Milestone 28 (M28) establishes the clinician-facing Clinical AI Consultation Co-Pilot & Dynamic Care Plan Orchestration Engine for Health Center Hub.

M28 addresses the administrative burden on clinical teams by organizing authorized patient data (M26 RPM vitals, M2 prescriptions, M27 CDS alerts, and adverse events) into structured clinical consultation context, AI-assisted clinical note drafts, dynamic care plan goal/task checklists, and multidisciplinary referral syntheses.

---

## 2. Architecture & Data Flow

```
[Authorized Clinician] 
       │
       ▼ (Authentication, Consent & Tenant Guard)
[Context Assembly & Data Minimization Engine] (Strips PII, UUIDs)
       │
       ▼ (Prompt Injection Defense & IAiProvider)
[AI Consultation Co-Pilot / Note Drafter]
       │
       ▼ (Untrusted AI Output Schema Validation)
[Draft Status: AI_DRAFT / PROPOSED]
       │
       ▼ (Clinician Review, Edit, Reject, or Approve)
[Authoritative Clinical Record / Active Care Plan]
```

---

## 3. Data Schema Models (Prisma / Supabase PostgreSQL)

- **`ClinicalConsultation`**: Records consultation encounters, visit reasons, and structured summaries (`DRAFT`, `IN_PROGRESS`, `FINALIZED`).
- **`ClinicalNoteDraft`**: AI-assisted structured clinical notes (`chiefConcern`, `historyPresentIllness`, `assessmentDraft`, `planDraft`) with status tracking (`AI_DRAFT`, `CLINICIAN_EDITED`, `APPROVED`, `REJECTED`).
- **`CarePlan`**: Structured care plans (`DRAFT`, `PROPOSED`, `ACTIVE`, `COMPLETED`, `CANCELLED`) with clinician approval metadata.
- **`CarePlanTask`**: Orchestrated care plan tasks (`MONITORING`, `MEDICATION`, `LIFESTYLE`, `FOLLOW_UP`, `REFERRAL`) with priorities and execution status (`PENDING`, `IN_PROGRESS`, `COMPLETED`, `OVERDUE`).

---

## 4. REST API Specifications (`/api/v1/clinical-copilot`)

- `POST /api/v1/clinical-copilot/consultation/context`: Assemble minimum-necessary consultation context & AI advisory.
- `POST /api/v1/clinical-copilot/notes/draft`: Generate AI-assisted structured clinical note draft.
- `PATCH /api/v1/clinical-copilot/notes/:id/review`: Clinician review, edit, reject, or approve/finalize clinical note draft.
- `POST /api/v1/clinical-copilot/care-plans/propose`: Propose care plan and task orchestration checklist (`PROPOSED`).
- `PATCH /api/v1/clinical-copilot/care-plans/:id/approve`: Authoritative clinician approval transition (`PROPOSED` $\rightarrow$ `ACTIVE`).
- `GET /api/v1/clinical-copilot/care-plans/patient/:patientId`: Query active care plan & tasks (Consent / Scope guarded).
- `PATCH /api/v1/clinical-copilot/care-plans/tasks/:taskId/status`: Update task completion status.
- `POST /api/v1/clinical-copilot/referral-synthesis`: Generate multidisciplinary AI referral synthesis draft.

---

## 5. Security, Authorization & Audit Trail

Audit events recorded for compliance:
- `CLINICAL_CONTEXT_ASSEMBLED`
- `CLINICAL_NOTE_DRAFTED`
- `CLINICAL_NOTE_APPROVED`
- `CLINICAL_NOTE_REJECTED`
- `CARE_PLAN_PROPOSED`
- `CARE_PLAN_APPROVED`
- `CARE_PLAN_TASK_UPDATED`
- `REFERRAL_SYNTHESIS_GENERATED`

---

## 6. Pilot Readiness & Governance State

- **Governance Gates**: All 5 human approval gates (`EXECUTIVE_SPONSOR`, `LEGAL_DSA_DPA`, `DPO_PRIVACY`, `CLINICAL_GOVERNANCE`, `DBA_BACKUP_RECOVERY`) remain `NOT_VERIFIED`.
- **Pilot Activation State**: `PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline`.

---

## 7. Next Recommended Milestone

- **Milestone 29 (M29) — Clinical Quality Metrics, Population Health Analytics & Pilot Evaluation Dashboard**: Aggregated clinical quality indicator (CQI) dashboard measuring diagnostic accuracy, care plan compliance, and RPM alert resolution latency without exposing individual PHI.
