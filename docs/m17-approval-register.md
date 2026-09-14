# M17 Stakeholder Approval Register

## Overview
The Approval Register tracks formal human, legal, clinical, and database sign-offs for each participating hospital in the Health Center Hub controlled pilot.

---

## Baseline Approval Register State (Default)

| Hospital ID | Gate Key | Stakeholder Role | Status | Approver Name | Reference Document |
|---|---|---|---|---|---|
| `default-hospital-1` | `EXECUTIVE_SPONSOR` | Hospital Executive | `NOT_VERIFIED` | Pending | Sponsor Sign-Off Form |
| `default-hospital-1` | `LEGAL_DSA_DPA` | Legal Council | `NOT_VERIFIED` | Pending | DSA/DPA Agreement |
| `default-hospital-1` | `DPO_PRIVACY` | Data Protection Officer | `NOT_VERIFIED` | Pending | Privacy Assessment Report |
| `default-hospital-1` | `CLINICAL_GOVERNANCE` | Clinical Lead | `NOT_VERIFIED` | Pending | Patient Identity SOP |
| `default-hospital-1` | `DBA_BACKUP_RECOVERY` | Lead DBA | `NOT_VERIFIED` | Pending | Backup Restore Log |

---

## Auditability & Immutability
All status changes to the Approval Register (e.g. from `NOT_VERIFIED` to `APPROVED` or `REJECTED`) emit immutable audit logs:
- Action: `APPROVAL_GATE_RECORDED`
- Resource: `ApprovalRegister/{hospitalId}/{gateKey}`
- Details: Includes approver identity, role, timestamp, and reference document URI.
