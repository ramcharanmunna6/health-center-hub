# Health Center Hub (Release 1.0.0)

**Health Center Hub** is a patient-centered healthcare platform designed to securely connect patients, doctors, caregivers, hospitals, medical records, prescriptions, and healthcare operations.

The core principle guiding Health Center Hub is:
> **A patient-controlled healthcare platform that securely connects patients and hospitals through consent-based access, while using AI to simplify healthcare information and hospital operations.**

---

## 🏁 Final Project Status (Milestone 50 Complete)

- **Version**: `1.0.0`
- **Milestone Tag**: `m50-complete`
- **Backend Tests**: 2,197 / 2,197 Passing across 65 Test Suites
- **Backend Build**: PASS (`nest build`)
- **Frontend Build**: PASS (`next build`)
- **TypeScript**: PASS (Strict mode)
- **Database Engine**: PostgreSQL / Supabase Canonical (Zero SQLite dependencies, `SQLite: 0`)
- **Authoritative M25 Baseline**: Gates 5/5 `NOT_VERIFIED`, Readiness `GATES_INCOMPLETE`, Pilot `LEVEL_0 BLOCKED`

---

## 🌟 Core Features & Architecture (M1–M50)

- **Patient-Centered Consent Architecture:** Patient controls data access through explicit consent scopes (`READ_MEDICAL_RECORDS`, `READ_PRESCRIPTIONS`, `FULL_ACCESS`) and instant revocation boundaries.
- **Role-Based Access Control (RBAC):** Native support for 10 user roles (`PATIENT`, `DOCTOR`, `CAREGIVER`, `HOSPITAL_STAFF`, `HOSPITAL_ADMIN`, `CLINICAL_GOVERNANCE_OFFICER`, `LEGAL_COUNSEL`, `DPO`, `DBA`, `SYSTEM_ADMIN`).
- **Multi-Tenant Institutional Isolation:** Scoped `hospitalId` database filtering prevents cross-hospital data leakage or IDOR vulnerabilities.
- **Advisory AI Assistance:** Read-only clinical AI assistance tagged mandatory `[AI-GENERATED — HUMAN REVIEW REQUIRED]`. AI cannot prescribe, diagnose autonomously, or alter governance state.
- **Voice Command Navigation:** Speech interface parsing natural language commands under RBAC with view-only governance restrictions and zero raw audio storage.
- **FHIR R4 Interoperability:** FHIR resource import/export with identity matching, consent checks, and SHA-256 provenance header tracking.
- **Disaster Recovery & Operational Readiness:** 17-step DR runbook, 12-point deployment readiness check, `RateLimiterGuard` (HTTP 429), and global `ProductionExceptionFilter` with secret redaction and correlation IDs (`corr-err-xxx`).

---

## 🏗️ Technology Stack

- **Frontend:** Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS
- **Backend:** NestJS, Node.js, TypeScript, REST API, Swagger/OpenAPI
- **Database:** Prisma ORM with canonical Supabase PostgreSQL architecture (Zero SQLite)
- **Authentication:** Passport JWT, Bcrypt, NestJS RBAC Guards
- **Observability:** Prometheus exporter, MetricsService, ErrorReporterService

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

5. Run test suites:
   ```bash
   npm test
   ```

---

## 📚 Documentation

Detailed documentation is available in the [`docs/`](./docs/) directory:
- [M50 Final Project Report](file:///d:/hospital/docs/m50-final-project-report.md)
- [M50 System Architecture](file:///d:/hospital/docs/m50-system-architecture.md)
- [M50 Security & Privacy Architecture](file:///d:/hospital/docs/m50-security-and-privacy.md)
- [M50 Project Limitations](file:///d:/hospital/docs/m50-project-limitations.md)
- [M50 Future Roadmap](file:///d:/hospital/docs/m50-future-roadmap.md)
- [M50 Final Conclusion](file:///d:/hospital/docs/m50-final-conclusion.md)
- [Development Roadmap](file:///d:/hospital/docs/roadmap.md)

---

## 🛡️ Synthetic Demo Data Notice

This repository uses **synthetic demo data only**. Real patient data is strictly prohibited. Technical release-candidate status (`1.0.0`) does NOT imply real-world hospital deployment or regulatory certification.
