# Health Center Hub — Incident Response Plan (Milestone 10)

## 1. Incident Response Lifecycle

```text
  [1. DETECT]  -->  [2. CONTAIN]  -->  [3. INVESTIGATE]  -->  [4. REMEDIATE]  -->  [5. DOCUMENT & REVIEW]
```

---

## 2. Security Incident Classifications

| Severity | Incident Type | Example | Response SLA |
| :--- | :--- | :--- | :--- |
| **CRITICAL** | Data Breach / Unauthorized Exfiltration | Unauthorized access to patient medical records | < 1 hour |
| **HIGH** | Credential / Secret Leak | JWT_SECRET or Database URI committed | < 2 hours |
| **MEDIUM** | Denial of Service / Rate Limit Abuse | Repeated brute-force authentication attacks | < 4 hours |
| **LOW** | System Anomaly | Minor logging errors or transient API timeouts | < 24 hours |

---

## 3. Incident Execution Protocols

### Protocol A: Credential / Secret Compromise
1. Immediately invalidate current `JWT_SECRET` in environment variables.
2. Rotate PostgreSQL database passwords.
3. Restart application servers to invalidate active JWT tokens.
4. Review PostgreSQL `audit_logs` for suspicious activity during exposure window.

### Protocol B: Suspected Unauthorized Record Access
1. Identify actor and request correlation ID using `X-Request-Id`.
2. Query `audit_logs` table for `actorId` and `action` history.
3. Temporarily suspend offending user or doctor account (`status: SUSPENDED`).
4. Contact hospital administrator and affected patient.

---

## 4. Reporting Contact

Security vulnerabilities should be reported to `security@healthcenterhub.internal` or via the platform security reporting mechanism.
