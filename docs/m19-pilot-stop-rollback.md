# Milestone 19 — Pilot Stop & Rollback Protocol

**Project**: Health Center Hub  
**Milestone**: M19  

## 1. Rollback Baseline
The platform maintains immutable Git tags as rollback baselines:
- `m18-governance-approval-complete` (Commit `73a28df819662703d49f539cf1f43618c89f5465`)
- `m17-controlled-pilot-gate` (Commit `9da754c5bbd9a5cdb1b1497039a717489e81528e`)

## 2. Deactivation Procedure
To deactivate or roll back a controlled pilot without destructive database operations:
```bash
POST /api/v1/interoperability/pilot/deactivate
{
  "hospitalId": "hosp-101",
  "integrationId": "int-m18",
  "reason": "Controlled pilot deactivation requested by hospital governance committee."
}
```

### Safety Rules
1. **Zero Data Loss**: Deactivation does NOT delete patient clinical records, consent tables, or audit logs.
2. **Zero Schema Mutations**: No database migrations or reset scripts are executed during deactivation.
3. **Resumption Requirement**: Resuming a deactivated/suspended pilot requires a fresh 16-point gate evaluation via `POST /api/v1/interoperability/pilot/resume`.
