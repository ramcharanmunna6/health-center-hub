# M17 Authoritative First-Patient Gate Specification

## Purpose
The **First-Patient Gate** is a server-side, authoritative evaluation engine (`FirstPatientGateService`) that guarantees no live patient can be enrolled or active clinical data exchanged until all legal, clinical, operational, and security prerequisites are satisfied.

---

## Evaluated Gate Categories

| Gate Key / ID | Category | Gate Description | Baseline Status | Verification Criteria |
|---|---|---|---|---|
| `EXECUTIVE_SPONSOR` | Executive Authorization | Hospital Executive / Sponsor Authorization | `NOT_VERIFIED` | Signed executive authorization recorded in register |
| `LEGAL_DSA_DPA` | Legal Approval | Legal Council DSA/DPA Execution | `NOT_VERIFIED` | Executed DSA/DPA document reference recorded |
| `DPO_PRIVACY` | Privacy Governance | Data Protection Officer Privacy Review | `NOT_VERIFIED` | DPO consent workflow sign-off recorded |
| `CLINICAL_GOVERNANCE` | Clinical Governance | Clinical Lead & Identity Linking SOP | `NOT_VERIFIED` | Anti-merge SOP sign-off recorded |
| `DBA_BACKUP_RECOVERY` | Recovery Verification | DBA Backup & Staging Restore Test Evidence | `NOT_VERIFIED` | Non-production staging restore test log verified |
| `TECH_ENV_SAFETY` | Technical Safety | Environment Safety & Kill-Switch Tier | `VERIFIED` | Tier verified, production kill-switch intact |
| `TECH_HOSPITAL_VERIFICATION` | Entity Verification | Hospital Entity Verification Record | `VERIFIED` | Hospital verification status `APPROVED` |
| `TECH_INTEGRATION_APPROVAL` | Integration Governance | Interoperability Integration Approval | `VERIFIED` | `isPilotApproved=true` on integration |
| `TECH_MONITORING_READINESS` | Monitoring | Metrics & Telemetry Readiness | `VERIFIED` | MetricsService active, 0% error rate |
| `TECH_IDENTITY_SAFEGUARD` | Clinical Safety | Identity Anti-Merge Protection | `VERIFIED` | Automatic cross-hospital identity merge disabled |
| `TECH_CONSENT_SAFEGUARD` | Privacy Safety | Dynamic Patient Consent Enforcement | `VERIFIED` | Server-side dynamic consent check active |

---

## Authoritative Gate Rule
If ANY gate has a status of `NOT_VERIFIED`, `PENDING`, `REJECTED`, or `EXPIRED`, the gate evaluation engine MUST return:
- Result: `NOT_READY`
- Overall Status: `PILOT ACTIVATION BLOCKED`

Activation attempts while blocked are immediately denied with HTTP 403 Forbidden.
