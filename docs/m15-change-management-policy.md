# HEALTH CENTER HUB — M15 CHANGE MANAGEMENT & RELEASE POLICY

> [!IMPORTANT]
> **POLICY MANDATE**: This document establishes the formal change control procedures, milestone tagging conventions, and rollback protocols for Health Center Hub.

---

## 1. Verified Milestone Tagging Baseline

Health Center Hub maintains an immutable Git milestone tagging history:
- **`m12-pilot-ready`**: Initial pilot readiness baseline.
- **`supabase-baseline`**: Frozen Supabase PostgreSQL baseline (Commit `9abe8c44486b89021d830661e4954435c7876e60`).
- **`m13.1-complete`**: Infrastructure & Reliability Foundation (Commit `607b45ea786fe7dafd1681f75cdc4a63f762fdef`).
- **`m13.2-complete`**: Observability & Pilot Monitoring (Commit `3f6f10eff0b5cb7558edf043f7f165eecbb94fed`).
- **`m14-complete`**: Automated Pilot Alerting & Incident Response Webhooks (Commit `f9408e6b5b529aae6dc2c6580ed96ceee7a01a8f`).

---

## 2. Change Control Requirements

1. **Pre-Commit Verification**:
   - 100% of unit and security tests must pass (`680 / 680`).
   - Both NestJS backend (`nest build`) and Next.js frontend (`next build`) must compile cleanly.
   - Zero SQLite dependencies permitted.
   - Zero `.env` files or secrets permitted in Git status.

2. **Database Schema Changes**:
   - Any modification to `schema.prisma` requires prior approval, explicit justification, non-destructive migration execution (`prisma db push`), and test validation.

3. **Rollback Strategy**:
   - In the event of a critical pilot defect, operators can check out the preceding verified milestone tag (e.g. `m14-complete` or `m13.2-complete`) without data loss.
