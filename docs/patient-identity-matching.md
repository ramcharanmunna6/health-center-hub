# Health Center Hub — Patient Identity Matching

## Identity Matching Algorithm

Patient Identity Matching uses a multi-attribute algorithm to evaluate candidates and prevent duplicate account creation or cross-patient data contamination.

### Attribute Weights

- **Verified External Identifier Mapping**: 100% Match (`HIGH`)
- **Phone Number Match**: +40 points
- **Email Address Match**: +35 points
- **Date of Birth Match**: +25 points
- **Full Name Exact Match**: +10 points

### Confidence Tiers

- **HIGH (Score >= 80)**: Verified identity match. Automatic mapping association permitted.
- **MEDIUM (Score 50–79)**: Potential match requiring multi-factor patient verification.
- **LOW (Score 25–49)**: Weak match. Manual patient confirmation required.
- **UNMATCHED (Score < 25)**: No match found. Pending identity link created.

## Auditability

All identity match attempts, confirmations, and rejections produce immutable audit logs with `correlationId` tracking.
