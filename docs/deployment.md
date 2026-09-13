# Health Center Hub — Deployment & Infrastructure Architecture (Milestone 10)

## 1. Deployment Topology Diagram

```text
                           Internet
                              │
                        HTTPS (TLS 1.3)
                              │
                    Reverse Proxy / WAF
                   (Nginx / Cloud Flare)
                              │
            ┌─────────────────┴─────────────────┐
            │                                   │
  Frontend (Next.js 14)               Backend API (NestJS)
     Port 3000                           Port 4000
            │                                   │
            └─────────────────┬─────────────────┘
                              │
                   PostgreSQL Database (Port 5432)
                              │
                Private File Storage (Health Locker)
```

---

## 2. Security Headers & CORS Policy

- **CORS Configuration**: Restricted strictly to authorized frontend origins (`FRONTEND_URL`). Wildcard `*` is forbidden for production/pilot deployments.
- **Security Headers**:
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `X-Request-Id`: Preserved for correlation.

---

## 3. Storage & Isolation

- **Health Locker Files**: Stored in `./uploads/private` outside public web root with random UUID filenames. Direct file paths are NEVER exposed to clients. Access requires signed JWT with verified ownership or active consent.
- **Database Access**: PostgreSQL connection uses least-privilege DB user. Direct public internet access to port 5432 is disabled.
