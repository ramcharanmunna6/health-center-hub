# Milestone 20 — Controlled Pilot Operations & Measurement Plan

**Project**: Health Center Hub  
**Milestone**: M20  
**Status**: OPERATIONAL EVALUATION ACTIVE  
**Evaluation Engine**: `PilotEvaluationService`  

## 1. Executive Summary
Milestone 20 establishes the operational evaluation and measurement framework for Health Center Hub.

It collects PHI-sanitized aggregate telemetry across 13 evaluation dimensions to support authorized human stakeholder decisions regarding pilot outcome (`CONTINUE`, `PAUSE`, `EXPAND`, `ROLL BACK`, or `CLOSE`).

## 2. Operating Window & Boundary Safety
- **Operating Window**: 30-day evaluation interval tracked per approved hospital integration.
- **Automatic Boundary Checks**: The system continuously monitors pilot expiry, approval validity, integration status, and kill-switch states.
- **Expiry Behavior**: Any expired governance sign-off or integration revocation immediately shifts recommendation status to `PILOT PAUSE RECOMMENDATION`.

## 3. Human Decision Supremacy
- **Advisory Engine**: The decision recommendation algorithm generates aggregate advisory reports.
- **No Automatic Expansion**: Software algorithms CANNOT automatically expand pilot cohorts, activate new hospital entities, or alter production database schemas.
- **Human Authority**: Continuation, expansion, pause, rollback, or closure decisions strictly require explicit human steering committee authorization.
