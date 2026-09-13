# Architecture Overview — Health Center Hub (Milestone 10)

Health Center Hub is designed as a **Modular Monolith** using `npm` workspaces. This architecture balances rapid development with clean domain boundaries, role-based authorization, strict consent isolation, and production readiness.

---

## 🏛️ Monorepo Structure

```text
d:/hospital/
├── apps/
│   ├── backend/               # NestJS API (Port 4000)
│   │   ├── src/
│   │   │   ├── auth/          # Authentication, password policy & reset
│   │   │   ├── health/        # Health & readiness endpoints (/health, /health/ready)
│   │   │   ├── patients/      # Patient profiles & health info
│   │   │   ├── hospitals/     # Hospital profiles & onboarding verification
│   │   │   ├── doctors/       # Doctor profiles & scheduling
│   │   │   ├── appointments/  # Appointments & queue check-in
│   │   │   ├── medical-records/# Medical records & lab findings
│   │   │   ├── prescriptions/ # Prescriptions & medication items
│   │   │   ├── documents/     # Health Locker private file storage
│   │   │   ├── consent/       # Patient consent engine
│   │   │   ├── emergency/     # Emergency profile & break-glass access
│   │   │   ├── referrals/     # Inter-hospital patient transfers
│   │   │   ├── caregivers/    # Delegated caregiver access service
│   │   │   ├── timeline/      # Smart Patient Timeline read model
│   │   │   ├── clinical/      # Deterministic medication safety & lab rules engine
│   │   │   ├── ai/            # Authorized AI decision support assistant
│   │   │   ├── voice/         # Universal voice assistant & intent parser
│   │   │   ├── operations/    # Hospital resource & queue management
│   │   │   └── audit/         # PostgreSQL audit trail logging
│   └── frontend/              # Next.js 14 App Router UI (Port 3000)
├── packages/
│   └── database/              # Prisma ORM schema, migrations & seed scripts
├── docs/                      # Technical documentation
└── README.md
```

---

## 🔑 Key Architectural Principles

1. **Patient Center Ownership**: Data belongs to the patient. Access requires dynamic consent or delegated authorization evaluated server-side.
2. **Canonical PostgreSQL Database**: PostgreSQL is the single canonical database engine for development and production, queried type-safely via Prisma ORM.
3. **Health & Observability**: Includes `/api/v1/health` and `/api/v1/health/ready` endpoints alongside `X-Request-Id` correlation middleware.
4. **AI Decision Support Isolation**: AI services operate strictly as an assistant layer over authorized NestJS services. AI provider mode is server-controlled with data minimization.
