# Milestone 19 — Controlled Pilot Execution & First-Patient Plan

**Project**: Health Center Hub  
**Milestone**: M19  
**Status**: PILOT ACTIVATION BLOCKED (Standard baseline prior to external evidence completion)  
**Authoritative Gate**: `FirstPatientGateService`  

## 1. Overview
Milestone 19 defines the operational execution plan for transitioning Health Center Hub from `AWAITING_APPROVALS` to `FIRST_PATIENT_READY` and ultimately to `CONTROLLED_PILOT_ACTIVE`.

Execution is strictly governed by the 16-point gate evaluation model (5 human/governance approvals + 11 technical/operational readiness gates).

## 2. Mandatory Gate Verification (16-Point Checklist)

### Governance Approvals (5)
1. `EXECUTIVE_SPONSOR`: Formal sign-off by Hospital Executive Sponsor.
2. `LEGAL_DSA_DPA`: Executed Data Sharing & Data Processing Agreements.
3. `DPO_PRIVACY`: Data Protection Officer privacy impact & consent approval.
4. `CLINICAL_GOVERNANCE`: Clinical lead anti-auto-merge identity SOP approval.
5. `DBA_BACKUP_RECOVERY`: Staging backup & restore test execution evidence.

### Technical & Safety Gates (11)
6. `TECH_ENV_SAFETY`: Environment safety tier validation & kill-switch status.
7. `TECH_HOSPITAL_VERIFICATION`: Hospital organization registry approval.
8. `TECH_INTEGRATION_APPROVAL`: Interoperability integration approval.
9. `TECH_MONITORING_READINESS`: Observability & telemetry pipeline active.
10. `TECH_ALERTING_READINESS`: M14 automated alerting & webhook readiness.
11. `TECH_INCIDENT_READINESS`: Incident response & kill-switch readiness.
12. `TECH_IDENTITY_SAFEGUARD`: M11.4 anti-auto-merge patient identity safeguards.
13. `TECH_CONSENT_SAFEGUARD`: M11.3 dynamic patient consent enforcement.
14. `TECH_EMERGENCY_SAFEGUARD`: M10 break-glass emergency access auditing.
15. `TECH_CONTROLLED_COHORT`: Organization-scoped cohort isolation.
16. `TECH_STAFF_READINESS`: Staff training verification & authorized on-call roster.

## 3. Operational Safety Rules
- **No Fabrication**: Approval evidence references must be authentic and pass automated secret/path sanitization.
- **Tenant Isolation**: Hospital A staff/admins can never modify or access Hospital B pilot data.
- **FHIR Connectivity**: Outbound FHIR network connections remain `DISABLED_BY_DEFAULT`.
- **Assistant-Only AI/Voice**: AI and voice components function strictly as assistants with zero autonomous diagnostic or prescribing capabilities.
