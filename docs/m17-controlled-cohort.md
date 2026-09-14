# M17 Controlled Pilot Cohort Governance

## Purpose
Establishes strict boundaries and privacy controls for patient and staff participation in the controlled pilot.

---

## Cohort Isolation Rules
1. **Explicit Patient Enrollment Only**: Patients must be explicitly enrolled via `PilotCohortService` (`PilotCohortEnrollment`).
2. **Consent Independence**: Enrolling a patient in the pilot cohort DOES NOT automatically grant clinical data access or consent to external hospitals or doctors.
3. **No Automatic Patient Merges**: Patient identity records across hospital systems remain candidate links until reviewed under Clinical SOP. Auto-merging is strictly disabled.
4. **Tenant Isolation**: Cross-hospital access between Hospital A and Hospital B is prohibited server-side.
5. **Role-Based Scoping**: Staff members have access strictly limited to their verified hospital department.

---

## Safeguards Matrix
- **Data Scope**: Synthetic demographic and clinical records only during rehearsal and initial gate phase.
- **AI & Voice Scoping**: All AI consultation and Voice interaction endpoints enforce strict JWT authentication, role verification, and active patient consent checks.
