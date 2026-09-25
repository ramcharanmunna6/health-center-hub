# Milestone 50 — Security & Privacy Architecture Documentation

## 1. Security Architecture Principles

Health Center Hub enforces a **defense-in-depth** security model tailored for protected health information (PHI):

1. **Zero Trust Authorization**: Every request is authenticated and evaluated against RBAC, patient consent, caregiver scope, and tenant boundary filters.
2. **Data Minimization & Redaction**: Telemetry and logs suppress passwords, JWT tokens, API keys, AWS credentials, full medical records, and raw audio (`redactSecrets()`, `[REDACTED_IP]`).
3. **PHI Protection**: Healthcare data remains strictly protected using synthetic demo data. Real patient data is prohibited.
4. **Error Exception Sanitization**: Global `ProductionExceptionFilter` intercepts 500/unhandled exceptions, suppressing stack traces and SQL query details, returning a safe error payload with a unique correlation ID (`corr-err-xxx`).
5. **Abuse Protection**: `RateLimiterGuard` enforces rate limits (HTTP 429) on authentication, AI, voice, analytics, and operational endpoints.

---

## 2. Security Boundaries & Controls Matrix

| Protection Layer | Control Implementation | Defense Target |
|---|---|---|
| **Authentication** | JWT Bearer Token + bcrypt hashing | Credential theft, session hijacking |
| **Authorization** | NestJS Guards + `assertAuthorizedRole()` | Unauthorized privilege escalation |
| **Patient Consent** | `ConsentService.verifyConsent()` | Unauthorized medical record access |
| **Tenant Isolation** | Scoped `hospitalId` database filtering | Cross-hospital data leakage & IDOR |
| **Caregiver Scope** | Caregiver Delegation Scopes & Expiry | Overreaching caregiver access |
| **Emergency Access** | Breakdown-the-glass audit log + notification | Unauthorized emergency override |
| **AI Security** | Read-only advisory mode + prompt injection filter | Unsafe autonomous clinical actions |
| **Voice Security** | View-only governance commands + RBAC | Speech privilege escalation |
| **FHIR Security** | Schema validation + Identity match score | Unchecked external data import/export |
| **API Exception Filter**| `ProductionExceptionFilter` + secret redaction | Information disclosure via error leaks |

---

## 3. Privacy & Telemetry Protections

- **Correlation IDs**: Every API request receives or generates a unique correlation ID (`X-Request-Id` / `corr-err-xxx`) allowing trace correlation across Frontend → Backend → Database → Audit log without logging PHI.
- **Log IP Redaction**: Client IP addresses in audit logs and metrics are sanitized to `[REDACTED_IP]` or truncated hashes.
- **Zero Raw Audio Storage**: Voice interaction processing converts speech to structured intent text in memory; zero raw audio buffers or recordings are stored on disk.
