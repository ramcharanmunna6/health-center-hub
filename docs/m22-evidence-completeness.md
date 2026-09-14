# M22 Evidence Completeness Evaluation Framework

## 1. Governance Overview
Milestone 22 (M22) establishes a formal evidence completeness evaluation mechanism across 12 distinct operational categories:
1. **Safety**
2. **Security**
3. **Privacy**
4. **Clinical Governance**
5. **Technical Reliability**
6. **Interoperability**
7. **Accessibility**
8. **AI/Voice Safety**
9. **Incidents**
10. **Backup/Recovery**
11. **User Feedback**
12. **Data Quality**

For each category, the software evaluates evidence completeness and outputs one of four status flags:
- **PRESENT**: Complete evidence verified.
- **INCOMPLETE**: Partial evidence recorded; gaps identified.
- **MISSING**: No evidence available.
- **NOT_VERIFIED**: Evidence unverified or pending human/legal confirmation.

## 2. Distinction Between Software Metrics and Human/Legal Evidence
The software strictly distinguishes between two source types:
- **SOFTWARE_METRIC**: Data collected automatically via application telemetry, error tracking, synthetic load tests, or automated security scans.
- **HUMAN_LEGAL_OPERATIONAL**: External approvals, signed Data Transfer Agreements (DSA/DPA), DPO risk assessments, clinical committee sign-offs, and DBA restore verification logs.

> [!IMPORTANT]
> Software metric completeness alone can NEVER satisfy human/legal/operational categories. Automated systems CANNOT self-certify legal compliance or DBA restore validity.

## 3. Evidence Categories & Evaluation Standards

| Category | Source Type | Completion Requirement | Current Baseline Status |
| :--- | :--- | :--- | :--- |
| **Safety** | HUMAN_LEGAL_OPERATIONAL | Clinical safety review & risk assessment signed by Clinical Lead | NOT_VERIFIED |
| **Security** | SOFTWARE_METRIC | 0 critical vulnerabilities, security test suite pass (52/52 PASS) | PRESENT |
| **Privacy** | HUMAN_LEGAL_OPERATIONAL | DPO privacy impact assessment & consent framework sign-off | NOT_VERIFIED |
| **Clinical Governance** | HUMAN_LEGAL_OPERATIONAL | Hospital Clinical Governance Committee formal approval | NOT_VERIFIED |
| **Technical Reliability** | SOFTWARE_METRIC | 99.9% uptime in synthetic rehearsal, zero uncaught crashes | PRESENT |
| **Interoperability** | SOFTWARE_METRIC | FHIR sandbox capability statement & SSRF protection verified | PRESENT |
| **Accessibility** | SOFTWARE_METRIC | WCAG 2.1 AA automated audit compliance | PRESENT |
| **AI/Voice Safety** | SOFTWARE_METRIC / HUMAN | Guardrail boundary tests PASS; no decision-making privileges | PRESENT |
| **Incidents** | SOFTWARE_METRIC | Zero open critical incident tickets | PRESENT |
| **Backup/Recovery** | HUMAN_LEGAL_OPERATIONAL | Signed DBA restore execution log (Actual DBA restore evidence) | NOT_VERIFIED |
| **User Feedback** | HUMAN_LEGAL_OPERATIONAL | Controlled pilot cohort feedback surveys | MISSING |
| **Data Quality** | SOFTWARE_METRIC | Zero patient identity mismatches in synthetic evaluation | PRESENT |

## 4. Automatic Blocking Rule
If any category of type `HUMAN_LEGAL_OPERATIONAL` remains `NOT_VERIFIED` or `MISSING`:
- Overall pilot continuation readiness remains **PILOT_BLOCKED**.
- Software recommendation evaluates to **EVALUATION_PENDING** or **PAUSE_RECOMMENDED**.
- The system will NOT allow activation or level expansion.
