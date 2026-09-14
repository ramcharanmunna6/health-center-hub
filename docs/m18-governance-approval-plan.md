# M18 Governance Approval & Activation Plan

## Overview
This document specifies the operational governance workflow and strict state transitions for verifying the 5 required pilot approval gates prior to First-Patient Gate evaluation and controlled activation.

---

## Controlled State Transitions
```
   [ NOT_VERIFIED ]  (Default Baseline State)
          │
          ▼
     [ PENDING ]     (Under Formal Stakeholder Review)
      │       │
      │       ▼
      │  [ REJECTED ] (Governance Review Denied)
      ▼
  [ APPROVED ]       (Formal Execution Evidence Recorded)
      │
      ▼
  [ EXPIRED ]        (Time-bound Validity Exceeded)
```

### Transition Rules
1. **No Auto-Approval**: M18 strictly preserves `NOT_VERIFIED` baseline until explicit stakeholder sign-off.
2. **Rejection Safeguard**: Direct transition from `REJECTED` to `APPROVED` is forbidden. A rejected gate must transition to `PENDING` for a new review.
3. **Expiry Safeguard**: Expired approval gates dynamically block First-Patient Gate evaluation until re-verified.
