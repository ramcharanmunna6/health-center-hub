# M21 Controlled Expansion Plan

## 1. Overview
Controlled expansion defines the safe, staged progression of Health Center Hub pilot operations across cohort sizes and organizational boundaries. Expansion is strictly opt-in and requires explicit human authorization.

## 2. 5 Expansion Stages (LEVEL_0 through LEVEL_4)

| Level | Name | Scope & Boundaries | Prerequisites |
|---|---|---|---|
| **LEVEL_0** | Synthetic Rehearsal | Internal synthetic test environment only. Zero real patient connectivity. | Sandbox readiness verification. |
| **LEVEL_1** | Initial Approved Cohort | Initial approved pilot cohort (n=5-20 patients) within single hospital. | All 5 governance gate sign-offs + First-Patient Gate READY. |
| **LEVEL_2** | Expanded Cohort (Same Hospital) | Expanded patient cohort (n=50-200) within the same authorized hospital. | Human `EXPANSION_APPROVED` + Updated risk assessment + Cohort approval. |
| **LEVEL_3** | Additional Approved Hospital | Multi-hospital pilot extending to independent entity (e.g., Hospital B). | Independent 5-gate sign-off for Hospital B + Hospital A sign-off. |
| **LEVEL_4** | Broader Controlled Deployment | Regional or multi-specialty controlled deployment. | Steering Committee sign-off + Full operational audit. |

## 3. Strict Sequential Progression Rules
1. **No Level Skipping**: Attempting to promote directly from `LEVEL_0` to `LEVEL_2` or `LEVEL_3` triggers an immediate `PILOT_EXPANSION_BLOCKED` audit event and `403 BadRequestException`.
2. **Mandatory Human Decision**: Level promotion requires an active `EXPANSION_APPROVED` or `CONTINUE_APPROVED` human decision record.
3. **8-Point Safety Gate Checklist**: Level promotion verifies:
   - M20 Evaluation Evidence
   - Human Decision State
   - Risk Assessment Update
   - Governance Sign-Offs
   - Cohort Eligibility Definition
   - Integration Security Review
   - First-Patient Gate Verification
   - Explicit Operator Activation

## 4. Reversibility & Rollback
Any expansion stage can be immediately rolled back to `LEVEL_0` or paused without data loss using `submitHumanDecision('ROLLBACK_APPROVED')`.
