# HEALTH CENTER HUB — M15 FINAL SECURITY THREAT MODEL

> [!IMPORTANT]
> **DISCLAIMER**: Comprehensive evaluation of potential security threat vectors, technical mitigations, and residual risks in Health Center Hub.

---

## 1. Threat Vector Evaluation & Mitigations

| Threat Vector | Potential Impact | Current Mitigation | Residual Risk | Recommended Operator Action |
|---|---|---|---|---|
| **Account Takeover (ATO)** | Unauthorized access to patient/staff account | Bcrypt password hashing + JWT expiry | Weak user passwords | Enforce MFA and strong password policy |
| **IDOR / Direct Object Reference** | Accessing unauthorized patient records | Dynamic `userId` / `patientId` authorization guards | Bug in new controller | Maintain 100% test coverage on all endpoints |
| **Cross-Hospital Data Leakage** | Hospital A viewing Hospital B records | Strict `hospitalId` scoping in Prisma queries | Misconfigured staff role | Audit cross-tenant queries continuously |
| **Patient Identity Mix-Up** | Merging incorrect patient records | Zero automatic merging; low/med scores unlinked | Human error during manual verification | Implement dual-staff confirmation for links |
| **Consent Bypass** | Accessing records without valid consent | Server-side dynamic consent evaluation | Direct DB access by admin | Restrict DB admin access to lead DBA only |
| **Emergency Overuse** | Excessive break-glass record access | Restricted to `DOCTOR` role; un-deletable audit log | Doctor misusing privilege | Review emergency access logs daily |
| **Caregiver Scope Abuse** | Caregiver viewing unconsented records | Granular resource scope checks in `CaregiversService` | Expired scope honored | Validate dynamic `expiresAt` checks |
| **FHIR Injection / Malformed Payload** | Invalid payload crashing backend | Strict Zod / NestJS DTO validation pipe | Unhandled FHIR resource types | Maintain schema validation pipes |
| **DocumentReference Binary Abuse** | Malicious file upload / execution | Metadata only in FHIR; isolated blob storage | Malicious file content | Add antivirus scanner to upload pipeline |
| **SSRF / Internal Network Probe** | Attacker probing internal endpoints | `SsrfValidatorService` blocking private IPs & metadata | DNS Rebinding attacks | Implement egress proxy / firewall rules |
| **Webhook Spoofing / Replay** | Forging incoming webhook notifications | HMAC-SHA256 signatures & timestamp validation | Stolen secret hash | Rotate webhook secrets periodically |
| **Secret Leakage in Logs** | Exposed passwords or tokens in logs | `SafeLoggerMiddleware` & `EnvironmentSafetyService` | Unhandled error format | Retain log sanitization regex patterns |
| **AI Prompt Injection / Overreach** | AI overriding consent or modifying data | AI cannot execute mutations or bypass consent | Confabulated clinical output | Doctor must review all AI recommendations |
| **Voice Command Misinterpretation** | Unintended appointment creation | Dual confirmation + RBAC re-check | Voice impersonation | Require PIN confirmation for voice actions |
| **Database Compromise** | Unauthorized SQL access | PostgreSQL TLS encryption & environment secrets | Exposed DB URL | Rotate database password before pilot |

---

## 2. Overall Threat Posture

The application demonstrates strong defense-in-depth across authentication, RBAC, tenant isolation, SSRF prevention, and secret redaction. Residual risks are primarily operational and require operator policy enforcement during pilot operation.
