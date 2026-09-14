# M24 Data Quality Auditing Framework

## 1. Governance Rule: No Automatic Silent Merges
Health Center Hub strictly enforces a **Zero Silent Auto-Merge** rule across identity and demographic records.
- Ambiguous identity matches or candidate duplicates are flagged in audit reports for **human review only**.
- The system will **NEVER** silently merge, alter, or purge patient records automatically.

## 2. 9-Point Data Quality Audit Scope

| Check Item | Description | Handling Protocol |
| :--- | :--- | :--- |
| **1. Missing Required Fields** | Null patient identifiers or missing DOB | Reject record submission |
| **2. Malformed Identifiers** | Invalid MRN format or corrupt UUID | Flag for administrative correction |
| **3. Duplicate Candidates** | Multiple matching demographic records | Flag for CMO clinical review |
| **4. Ambiguous Identities** | Identity match score < 0.95 | Block pre-enrollment safety check |
| **5. Invalid References** | Broken foreign key or orphaned resource | Server-side validation error |
| **6. Invalid FHIR Resources** | Schema validation failure against R4 spec | Reject import/export payload |
| **7. Incomplete Consent Scope** | Missing expiry date or scope definition | Invalidate dynamic consent |
| **8. Inconsistent Ownership** | Hospital ID mismatch between record and organization | Block cross-tenant access |
| **9. Orphaned Records** | Unlinked clinical records | Quarantine for admin audit |
