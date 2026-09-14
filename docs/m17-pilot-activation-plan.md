# M17 Controlled Pilot Activation Plan

## Overview
This document outlines the execution-readiness plan and governance workflow for transitioning Health Center Hub from Controlled Pilot Preparation (`m16-pilot-preparation-complete`) into Controlled Pilot Activation (`M17`).

Activation can only occur if and only if **all required external human, legal, clinical, and database approvals** are explicitly verified in the server-side First-Patient Gate.

---

## Controlled Activation Rules
1. **No Automatic Activation**: System starts in a default `PILOT ACTIVATION BLOCKED` state.
2. **Multi-Stakeholder Sign-Off Requirement**:
   - Executive / Hospital Sponsor Authorization
   - Legal Council Data Sharing & Processing Agreement (DSA/DPA)
   - Data Protection Officer (DPO) Privacy & Consent Review
   - Clinical Governance & Identity Linking SOP Sign-Off
   - DBA PostgreSQL Backup & Staging Restore Verification
3. **Zero Real PHI**: All test and rehearsal flows use synthetic data.
4. **Disabled External Connectivity**: Real hospital/FHIR network endpoints remain strictly disabled by default. SSRF protection and kill-switches remain active.
5. **Enforced Tenant & Cohort Isolation**: Patient enrollment is restricted to approved pilot cohort members and authorized staff.

---

## Activation Workflow Summary
```
[ M16 Preparation Baseline ]
           │
           ▼
[ First-Patient Gate Server Evaluation ] ──► (Any Gate Pending/Unverified?) ──► [ BLOCKED: Live Pilot Remains Suspended ]
           │
           ▼ (100% Gates Approved)
[ Hospital Admin Activation Request ]
           │
           ▼
[ Re-Evaluation of All Gates Immediately Prior to Activation ]
           │
           ▼
[ Immutable Audit Trail Logged ] ──► [ Controlled Pilot ACTIVATED ]
```
