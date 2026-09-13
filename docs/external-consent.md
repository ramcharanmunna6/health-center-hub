# Health Center Hub — External Data Exchange Consent

## External Consent Architecture

External data exchange consent extends the core patient-centric access architecture. Patients explicitly grant external healthcare organizations authorization to query or submit specific health data scopes.

## Supported Data Scopes

- `PROFILE`: Basic demographics and patient contact info.
- `MEDICAL_RECORDS`: Clinical visit summaries, Encounters, and Observations.
- `LAB_REPORTS`: Laboratory results and DiagnosticReports.
- `PRESCRIPTIONS`: Medication orders and requests.
- `DOCUMENTS`: Medical attachments and DocumentReferences.
- `APPOINTMENTS`: Scheduled clinical appointments.
- `INSURANCE`: Coverage and insurance details.

## Expiration & Immediate Revocation

1. **Expiration**: Consents are time-bound (e.g. 30 days). Expired consents immediately block external access server-side.
2. **Revocation**: Patients can revoke consent at any time from the Patient Interoperability Center. Revocation immediately takes effect server-side.
3. **Audit**: All consent grants, expirations, and revocations produce immutable audit log entries.
