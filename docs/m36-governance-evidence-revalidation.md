# Milestone 36 — Governance Evidence Change Detection, Continuous Revalidation & Safety Freeze Engine

## Overview & Architecture

Milestone 36 (M36) introduces a continuous evidence change detection and revalidation framework with scoped safety freeze controls.

While M31–M35 established remediation, evidence packages, audit verification, human reviews, decision integrity, and multi-gate ledgers, M36 protects the system AFTER governance decisions have been made by detecting when trusted evidence or decision prerequisites become invalid, tampered, or expired.

```
                    CONTINUOUS CHANGE MONITOR
   ┌───────────────────────────┼───────────────────────────┐
   ▼                           ▼                           ▼
CHECKSUM MISMATCH      EVIDENCE EXPIRED / STALE    UNRESOLVED FINDING/REQUEST
   │                           │                           │
   └───────────────────────────┼───────────────────────────┘
                               ▼
               REVALIDATION REQUIRED EVENT (M36)
                               │
               ┌───────────────┴───────────────┐
               ▼                               ▼
       SAFETY FREEZE (CRITICAL)       READINESS RECALCULATED
               │                               │
               └───────────────┬───────────────┘
                               ▼
                   AUTHORIZED HUMAN REVALIDATION
                               │
                 M25 AUTHORITATIVE GOVERNANCE ENGINE
```

---

## Key Capabilities

1. **Automated Evidence Change Detection**:
   - Detects `CHECKSUM_CHANGED`, `EVIDENCE_UPDATED`, `EVIDENCE_REMOVED`, `EVIDENCE_EXPIRED`, `EVIDENCE_STALE`, `PROVENANCE_MISMATCH`, `REVIEWER_AUTHORIZATION_CHANGED`, `BLOCKING_FINDING_ACTIVE`, and `REQUIRED_EVIDENCE_MISSING`.
   - Idempotently records `GovernanceEvidenceChangeEvent` entries with unique deduplication keys (`${hospitalId}_${gateKey}_${changeType}_${packageId}`).

2. **Scoped Safety Freeze Engine**:
   - Triggers `GovernanceSafetyFreeze` entries for `CRITICAL` severity events (e.g. SHA-256 checksum tampering, evidence removal).
   - Scopes freezes to `GATE`, `HOSPITAL`, or `PILOT_READINESS`.
   - Prevents unverified readiness or pilot activation while frozen.

3. **Authorized Human Freeze Release & Gate Revalidation**:
   - Freezes can ONLY be released through explicit human rationale provided by authorized roles (`HOSPITAL_ADMIN`, `SYSTEM_ADMIN`, or gate-specific role).
   - Server-side gate revalidation (`revalidateGate`) verifies evidence integrity, marks active change events as `RESOLVED`, increments ledger version, and records `GovernanceRevalidationRecord`.

4. **Multi-Gate Readiness Impact Calculation**:
   - Recalculates readiness taking active freezes and active change events into account.
   - Preserves Level 0 pilot activation boundaries.

5. **AI & Voice Boundaries**:
   - AI summaries are view-only and tagged `[AI-GENERATED — HUMAN REVIEW REQUIRED]`.
   - Voice commands support view-only intents (`SHOW_GOVERNANCE_CHANGES`, `SHOW_REVALIDATION_REQUIRED`, `SHOW_ACTIVE_SAFETY_FREEZES`, `SHOW_GATE_CHANGE_STATUS`, `SHOW_READINESS_IMPACT`).
   - Neither AI nor Voice can release safety freezes or approve gate revalidations.

---

## Database Models

Added Prisma models to `packages/database/prisma/schema.prisma`:

```prisma
model GovernanceEvidenceChangeEvent {
  id                String   @id @default(uuid())
  hospitalId        String
  hospital          Hospital @relation(fields: [hospitalId], references: [id], onDelete: Cascade)
  gateKey           String   // EXECUTIVE_SPONSOR | LEGAL_DSA_DPA | DPO_PRIVACY | CLINICAL_GOVERNANCE | DBA_BACKUP_RECOVERY
  packageId         String?
  changeType        String   // CHECKSUM_CHANGED | EVIDENCE_UPDATED | EVIDENCE_REMOVED | ...
  severity          String   @default("HIGH") // CRITICAL | HIGH | MEDIUM | LOW
  status            String   @default("ACTIVE") // ACTIVE | RESOLVED | SUPPRESSED
  detectedBy        String   @default("SYSTEM")
  deduplicationKey  String   @unique
  createdAt         DateTime @default(now())
  updatedAt         DateTime @updatedAt

  @@index([hospitalId, gateKey])
  @@index([hospitalId, severity])
  @@map("governance_evidence_change_events")
}

model GovernanceSafetyFreeze {
  id                String    @id @default(uuid())
  hospitalId        String
  hospital          Hospital  @relation(fields: [hospitalId], references: [id], onDelete: Cascade)
  freezeScope       String    // GATE | HOSPITAL | PILOT_READINESS
  affectedGateKey   String?
  reason            String
  severity          String    @default("CRITICAL")
  isFrozen          Boolean   @default(true)
  frozenBy          String    @default("SYSTEM")
  frozenAt          DateTime  @default(now())
  releasedBy        String?
  releasedAt        DateTime?
  releaseRationale  String?
  auditReference    String?
  createdAt         DateTime  @default(now())
  updatedAt         DateTime  @updatedAt

  @@index([hospitalId, isFrozen])
  @@index([hospitalId, affectedGateKey])
  @@map("governance_safety_freezes")
}

model GovernanceRevalidationRecord {
  id                String    @id @default(uuid())
  hospitalId        String
  hospital          Hospital  @relation(fields: [hospitalId], references: [id], onDelete: Cascade)
  gateKey           String
  reviewId          String?
  triggerEventId    String?
  status            String    @default("REVALIDATION_REQUIRED")
  requestedBy       String
  revalidatedBy     String?
  revalidatedRole   String?
  outcome           String?
  revalidationNotes String?
  createdAt         DateTime  @default(now())
  revalidatedAt     DateTime?

  @@index([hospitalId, gateKey])
  @@index([hospitalId, status])
  @@map("governance_revalidation_records")
}
```

---

## API Endpoints

- `GET /api/v1/governance-revalidation/changes`: Retrieves active and historical change events.
- `GET /api/v1/governance-revalidation/freezes`: Retrieves active safety freezes.
- `GET /api/v1/governance-revalidation/readiness-impact`: Recalculates readiness impact.
- `GET /api/v1/governance-revalidation/gates/:gate`: Retrieves changes for specific gate.
- `POST /api/v1/governance-revalidation/detect`: Triggers automated change detection scanner.
- `POST /api/v1/governance-revalidation/gates/:gate/revalidate`: Server-side gate revalidation.
- `POST /api/v1/governance-revalidation/freezes/:freezeId/release`: Human freeze release workflow.
- `POST /api/v1/governance-revalidation/ai-summary`: Returns view-only AI administrative summary.
- `POST /api/v1/governance-revalidation/voice`: Handles view-only voice intents.

---

## Governance Policy Boundary

> [!IMPORTANT]
> All 5 M25 governance gates (`EXECUTIVE_SPONSOR`, `LEGAL_DSA_DPA`, `DPO_PRIVACY`, `CLINICAL_GOVERNANCE`, `DBA_BACKUP_RECOVERY`) remain strictly `NOT_VERIFIED`. Pilot state remains `PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline`. Automated change detection and safety freeze do not constitute governance approval or rejection. Human revalidation remains strictly mandatory.
