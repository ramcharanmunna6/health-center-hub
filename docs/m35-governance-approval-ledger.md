# Milestone 35 — Controlled Governance Approval Evidence Ledger & Multi-Gate Decision Coordination

## Overview & Architecture

Milestone 35 (M35) establishes a coordinated, auditable governance decision ledger for the five independent M25 governance gates (`EXECUTIVE_SPONSOR`, `LEGAL_DSA_DPA`, `DPO_PRIVACY`, `CLINICAL_GOVERNANCE`, `DBA_BACKUP_RECOVERY`).

Building on M31 (closed-loop remediation & evidence packages), M32 (audit verification), M33 (human sign-off workflow), and M34 (decision integrity & readiness calculation), M35 provides an immutable coordination and traceability layer across all five gates.

```
M25 GOVERNANCE ENGINE (Authoritative State)
        ▲
        │
M35 MULTI-GATE GOVERNANCE LEDGER & CONFLICT ENGINE
   ├── Executive Sponsor Gate
   ├── Legal DSA/DPA Gate
   ├── DPO Privacy Gate
   ├── Clinical Governance Gate
   └── DBA Backup/Recovery Gate
        │
   ┌────┴──────────────────────────┬────────────────────────────┐
   ▼                               ▼                            ▼
M34 DECISION INTEGRITY     M32 CHECKSUM VERIFICATION     M31 EVIDENCE PACKAGES
```

---

## Key Capabilities

1. **Independent 5-Gate Ledger Representation**:
   - Each gate (`EXECUTIVE_SPONSOR`, `LEGAL_DSA_DPA`, `DPO_PRIVACY`, `CLINICAL_GOVERNANCE`, `DBA_BACKUP_RECOVERY`) is tracked independently.
   - Strictly enforces gate-specific RBAC requirements.
   - Prevents "approve-all" operations or implicit authorization inheritance.

2. **9-Step Evidence-to-Decision Traceability**:
   - Computes complete end-to-end provenance:
     `GOVERNANCE GATE` → `HUMAN REVIEW` → `EVIDENCE PACKAGE` → `CHECKSUM VERIFICATION` → `EVIDENCE COMPLETENESS` → `REVIEW FINDINGS` → `HUMAN DECISION` → `SIGN-OFF` → `M25 GOVERNANCE STATE`.

3. **Conflict Detection Engine**:
   - Audits ledger entries for anomalies:
     - Gate state vs Ledger state mismatch.
     - Tampered or mismatched SHA-256 checksums.
     - Expired supporting evidence packages.
     - Pending revalidation requirements.

4. **Deterministic Multi-Gate Readiness Evaluation**:
   - Computes state across 5 gates: `NOT_READY`, `GATES_INCOMPLETE`, `EVIDENCE_INCOMPLETE`, `REQUIRES_REVALIDATION`, `READY_FOR_HUMAN_ACTIVATION_REVIEW`.
   - Preserves Level 0 pilot activation boundaries.

5. **AI & Voice Interface Restrictions**:
   - AI summaries are view-only and tagged `[AI-GENERATED — HUMAN REVIEW REQUIRED]`.
   - Voice intents support view-only queries (`SHOW_GOVERNANCE_LEDGER`, `SHOW_ALL_GATE_STATUS`, `SHOW_GATE_READINESS`, `SHOW_REVALIDATION_REQUIRED`, `SHOW_GOVERNANCE_CONFLICTS`).
   - AI and Voice MUST NOT approve, sign, or activate governance gates.

---

## Database Model

Added `GovernanceDecisionLedgerEntry` model to `packages/database/prisma/schema.prisma`:

```prisma
model GovernanceDecisionLedgerEntry {
  id                   String    @id @default(uuid())
  hospitalId           String
  hospital             Hospital  @relation(fields: [hospitalId], references: [id], onDelete: Cascade)
  gateKey              String    // EXECUTIVE_SPONSOR | LEGAL_DSA_DPA | DPO_PRIVACY | CLINICAL_GOVERNANCE | DBA_BACKUP_RECOVERY
  currentStatus        String    @default("NOT_STARTED")
  reviewId             String?
  packageId            String?
  reviewerId           String?
  reviewerRole         String?
  decision             String?
  decisionTimestamp    DateTime?
  checksumResult       String    @default("VALID")
  freshnessStatus      String    @default("FRESH")
  expiryDate           DateTime?
  revalidationStatus   String    @default("CURRENT")
  findingCount         Int       @default(0)
  evidenceRequestCount Int       @default(0)
  decisionRationale    String?
  provenanceValid      Boolean   @default(true)
  conflictDetected     Boolean   @default(false)
  conflictDetails      String?
  ledgerVersion        Int       @default(1)
  auditReference       String?
  createdAt            DateTime  @default(now())
  updatedAt            DateTime  @updatedAt

  @@index([hospitalId, gateKey])
  @@index([hospitalId, currentStatus])
  @@map("governance_decision_ledger_entries")
}
```

---

## API Endpoints

- `GET /api/v1/governance-ledger`: Retrieves multi-gate ledger for requesting hospital.
- `GET /api/v1/governance-ledger/gates/:gate`: Retrieves detail for specific gate.
- `GET /api/v1/governance-ledger/gates/:gate/trace`: Returns 9-step evidence-to-decision trace.
- `GET /api/v1/governance-ledger/readiness`: Computes overall multi-gate readiness.
- `GET /api/v1/governance-ledger/conflicts`: Detects decision anomalies.
- `POST /api/v1/governance-ledger/revalidate`: Server-side gate revalidation.
- `POST /api/v1/governance-ledger/ai-summary`: Returns view-only AI administrative summary.
- `POST /api/v1/governance-ledger/voice`: Handles view-only voice intents.

---

## Safety & Governance Boundaries

> [!IMPORTANT]
> All 5 M25 governance gates (`EXECUTIVE_SPONSOR`, `LEGAL_DSA_DPA`, `DPO_PRIVACY`, `CLINICAL_GOVERNANCE`, `DBA_BACKUP_RECOVERY`) remain strictly `NOT_VERIFIED`. Pilot state remains `PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline`. Governance evidence coordination does not constitute automatic approval.
