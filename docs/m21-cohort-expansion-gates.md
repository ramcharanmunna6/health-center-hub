# M21 Patient Cohort Expansion Gates & Dynamic Consent

## 1. Controlled Cohort Expansion Policy
Expanding pilot patient cohorts (e.g. from initial n=5 cohort to n=50 outpatient cohort) must follow controlled eligibility and dynamic consent protocols.

## 2. Key Safeguards

### A. Explicit Cohort Definition & Inclusion Criteria
- Every cohort expansion requires a formally registered `cohortDefinition` string specifying specialty, trial protocol, and size.
- Patients outside the approved cohort definition cannot be auto-enrolled.

### B. Consent Independence
- Enrollment in a pilot cohort **NEVER** automatically grants consent for clinical data access or FHIR export.
- Dynamic patient consent must be granted independently per resource scope (`Observation`, `Condition`, `MedicationRequest`) via `ConsentService`.

### C. Identity Anti-Merge SOP
- Cross-hospital identity links remain advisory (`CANDIDATE`).
- Software **NEVER** executes automated record merging across cohort boundaries.

### D. Audit Logging
- Every cohort addition or withdrawal emits structured audit events (`PILOT_COHORT_ENROLLED`, `PILOT_COHORT_WITHDRAWN`).
