# API Documentation - Health Center Hub

Health Center Hub REST API uses NestJS and provides interactive OpenAPI Swagger documentation at `/api/docs`.

---

## 🌐 Key Endpoints (Milestone 1)

### Authentication
- `POST /api/v1/auth/register` — Register a new user (`PATIENT`, `DOCTOR`, `HOSPITAL_STAFF`, `HOSPITAL_ADMIN`)
- `POST /api/v1/auth/login` — Authenticate and receive JWT Bearer token
- `GET /api/v1/auth/me` — Retrieve current authenticated user profile & role
- `POST /api/v1/auth/logout` — Revoke token session client-side

### Patients
- `GET /api/v1/patients/me` — Get current patient profile (Patient only)
- `POST /api/v1/patients` — Create patient profile

### Hospitals
- `GET /api/v1/hospitals` — List registered hospitals
- `POST /api/v1/hospitals` — Create hospital profile (Admin only)
- `GET /api/v1/hospitals/:id` — Get hospital details & affiliated doctors

### Doctors
- `GET /api/v1/doctors` — List doctors
- `POST /api/v1/doctors` — Register doctor profile & hospital affiliation

### Audit Logs
- `GET /api/v1/audit-logs` — Retrieve audit activity (Admin & authorized roles)

### Caregivers (Milestone 6)
- `POST /api/v1/caregivers/invite` — Patient invites caregiver with relationship, scopes, and duration
- `GET /api/v1/caregivers` — Patient lists authorized caregivers
- `POST /api/v1/caregivers/:id/revoke` — Patient revokes caregiver access immediately
- `PATCH /api/v1/caregivers/:id/scopes` — Patient updates caregiver granted scopes or duration
- `GET /api/v1/caregivers/:id/history` — Patient views caregiver access audit logs
- `GET /api/v1/caregivers/invitations/pending` — Caregiver lists pending invitations
- `POST /api/v1/caregivers/invitations/:id/accept` — Caregiver accepts pending invitation
- `POST /api/v1/caregivers/invitations/:id/decline` — Caregiver declines pending invitation
- `GET /api/v1/caregiver/patients` — Caregiver lists patients who granted active access ("People I Help")
- `GET /api/v1/caregiver/patients/:patientId/appointments` — Caregiver views appointments (Bounded by `APPOINTMENTS` scope)
- `GET /api/v1/caregiver/patients/:patientId/prescriptions` — Caregiver views prescriptions (Bounded by `PRESCRIPTIONS` scope)
- `GET /api/v1/caregiver/patients/:patientId/records` — Caregiver views records (Bounded by `MEDICAL_RECORDS` scope)
- `GET /api/v1/caregiver/patients/:patientId/documents` — Caregiver views documents (Bounded by `DOCUMENTS` scope)
- `GET /api/v1/caregiver/patients/:patientId/referrals` — Caregiver views referrals (Bounded by `REFERRALS` scope)
- `GET /api/v1/caregiver/patients/:patientId/insurance` — Caregiver views insurance (Bounded by `INSURANCE` scope)
- `GET /api/v1/caregiver/patients/:patientId/emergency` — Caregiver views emergency info (Bounded by `EMERGENCY_INFORMATION` scope)

