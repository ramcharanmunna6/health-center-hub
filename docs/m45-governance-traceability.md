# Milestone 45 — Governance Evidence Intelligence, Audit Trail Reconstruction & Explainable Assurance Graph Engine

## 1. M45 Objective

Milestone 45 introduces the **Governance Evidence Intelligence, Audit Trail Reconstruction & Explainable Assurance Graph Engine** for Health Center Hub. The engine connects governance, security, audit, incident response, CAPA, continuous improvement, and evidence assets built in Milestones 25 through 44 into a deterministic, explainable traceability graph.

The system empowers authorized reviewers to trace compliance lineage across 13 artifact tiers:

```
Governance Gate
    ↓
Governance Control
    ↓
Evidence Item
    ↓
Evidence Version
    ↓
Evidence Verification / Assessment
    ↓
Finding / Warning / Incident / Freeze
    ↓
CAPA / Remediation
    ↓
Effectiveness Assessment
    ↓
Improvement Opportunity / Improvement Plan
    ↓
Improvement Task
    ↓
Control Validation
    ↓
Institutional Lesson
    ↓
Current Assurance State
```

---

## 2. Architecture & Data Model

The M45 engine is implemented across three core Prisma database models in canonical PostgreSQL:

### A. GovernanceTraceGraph
- `id` (UUID Primary Key)
- `hospitalId` (Foreign Key to Hospital)
- `rootType` (`GATE`, `CONTROL`, `EVIDENCE`, `INCIDENT`, `CAPA`, `ASSURANCE`, `HOSPITAL`)
- `rootId` (Identifier of root node)
- `graphVersion` (Integer versioning)
- `generatedBy` / `generatedByRole` (Audit attribution)
- `status` (`ACTIVE`, `SUPERSEDED`, `ARCHIVED`)
- `checksum` (Canonical SHA-256 graph hash)
- `nodeCount` / `edgeCount` (Graph topology counts)
- `completenessState` (`COMPLETE`, `PARTIAL`, `BROKEN`, `MISSING_LINKS`)
- `metadataJson` (JSON metadata)
- `createdAt` / `updatedAt`

### B. GovernanceTraceNode
- `id` (UUID Primary Key)
- `graphId` (Foreign Key to GovernanceTraceGraph)
- `nodeType` (`GATE`, `CONTROL`, `EVIDENCE`, `EVIDENCE_VERSION`, `ASSESSMENT`, `FINDING`, `WARNING`, `INCIDENT`, `FREEZE`, `CAPA`, `EFFECTIVENESS`, `IMPROVEMENT_OPPORTUNITY`, `IMPROVEMENT_PLAN`, `IMPROVEMENT_TASK`, `CONTROL_VALIDATION`, `INSTITUTIONAL_LESSON`)
- `sourceEntityId` (Referenced domain model ID)
- `label` / `state` / `severity` / `assuranceState`
- `metadataJson` (Extended metadata)

### C. GovernanceTraceEdge
- `id` (UUID Primary Key)
- `graphId` (Foreign Key to GovernanceTraceGraph)
- `fromNodeId` / `toNodeId` (Directed node references)
- `edgeType` (`GATE_SUPPORTS_CONTROL`, `CONTROL_SUPPORTED_BY_EVIDENCE`, `EVIDENCE_HAS_VERSION`, `EVIDENCE_VERIFIED_BY`, `CONTROL_HAS_ASSESSMENT`, `INCIDENT_TRIGGERED_BY_EVIDENCE_CHANGE`, `INCIDENT_HAS_CAPA`, `CAPA_HAS_EFFECTIVENESS`, `EFFECTIVENESS_LINKED_TO_CONTROL`, `CONTROL_HAS_IMPROVEMENT`, `IMPROVEMENT_HAS_PLAN`, `PLAN_HAS_TASK`, `TASK_VALIDATES_CONTROL`, `VALIDATION_PRODUCES_LESSON`, `MISSING_LINK`)
- `confidence` (`DETERMINISTIC`, `INFERRED`, `MISSING_LINK`)
- `explanation` (Human-readable rationale)

---

## 3. Traceability Rules & Completeness States

Relationships are discovered deterministically from underlying database state:
- **Gate → Control**: Explicit M25 / M43 gate key matching.
- **Control → Evidence**: M44 evidence-control links (`GovernanceEvidenceControlLink`).
- **Evidence → Version**: M44 version records (`GovernanceEvidenceVersion`).
- **Control → Assessment**: M43 control assessment records (`GovernanceControlAssessment`).
- **Incident → CAPA**: M40 CAPA records linked by source reference (`GovernanceCapa`).
- **CAPA → Effectiveness**: M41 effectiveness assessments (`GovernanceCapaEffectivenessAssessment`).
- **Opportunity → Plan**: M42 improvement opportunities and plans (`GovernanceImprovementOpportunity`, `GovernanceImprovementPlan`).

### Completeness States
- `COMPLETE`: All required upstream and downstream nodes are present and verified.
- `PARTIAL`: Trace chain is active but contains pending reviews or unverified assets.
- `BROKEN`: Mandatory links (e.g. evidence, verification, or effectiveness) are absent.
- `MISSING_LINKS`: Synthetic missing link nodes (`MISSING_LINK`) flagged in graph topology.

---

## 4. Audit Reconstruction & Evidence Lineage

### Audit Reconstruction
The `getAuditTrailReconstruction` endpoint reconstructs chronological timelines for any governance asset:
- Redacts IP addresses (`[REDACTED_IP]`) and sensitive credentials.
- Sanitizes patient-identifying data (PHI).
- Provides correlation IDs for cross-module audit tracing.

### Evidence Lineage
The `getEvidenceLineage` endpoint tracks cryptographic hash chains:
- Verifies SHA-256 checksums from V1 to V(n) versions.
- Evaluates lineage integrity (`VALID` vs `UNVERIFIED`).
- Maps version transitions, storage references, and creator metadata.

---

## 5. Broken Trace Analyzer & Explainable Assurance

### Broken Trace Analyzer
Identifies 13 categories of governance gap findings:
1. Controls with no linked evidence (`MISSING_EVIDENCE`).
2. Expired evidence items (`EXPIRED_EVIDENCE`).
3. Evidence pending human verification (`UNVERIFIED_EVIDENCE`).
4. Evidence checksum mismatches (`INTEGRITY_MISMATCH`).
5. Open CAPAs lacking effectiveness reviews (`MISSING_EFFECTIVENESS`).
6. Unresolved safety freezes (`ACTIVE_SAFETY_FREEZE`).

### Deterministic Control Explainability
Explains control status via machine-readable reason codes:
- `CONTROL_HEALTHY_AND_VERIFIED`
- `EVIDENCE_MISSING`
- `EVIDENCE_EXPIRED`
- `EVIDENCE_UNVERIFIED`
- `CONTROL_ASSESSMENT_MISSING`
- `OPEN_ASSURANCE_GAP`
- `ACTIVE_SAFETY_FREEZE`

No black-box AI scores dictate governance health.

---

## 6. Security, RBAC & Tenant Isolation

### Role-Based Access Control (RBAC)
- Restricted to: `SYSTEM_ADMIN`, `HOSPITAL_ADMIN`, `HOSPITAL_STAFF`, `DOCTOR`.
- Blocked: `PATIENT` and `CAREGIVER` roles receive `403 Forbidden` on governance endpoints.

### Multi-Tenant Isolation
- All database queries enforce server-side `hospitalId` filtering.
- Hospital A cannot query, verify, or reconstruct Hospital B governance trace graphs, evidence lineage, or snapshots.

### Snapshot SHA-256 Integrity Verification
- Graphs produce a canonical SHA-256 hash upon creation.
- The `/verify/:id` endpoint recalculates graph structure and compares stored vs live checksums, returning `MATCH` or `MISMATCH`.

---

## 7. AI & Voice Boundaries

### Executive AI Summary Boundary
- Advisory narrative generation only.
- Output explicitly tagged: `[AI-GENERATED — HUMAN REVIEW REQUIRED]`.
- Offline execution compatible (DemoAI mode).
- Cannot approve gates, modify control health, close CAPAs, or alter readiness states.

### Voice Command Parser (Read-Only Intents)
Supports 9 read-only voice commands:
- `SHOW_GOVERNANCE_TRACE`
- `SHOW_GATE_TRACE`
- `SHOW_CONTROL_TRACE`
- `SHOW_EVIDENCE_LINEAGE`
- `SHOW_AUDIT_TRAIL`
- `SHOW_BROKEN_TRACEABILITY`
- `SHOW_ASSURANCE_EXPLANATION`
- `SHOW_CAPA_LINEAGE`
- `SHOW_IMPROVEMENT_LINEAGE`

Voice commands CANNOT mutate governance state.

---

## 8. REST API Endpoints

All endpoints are hosted under `/api/v1/governance-trace`:

| Method | Endpoint | Description |
| shadow | `/overview` | Overview trace graph for hospital root |
| GET | `/gates` | Gate-level trace graph across all 5 gates |
| GET | `/gates/:id` | Gate-specific trace graph |
| GET | `/controls/:id` | Control-specific trace graph |
| GET | `/evidence/:id` | Evidence item trace graph |
| GET | `/incidents/:id` | Incident trace graph |
| GET | `/capas/:id` | CAPA trace graph |
| GET | `/assurance/:id` | Control explainability & reason codes |
| GET | `/broken-links` | Broken traceability gap analysis report |
| GET | `/audit/:entityType/:entityId` | Chronological audit trail reconstruction |
| GET | `/lineage/:entityType/:entityId` | Cryptographic evidence version lineage |
| GET | `/ai-summary` | Advisory AI summary narrative |
| POST | `/snapshot` | Generate graph snapshot & SHA-256 checksum |
| POST | `/verify/:id` | Verify snapshot SHA-256 checksum match |

---

## 9. Frontend Integration

`GovernanceEvidenceTraceabilityDashboard.tsx` is integrated directly into `PilotDecisionDashboard.tsx`:
- Overview statistics (Nodes, Edges, Broken Links, Checksum).
- Interactive 5-tab interface:
  1. Traceability Graph
  2. Broken Trace Analyzer
  3. Assurance Explainability
  4. Evidence Lineage
  5. Audit Reconstruction
- Executive AI Traceability Narrative banner.
- Authoritative Governance Boundary Notice.

---

## 10. Test Coverage

M45 includes 50 comprehensive unit and integration security tests in `m45-governance-traceability.spec.ts`:
- Graph construction across all 13 node types.
- Checksum calculation & tampering verification.
- Traversal depth bounds checking.
- Reason code evaluation.
- Audit trail PHI/IP redaction.
- Evidence lineage integrity checks.
- RBAC enforcement (Patient/Caregiver rejection).
- Tenant isolation across hospitals.
- Voice intent parsing (Read-only).
- Non-negotiable M25 baseline preservation.
- SQLite dependency absence.

---

## 11. Authoritative Governance Disclaimer

> [!IMPORTANT]
> **M45 DOES NOT CONSTITUTE REGULATORY CERTIFICATION.**
> **M45 DOES NOT APPROVE GOVERNANCE GATES.**
> **M45 DOES NOT AUTHORIZE PILOT ACTIVATION.**
>
> Baseline state remains strictly:
> - M25 Gates: **5/5 NOT_VERIFIED**
> - Readiness: **GATES_INCOMPLETE**
> - Pilot Status: **LEVEL_0 BLOCKED**
