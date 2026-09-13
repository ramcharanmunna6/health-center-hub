# Health Center Hub — Controlled Pilot Runbook (Milestone 10)

## 1. Executive Overview

This runbook establishes operational procedures for executing a **controlled real-hospital pilot review** of **Health Center Hub**. 

---

## 2. Pre-Pilot Verification Procedures

Before initiating pilot onboarding with participating hospital organizations:

1. **Environment Configuration Check**:
   - Confirm `NODE_ENV=staging` or `NODE_ENV=pilot`.
   - Verify `PILOT_MODE=true`.
   - Ensure `JWT_SECRET` is set to a high-entropy secret (>=64 characters).
   - Ensure `OPENAI_API_KEY` is configured or `AI_MODE=demo` is intentionally selected.
2. **Database Migration & Health Check**:
   - Execute `npx prisma db push --accept-data-loss=false` against pilot PostgreSQL database.
   - Run `npx ts-node prisma/seed.ts` if synthetic demo data is required.
   - Ping health endpoints: `GET /api/v1/health` and `GET /api/v1/health/ready`.
3. **HTTPS & Domain SSL Verification**:
   - Confirm TLS 1.3 encryption is active on all frontend and API endpoints.
   - Verify CORS origin header explicitly matches authorized frontend pilot domain.
4. **Security & Backup Baseline**:
   - Execute automated security test suite (`npm test`).
   - Create a baseline PostgreSQL database dump (`pg_dump`).

---

## 3. Active Pilot Operations

During active pilot review:

1. **Structured Log Monitoring**:
   - Monitor application logs for `X-Request-Id` correlation.
   - Track `FAILED_LOGIN`, `AI_ACCESS_DENIED`, and `EMERGENCY_ACCESS_OVERRIDE` audit actions.
2. **Health Monitoring**:
   - Monitor uptime and readiness endpoints (`/api/v1/health/ready`) every 60 seconds.
3. **Feedback Collection**:
   - Collect structured clinician and patient usability feedback.

---

## 4. Post-Pilot Decommissioning & Cleanup

Following pilot review completion:

1. **Audit Archive**: Export PostgreSQL `audit_logs` table for compliance archiving.
2. **Database Snapshot**: Take final database dump prior to environment teardown.
3. **Access Invalidation**: Revoke pilot JWT tokens and disable active hospital admin accounts.
