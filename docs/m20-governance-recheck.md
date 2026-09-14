# Milestone 20 — Periodic Governance Re-Check & Approval Audit

**Project**: Health Center Hub  
**Milestone**: M20  

## 1. Automated Re-Check Protocol
The platform re-evaluates all 5 human governance gates before any state-changing operation (activation, workflow execution, expansion, or resumption).

## 2. Re-Check Matrix & State Machine Rules
- **If any gate is `NOT_VERIFIED`**: Recommendation defaults to `PILOT PAUSE RECOMMENDATION`. Live activation remains blocked.
- **If any gate is `EXPIRED`**: Recommendation transitions to `PILOT PAUSE RECOMMENDATION`. Integration status shifts to `SUSPENDED`.
- **If any gate is `REJECTED`**: Direct transition to `APPROVED` is forbidden. Gate must transition through `PENDING` for formal re-review.
- **If 100% of gates are `APPROVED`**: Status becomes `PILOT ACTIVATION READY` (`FIRST_PATIENT_READY`).
