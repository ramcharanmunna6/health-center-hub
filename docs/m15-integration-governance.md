# HEALTH CENTER HUB — M15 HOSPITAL INTEGRATION GOVERNANCE

> [!IMPORTANT]
> **DISCLAIMER**: This document specifies the multi-tier environment safety rules, integration capability discovery, SSRF protections, and emergency kill-switch governance for external hospital connections.

---

## 1. Multi-Tier Environment Isolation

Health Center Hub defines four discrete integration environments:

| Environment Tier | External Network Allowed? | Default Adapter Mode | Approval Requirement |
|---|---|---|---|
| **`DEMO`** | `NO` | Synthetic Mock Adapters Only | Automatic local dev mode |
| **`SANDBOX`** | `NO` (Controlled test sandbox only) | Mock / Test Loopback | Developer / QA approval |
| **`PILOT`** | `RESTRICTED` (Pre-approved endpoints) | Synthetic / Allowlisted HTTPS | Hospital Admin + Platform Admin Approval |
| **`PRODUCTION`** | `DISABLED BY DEFAULT` | Strictly Allowlisted HTTPS | **MANDATORY** Formal Board & DPO Approval |

---

## 2. Emergency Integration Suspension (Kill-Switch)

1. **Activation Mechanism**:
   - Hospital Admins and Platform Admins can activate emergency suspension (`status = 'SUSPENDED'`) via `IntegrationLifecycleService.suspendIntegration()`.

2. **Immediate Effect**:
   - All pending FHIR import/export requests transition to `REJECTED`.
   - All outgoing webhook deliveries are immediately blocked (`WEBHOOK_DELIVERY_BLOCKED`).
   - Active identity matching queries for the hospital return `SUSPENDED`.

3. **No AI/Voice Override**:
   - AI assistants and voice commands **CANNOT** bypass or reverse an emergency integration suspension.

---

## 3. Webhook & SSRF Security Controls

1. **SSRF Validator (`SsrfValidatorService`)**:
   - Every destination URL is validated before registration or delivery.
   - Blocks `localhost`, `127.0.0.1`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.169.254` (cloud metadata), non-HTTP protocols, and internal ports.

2. **HMAC Payload Signing**:
   - Webhook deliveries are signed using HMAC-SHA256 (`X-HCH-Signature`, `X-HCH-Timestamp`).
   - Webhook secrets are stored as salted SHA-256 hashes (`secretHash`).
