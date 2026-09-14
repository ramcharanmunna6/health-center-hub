# M24 Controlled Pilot Operations Plan & Measurement Architecture

## 1. Objectives & Operating Scope
Milestone 24 (M24) establishes the operational measurement, safety monitoring, telemetry aggregation, incident management, and evidence-packaging layer for Health Center Hub.

> [!IMPORTANT]
> **Synthetic Rehearsal Rule**: In the absence of real-world legal and governance sign-offs, all telemetry metrics, operational reports, and evidence items are generated using synthetic rehearsal data and explicitly labeled as `SYNTHETIC`.

## 2. Operating Window & Status Lifecycle

```
[PLANNED] ──► [READY] ──► [ACTIVE] ──► [PAUSED / SUSPENDED] ──► [COMPLETED] ──► [CLOSED]
```

- **PLANNED**: Default initial state while evidence is gathered.
- **READY**: All 5 real-world governance gates approved; ready for human activation.
- **ACTIVE**: Controlled pilot actively operating under human authorization.
- **PAUSED / SUSPENDED**: Operations frozen due to safety incident or re-check trigger.
- **COMPLETED**: Planned operating window ended cleanly.
- **CLOSED**: Formal governance closure executed.

## 3. Core Measurement Domains
M24 aggregates telemetry across 7 operational domains:
1. Daily Health Assessment (`HEALTHY`, `DEGRADED`, `BLOCKED`, `CRITICAL`)
2. Patient Safety Telemetry
3. Security Telemetry
4. Data Quality Auditing
5. Interoperability & FHIR Telemetry
6. AI & Voice Safety Telemetry
7. Incident Tracking & Structured User Feedback
