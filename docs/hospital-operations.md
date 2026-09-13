# Hospital Operations, Resource Management & Intelligence Specification

## Overview

Milestone 8 introduces the **Hospital Operational Intelligence & Resource Management Layer** in **Health Center Hub**. This layer allows hospital administrators and staff to track real-time operational workloads, manage departments, schedule doctors, monitor bed/resource availability, and analyze aggregate hospital efficiency.

---

## 1. Operational Isolation Architecture

Strict hospital-level security boundaries isolate every operational query:

```text
Authenticated User Context (HOSPITAL_ADMIN / HOSPITAL_STAFF / DOCTOR)
        ↓
Resolve Server-Side hospitalId
        ↓
Resource / Queue Query Filter (hospitalId === authenticatedUser.hospitalId)
        ↓
Authorization Enforcement
        ↓
Data Return
```

- **Cross-Hospital Attack Protection**: Attempts by Hospital A personnel to access or modify Hospital B queues, schedules, or resources are denied with `403 Forbidden`.
- **Clinical Data Isolation**: Hospital administrative personnel receive operational metrics (counts, wait times, bed capacity) WITHOUT gaining access to patient clinical records or diagnoses.

---

## 2. Hospital Resource & Bed Management

Generically models hospital assets (`BED`, `ROOM`, `EQUIPMENT`, `SERVICE`, `OTHER`):

- **Invariants**: `0 <= availableCount <= capacity`. Attempts to set negative availability or counts exceeding capacity are rejected with validation errors.
- **Statuses**: `AVAILABLE`, `OCCUPIED`, `MAINTENANCE`, `UNAVAILABLE`, `RESERVED`.

---

## 3. Aggregate Operational AI Intelligence

- **Data Minimization Engine**: Operational AI receives **aggregate metrics ONLY** (waiting count, completed count, average wait time, bed occupancy rate).
- **Zero Patient PII**: Patient names, addresses, diagnoses, prescriptions, and medical records are NEVER sent to AI.
- **No Autonomous Execution**: Operational AI insights provide human-readable recommendations. AI cannot autonomously triage patients, cancel appointments, or reallocate beds.
- **Fail-Safe Operation**: If AI is offline or disabled, hospital operations function 100% deterministically.
