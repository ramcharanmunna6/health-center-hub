# HEALTH CENTER HUB — M15/M16 OPERATIONAL HANDOVER MASTER INDEX

> [!IMPORTANT]
> **MASTER INDEX & OPERATOR GUIDE**: This master index connects all M15 governance, security, and M16 pilot execution readiness documentation for Health Center Hub.

---

## 1. Governance & Handover Document Index

| Order | Document Name | Purpose & Contents | Recommended Audience |
|---|---|---|---|
| **1** | [m15-pilot-release-record.md](file:///d:/hospital/docs/m15-pilot-release-record.md) | Technical release baseline parameters, commit hash, and test verification results. | Platform Lead / Operator |
| **2** | [m15-data-flow-privacy-map.md](file:///d:/hospital/docs/m15-data-flow-privacy-map.md) | Data inventory, 5 classification tiers, and core end-to-end data flows. | Privacy Officer / DPO |
| **3** | [m15-access-control-matrix.md](file:///d:/hospital/docs/m15-access-control-matrix.md) | Role-Based Access Control (RBAC) matrix and patient/hospital isolation rules. | Security Lead / IT |
| **4** | [m15-consent-authorization-governance.md](file:///d:/hospital/docs/m15-consent-authorization-governance.md) | Server-side consent lifecycle, caregiver access, and emergency break-glass. | Privacy / Clinical Lead |
| **5** | [m15-patient-identity-governance.md](file:///d:/hospital/docs/m15-patient-identity-governance.md) | Demographic identity matching signals, confidence tiers, and anti-merge safeguards. | Health Information Manager |
| **6** | [m15-fhir-interoperability-governance.md](file:///d:/hospital/docs/m15-fhir-interoperability-governance.md) | Supported FHIR R4 resources, mapping rules, minimization, and DocumentReference rules. | Interoperability Engineer |
| **7** | [m15-integration-governance.md](file:///d:/hospital/docs/m15-integration-governance.md) | Multi-tier environment safety (DEMO, PILOT, PROD), kill-switch, and SSRF rules. | Integration Lead |
| **8** | [m15-backup-recovery-governance.md](file:///d:/hospital/docs/m15-backup-recovery-governance.md) | Application readiness vs DBA infrastructure backups and target restore procedure. | Lead DBA / Operations |
| **9** | [m15-incident-response-handover.md](file:///d:/hospital/docs/m15-incident-response-handover.md) | Operational incident SOPs (A-L), alert severity tiers, and emergency suspension. | Incident Response Team |
| **10** | [m15-first-patient-governance-gate.md](file:///d:/hospital/docs/m15-first-patient-governance-gate.md) | Pre-launch checklist required BEFORE enrolling the first real patient. | Pilot Steering Committee |
| **11** | [m15-pilot-responsibility-raci.md](file:///d:/hospital/docs/m15-pilot-responsibility-raci.md) | Operational RACI matrix mapping role-based responsibilities across entities. | Hospital Administrator |
| **12** | [m15-pilot-evidence-package.md](file:///d:/hospital/docs/m15-pilot-evidence-package.md) | Inventory of technical and operational audit evidence artifacts to retain. | Auditor / Compliance Lead |
| **13** | [m15-compliance-readiness-matrix.md](file:///d:/hospital/docs/m15-compliance-readiness-matrix.md) | Framework-neutral technical readiness matrix (AC, AU, Encryption, Logging). | Compliance Officer |
| **14** | [m15-final-threat-model.md](file:///d:/hospital/docs/m15-final-threat-model.md) | Threat vector evaluation, mitigations, and residual security risks. | CISO / Security Auditor |
| **15** | [m15-change-management-policy.md](file:///d:/hospital/docs/m15-change-management-policy.md) | Change control procedures, milestone tagging history, and rollback strategy. | Change Control Board |

---

## 2. Milestone M16 Controlled Pilot Execution Readiness Documents

| Order | Document Name | Purpose & Contents | Recommended Audience |
|---|---|---|---|
| **16** | [m16-pilot-execution-plan.md](file:///d:/hospital/docs/m16-pilot-execution-plan.md) | Operational onboarding workflow and pilot execution strategy for hospital pilot. | Pilot Steering Committee |
| **17** | [m16-pilot-gate-assessment.md](file:///d:/hospital/docs/m16-pilot-gate-assessment.md) | 10-category pilot gate matrix classifying software vs human sign-offs. | Quality & Compliance Lead |
| **18** | [m16-synthetic-e2e-rehearsal.md](file:///d:/hospital/docs/m16-synthetic-e2e-rehearsal.md) | Report on end-to-end synthetic pilot workflow simulation and security invariants. | Interoperability Team |
| **19** | [m16-incident-rehearsal.md](file:///d:/hospital/docs/m16-incident-rehearsal.md) | Simulated operational triage report covering 12 threat scenarios (SOP A-L). | Incident Response Lead |
| **20** | [m16-pilot-start-stop-rollback.md](file:///d:/hospital/docs/m16-pilot-start-stop-rollback.md) | Start triggers, emergency kill-switch triggers, and zero-data-loss rollback protocol. | System Operator / DBA |
| **21** | [m16-pilot-metrics.md](file:///d:/hospital/docs/m16-pilot-metrics.md) | Aggregate, PHI-safe operational metrics specification. | Telemetry Lead |
| **22** | [m16-pilot-status.md](file:///d:/hospital/docs/m16-pilot-status.md) | Final readiness dashboard status (`PILOT PREPARATION COMPLETE`). | Platform Executive |

---

## 3. Milestone M17 & M18 Controlled Pilot Activation & Governance Documents

| Order | Document Name | Purpose & Contents | Recommended Audience |
|---|---|---|---|
| **23** | [m17-first-patient-gate.md](file:///d:/hospital/docs/m17-first-patient-gate.md) | Authoritative server-side First-Patient Gate evaluation specification. | Governance Committee |
| **24** | [m18-governance-approval-plan.md](file:///d:/hospital/docs/m18-governance-approval-plan.md) | State machine transitions and approval gate verification plan. | Quality Lead |
| **25** | [m18-approval-evidence-standard.md](file:///d:/hospital/docs/m18-approval-evidence-standard.md) | Standards for valid evidence references and secret redaction rules. | Compliance Officer / DPO |
| **26** | [m18-first-patient-activation-runbook.md](file:///d:/hospital/docs/m18-first-patient-activation-runbook.md) | Step-by-step operational runbook for controlled activation. | Hospital Administrator |
| **27** | [m18-governance-responsibility-matrix.md](file:///d:/hospital/docs/m18-governance-responsibility-matrix.md) | RACI matrix mapping stakeholder accountabilities across the 5 gates. | Steering Committee |
| **28** | [m18-pilot-suspension-resumption.md](file:///d:/hospital/docs/m18-pilot-suspension-resumption.md) | Kill-switch suspension procedures and re-evaluation-based resumption. | Operations / IR Lead |
| **29** | [m18-pilot-status.md](file:///d:/hospital/docs/m18-pilot-status.md) | Executive status report (`AWAITING_APPROVALS` / `PILOT ACTIVATION BLOCKED`). | Executive Sponsor |

---

## 4. Recommended Operator Reading Sequence

1. Start with **[m18-pilot-status.md](file:///d:/hospital/docs/m18-pilot-status.md)** and **[m17-first-patient-gate.md](file:///d:/hospital/docs/m17-first-patient-gate.md)** to verify gate status (`PILOT ACTIVATION BLOCKED`).
2. Review **[m18-approval-evidence-standard.md](file:///d:/hospital/docs/m18-approval-evidence-standard.md)** for evidence criteria across all 5 stakeholder gates.
3. Review **[m18-first-patient-activation-runbook.md](file:///d:/hospital/docs/m18-first-patient-activation-runbook.md)** for controlled activation procedures once sign-offs are obtained.
4. Execute sign-offs and maintain immutable audit log evidence in **[m18-approval-gate-test-report.md](file:///d:/hospital/docs/m18-approval-gate-test-report.md)**.

