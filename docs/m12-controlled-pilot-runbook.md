# HEALTH CENTER HUB — M12 CONTROLLED PILOT RUNBOOK

## 1. Overview & Single Hospital Scope

This document provides the operational runbook for executing a **Controlled Hospital Pilot (M12)** for Health Center Hub.

The pilot is strictly scoped to **ONE** verified hospital partner. Multi-hospital scaling, public directories, and production activation remain disabled.

---

## 2. Pilot Lifecycle Stages

```text
VERIFY HOSPITAL
       |
       v
APPROVE INTEGRATION (Platform Admin Only)
       |
       v
CONFIGURE PILOT ENVIRONMENT
       |
       v
RUN SYNTHETIC PRE-PILOT TEST
       |
       v
TRAIN HOSPITAL STAFF
       |
       v
ENROLL CONTROLLED PATIENT COHORT
       |
       v
VERIFY IDENTITY (M11.4)
       |
       v
OBTAIN EXTERNAL CONSENT (M11.3)
       |
       v
AUTHORIZE ACCESS & EXCHANGE DATA (M11.5 / M11.6)
       |
       v
AUDIT & MONITOR
       |
       v
PILOT REVIEW & EXIT ASSESSMENT
```

---

## 3. Phase 1: BEFORE PILOT (Pre-Flight Controls)

1. **Verify Hospital Entity**: Ensure hospital is approved in platform database.
2. **Register Integration**: Register integration in `PILOT` environment.
3. **Configure Endpoint & Credentials**: Set FHIR R4 base URL and secure server-side credentials (never stored in plaintext).
4. **Run Capability Verification**: Verify endpoint supports FHIR R4 v4.0.1. Reject version downgrade attempts.
5. **Platform Admin Approval**: Obtain explicit approval from Platform Administrator. Self-approval by hospital staff is rejected with `ForbiddenException`.
6. **Verify Backups**: Validate database WAL archiving and offsite backup restoration procedure.
7. **Run Synthetic Pre-Pilot Test**: Execute `PrePilotSyntheticTestService.runSyntheticPrePilotTest()` with synthetic test patients.
8. **Train Staff**: Complete staff training on identity verification, consent requirements, and emergency SOPs.
9. **Privacy/Legal Gate**: Ensure data-sharing agreement and patient privacy notices are signed.

---

## 4. Phase 2: PILOT START (First Patient Workflow)

1. Activate pilot integration status to `ACTIVE`.
2. Enroll first pilot patient into `PilotCohortEnrollment` (`status: ENROLLED`).
3. Verify patient cross-hospital identity (`verificationStatus: VERIFIED`). Candidate identity links cannot authorize data transfer.
4. Obtain active external consent via `ConsentService` specifying purpose and granted scopes.
5. Perform initial controlled FHIR import using `FhirImportService`.
6. Validate imported records preserve canonical patient demographics without overwrite.
7. Verify audit events logged for all transactions.

---

## 5. Phase 3: ONGOING OPERATIONAL MONITORING

1. Monitor integration health via `PilotMetricsService`.
2. Review audit trail for unauthorized cross-hospital access attempts or prompt injection attacks.
3. Collect pilot user feedback using `PilotFeedbackService`.
4. Monitor operation latency (target SLA < 500ms).

---

## 6. Phase 4: INCIDENT MANAGEMENT & KILL-SWITCH

If a high-risk security, consent, or data anomaly occurs:

1. **Activate Integration Suspension**:
   ```typescript
   await lifecycleService.suspendIntegration(integrationId, hospitalId, actorId);
   ```
2. **Effect**: Transitions status to `DISABLED`. Blocks all incoming/outgoing FHIR import and export requests immediately.
3. **Investigate**: Audit trail is preserved immutably for root-cause analysis.

---

## 7. Phase 5: PILOT EXIT & REVIEW

1. Compile pilot outcome metrics using `docs/m12-pilot-report-template.md`.
2. Evaluate against objective exit criteria in `docs/m12-pilot-exit-criteria.md`.
3. Submit review to Platform Security Board before considering multi-hospital production expansion (M13).
