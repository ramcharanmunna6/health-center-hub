# Milestone 19 — Patient Enrollment Procedure

**Project**: Health Center Hub  
**Milestone**: M19  
**Category**: Operational Procedure  

## 1. Controlled Cohort Inclusion Criteria
Patients may enter the controlled pilot cohort only if:
1. Patient identity is registered within the approved hospital organization.
2. Verified identity link candidate exists (M11.4 anti-auto-merge policy enforced).
3. Patient explicit informed consent is granted and recorded in dynamic consent manager (M11.3).
4. Pilot integration state is `ACTIVE` or `FIRST_PATIENT_READY`.

## 2. Enrollment Steps
1. Navigate to Hospital Interoperability Center -> Cohort Management.
2. Select target patient from synthetic cohort pool.
3. Verify consent scopes (`PROFILE`, `MEDICAL_RECORDS`).
4. Click **Enroll in Pilot Cohort**.
5. System invokes `POST /api/v1/interoperability/cohort/enroll`.
6. Audit event `PILOT_COHORT_ENROLLED` is logged.

## 3. Disallowed Actions
- **No Automatic Patient Merging**: Merging patient records across hospital boundaries without explicit manual clinical review is strictly prohibited.
- **No Blanket Access**: Cohort enrollment does NOT grant unrestricted caregiver, referral, or external hospital access without granular patient consent.
