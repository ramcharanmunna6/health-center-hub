# M23 Incident Response & Operational Suspension Runbook

## 1. Operational Control Matrix

| Intervention | Trigger Condition | Execution Authority | System Action | Data Action |
| :--- | :--- | :--- | :--- | :--- |
| **PAUSE** | Anomaly investigation / safety check | `HOSPITAL_ADMIN`, `SYSTEM_ADMIN` | Freeze new enrollment & adapter traffic | Retain 100% data intact |
| **SUSPEND** | Critical safety alert or missing gate | `HOSPITAL_ADMIN`, `SYSTEM_ADMIN` | Set status `SUSPENDED`, disable integrations | Retain 100% data intact |
| **STOP ENROLLMENT** | Cohort capacity or consent audit | `HOSPITAL_ADMIN` | Lock enrollment endpoint | Retain 100% data intact |
| **ROLLBACK** | Governance level escalation failure | `HOSPITAL_ADMIN`, `SYSTEM_ADMIN` | Revert level to `LEVEL_0` | Retain 100% data intact |
| **RESUME** | All gates re-verified post-pause | `HOSPITAL_ADMIN`, `SYSTEM_ADMIN` | Re-evaluate gates; set status `ACTIVE` | Retain 100% data intact |
| **CLOSE** | Trial completion / termination | `HOSPITAL_ADMIN`, `SYSTEM_ADMIN` | Set status `CLOSED`, freeze adapters | Retain 100% data intact |

> [!CAUTION]
> All operational interventions execute without destructive deletion. No patient records, medical charts, consent histories, or audit logs are deleted.
