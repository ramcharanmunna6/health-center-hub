# Milestone 20 — Operational Pilot Feedback Plan

**Project**: Health Center Hub  
**Milestone**: M20  

## 1. Feedback Framework & Categories
`PilotFeedbackService` accepts non-sensitive feedback across 11 categories:
1. `USABILITY`: UI navigation and layout clarity.
2. `CONSENT_CLARITY`: Patient consent workflow readability.
3. `IDENTITY_VERIFICATION`: Demographic identity matching workflow.
4. `DOCTOR_WORKFLOW`: Clinical doctor portal interaction.
5. `CAREGIVER_WORKFLOW`: Caregiver access workflow.
6. `DATA_QUALITY`: Quality of imported FHIR resources.
7. `INTEROPERABILITY`: Integration gateway performance.
8. `PERFORMANCE`: API response times.
9. `ACCESSIBILITY`: WCAG 2.1 AA accessibility compliance.
10. `VOICE_EXPERIENCE`: Voice interface clarity.
11. `AI_SAFETY`: Assistant-only AI behavior compliance.

## 2. Privacy & PHI Protection
All feedback comments are processed through automated keyword sanitization. Any entry containing sensitive clinical terms (`diagnosis`, `prescription`, `ssn`, `medical record content`) is rejected server-side to prevent accidental PHI ingestion.
