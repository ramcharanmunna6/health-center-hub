# Patient Queue & Token System Specification

## Overview

The **Patient Queue & Token System** provides a deterministic, privacy-first patient arrival, tokenization, waiting time estimation, and call workflow in **Health Center Hub**.

---

## 1. Patient Check-In & Token Workflow

```text
Scheduled Appointment
        ↓
Patient Check-In (POST /api/v1/queues/check-in)
        ↓
Prisma Transaction ($transaction)
    ├── Appointment Status updated to CHECKED_IN
    ├── Sequential Token Created (e.g. C-027)
    ├── Initial Wait Time Calculated ((peopleAhead + 1) * 15 min)
    ├── Notification Sent to Patient
    └── Audit Logged (QUEUE_PATIENT_CHECKED_IN)
```

- **Duplicate Check-In Safeguard**: A second check-in request on the same appointment is rejected with `409 Conflict`.

---

## 2. Patient Token Privacy & Data Isolation

- Patients query queue status using `GET /api/v1/queues/token/:appointmentId`.
- **Exposed Data**: Token Number (`C-027`), Status (`WAITING`, `CALLED`, `IN_SERVICE`, `COMPLETED`), People Ahead count, Estimated Wait Time.
- **Privacy Assurance**: Patients CANNOT view other patients' names, diagnoses, appointment reasons, or medical records.

---

## 3. Operational Queue Priority & Status Transitions

- **Priority Levels**: `NORMAL`, `PRIORITY`, `EMERGENCY`. Priority is assigned by authorized human hospital staff; AI is prohibited from performing medical triage.
- **State Transition Safeguard**: State transitions must follow valid operational progression (`WAITING` -> `CALLED` -> `IN_SERVICE` -> `COMPLETED`). Reverting a `COMPLETED` token back to `WAITING` is rejected with `400 Bad Request`.

---

## 4. Voice Integration

- Integrates with Milestone 7 voice layer for operational voice commands (`SHOW_DEPARTMENT_QUEUE`, `SHOW_HOSPITAL_RESOURCES`, `SHOW_MY_QUEUE_TOKEN`). Sensitive operational actions require visual confirmation.
