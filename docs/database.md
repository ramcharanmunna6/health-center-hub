# Database Architecture & PostgreSQL Standardization - Health Center Hub

Health Center Hub uses **PostgreSQL** as its single canonical database architecture, queried through **Prisma ORM** for type-safe database access, relationship integrity, and transaction boundaries.

---

## 🗄️ PostgreSQL Canonical Configuration

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}
```

### Environment URL Syntax
```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/health_center_hub?schema=public"
```

---

## 🏗️ Core Database Entities & Enums

### 1. Identity & Profiles
- `User`: Primary user authentication model (`role`: `PATIENT` | `DOCTOR` | `HOSPITAL_STAFF` | `HOSPITAL_ADMIN` | `CAREGIVER`).
- `Patient`: Patient profile linked 1-to-1 with `User`.
- `Hospital`: Healthcare facility entity (`status`: `ACTIVE`).
- `Doctor`: Clinician profile linked 1-to-1 with `User` and assigned to a `Hospital`.
- `HospitalStaff`: Administrative staff profile.

### 2. Clinical & Records
- `Appointment`: Clinical consultation slots (`@@unique([doctorId, appointmentDate, slotTime])` prevents double booking).
- `MedicalRecord`: Consultation notes, diagnoses, and lab result summaries.
- `Document`: Private Health Locker documents and metadata.
- `Prescription` & `PrescriptionMedication`: Digital prescriptions and medication guidelines.

### 3. Consent & Access Control
- `AccessRequest`: Doctor-initiated request for patient health record access.
- `Consent`: Active, expired, or revoked patient consent grant (`status`: `ACTIVE` | `EXPIRED` | `REVOKED` | `DENIED`).

### 4. Emergency & Interoperability
- `EmergencyProfile`: Critical medical alerts, allergies, and emergency contacts.
- `Referral`: Inter-hospital transfer referrals with patient consent approval.

### 5. Caregiver & Delegated Access
- `CaregiverAccess`: Patient-delegated caregiver relationship (`status`: `PENDING` | `ACTIVE` | `EXPIRED` | `REVOKED` | `DECLINED`). `grantedScopes` stores comma-separated scopes (`PROFILE`, `APPOINTMENTS`, `PRESCRIPTIONS`, `MEDICATION_REMINDERS`, `MEDICAL_RECORDS`, `DOCUMENTS`, `LAB_REPORTS`, `REFERRALS`, `INSURANCE`, `EMERGENCY_INFORMATION`).

### 6. Audit & AI Persistence
- `AuditLog`: Immutable audit activity log (`actorId` uses `onDelete: SetNull` to preserve audit compliance trails).
- `AiInteraction`: Metadata audit records of AI processing operations.

---

## ⚡ Performance Indexes

High-frequency authorization and query paths are optimized with database indexes:

| Table | Index Columns | Purpose |
| :--- | :--- | :--- |
| `caregiver_access` | `(patientId, caregiverUserId, status)` | Fast caregiver authorization check |
| `consents` | `(patientId, requestingDoctorId, status)` | Real-time doctor consent authorization |
| `referrals` | `(patientId, status)`, `(receivingHospitalId, status)` | Referral queue filtering |
| `appointments` | `(patientId, status)`, `(doctorId, appointmentDate)` | Patient & doctor appointment queries |
| `medical_records` | `(patientId)` | Patient timeline retrieval |
| `prescriptions` | `(patientId)` | Patient prescription lookup |
| `documents` | `(patientId, category)` | Health Locker category filtering |
| `audit_logs` | `(actorId, timestamp)`, `(resource)` | Audit trail inspection |
| `ai_interactions` | `(userId, patientId)` | AI interaction audit lookup |

---

## 🛠️ Local PostgreSQL Setup Guide

1. **Install PostgreSQL** (Local instance or Docker container):
   ```bash
   docker run --name postgres-healthhub -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=health_center_hub -p 5432:5432 -d postgres:16
   ```
2. **Configure Environment File**:
   Copy `.env.example` to `.env` and set `DATABASE_URL`:
   ```env
   DATABASE_URL="postgresql://postgres:postgres@localhost:5432/health_center_hub?schema=public"
   ```
3. **Generate Prisma Client & Push Schema**:
   ```bash
   npm run db:generate
   npm run db:push
   ```
4. **Seed Synthetic Demo Data**:
   ```bash
   npm run db:seed
   ```
5. **Start Application**:
   ```bash
   npm run dev
   ```
