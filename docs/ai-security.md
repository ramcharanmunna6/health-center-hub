# Health Center Hub — AI Security & Safety Controls (Milestone 5.1 Hardened)

## 1. Zero Direct Database Access
AI engines never execute arbitrary database queries. All inputs pass through `AiAuthorizationService`, which validates:
1. User identity & authenticated JWT context.
2. Patient self-access boundary (`patient.userId === user.id`).
3. Active patient consent status (`ConsentStatus.ACTIVE`), real-time expiration (`expiresAt > now`), and non-revocation (`revokedAt === null`) in Prisma.
4. Role restrictions (Hospital staff/admin blocked from clinical AI).
5. Granular scope isolation matrix.
6. Cross-hospital referral approved scopes.
7. Emergency access scope bounding (Limited to Emergency Profile card fields only).

## 2. Server-Controlled Provider Selection (`AI_MODE`)
Provider mode selection is strictly server-controlled:
- `AI_MODE=demo`: Operates using `DemoAiProvider` ($0-first offline deterministic engine).
- `AI_MODE=openai`: Operates using `OpenAiProvider` (GPT-4o-mini). If unconfigured or unavailable, returns a safe `ServiceUnavailableException` rather than silently switching provider modes in production.

## 3. Defense-in-Depth Prompt Injection Strategy
Uploaded documents, referral notes, and clinical records are treated strictly as **UNTRUSTED_CONTENT_DATA**.

### Defense Architecture:
- **Immutable System Instructions**: Trusted system prompts are separated from user data.
- **Data/Instruction Boundary**: Content is passed inside structured JSON data blocks, not as system-level prompts.
- **Pattern Neutralization**: Input payloads are scanned for instruction-overriding triggers (e.g. `ignore previous instructions`, `system prompt`, `override security`, `delete from`, `drop table`).
- **No Model Tool Execution**: AI models do NOT possess tools to query databases, modify consent, or access local filesystems.
- **Output Schema Validation**: AI outputs are parsed as plain response text/JSON and validated before returning to client.

> **Security Note:** Keyword detection is one layer of defense. Comprehensive security is achieved by enforcing strict application-layer authorization BEFORE data reaches the model and preventing the model from calling mutating tools.

## 4. Data Minimization Engine
Before payload transfer to any AI provider:
- Internal database primary keys (`id`, `userId`, `patientId`, `doctorId`, `hospitalId`) are removed.
- Storage paths and keys (`storageKey`, AWS S3 credentials, file paths) are removed.
- Passwords, password hashes, JWTs, API keys, and session tokens are stripped.
- Unrelated patient records are excluded.
- Minimum necessary clinical data fields (e.g. `medicineName`, `dosage`, `frequency`, `duration`) are preserved to maintain clinical context without over-anonymization.

## 5. Rate Limiting & Input Validation
- **Rate Limit**: Max 30 AI requests per minute per user.
- **Input Length**: Payload inputs > 5000 characters are rejected (`BadRequestException`).

## 6. Audit Logging & Failed Authorization Tracking
- Every AI operation generates audit logs (`AI_TIMELINE_SUMMARY_REQUESTED`, `AI_DOCUMENT_SUMMARY_REQUESTED`, etc.).
- Failed authorization attempts log high-priority `AI_ACCESS_DENIED` audit events.
- Audit logs store metadata only; sensitive medical prompts/responses are not persisted in audit tables.

## 7. Mandatory Clinical Disclaimers
Every patient-facing AI response includes an explicit disclaimer:
> **AI-generated information — not a diagnosis or substitute for medical advice. Please consult your clinician before making any healthcare decisions.**

## 8. Development & Synthetic Data Disclaimer
Health Center Hub uses synthetic healthcare data for demonstration and development environments. The architecture is designed with healthcare privacy principles in mind.
