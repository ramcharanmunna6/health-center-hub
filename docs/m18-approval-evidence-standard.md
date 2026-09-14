# M18 Stakeholder Approval Evidence Standard

## Overview
Defines the required evidence standards and sanitization rules for clearing each of the 5 pilot governance gates in Health Center Hub.

---

## Evidence Standard Matrix

| Gate Key | Approver Role | Required Evidence Standard | Prohibited Evidence / Placeholders |
|---|---|---|---|
| `EXECUTIVE_SPONSOR` | Hospital Executive | Executed Executive Authorization Letter / Board Resolution reference | Assumed approval, verbal agreement |
| `LEGAL_DSA_DPA` | Legal Council | Executed DSA/DPA Agreement reference (e.g. `docs/legal-dsa-dpa-v1.pdf`) | "Pending legal review", "Document exists" |
| `DPO_PRIVACY` | Data Protection Officer | Signed DPO Privacy Notice Assessment reference | "DPO review pending", placeholder text |
| `CLINICAL_GOVERNANCE` | Clinical Lead | Signed Patient Identity Anti-Merge SOP reference | Software readiness tests, code comments |
| `DBA_BACKUP_RECOVERY` | Lead DBA | Staging Database Restore Test Verification log (`staging-restore-test-pass`) | Schema valid check, connection string check |

---

## Secret & Privacy Redaction Rules
Evidence references must NOT contain:
- Database connection strings or passwords
- API keys (`sk-...`) or JWT Bearer tokens
- Local private filesystem paths (`C:\Users\...` or `/etc/...`)
- Real patient identifiers / PHI
