# Health Center Hub — Incident Response & Emergency Procedures

## 1. Scope & Objective

This document outlines the standard operational procedures (SOP) for security incidents, data breaches, unexpected interop failures, or consent violations in the Health Center Hub Interoperability Module (M11).

---

## 2. Emergency Incident Response Workflow

```text
[DETECT INCIDENT]
       |
       v
[ISOLATE / SUSPEND INTEGRATION]  <-- Immediate automated or manual kill-switch
       |
       v
[REVOKE CONSENTS / REJECT PIPELINE]
       |
       v
[INVESTIGATE VIA AUDIT LOGS]
       |
       v
[NOTIFY AFFECTED PATIENTS / HOSPITALS]
       |
       v
[REMEDIATE & POST-MORTEM]
```

---

## 3. Immediate Action Playbooks

### Playbook A: Suspected External Integration Breach
1. **Trigger**: High rate of authorization errors, unrecognized FHIR queries, or compromised external API keys.
2. **Action**:
   ```typescript
   // Suspend integration via IntegrationLifecycleService
   await lifecycleService.suspendIntegration(integrationId, hospitalId, actorId);
   ```
3. **Effect**: Sets integration health status to `DISABLED`. Rejects all incoming and outgoing FHIR import/export requests immediately.

### Playbook B: Bulk Consent Revocation Request
1. **Trigger**: Patient requests immediate revocation of external data sharing across all hospitals.
2. **Action**:
   ```typescript
   // Revoke external consents via ConsentService
   await consentService.revokeExternalConsent(patientUserId, consentId);
   ```
3. **Effect**: Race condition guards in `fhir-import.service.ts` and `fhir-export.service.ts` will abort any in-flight requests before data persistence or transmission.

### Playbook C: Unintended Data Exposure / Identity Mismatch
1. **Trigger**: Incorrect cross-hospital identity link detected.
2. **Action**:
   - Transition ExternalIdentifier status from `VERIFIED` to `REJECTED`.
   - Freeze associated pilot cohort enrollment.
   - Run audit query:
     ```sql
     SELECT * FROM "AuditLog" 
     WHERE "resource" LIKE '%Patient/PATIENT_ID%' 
       OR "resource" LIKE '%ExternalIdentifier/LINK_ID%'
     ORDER BY "createdAt" DESC;
     ```

---

## 4. Post-Incident Review & Remediation

1. Document root cause, attack vector, affected data scope, and timeline.
2. Verify all automated tests pass across full regression suite.
3. Obtain explicit sign-off from Hospital Security Officer prior to restoring integration status to `ACTIVE`.
