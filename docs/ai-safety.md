# Health Center Hub — AI Safety & Clinical Safety Engine (Milestone 9)

## 1. Safety Rules Engine Overview

Health Center Hub includes a **Deterministic Clinical Safety Rules Engine** that evaluates medical records and prescriptions before or alongside AI processing.

Crucially, deterministic safety alerts are produced by explicit algorithmic rules, **NOT** by unconstrained LLM generation, ensuring 100% predictable safety checks.

---

## 2. Deterministic Safety Checks

### A. Medication Safety Engine (`MedicationSafetyService`)
- **Duplicate Active Prescription Check**: Flags when the same normalized medication name is prescribed in >1 active prescription for the same patient.
- **Incomplete Medication Order Check**: Flags prescriptions missing required dosage or duration instructions.
- **Drug Interaction Warning Check**: Detects high-risk concomitant drug combinations (e.g., Aspirin + Warfarin / Anticoagulants).

### B. Duplicate Diagnostic Test Detection (`DuplicateTestService`)
- Scans `MedicalRecord` (type `LAB_RESULT`) and `Document` (category `LAB_REPORT`) within a 7-day window.
- Flags duplicate lab tests of the same category to prevent unnecessary repeated blood draws, diagnostic procedures, and patient out-of-pocket costs.

---

## 3. Disclaimers & Grounding Guardrails

All AI responses produced by Health Center Hub include:
1. **Mandatory Non-Diagnosis Disclaimer**:
   > *"AI-generated information — not a diagnosis or substitute for medical advice. Please consult your clinician before making any healthcare decisions."*
2. **Verified Source Record Citations (`sourcesUsed`)**:
   Lists exact authorized consent-granted scope sources used in synthesizing the response.
3. **Prompt Injection Defense**:
   Scans incoming prompts for override attempts (`ignore previous instructions`, `bypass consent`, `you are now a doctor`). Neutralizes untrusted content and logs security notices.
