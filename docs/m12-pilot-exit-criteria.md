# HEALTH CENTER HUB — M12 PILOT EXIT CRITERIA

## 1. Overview

This document specifies the objective exit criteria required to evaluate the **Health Center Hub Controlled Hospital Pilot (M12)** before considering multi-hospital scaling or production expansion (M13).

---

## 2. Objective Exit Criteria Matrix

### 2.1 Security & Boundary Isolation Criteria
- [ ] **Zero Unresolved Critical Vulnerabilities**: Zero open critical or high-severity security issues.
- [ ] **Zero Cross-Patient Contamination**: 100% verification that no patient record was linked or exposed to another patient.
- [ ] **Zero Tenant Isolation Bypasses**: 100% verification that hospital staff could not view or edit external hospital integrations.
- [ ] **Zero Consent Bypasses**: 100% verification that all FHIR data transfers were authorized by active consent.
- [ ] **Immediate Revocation Operational**: Consent revocation race condition guards verified in real-world scenarios.

### 2.2 Reliability & Operational SLA Criteria
- [ ] **Synthetic Test Pass Rate**: 100% synthetic pre-pilot end-to-end test pass rate.
- [ ] **FHIR Import Success Rate**: ≥ 95% import pipeline success rate for valid payloads.
- [ ] **FHIR Export Success Rate**: ≥ 95% export pipeline success rate for authorized bundles.
- [ ] **System Availability**: ≥ 99.5% availability during pilot period.
- [ ] **Kill-Switch Verification**: Tested emergency integration suspension and recovery.

### 2.3 Data Integrity & Quality Criteria
- [ ] **Canonical Profile Integrity**: Zero overwrites of canonical patient demographics by external FHIR payloads.
- [ ] **Provenance Completeness**: 100% of imported records mapped to `ImportedRecordProvenance`.
- [ ] **Idempotent Duplicate Prevention**: 100% of duplicate import retries handled idempotently without record duplication.

### 2.4 Governance & User Feedback Criteria
- [ ] **Staff Training Complete**: 100% of participating clinical and admin staff completed training.
- [ ] **User Feedback Rating**: Average pilot feedback rating ≥ 4.0 out of 5.0 across usability and consent clarity.
- [ ] **Audit Trail Completeness**: 100% of interop actions recorded in immutable audit log.
- [ ] **Offsite Backup Restoration Tested**: Verified deployment backup restoration process.

---

## 3. Evaluation & Sign-off Procedure

1. Compile Pilot Report using `docs/m12-pilot-report-template.md`.
2. Review exit criteria matrix against empirical metrics.
3. Require formal sign-off from:
   - Lead Platform Architect
   - Chief Information Security Officer (CISO)
   - Pilot Hospital Lead Administrator
