# Milestone 53 — Advanced Hospital Operations & Resource Intelligence

## Objective

Milestone 53 (M53) transforms Health Center Hub's existing hospital operational infrastructure (originally introduced in M8) into a unified, explainable, privacy-safe hospital operations intelligence layer.

The system empowers authorized operational users (Hospital Staff, Hospital Administrators, System Administrators, Doctors) with real-time insight into:
- Hospital operational status snapshot
- Department workload breakdown
- Doctor/staff workload indicators (neutral, non-punitive)
- Appointment capacity & slot utilization
- Queue pressure & waiting-time trends
- Bed and equipment resource utilization
- Deterministic operational bottleneck detection
- Capacity constraints & bounded historical trends
- Operational risk/pressure summaries
- Advisory AI operational summaries with human-in-the-loop disclaimers

---

## Critical Safety & Advisory Principles

1. **Strictly Advisory System**: The system does NOT autonomously assign clinical treatments, diagnose patients, prescribe medications, alter queues, approve/reject clinical decisions, mutate hospital resources, activate pilots, or approve governance gates.
2. **Human Operational Authority**: Authorized hospital staff and administrators retain sole responsibility for operational decisions.
3. **Tenant & Hospital Isolation**: Operational queries are strictly scoped to the authenticated user's hospital (`hospitalId`). Cross-hospital data access is denied.
4. **Access Control (RBAC)**: Restricted to `HOSPITAL_STAFF`, `HOSPITAL_ADMIN`, `SYSTEM_ADMIN`, and `DOCTOR`. `PATIENT` and `CAREGIVER` roles are strictly prohibited from accessing hospital-wide operational intelligence (`403 Forbidden`).
5. **Data Minimization & Privacy**: Operational endpoints return aggregated counts and indicators. Raw PHI (patient names, phone numbers, addresses, medical records) and storage keys/paths are stripped.
6. **M25 Governance Baseline Preservation**: M25 governance gates remain `GATES_INCOMPLETE` and pilot status remains `LEVEL_0 BLOCKED`.

---

## Features Implemented

### Feature 1 — Hospital Operations Command Center
- **Endpoint**: `GET /api/v1/hospital-operations/overview`
- Provides a bounded real-time snapshot of active departments, today's appointments, checked-in/waiting patients, active queue pressure, scheduled doctors, bed utilization, open remediation tasks, and operational alert counts.

### Feature 2 — Department Operations Intelligence
- **Endpoint**: `GET /api/v1/hospital-operations/departments`
- Calculates per-department appointment count, checked-in count, queue size, average/longest wait times, scheduled doctors, workload indicators, and capacity utilization.

### Feature 3 — Queue & Waiting-Time Intelligence
- **Endpoint**: `GET /api/v1/hospital-operations/queues`
- Aggregates active token status, completed tokens, waiting patient counts, throughput rates, longest wait times, and queue pressure states.

### Feature 4 — Appointment Capacity Intelligence
- **Endpoint**: `GET /api/v1/hospital-operations/appointments` or `GET /api/v1/hospital-operations/capacity?window=7D`
- Computes slot utilization, scheduled/completed/cancelled appointments across bounded time windows (`24H`, `7D`, `30D`, `90D`).

### Feature 5 — Doctor & Staff Workload Intelligence
- **Endpoint**: `GET /api/v1/hospital-operations/doctors`
- Provides neutral workload indicators (`WORKLOAD_LOW`, `WORKLOAD_MODERATE`, `WORKLOAD_HIGH`, `INSUFFICIENT_DATA`). Strictly non-punitive; no performance ranking or competence rating.

### Feature 6 — Bed & Resource Intelligence
- **Endpoint**: `GET /api/v1/hospital-operations/resources`
- Tracks total beds, available/occupied counts, and occupancy percentages without exposing sensitive patient details.

### Feature 7 — Operational Bottleneck Detection
- **Endpoint**: `GET /api/v1/hospital-operations/bottlenecks`
- Executes deterministic rule-based bottleneck evaluation (Queue pressure > 10, Bed occupancy > 85%, etc.) returning category, severity (`NORMAL`, `ATTENTION`, `HIGH`, `CRITICAL`), source metric, threshold rule, and explanation.

### Feature 8 — Resource Capacity Intelligence
- **Endpoint**: `GET /api/v1/hospital-operations/capacity`
- Aggregates department, appointment, and bed resource capacity into a single unified operational view.

### Feature 9 — Operational Alerts
- **Endpoint**: `GET /api/v1/hospital-operations/alerts`
- Aggregates alerts from queue pressure, capacity constraints, CDS safety logs, and task backlogs. Does not auto-execute mutations.

### Feature 10 — Operational Trends
- **Endpoint**: `GET /api/v1/hospital-operations/trends?window=7D`
- Classifies operational trends (`IMPROVING`, `STABLE`, `WORSENING`, `INSUFFICIENT_DATA`) across bounded time windows (`24H`, `7D`, `30D`, `90D`).

### Feature 11 — Operational Risk / Pressure Summary
- **Endpoint**: `GET /api/v1/hospital-operations/pressure`
- Synthesizes queue, capacity, workload, and task backlog metrics into an operational pressure state (`NORMAL`, `ATTENTION_REQUIRED`, `HIGH_PRESSURE`, `CRITICAL_PRESSURE`, `INSUFFICIENT_DATA`).

### Feature 12 — Advisory AI Operational Summary
- **Endpoint**: `POST /api/v1/hospital-operations/ai-summary`
- Generates a text summary with mandatory banner `[AI-GENERATED — HUMAN REVIEW REQUIRED]`. Fails safely to deterministic metrics on any AI backend error.

### Feature 13 — Hospital Operations Search
- **Endpoint**: `GET /api/v1/hospital-operations/search?query=...`
- Scoped search across operational entities (departments, resources, staff). Patient record enumeration is strictly prevented.

### Feature 14 — Read-Only Voice Operations
- Extends `VoiceCommandParser` and `VoiceAuthorizationService` with 9 read-only operational intents (`SHOW_HOSPITAL_OPERATIONS`, `SHOW_DEPARTMENT_STATUS`, `SHOW_QUEUE_STATUS`, `SHOW_WAITING_TIMES`, `SHOW_APPOINTMENT_CAPACITY`, `SHOW_RESOURCE_STATUS`, `SHOW_OPERATIONAL_ALERTS`, `SHOW_OPERATIONAL_TRENDS`, `SHOW_OPERATIONAL_PRESSURE`). Enforces read-only execution; mutations via voice are rejected.

### Feature 15 — Hospital Operations Intelligence Dashboard
- **Frontend Component**: `HospitalOperationsIntelligenceDashboard.tsx` mounted on `/dashboard/hospital`.
- Interactive multi-tab operational command center supporting real-time refresh, search, capacity window filters, bottleneck inspection, and AI advisory summaries.

---

## API Summary Table

| Endpoint | Method | Allowed Roles | Description |
|---|---|---|---|
| `/api/v1/hospital-operations/overview` | GET | Staff, Admin, Doctor | Snapshot overview of hospital operations |
| `/api/v1/hospital-operations/departments` | GET | Staff, Admin, Doctor | Department workload and capacity metrics |
| `/api/v1/hospital-operations/queues` | GET | Staff, Admin, Doctor | Queue size, wait times, throughput |
| `/api/v1/hospital-operations/appointments` | GET | Staff, Admin, Doctor | Slot utilization across 24H/7D/30D/90D |
| `/api/v1/hospital-operations/doctors` | GET | Staff, Admin, Doctor | Neutral staff workload indicators |
| `/api/v1/hospital-operations/resources` | GET | Staff, Admin, Doctor | Bed and equipment utilization |
| `/api/v1/hospital-operations/bottlenecks` | GET | Staff, Admin, Doctor | Deterministic bottleneck detection |
| `/api/v1/hospital-operations/capacity` | GET | Staff, Admin, Doctor | Unified capacity summary |
| `/api/v1/hospital-operations/alerts` | GET | Staff, Admin, Doctor | Operational alert aggregation |
| `/api/v1/hospital-operations/trends` | GET | Staff, Admin, Doctor | Bounded operational trends |
| `/api/v1/hospital-operations/pressure` | GET | Staff, Admin, Doctor | Operational pressure state synthesis |
| `/api/v1/hospital-operations/ai-summary` | POST | Staff, Admin, Doctor | Advisory AI operational summary |
| `/api/v1/hospital-operations/search` | GET | Staff, Admin, Doctor | Scoped operational entity search |

---

## Verification & Testing

- **Focused Test Suite**: `apps/backend/src/security/m53-hospital-operations.spec.ts` (35/35 PASS).
- **Backend Build**: PASS
- **Frontend Build**: PASS
- **TypeScript & Prisma Validation**: PASS
- **PostgreSQL / Supabase Schema**: Canonical canonical database verified.
- **SQLite Check**: 0 SQLite dependencies (`SQLite: 0`).
