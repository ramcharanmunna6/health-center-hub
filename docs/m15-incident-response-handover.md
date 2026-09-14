# HEALTH CENTER HUB — M15 INCIDENT RESPONSE HANDOVER & SOP

> [!IMPORTANT]
> **DISCLAIMER**: Standard Operating Procedures (SOP) for pilot monitoring, incident triage, containment, and emergency integration suspension.

---

## 1. Incident Severity Tiers

- **`CRITICAL`**: Database connectivity loss, hospital integration health failure, emergency kill-switch activation. Response SLA: `< 15 mins`.
- **`WARNING`**: Elevated HTTP 5xx error rates (>= 5%), security authorization denial spikes, repeated webhook delivery failures. Response SLA: `< 1 hour`.
- **`INFO`**: System restart, configuration change, synthetic test ping. Response SLA: Operational log review.

---

## 2. Standard Operating Procedures (SOP A - L)

### SOP A: Database Connectivity Failure
1. Check `/v1/health/ready` endpoint.
2. If `status === 'not_ready'`, inspect backend logs for database connection timeouts.
3. Verify Supabase connection pooler port 6543 and direct port 5432 status.
4. Notify Lead DBA if database server is unreachable.

### SOP B: Hospital Integration Unhealthy
1. Review `/v1/incidents` for `RULE_INTEGRATION_FAILURE`.
2. Inspect `HospitalIntegration` health status.
3. If FHIR endpoint is unreachable or misbehaving, execute Emergency Suspension (`status = 'SUSPENDED'`).

### SOP C: Suspected Unauthorized Access / Data Leakage
1. Query `AuditLog` records for `INCIDENT_ACCESS_DENIED` and `403 Forbidden` spikes.
2. Revoke user session or lock user account.
3. Verify that zero PHI was returned in error responses or logs.

### SOP D: Consent Failure / Revocation Issue
1. Verify `ExternalConsent` status.
2. Ensure dynamic server-side consent evaluation is denying revoked requests.

### SOP E: Patient Identity Mismatch
1. Review `ExternalIdentifier` link status.
2. Move ambiguous `PROVISIONAL` or `PENDING` identity links to `REJECTED`.
3. Inform hospital staff to perform manual demographic verification.

### SOP F: Webhook Delivery Blocked / Failed
1. Inspect `/v1/webhooks/destinations` and `/v1/incidents`.
2. Verify if destination URL was blocked by `SsrfValidatorService`.
3. Re-test destination using `POST /v1/webhooks/destinations/:id/test`.

### SOP L: Emergency Integration Suspension (Kill-Switch)
1. Invoke `IntegrationLifecycleService.suspendIntegration(hospitalId)`.
2. Confirm all pending FHIR requests for hospital transition to `REJECTED`.
3. Confirm outgoing webhooks for hospital transition to `WEBHOOK_DELIVERY_BLOCKED`.
