# M24 Governance Re-Check & Automatic Pause Rules

## 1. Periodic Re-Check Protocol
At scheduled operational review dates (or when an approval status changes), `PilotOperationsService` re-evaluates all 5 real-world governance approval gates.

## 2. Revocation & Expiration Rules

```
                      +-----------------------------------+
                      |   Governance Gate Re-Check Event  |
                      +-----------------+-----------------+
                                        |
                 +----------------------+----------------------+
                 |                                             |
     [All 5 Gates Active]                         [Any Gate Revoked/Expired]
                 |                                             |
                 v                                             v
    +-------------------------+                   +-------------------------+
    | Maintain Readiness      |                   | Automatic Operational   |
    | State Intact            |                   | State Transition: PAUSED|
    +-------------------------+                   +-------------------------+
```

> [!CAUTION]
> An expired or revoked approval will **NEVER** automatically extend or remain active. The system automatically transitions pilot state to `PAUSED` and freezes integration adapters.
