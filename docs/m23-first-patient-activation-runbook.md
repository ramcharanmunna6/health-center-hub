# M23 First-Patient Activation Runbook

## 1. Executive Summary & Objective
This runbook defines the operational procedures for evaluating controlled-pilot activation readiness and executing the first-patient gate for Health Center Hub.

> [!IMPORTANT]
> **Software Readiness vs. Real-World Approval**: Software readiness telemetry (`SOFTWARE_METRIC`) indicates technical capability. Real-world activation strictly requires all 5 governance approval gates (`EXECUTIVE_SPONSOR`, `LEGAL_DSA_DPA`, `DPO_PRIVACY`, `CLINICAL_GOVERNANCE`, `DBA_BACKUP_RECOVERY`) to be signed off by human stakeholders.

## 2. Pre-Activation Checklist & Verification Sequence

```
                     +-----------------------------------+
                     |  Authorized Operator Activation   |
                     |  Request Submission               |
                     +-----------------+-----------------+
                                       |
                     +-----------------v-----------------+
                     | 1. Hospital Scope Verification    |
                     +-----------------v-----------------+
                     | 2. 5 Real-World Gates Verification|
                     +-----------------v-----------------+
                     | 3. Operational Readiness Check    |
                     +-----------------v-----------------+
                     | 4. Integration Safety & SSRF Check|
                     +-----------------v-----------------+
                     | 5. Backup & Recovery Log Check    |
                     +-----------------v-----------------+
                     | 6. Monitoring & Incident Controls |
                     +-----------------v-----------------+
                     | 7. Final Authorization Check      |
                     +-----------------+-----------------+
                                       |
                   +-------------------+-------------------+
                   |                                       |
          [Any Gate Unverified]                 [All Gates Verified]
                   |                                       |
                   v                                       v
         +-------------------+                   +-------------------+
         | State: BLOCKED    |                   | Human Confirmation|
         | Log Audit Event   |                   | Audit Action      |
         +-------------------+                   +---------+---------+
                                                           |
                                                           v
                                                 +-------------------+
                                                 | State: ACTIVE     |
                                                 +-------------------+
```

## 3. Mandatory Steps for Activation

### Step 1: Query Activation Readiness Endpoint
```http
GET /api/v1/interoperability/pilot/activation/readiness?hospitalId=hosp-001
Authorization: Bearer <JWT_TOKEN>
```
Expected output if gates remain unverified:
- `status`: `"PILOT ACTIVATION BLOCKED"`
- `readinessState`: `"NOT_READY"`
- `isAllFiveGatesVerified`: `false`

### Step 2: Formal Activation Request (Human Action Only)
If and only if all 5 gates are verified (`status: "READY_FOR_ACTIVATION"`), an authorized operator (`HOSPITAL_ADMIN` or `SYSTEM_ADMIN`) submits:
```http
POST /api/v1/interoperability/pilot/activation/request
Content-Type: application/json
Authorization: Bearer <ADMIN_JWT_TOKEN>

{
  "hospitalId": "hosp-001",
  "integrationId": "int-001"
}
```

### Step 3: Post-Activation Operational Monitoring
Monitor telemetry metrics at `GET /api/v1/interoperability/pilot/metrics` to ensure zero activation failures or unauthorized access attempts occur.
