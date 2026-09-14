# HEALTH CENTER HUB — M14 AUTOMATED PILOT ALERTING & INCIDENT RESPONSE WEBHOOKS DOCUMENTATION

## 1. Overview & Architecture

Milestone **M14: Automated Pilot Alerting & Incident Response Webhooks** establishes a deterministic alert evaluation engine, incident lifecycle tracking, and a secure, SSRF-protected webhook delivery mechanism for the Health Center Hub system.

```
Metric / Health Event
          │
          ▼
 Alert Rule Engine (AlertRuleService)
          │
          ▼
 Incident Lifecycle (IncidentService) ──── [Deduplication & Persistence]
          │
          ▼
 Payload Sanitizer (PayloadSanitizerService) ──── [Zero PHI / Secret Removal]
          │
          ▼
 SSRF Security Validator (SsrfValidatorService) ──── [IP / Scheme / Port Checks]
          │
          ▼
 Webhook Dispatcher (WebhookDispatcherService) ──── [HMAC Sign & Bounded Retries]
          │
          ▼
 Delivery Execution ──── (DEMO/LOCAL Mode Default / Strict HTTPS)
```

---

## 2. Alert Rule Engine (`AlertRuleService`)

Bounded, deterministic rules evaluate operational metrics and health state:
- `RULE_READINESS_FAILURE`: Database readiness or connectivity probe failure (`CRITICAL`).
- `RULE_REPEATED_ERRORS`: Elevated 5xx / HTTP error rate exceeding threshold (>= 5%) (`WARNING`).
- `RULE_INTEGRATION_FAILURE`: Hospital integration health status degradation (`CRITICAL`).
- `RULE_SECURITY_DENIALS`: Spikes in RBAC or consent authorization denials (`WARNING`).
- `RULE_EMERGENCY_SUSPENSION`: Critical hospital integration suspension or kill-switch activation (`CRITICAL`).
- `RULE_WEBHOOK_DELIVERY_FAILURE`: Repeated webhook delivery failures (`WARNING`).

---

## 3. Incident Lifecycle & Deduplication (`IncidentService`)

- **State Transitions**: `OPEN` → `ACKNOWLEDGED` → `RESOLVED`.
- **Deduplication**: Active incidents (OPEN / ACKNOWLEDGED) matching `deduplicationKey` update `lastDetectedAt` rather than spawning duplicate records.
- **Tenant Isolation**: Hospital staff and hospital admin users access only incidents scoped to their designated `hospitalId`. Patient and Caregiver access is strictly denied (`ForbiddenException`). All unauthorized access attempts are logged via `AuditService`.

---

## 4. SSRF & Destination Security (`SsrfValidatorService`)

High-priority security validation enforced prior to any webhook registration or delivery:
- **Disallowed Schemes**: `file://`, `ftp://`, `javascript:`, `data:`. Only `https:` permitted in non-demo mode.
- **Blocked Hostnames & IPs**: `localhost`, `127.0.0.1`, `::1`, private IPv4 (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), link-local/cloud metadata (`169.254.169.254`).
- **Blocked Infrastructure Ports**: 22, 23, 25, 6379, 11211, 9200, 2375, 5432, etc.
- **Credential Stripping**: URL embedded credentials (`http://user:pass@host`) are forbidden.

---

## 5. Webhook Security, Signing & Delivery (`WebhookDispatcherService`)

- **HMAC Signatures**: Payloads are signed using HMAC-SHA256 (`X-HCH-Signature`, `X-HCH-Timestamp`).
- **Idempotency**: Unique idempotency keys (`X-HCH-Idempotency-Key`) generated per delivery attempt.
- **Emergency Kill-Switch**: If a hospital integration status is `SUSPENDED` or `DISABLED`, webhook delivery is immediately blocked with status `BLOCKED` and audited as `WEBHOOK_DELIVERY_BLOCKED`.
- **Demo Mode Default**: By default in development/demo environments, real HTTP webhooks are simulated safely in memory (`DEMO` destination type) with zero real external network calls.

---

## 6. Verification & Tests

Milestone M14 adds **42 new tests** (`apps/backend/src/security/m14-alerting-webhooks.spec.ts`):
- Total Workspace Tests: **680 / 680 Passed**
- Total Test Suites: **31 / 31 Passed**
- Backend Build (`nest build`): **PASS**
- Frontend Build (`next build`): **PASS**
- Supabase PostgreSQL: **33 Synchronized Prisma Models**
- SQLite References: **0**

---

## 7. Limitations & Recommended Next Steps

- **Real External Webhooks**: Require explicit operator enablement (`ENABLE_REAL_HTTP_WEBHOOKS=true`) and HTTPS allowlisting.
- **Recommended Next Milestone**: Milestone 15 — Pilot Governance, Final Compliance Audit & Operational Handover.
