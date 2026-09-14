# HEALTH CENTER HUB — M15 ACCESS CONTROL MATRIX

> [!IMPORTANT]
> **DISCLAIMER**: This document details the technical Role-Based Access Control (RBAC) and tenant isolation rules enforced by NestJS guards (`RolesGuard`, `JwtAuthGuard`) and Prisma queries in Health Center Hub.

---

## 1. Overview of System Roles

Health Center Hub defines five primary user roles, plus platform administration capabilities:
- **`PATIENT`**: Individual patient accessing their own personal health record and consents.
- **`DOCTOR`**: Licensed physician providing care within assigned hospital tenant(s).
- **`HOSPITAL_STAFF`**: Administrative or clinical support staff within a hospital tenant.
- **`HOSPITAL_ADMIN`**: Administrator managing hospital tenant settings, staff, and integrations.
- **`CAREGIVER`**: Designated representative authorized by a patient to view specified health records.
- **`ADMIN` / `PLATFORM_ADMIN`**: Operational platform administrator managing platform health and monitoring.

---

## 2. Definitive Access Control Matrix

Legend:
- `ALLOWED`: Authorized access permitted.
- `SCOPED`: Access permitted ONLY within assigned patient ID or hospital tenant ID.
- `DENIED`: Access strictly prohibited by server-side authorization guards.

| Resource / Function | PATIENT | DOCTOR | HOSPITAL_STAFF | HOSPITAL_ADMIN | CAREGIVER | PLATFORM_ADMIN |
|---|---|---|---|---|---|---|
| **Own Account Profile** | SCOPED | SCOPED | SCOPED | SCOPED | SCOPED | ALLOWED |
| **View Own Medical Records** | SCOPED | DENIED | DENIED | DENIED | DENIED | DENIED |
| **View Patient Medical Records** | DENIED | SCOPED | SCOPED | DENIED | SCOPED (If Consented) | DENIED |
| **Create/Edit Medical Records** | DENIED | SCOPED | SCOPED | DENIED | DENIED | DENIED |
| **View Prescriptions** | SCOPED | SCOPED | SCOPED | DENIED | SCOPED (If Consented) | DENIED |
| **Issue Prescriptions** | DENIED | SCOPED | DENIED | DENIED | DENIED | DENIED |
| **View Appointments** | SCOPED | SCOPED | SCOPED | SCOPED | SCOPED | ALLOWED |
| **Create Appointments** | SCOPED | SCOPED | SCOPED | DENIED | SCOPED | DENIED |
| **View Documents** | SCOPED | SCOPED | SCOPED | DENIED | SCOPED (If Consented) | DENIED |
| **Upload Documents** | SCOPED | SCOPED | SCOPED | DENIED | DENIED | DENIED |
| **Grant / Revoke Consents** | SCOPED | DENIED | DENIED | DENIED | DENIED | DENIED |
| **View Audit Logs** | SCOPED (Own History) | DENIED | SCOPED (Hospital) | SCOPED (Hospital) | DENIED | ALLOWED (Global) |
| **Emergency Access Break-Glass**| DENIED | SCOPED (Audited) | DENIED | DENIED | DENIED | DENIED |
| **Manage Caregiver Access** | SCOPED | DENIED | DENIED | DENIED | DENIED | DENIED |
| **Identity Matching & Link** | DENIED | SCOPED | SCOPED | SCOPED | DENIED | ALLOWED |
| **FHIR Import / Export** | DENIED | SCOPED | SCOPED | SCOPED | DENIED | ALLOWED |
| **Hospital Integration Setup** | DENIED | DENIED | DENIED | SCOPED | DENIED | ALLOWED |
| **Emergency Integration Kill-Switch**| DENIED | DENIED | DENIED | SCOPED | DENIED | ALLOWED |
| **View Operational Incidents** | DENIED | DENIED | SCOPED (Hospital) | SCOPED (Hospital) | DENIED | ALLOWED (Global) |
| **Acknowledge / Resolve Incidents**| DENIED | DENIED | SCOPED (Hospital) | SCOPED (Hospital) | DENIED | ALLOWED (Global) |
| **Manage Webhook Destinations** | DENIED | DENIED | DENIED | SCOPED | DENIED | ALLOWED |
| **View System Metrics / Prometheus**| DENIED | DENIED | DENIED | SCOPED (Sanitized) | DENIED | ALLOWED (Global) |
| **AI Assistant Features** | SCOPED | SCOPED | DENIED | DENIED | DENIED | DENIED |
| **Voice Interface Actions** | SCOPED | SCOPED | SCOPED | DENIED | DENIED | DENIED |

---

## 3. Key Access Control Invariants

1. **Patient Data Isolation**:
   - Patients can access **ONLY** their own records (`userId === patient.userId`). Attempting to query another patient's ID returns `403 Forbidden`.

2. **Hospital Tenant Isolation**:
   - Hospital Staff and Hospital Admins can access **ONLY** data belonging to their assigned `hospitalId`.
   - Cross-hospital queries without verified identity links or active external consent return `403 Forbidden` and trigger security audit events.

3. **Caregiver Access Restrictions**:
   - Caregivers can access a patient's records **ONLY** if an active `CaregiverAccess` record exists, the status is `APPROVED`, the current date is before `expiresAt`, and the requested resource falls within the granted `scope`.

4. **Emergency Break-Glass Controls**:
   - Emergency record overrides are restricted exclusively to licensed `DOCTOR` users in active clinical emergency contexts. Every break-glass activation creates an un-deletable `CRITICAL` audit log.

5. **Operational Incident Separation**:
   - Patient users and Caregivers are strictly forbidden from accessing operational incidents, webhooks, or system metrics.
