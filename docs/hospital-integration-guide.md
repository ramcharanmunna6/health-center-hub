# Health Center Hub — Hospital Integration Guide

## Overview

Health Center Hub provides a secure integration gateway allowing external hospital HIS/EMR systems to exchange FHIR R4 clinical data while preserving patient ownership and strict hospital tenant isolation.

## Integration Onboarding Lifecycle

Hospitals transition through explicit lifecycle stages:

```text
PENDING -> UNDER_REVIEW -> APPROVED -> TESTING -> ACTIVE
                                           |          |
                                           v          v
                                       SUSPENDED   REVOKED
```

1. **PENDING**: Hospital submits registration application.
2. **UNDER_REVIEW**: System administrators verify hospital credentials and license.
3. **APPROVED**: Authorization granted to configure test endpoints.
4. **TESTING**: Endpoint integration testing using synthetic FHIR payloads and simulated adapters.
5. **ACTIVE**: Activated for controlled pilot data exchange.
6. **SUSPENDED / REVOKED**: Emergency or operational pause preventing data access.

## Adapter Architecture

The `IntegrationAdapter` interface abstracts external communications:
- `SimulatedHospitalAdapter`: Production-safe development/demo adapter.
- `FhirR4Adapter`: Standard HTTP REST FHIR R4 adapter.
- `CustomHisAdapter`: Custom hospital HIS connector.
