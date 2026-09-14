# Health Center Hub — Hospital Pilot Runbook (M11.7 / M11.8)

## 1. Environment Classification

Health Center Hub strictly enforces four distinct environment tiers:

1. **DEMO**: Mock local adapters, zero network calls, synthetic patient records.
2. **SANDBOX**: Isolated test bed for verifying site-specific HIS/EMR integrations with test synthetic data.
3. **PILOT**: Controlled deployment with real hospital partner using explicit cohort enrollments, strict consent, and full audit logging.
4. **PRODUCTION**: Full multi-hospital live environment (**Disabled by Default**).

---

## 2. Environment Activation Guardrail

Production integration activation is guarded by a mandatory server configuration flag:

```env
PRODUCTION_INTEGRATIONS_ENABLED=true
```

Unless this environment variable is explicitly set to `true`, any attempt to activate a `PRODUCTION` integration tier is automatically rejected with `ForbiddenException`.

---

## 3. Pre-Flight Pilot Checklist

Before initiating any hospital pilot:

1. [ ] Hospital verification status is `APPROVED` in database.
2. [ ] Integration registered in `SANDBOX` status first.
3. [ ] `AdapterRegistryService.testConnection()` executed cleanly.
4. [ ] Site-specific pilot cohort created via `PilotCohortService.enrollPatientInCohort()`.
5. [ ] Active external data-sharing consent granted by each pilot patient.
6. [ ] Verified identity links established for all pilot patients (`verificationStatus === 'VERIFIED'`).
7. [ ] Security threat model and risk assessment signed off by Hospital Security Lead.

---

## 4. Emergency Pilot Rollback & Shutdown

To immediately halt pilot operations:

```bash
# 1. Suspend integration
npm run CLI -- suspend-integration --id=<INTEGRATION_ID>

# 2. Withdraw pilot cohort
npm run CLI -- withdraw-cohort --hospitalId=<HOSPITAL_ID>

# 3. Verify zero in-flight jobs
```

All data mapped during pilot remains protected by canonical PostgreSQL isolation and immutable audit logs.
