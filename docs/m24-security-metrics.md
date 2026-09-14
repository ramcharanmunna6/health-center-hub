# M24 Security Telemetry & Redaction Rules

## 1. Zero-PHI & Secret Redaction Standard
All security telemetry uses aggregate counters exclusively.
- **PROHIBITED IN TELEMETRY**: Passwords, JWT tokens, API keys, patient names, SSNs, medical record numbers, raw IP addresses, authorization headers.
- **PERMITTED**: Aggregate counter totals, timestamp ISO strings, anonymized hospital IDs.

## 2. Tracked Security Metrics Matrix

| Security Metric | Description | Target |
| :--- | :--- | :--- |
| `AUTH_FAILURES` | Failed login & expired JWT attempts | Minimized |
| `AUTHZ_DENIALS` | RBAC permission violations | 0 unexpected |
| `IDOR_ATTEMPTS` | Cross-patient resource tampering attempts | 0 |
| `TENANT_ISOLATION_VIOLATIONS` | Cross-hospital access attempts | 0 |
| `CONSENT_VIOLATIONS` | Resource access attempts without active consent | 0 |
| `SSRF_BLOCKS` | Private IP range or loopback destination URL blocks | 0 bypasses |
| `SECRET_LEAKAGE_EVENTS` | Scanned secret patterns in logs | 0 |
