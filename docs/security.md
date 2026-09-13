# Security Model — Health Center Hub (Milestone 10 Production Hardening)

Security is the primary foundational priority of Health Center Hub.

---

## 🔒 Core Security Principles

1. **Passwords**: Hashed using `bcrypt` (salt rounds: 10). Plain-text passwords are NEVER logged, stored, or exposed. Enforces password strength policy (minimum 8 characters with required letters and numbers).
2. **Account Enumeration Protection**: Authentication and password reset endpoints return uniform response messages regardless of account existence.
3. **Password Reset Architecture**: Uses short-lived (15-minute) JWT tokens with specific purpose verification (`purpose: PASSWORD_RESET`).
4. **Tokens & JWT**: Authentication uses JSON Web Tokens (JWT) signed with server secret (`JWT_SECRET`).
5. **Role-Based Access Control (RBAC)**: Restricts endpoints by user role (`@Roles(UserRole.PATIENT)`, `@Roles(UserRole.DOCTOR)`, `@Roles(UserRole.HOSPITAL_ADMIN)`, `@Roles(UserRole.HOSPITAL_STAFF)`, `@Roles(UserRole.CAREGIVER)`).
6. **Data & Tenant Isolation**: Patients can ONLY view their own records. Doctors and caregivers require active consent grants or approved referral scopes evaluated dynamically server-side.
7. **Private Health Locker**: Uploaded medical files are stored in private storage (`FILE_STORAGE_PATH`) outside public web root with random UUID filenames. Access requires authenticated ownership/consent verification.
8. **Audit Trails**: Sensitive operations are recorded with timestamps, actor IDs, actions, resources, and `X-Request-Id` correlation tokens.
9. **Secrets & Environment Separation**: Production secrets are managed strictly via environment variables. Real secrets are never committed to version control.
