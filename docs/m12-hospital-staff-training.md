# HEALTH CENTER HUB — M12 HOSPITAL STAFF TRAINING GUIDE

## 1. Objective & Cardinal Security Rules

This training guide prepares hospital staff, doctors, and administrators to participate in the **Health Center Hub Controlled Hospital Pilot (M12)**.

### Cardinal Security Rules (MUST READ)

> [!CAUTION]
> 1. **A phone number alone is NOT sufficient authorization** to access patient records.
> 2. **A matching name alone is NOT sufficient identity verification**. Never force-link patient identities.
> 3. **Pilot enrollment is NOT consent**. Cohort enrollment inclusion DOES NOT authorize external data exchange.
> 4. **Voice commands are NOT authorization**. Voice inputs for sensitive actions require explicit two-step confirmation tokens.
> 5. **AI outputs are NOT authorization**. AI services are strictly read-only and advisory.

---

## 2. Staff Roles & Responsibilities

| Role | Permitted Actions | Prohibited Actions |
|---|---|---|
| **Platform Administrator** | Approve hospital pilot, activate integrations, configure server flags | Modify clinical records, bypass patient consent |
| **Hospital Administrator** | Register integration, request pilot approval, manage hospital staff | Self-approve pilot project, access cross-hospital data |
| **Doctor / Clinical Staff** | Initiate FHIR import/export for enrolled patients with active consent | Override consent revocation, force patient matching |
| **Patient** | Grant external consent, select scopes, revoke consent immediately, confirm identity link | Access other patients' records |
| **Support / Incident Lead** | Suspend integration, trigger kill-switch, review audit logs | Modify clinical payloads, delete audit records |

---

## 3. Step-by-Step Clinical Workflows

### Workflow 1: Patient Pilot Cohort Enrollment
1. Navigate to Pilot Cohort Management.
2. Search for patient by internal ID or registered phone/email.
3. Click **Enroll in Pilot Cohort**.
4. *Note: Enrollment marks pilot participation only. External data transfer remains blocked until identity is verified and consent is granted.*

### Workflow 2: Safe Cross-Hospital Identity Verification
1. Navigate to Identity Verification dashboard.
2. Review candidate identity signals (DOB match + secondary identifier).
3. If confidence is `HIGH` and signals match without conflict (`CONFLICTING_DOB`), click **Verify Link**.
4. Candidate links (`CANDIDATE`) CANNOT authorize FHIR imports or exports.

### Workflow 3: External Data-Sharing Consent Management
1. Patient logs into Patient Portal or provides verified digital consent.
2. Select target external organization, purpose of care, and specific scopes (`PROFILE`, `MEDICAL_RECORDS`, `LAB_REPORTS`, `PRESCRIPTIONS`).
3. Set expiration date.
4. Patient can click **Revoke Access** at any time. Revocation takes effect instantly across all active pipelines.

### Workflow 4: Emergency Integration Kill-Switch
1. In case of suspected security breach or endpoint failure:
2. Administrator clicks **Suspend Integration**.
3. All FHIR import and export pipelines halt immediately (`ForbiddenException`).
