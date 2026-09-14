# M23 Controlled Pilot Activation Protocol & Guardrails

## 1. Governance Principles & Strict Rules
1. **Zero Synthetic Approvals**: The software will NEVER fabricate, mock, or assume approvals for any of the 5 real-world governance gates.
2. **Server-Side Enforcement**: All activation prerequisites are evaluated server-side. Client-side state overrides are rejected.
3. **No Automatic Activation**: Pilot status remains `PILOT ACTIVATION BLOCKED` until an authorized human operator explicitly triggers activation after all gates are verified.

## 2. Server-Side Activation Sequence

```
[Request Received] ──► [Verify Scope & RBAC] ──► [Evaluate 5 Gates] ──► [Verify Environment Safety]
                                                                                │
                                                                                ▼
[Transition to ACTIVE] ◄── [Audit Log Event] ◄── [Confirm Human Approval] ◄── [Verify SSRF & Adapters]
```

## 3. Atomic Failure Protocol
If any single condition fails during the 11-step activation sequence:
- Overall status remains `PILOT ACTIVATION BLOCKED`.
- Integration state remains `DISABLED_BY_DEFAULT`.
- An audit event `PILOT_ACTIVATION_BLOCKED` is emitted with the complete list of blocking reasons.
- No partial or temporary activation is allowed.
