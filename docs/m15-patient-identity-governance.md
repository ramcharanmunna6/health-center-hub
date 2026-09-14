# HEALTH CENTER HUB — M15 PATIENT IDENTITY & MATCHING GOVERNANCE

> [!IMPORTANT]
> **DISCLAIMER**: This document details the identity matching, link verification, and anti-merge protections in Health Center Hub. It provides technical operational guidance for multi-hospital identity governance.

---

## 1. Identity Matching Signals & Confidence Tiers

Health Center Hub matches patient records across external hospital systems using demographic signals evaluated by `IdentityMatcherService`:

| Confidence Level | Score Range | Matching Signals Required | Action & Governance Rule |
|---|---|---|---|
| **HIGH** | `>= 0.85` | Exact Full Name + Date of Birth + Gender + National Identifier / SSN | Eligible for candidate identity link creation (`PROVISIONAL`). Requires staff confirmation. |
| **MEDIUM** | `0.60 - 0.84` | Exact Full Name + Date of Birth OR Phone | Candidate link created in `PENDING` state. Requires manual staff verification. |
| **LOW** | `< 0.60` | Name match only or partial demographic match | **NEVER** automatically linked or merged. Rejected immediately. |

---

## 2. Anti-Merge & Identity Safety Invariants

1. **Zero Automatic Merging**:
   - Patient records across different hospitals are **NEVER** merged into a single database row.
   - External identities are stored as discrete `ExternalIdentifier` link records pointing to the canonical local `patientId`.

2. **No Silent Overwriting**:
   - Canonical patient demographic data (name, DOB, phone, address) in Health Center Hub cannot be overwritten by incoming external FHIR payloads.
   - Foreign demographic updates are recorded in `ImportedRecordProvenance` for audit and manual review.

3. **Link Verification Lifecycle**:
   - Identity links transition: `PENDING` → `VERIFIED` or `REJECTED`.
   - Only identity links in `VERIFIED` state are eligible for FHIR data import/export.

4. **Policy Decision Required Items**:
   - `[POLICY DECISION REQUIRED]`: Procedure for handling twin births with identical names/DOBs across regional health networks.
   - `[POLICY DECISION REQUIRED]`: Standard operating procedure for manual unlinking of misidentified external identity records.
