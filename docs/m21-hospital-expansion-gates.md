# M21 Hospital Expansion Gates & Multi-Hospital Governance

## 1. Governance Rule: Hospital Isolation
Approval for Hospital A (`default-hospital-1`) **NEVER** unlocks Hospital B (`hospital-2`). Each hospital operating under Health Center Hub represents an isolated tenant with independent legal, privacy, and clinical boundaries.

## 2. 9 Mandatory Gate Checks for Additional Hospital Onboarding (LEVEL_3)

Before `LEVEL_3` expansion to a target hospital (`hospital-2`) is permitted, the following 9 independent verifications must be satisfied:

1. **Hospital Verification**: Target entity legal existence and physical/cloud infrastructure verified.
2. **Executive Approval**: Authorized C-level executive signature on file for target entity.
3. **Legal DSA/DPA Review**: Data Sharing Agreement and Data Processing Addendum executed for target entity.
4. **DPO / Privacy Review**: Data Protection Officer privacy impact assessment approved for target entity.
5. **Clinical Governance Sign-Off**: Target entity Chief Medical Officer approval of clinical SOPs.
6. **Integration Security Review**: Target adapter endpoint security and TLS certificate verification.
7. **Identity Anti-Merge Verification**: Target entity Master Patient Index (MPI) anti-auto-merge validation.
8. **Backup / Recovery Readiness**: Target entity DBA backup & restore test evidence log verified.
9. **First-Patient Gate Approval**: Target entity `FirstPatientGateService.evaluateFirstPatientGate(targetHospitalId)` returns `READY`.

## 3. Enforcement Mechanism
`PilotDecisionService.promoteExpansionLevel()` enforces independent verification by calling:
`this.gateService.getInitialApprovalRegister(targetHospitalId)`

If target hospital approvals are incomplete, expansion is rejected with `PILOT_EXPANSION_BLOCKED`.
