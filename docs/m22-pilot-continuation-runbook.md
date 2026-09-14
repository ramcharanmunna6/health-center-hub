# M22 Pilot Continuation & Expansion Runbook

## 1. Overview & Objectives
This runbook governs the evaluation and potential continuation or expansion of the Health Center Hub pilot across operational levels:
- **LEVEL_0**: Synthetic Rehearsal (Default initial baseline)
- **LEVEL_1**: Initial Approved Pilot Cohort
- **LEVEL_2**: Expanded Cohort (Same Hospital)
- **LEVEL_3**: Additional Approved Hospital
- **LEVEL_4**: Broader Controlled Deployment

## 2. Continuation Workflow

### Phase 1: Automated Evidence Evaluation
Query the continuation readiness endpoint to review current evidence completeness and software advisory recommendations:
```http
GET /api/v1/interoperability/pilot/continuation/readiness?hospitalId=hosp-001
```
The software evaluates 12 evidence categories and 5 real-world approval gates.

### Phase 2: Mandatory Human Decision Gate
The software will produce an advisory recommendation (`CONTINUE_RECOMMENDED`, `PAUSE_RECOMMENDED`, etc.). 
However, **no action is taken automatically**. Authorized human decision-makers (`SYSTEM_ADMIN` or `HOSPITAL_ADMIN`) must record an explicit decision.

```http
POST /api/v1/interoperability/pilot/decision
Content-Type: application/json
Authorization: Bearer <ADMIN_JWT_TOKEN>

{
  "hospitalId": "hosp-001",
  "decision": "CONTINUE",
  "targetExpansionLevel": "LEVEL_1",
  "justification": "All 5 real-world governance gates verified by clinical and legal committees."
}
```

## 3. Strict Level Promotion & Safety Rules

> [!WARNING]
> Level-skipping is strictly prohibited by software guardrails. The system will reject transitions such as `LEVEL_0 → LEVEL_2` or `LEVEL_0 → LEVEL_3`.

1. **Sequential Advancement Only**: Level promotions must proceed strictly step-by-step (`LEVEL_0 → LEVEL_1 → LEVEL_2 → LEVEL_3 → LEVEL_4`).
2. **Hospital Isolation**: Approval of `LEVEL_3` for Hospital A does **NEVER** unlock or approve Hospital B. Each hospital requires independent gate verification and human sign-off.
3. **Gate Re-verification**: Any promotion to a higher level requires all 5 real-world approval gates (`EXECUTIVE_SPONSOR`, `LEGAL_DSA_DPA`, `DPO_PRIVACY`, `CLINICAL_GOVERNANCE`, `DBA_BACKUP_RECOVERY`) to be actively `APPROVED`.

## 4. Unscheduled Stop & Pause Protocol
If an incident or safety concern occurs during pilot continuation:
1. Execute immediate pilot pause via `POST /api/v1/interoperability/pilot/pause`.
2. Operational status reverts to `PAUSED` and integration adapters freeze immediately.
3. No patient data is deleted.
