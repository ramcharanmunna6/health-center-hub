# HEALTH CENTER HUB — M12 FIRST PATIENT CHECKLIST

## Overview

Before onboarding the **VERY FIRST REAL PATIENT** in the Health Center Hub Controlled Pilot (M12), every item on this pre-onboarding checklist MUST be verified and signed off.

---

## 1. Technical Prerequisites Checklist

- [ ] **Hospital Verification**: Pilot hospital organization verified (`verificationStatus === 'APPROVED'`).
- [ ] **Platform Admin Approval**: Pilot integration explicitly approved by Platform Administrator (`isPilotApproved === true`).
- [ ] **Pilot Environment**: Server operating in `PILOT` environment tier (`PRODUCTION_INTEGRATIONS_ENABLED=false` enforced).
- [ ] **FHIR Capability Verified**: Endpoint FHIR capability statement verified (FHIR R4 v4.0.1 confirmed).
- [ ] **Synthetic Test Passed**: Pre-pilot synthetic end-to-end test executed cleanly via `PrePilotSyntheticTestService`.
- [ ] **Backup Verification**: Infrastructure database WAL archiving and backup restoration verified.
- [ ] **Kill-Switch Tested**: Integration suspension and resume controls verified.

---

## 2. Governance & Privacy Checklist

- [ ] **Data-Sharing Agreement**: Executed hospital interoperability data-sharing agreement.
- [ ] **Privacy Notice**: Patient privacy notice and consent disclosures approved.
- [ ] **Staff Training Complete**: Hospital clinical and administrative staff completed M12 training guide.
- [ ] **Incident SOP Ready**: Support and incident contact leads assigned and reachable.

---

## 3. First Patient Execution Checklist

- [ ] **Pilot Cohort Enrollment**: Patient explicitly enrolled in pilot cohort (`PilotCohortEnrollment`).
- [ ] **Identity Link Verified**: Cross-hospital identity link verified (`verificationStatus === 'VERIFIED'`).
- [ ] **External Consent Granted**: Active external consent granted with explicit purpose and scope selection.
- [ ] **Controlled Import Executed**: Initial FHIR import executed and canonical patient demographics confirmed untouched.
- [ ] **Audit Trail Confirmed**: Audit events `FHIR_IMPORT_COMPLETED` and `FHIR_RESOURCE_IMPORTED` verified in audit log.
