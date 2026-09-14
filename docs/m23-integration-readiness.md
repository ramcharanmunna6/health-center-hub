# M23 Integration Readiness & SSRF Safety Protocol

## 1. Environment & Connectivity Boundaries
Real external connectivity to external hospitals or live FHIR endpoints remains **DISABLED_BY_DEFAULT**.
- Default sandbox environment: `PILOT` / `DEMO`.
- `PRODUCTION_INTEGRATIONS_ENABLED`: Set to `false` in default configuration.

## 2. FHIR R4 Gatekeeper Architecture
All FHIR integration requests execute through a strict gatekeeper pipeline:

```
[Incoming FHIR Request]
       │
       ▼
1. Identity Verification ──► 2. Organization Scope ──► 3. Dynamic Consent Check
                                                              │
                                                              ▼
6. FHIR R4 Schema Validation ◄── 5. Minimization ◄── 4. Resource Scope Auth
       │
       ▼
7. SSRF Target Validator ──► 8. Audit Event & Payload Sanitization
```

## 3. SSRF Protection & Target Filtering
- All external destination URLs are validated by `SsrfValidatorService`.
- Private IP ranges (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `127.0.0.1`, `localhost`) and loopback addresses are blocked.
- Arbitrary external URL retrieval or un-whitelisted domain requests are rejected and logged as security alerts.
