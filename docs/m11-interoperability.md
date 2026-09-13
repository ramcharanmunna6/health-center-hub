# Health Center Hub — M11 Interoperability Foundation

## Overview

Milestone 11 (M11) transforms Health Center Hub into a **controlled-pilot and interoperability-ready platform**. 
Health Center Hub serves as the patient's healthcare coordination layer across hospitals, doctors, caregivers, and external healthcare services without replacing any existing hospital HIS/EMR.

## Core Capabilities

1. **FHIR Release 4 (R4) Support**: Standardized mapping and validation for 10 core FHIR R4 resources.
2. **Controlled Import & Export**: Audited, consent-enforced import/export pipeline with data provenance tracking.
3. **Patient Identity Matching**: Multi-signal confidence matching (`HIGH`, `MEDIUM`, `LOW`, `UNMATCHED`).
4. **External Consent Management**: Granular scope authorization, expiration tracking, and immediate server-side revocation enforcement.
5. **Hospital Integration Lifecycle**: Multi-stage onboarding checklist (`PENDING` -> `UNDER_REVIEW` -> `APPROVED` -> `TESTING` -> `ACTIVE` -> `SUSPENDED` -> `REVOKED`).
6. **Strict Hospital Tenant Isolation**: Hospital A cannot access Hospital B's patients, records, or integration data.
7. **Read-Only AI & Voice Boundaries**: AI & Voice services operate read-only with explicit data provenance attribution.
8. **Pilot Operational Analytics**: Aggregate monitoring of active integrations, imports, exports, and audit events.
