# HEALTH CENTER HUB — M16 PILOT START, STOP & ROLLBACK PROTOCOL

> [!IMPORTANT]
> **OPERATIONAL CONTROLS**: Protocol defining mandatory start gates, emergency stop triggers, and zero-data-loss rollback procedures during pilot operation.

---

## 1. Pilot Start Triggers & Mandatory Gates

A pilot launch may be initiated **ONLY** when:
1. All 10 gates in `m16-pilot-gate-assessment.md` have reached `SOFTWARE_VERIFIED`, `CONFIGURATION_VERIFIED`, or `PASS`.
2. Formal sign-offs are attached to `m15-first-patient-governance-gate.md`.
3. High-entropy database passwords and JWT secrets are injected into environment variables (`PILOT` environment tier).

---

## 2. Emergency Stop (Kill-Switch) Triggers

Pilot operations must be **IMMEDIATELY STOPPED** (`IntegrationLifecycleService.suspendIntegration()`) if any of the following occur:
- Uncontained data breach or suspected PHI exposure.
- Unauthorized cross-hospital record access anomaly.
- Unhandled FHIR validation failure causing record corruption.
- Request by Hospital Privacy Officer / DPO.
- Platform Administrator decision.

---

## 3. Zero-Data-Loss Rollback Procedure

In the event of a critical pilot rollback:
1. **Suspend Integration**: Transition `HospitalIntegration.status` to `SUSPENDED`.
2. **Halt Interoperability**: Stop all outgoing FHIR exports and incoming FHIR imports.
3. **Disable Webhooks**: Disable active webhook destinations (`WebhookDestination.enabled = false`).
4. **Preserve Database Records**: **DO NOT DELETE** patient records or audit logs. Rollback is administrative and operational.
5. **Export Audit Evidence**: Generate immutable audit log snapshot for post-incident review.
6. **Revert Application Build**: Checkout preceding verified Git tag (`m14-complete` or `m13.2-complete`).
