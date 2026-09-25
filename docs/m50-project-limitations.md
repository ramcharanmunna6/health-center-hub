# Milestone 50 — Project Limitations & External Verification Register

## 1. Executive Summary

Health Center Hub is a technically complete, fully verified release-candidate software platform (`1.0.0`). However, technical completion does NOT equal real-world production deployment, regulatory certification, or clinical authorization.

This document formally records all known technical limitations, regulatory boundaries, and unverified external prerequisites.

---

## 2. External Verification Register

| Parameter / Gate | Status | Operational Detail / Dependency |
|---|---|---|
| **1. Executive Sponsor Gate** | `NOT_VERIFIED` | Requires formal sign-off from hospital executive leadership. |
| **2. Legal DSA / DPA Gate** | `NOT_VERIFIED` | Requires executed Data Sharing Agreement & Data Processing Agreement. |
| **3. DPO Privacy Gate** | `NOT_VERIFIED` | Requires formal Data Protection Impact Assessment (DPIA) approval. |
| **4. Clinical Governance Gate** | `NOT_VERIFIED` | Requires Chief Medical Officer & Clinical Safety Committee sign-off. |
| **5. DBA Backup & Recovery Gate** | `NOT_VERIFIED` | Requires physical database restore test execution by qualified DBA. |
| **Automated Supabase PITR** | `NOT_VERIFIED` | Supabase automated Point-in-Time Recovery requires paid tier setup. |
| **Real Hospital Deployment** | `NOT_VERIFIED` | System has not been deployed to live hospital infrastructure. |
| **Real Patient Data Validation**| `NOT_VERIFIED` | System operates strictly on synthetic demo data. Zero real PHI used. |
| **Regulatory Certification** | `NOT_VERIFIED` | Aligned with HIPAA/FDA SaMD rules; no formal third-party audit conducted. |
| **System Pilot Level** | `LEVEL_0 BLOCKED` | Live pilot activation remains blocked per M25 governance rules. |

---

## 3. Technical Constraints & Design Boundaries

1. **Synthetic Data Restriction**: Real patient records or real clinical data MUST NOT be loaded into the development or test environments.
2. **AI Advisory Limitation**: AI output is advisory and human-reviewed. AI MUST NOT prescribe, diagnose autonomously, approve governance decisions, or alter safety rules.
3. **Voice Interface Boundary**: Voice commands cannot mutate governance state or bypass RBAC/consent checks.
4. **Database Engine**: Canonical database is PostgreSQL / Supabase. SQLite database drivers or fallbacks are NOT supported (`SQLite: 0`).
