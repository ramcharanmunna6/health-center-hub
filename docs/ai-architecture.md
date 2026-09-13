# Health Center Hub — AI Architecture Specification (Milestone 9)

## 1. Architectural Principles

Health Center Hub AI is designed as a **privacy-first, read-only decision support assistant layer** operating strictly on top of existing authentication, role-based access control, consent scope enforcement, and audit systems.

### Core Security Invariants
1. **Assistant, Not a Doctor**: AI CANNOT make autonomous diagnoses, prescribe medications, alter medical records, or perform emergency triage. All AI outputs are informational decision support only.
2. **No Direct ORM Access**: AI providers NEVER query PostgreSQL or Prisma ORM directly. All context is fetched by authorized NestJS application services (`TimelineService`, `ConsentService`, `CaregiversService`) enforcing active consent bounds.
3. **Data Minimization Engine**: Before data is passed to any AI provider (Demo or Cloud OpenAI), all internal UUIDs, database keys, storage tokens, PII, and security credentials are stripped.
4. **Server-Controlled AI Provider Mode**:
   - `AI_MODE=demo` (Default): Zero-cost, deterministic healthcare model provider (`DemoAiProvider`).
   - `AI_MODE=openai`: Cloud API provider adapter (`OpenAiProvider`). Failure due to missing/invalid `OPENAI_API_KEY` throws an explicit `ServiceUnavailableException` (NO silent fallback to DemoAI).

---

## 2. API Surface

| Endpoint | Method | Allowed Roles | Description |
| :--- | :--- | :--- | :--- |
| `/api/v1/ai/companion` | `POST` | `PATIENT`, `DOCTOR`, `CAREGIVER` | Contextual AI Patient Companion answering queries strictly from authorized records |
| `/api/v1/ai/doctor-assistant` | `POST` | `DOCTOR` | Doctor AI Assistant clinical workspace with safety engine alerts & timeline summary |
| `/api/v1/ai/timeline-summary` | `POST` | `PATIENT`, `DOCTOR`, `CAREGIVER` | Aggregated timeline medical summary |
| `/api/v1/ai/medical-record-summary` | `POST` | `PATIENT`, `DOCTOR`, `CAREGIVER` | Single consultation/diagnostic record explanation |
| `/api/v1/ai/document-summary` | `POST` | `PATIENT`, `DOCTOR`, `CAREGIVER` | Health locker document intelligence summary |
| `/api/v1/ai/prescription-explanation` | `POST` | `PATIENT`, `DOCTOR`, `CAREGIVER` | Plain language medication guide & dosage instructions |
| `/api/v1/ai/lab-explanation` | `POST` | `PATIENT`, `DOCTOR`, `CAREGIVER` | Lab test values & reference range explanation |
| `/api/v1/ai/history` | `GET` | `PATIENT`, `DOCTOR`, `CAREGIVER`, `ADMIN` | Audit log history of AI operations for authenticated user |
| `/api/v1/ai/operational-insights` | `POST` | `HOSPITAL_STAFF`, `HOSPITAL_ADMIN`, `DOCTOR` | Aggregate-only operational insights (queue, bed occupancy) |

---

## 3. Provider Architecture Diagram

```mermaid
flowchart TD
    User([Authenticated User]) --> NestController[NestJS AiController]
    NestController --> RateLimiter[Rate Limiter: Max 30 req/min]
    RateLimiter --> AuthValidation[AiAuthorizationService & Consent Check]
    AuthValidation --> RecordFetch[Authorized Service Data Fetch]
    RecordFetch --> DataMinimizer[Data Minimization Pipeline]
    DataMinimizer --> ProviderSelector{AI_MODE Environment}
    ProviderSelector -- AI_MODE=demo --> DemoProvider[DemoAiProvider]
    ProviderSelector -- AI_MODE=openai --> OpenAIProvider[OpenAiProvider]
    OpenAIProvider -- Invalid Key --> ServiceUnavailableException[ServiceUnavailableException]
    DemoProvider --> Result[AiResponseResult with Citations & Disclaimer]
    OpenAIProvider -- Valid Response --> Result
    Result --> Audit[AuditService & AiInteraction DB Record]
    Audit --> ClientResponse[Client Response JSON]
```
