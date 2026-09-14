# M23 Patient Enrollment Runbook & Safety Procedures

## 1. Sequence & Workflow
The patient enrollment workflow follows a strict 9-stage sequence:

```
1. Patient Identification
   └──► 2. Identity Verification
        └──► 3. Identity-Link Verification (Score ≥ 0.95)
             └──► 4. Anti-Merge Verification (Auto-merge strictly disabled)
                  └──► 5. Consent Verification (Dynamic Consent = ACTIVE)
                       └──► 6. Pilot Eligibility Verification
                            └──► 7. Enrollment Confirmation
                                 └──► 8. Authorization Verification (RBAC Guard)
                                      └──► 9. Audit Event Emitted
```

## 2. Distinction Between Enrollment & Data-Sharing Consent
- **Pilot Cohort Enrollment**: Grants permission for patient participation within the hospital's controlled pilot program.
- **External Data-Sharing Consent**: Separate dynamic consent governing external FHIR resource export or inter-organizational data sharing managed by `ConsentService`.

> [!IMPORTANT]
> A patient enrolled in the pilot does **NOT** automatically consent to external data sharing. External FHIR data requests re-verify explicit dynamic consent scopes at runtime.

## 3. Immediate Rejection Triggers
Enrollment will be immediately rejected with an HTTP 400 or HTTP 403 error under the following conditions:
- Ambiguous identity or identity match confidence < 0.95.
- Consent status is `EXPIRED`, `REVOKED`, or `MISSING`.
- Enrolling staff role is unauthorized (e.g., `PATIENT`, `CAREGIVER`, AI assistant, or Voice agent).
- Target hospital pilot is `BLOCKED`, `PAUSED`, `SUSPENDED`, or `CLOSED`.
