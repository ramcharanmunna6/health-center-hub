# Milestone 48 — Production Deployment & Migration Safety Runbook

## 1. Executive Summary & Deployment Safety Principles

This runbook defines the pre-deployment validation, migration safety rules, health verification, and rollback decision criteria for Health Center Hub.

### Non-Negotiable Deployment Rules
- **Additive Migrations Only**: Schema changes must be additive and backward-compatible.
- **Zero Destructive Migration Commands**: Never execute `prisma migrate reset` or `db push --force-reset` on production/pilot data.
- **Zero Auto-Deployment**: Production deployments require explicit human engineering sign-off.
- **SQLite Absence**: Zero runtime or build SQLite dependencies.

---

## 2. 10-Step Production Deployment Protocol

1. **Pre-Deployment Validation**: Execute 12-point deployment readiness check (`GET /api/v1/system/readiness-check`).
2. **Database Compatibility Check**: Verify schema compatibility using `npx prisma validate`.
3. **Backup Confirmation**: Confirm current daily backup snapshot existence and checksum.
4. **Migration Review**: Review Prisma migration SQL files for additive safety and table lock impact.
5. **Deployment Execution**: Deploy NestJS backend and Next.js frontend builds (`nest build` & `next build`).
6. **Health Check Verification**: Verify `/api/v1/health` returns `status: healthy`.
7. **Readiness Check Verification**: Verify `/api/v1/health/ready` returns `status: ready` and `database: connected`.
8. **Smoke Testing**: Execute non-mutating smoke tests across authentication, appointments, and governance endpoints.
9. **Rollback Decision Point**: Evaluate smoke test results and telemetry error rates within 15-minute window.
10. **Post-Deployment Monitoring**: Monitor operational metrics, error rates, and latency for 60 minutes.

---

## 3. Forward-Fix & Rollback Matrix

| Failure Mode | Rollback Action | Risk Mitigation |
|---|---|---|
| Frontend Asset / Hydration Error | Rollback Next.js build to previous tag | CDN cache invalidation |
| Backend Runtime Crash | Rollback NestJS container build | Automatic container restart & health probe |
| Database Schema Drift | Apply forward-fix additive migration | Additive schema design prevents data loss |
| External Integration Failure | Disable integration flag (`AI_MODE=demo`) | Core authorization remains unaffected |
