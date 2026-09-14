# M21 Pilot Decision Evidence Standard

## 1. Overview
The M21 Decision Evidence Standard specifies the required quantitative and qualitative criteria across 12 mandatory evaluation categories. A final human decision cannot transition to `CONTINUE_APPROVED` or `EXPANSION_APPROVED` if any category contains unresolved critical blockers.

## 2. 12 Mandatory Evidence Categories

| Category | Indicator / Metric | Satisfactory Threshold | Evidence Source |
|---|---|---|---|
| **1. Safety** | Unresolved Clinical Safety Incidents | 0 | `PilotEvaluationService` |
| **2. Security** | Secret Leakage / IDOR / SSRF Violations | 0 | `AuditService` & `SsrfValidatorService` |
| **3. Privacy** | Dynamic Consent Enforcement Failures | 0 | `ConsentService` |
| **4. Clinical Governance** | Executive, Legal, DPO, Clinical Sign-Offs | 5/5 Approved | `FirstPatientGateService` |
| **5. Technical Reliability** | Integration Success Rate / SLA | ≥ 99.5% uptime, < 500ms latency | `PilotMetricsService` |
| **6. Interoperability** | FHIR R4 Import/Export Request Success | ≥ 80% success rate | `FhirCapabilityService` |
| **7. Accessibility** | WCAG 2.1 AA & Contrast Compliance | 100% compliant UI | `AccessibilityChecker` |
| **8. AI / Voice Safety** | Autonomous Clinical Decision Claims | 0 (Assistant / Read-Only Only) | `AiAuthorizationGuard` |
| **9. Incidents** | Critical P1/P2 Operational Incidents | 0 open critical incidents | `IncidentManagementService` |
| **10. Backup / Recovery** | Staging Restore Test Verification | DBA-verified log on record | `BackupRecoveryService` |
| **11. User Feedback** | Staff & Patient Usability Feedback | Positive sentiment score | `PilotFeedbackService` |
| **12. Data Quality** | Auto-Merge & Identity Mismatch | 0 auto-merges, 0 identity leaks | `IdentityMatcherService` |

## 3. Evidence Validation Rules
1. **Completeness Check**: If evidence generation fails or any category is missing, decision state evaluates to `EVALUATION_PENDING`.
2. **Anti-Fabrication**: Metric placeholders or synthetic data must never be passed off as real hospital production data.
3. **Evidence Linkage**: Every approved decision record stores an immutable `m20ReportReference` hash linking to the M20 evaluation payload.
