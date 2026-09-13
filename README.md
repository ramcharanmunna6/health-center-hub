# Health Center Hub

**Health Center Hub** is a patient-centered healthcare platform designed to securely connect patients, doctors, hospitals, hospital staff, medical records, prescriptions, and healthcare workflows.

The core principle guiding Health Center Hub is:
> **A patient-controlled healthcare platform that securely connects patients and hospitals through consent-based access, while using AI to simplify healthcare information and hospital operations.**

---

## 🌟 Core Features (Milestone 1)

- **Patient-Centered Architecture:** The patient controls access to their health information. Access follows the pattern: **Identify → Verify → Request → Authorize → Access → Audit**.
- **Role-Based Access Control (RBAC):** Native support for four distinct user roles (`PATIENT`, `DOCTOR`, `HOSPITAL_STAFF`, `HOSPITAL_ADMIN`).
- **Secure Authentication:** Password hashing using `bcrypt`, JWT token issuance, session control, and role enforcement at backend guards.
- **Profiles & Relationships:** Patient health profile management, Hospital management, and Doctor-Hospital associations.
- **Audit Logging:** System actions, registration, authentication attempts, and profile modifications are recorded in the audit system.

---

## 🏗️ Technology Stack

- **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS
- **Backend:** NestJS, TypeScript, REST API, Swagger/OpenAPI
- **Database:** Prisma ORM with canonical PostgreSQL architecture
- **Authentication:** Passport JWT, Bcrypt, NestJS RBAC Guards

---

## 🚀 Quick Start (Local Setup)

### Prerequisites

- Node.js (v18+)
- npm (v9+)

### Installation & Run

1. Clone or navigate to the repository directory:
   ```bash
   cd d:/hospital
   ```

2. Install workspace dependencies:
   ```bash
   npm install
   ```

3. Setup the database and generate Prisma Client:
   ```bash
   npm run db:push
   npm run db:seed
   ```

4. Run development servers (Backend & Frontend):
   ```bash
   npm run dev
   ```
   - Frontend UI: [http://localhost:3000](http://localhost:3000)
   - Backend REST API: [http://localhost:4000/api/v1](http://localhost:4000/api/v1)
   - Swagger OpenAPI Docs: [http://localhost:4000/api/docs](http://localhost:4000/api/docs)

---

## 📚 Documentation

Detailed documentation is available in the [`docs/`](./docs/) directory:
- [Architecture Overview](file:///d:/hospital/docs/architecture.md)
- [Database & Schema](file:///d:/hospital/docs/database.md)
- [Security & Access Control](file:///d:/hospital/docs/security.md)
- [Consent Model](file:///d:/hospital/docs/consent-model.md)
- [API Documentation](file:///d:/hospital/docs/api.md)
- [Development Roadmap](file:///d:/hospital/docs/roadmap.md)

---

## 🛡️ Synthetic Demo Data Notice

This repository uses **synthetic demo data only**. Never use real patient or clinical information during development.
