-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'PATIENT',
    "isMfaEnabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "patients" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "dateOfBirth" TIMESTAMP(3) NOT NULL,
    "gender" TEXT NOT NULL,
    "bloodGroup" TEXT,
    "phone" TEXT NOT NULL,
    "address" TEXT,
    "emergencyContact" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "patients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospitals" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hospitals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doctors" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "specialization" TEXT NOT NULL,
    "licenseNumber" TEXT NOT NULL,
    "department" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "doctors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital_staff" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "department" TEXT NOT NULL,
    "roleTitle" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hospital_staff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointments" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "department" TEXT NOT NULL,
    "appointmentDate" TIMESTAMP(3) NOT NULL,
    "slotTime" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "reason" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "medical_records" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'CONSULTATION',
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "clinicalNotes" TEXT,
    "recordDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "medical_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'OTHER',
    "title" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "uploadedBy" TEXT NOT NULL,
    "hospitalId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prescriptions" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "prescriptionDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "followUpDate" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "prescriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prescription_medications" (
    "id" TEXT NOT NULL,
    "prescriptionId" TEXT NOT NULL,
    "medicineName" TEXT NOT NULL,
    "dosage" TEXT NOT NULL,
    "frequency" TEXT NOT NULL,
    "duration" TEXT NOT NULL,
    "instructions" TEXT,

    CONSTRAINT "prescription_medications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "access_requests" (
    "id" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "requestedScopes" TEXT NOT NULL,
    "duration" TEXT NOT NULL,
    "customExpiresAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "access_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consents" (
    "id" TEXT NOT NULL,
    "accessRequestId" TEXT,
    "patientId" TEXT NOT NULL,
    "requestingHospitalId" TEXT NOT NULL,
    "requestingDoctorId" TEXT NOT NULL,
    "grantedScopes" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "consents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "emergency_profiles" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "criticalAllergies" TEXT,
    "importantConditions" TEXT,
    "criticalMedications" TEXT,
    "emergencyContactName" TEXT,
    "emergencyContactPhone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "emergency_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "referrals" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "referringDoctorId" TEXT NOT NULL,
    "sendingHospitalId" TEXT NOT NULL,
    "receivingHospitalId" TEXT NOT NULL,
    "receivingDoctorId" TEXT,
    "receivingDepartment" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'ROUTINE',
    "clinicalReason" TEXT NOT NULL,
    "requestedScopes" TEXT NOT NULL,
    "approvedScopes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING_PATIENT_APPROVAL',
    "patientApprovedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "referrals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'ACCESS_REQUEST',
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "linkUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "role" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "details" TEXT,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_interactions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "resourceId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'SUCCESS',
    "provider" TEXT NOT NULL DEFAULT 'DEMO_AI',
    "language" TEXT NOT NULL DEFAULT 'en',
    "disclaimer" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_interactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "caregiver_access" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "caregiverUserId" TEXT NOT NULL,
    "invitedByUserId" TEXT NOT NULL,
    "relationshipType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "grantedScopes" TEXT NOT NULL,
    "duration" TEXT,
    "invitationEmail" TEXT,
    "invitationPhone" TEXT,
    "invitationToken" TEXT,
    "grantedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "caregiver_access_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departments" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doctor_schedules" (
    "id" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "departmentId" TEXT,
    "scheduleDate" TIMESTAMP(3) NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "slotDuration" INTEGER NOT NULL DEFAULT 15,
    "maxAppointments" INTEGER NOT NULL DEFAULT 20,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "doctor_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "queue_entries" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "departmentId" TEXT,
    "doctorId" TEXT,
    "appointmentId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "tokenNumber" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "status" TEXT NOT NULL DEFAULT 'WAITING',
    "checkInTime" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "calledTime" TIMESTAMP(3),
    "serviceStartTime" TIMESTAMP(3),
    "serviceEndTime" TIMESTAMP(3),
    "estimatedWaitMinutes" INTEGER NOT NULL DEFAULT 15,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "queue_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital_resources" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "departmentId" TEXT,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'BED',
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "capacity" INTEGER NOT NULL DEFAULT 1,
    "availableCount" INTEGER NOT NULL DEFAULT 1,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hospital_resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital_verifications" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewedBy" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hospital_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hospital_integrations" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "integrationType" TEXT NOT NULL DEFAULT 'OTHER',
    "adapterType" TEXT NOT NULL DEFAULT 'DEMO',
    "environment" TEXT NOT NULL DEFAULT 'DEMO',
    "baseUrl" TEXT,
    "authConfig" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "healthStatus" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "lastHealthCheckAt" TIMESTAMP(3),
    "healthCheckDetails" TEXT,
    "supportedCapabilities" TEXT,
    "lastCapabilityCheckAt" TIMESTAMP(3),
    "isPilotApproved" BOOLEAN NOT NULL DEFAULT false,
    "pilotApprovedBy" TEXT,
    "pilotApprovedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "activatedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hospital_integrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "external_identifiers" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "integrationId" TEXT,
    "entityType" TEXT NOT NULL,
    "internalEntityId" TEXT NOT NULL,
    "externalSystem" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "verificationStatus" TEXT NOT NULL DEFAULT 'VERIFIED',
    "confidenceScore" TEXT NOT NULL DEFAULT 'HIGH',
    "matchingSignals" TEXT,
    "verifiedBy" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "external_identifiers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "external_consents" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "externalOrganizationId" TEXT NOT NULL,
    "grantedScopes" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "external_consents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "imported_record_provenances" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "sourceOrganizationId" TEXT NOT NULL,
    "integrationId" TEXT,
    "resourceType" TEXT NOT NULL,
    "externalResourceId" TEXT NOT NULL,
    "internalEntityId" TEXT NOT NULL,
    "internalEntityType" TEXT NOT NULL,
    "importStatus" TEXT NOT NULL DEFAULT 'COMPLETED',
    "correlationId" TEXT,
    "dataHash" TEXT,
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "imported_record_provenances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fhir_import_requests" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "integrationId" TEXT,
    "targetPatientId" TEXT NOT NULL,
    "externalPatientId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "purpose" TEXT NOT NULL DEFAULT 'Continuing treatment',
    "requestedResources" TEXT,
    "requestedScopes" TEXT,
    "resourceCount" INTEGER NOT NULL DEFAULT 0,
    "importedCount" INTEGER NOT NULL DEFAULT 0,
    "rejectedCount" INTEGER NOT NULL DEFAULT 0,
    "failureReason" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fhir_import_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fhir_export_requests" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "targetOrganizationId" TEXT NOT NULL,
    "integrationId" TEXT,
    "targetExternalPatientId" TEXT,
    "identityLinkId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "purpose" TEXT NOT NULL DEFAULT 'External sharing',
    "requestedScopes" TEXT NOT NULL,
    "resourceTypes" TEXT,
    "resourceCount" INTEGER NOT NULL DEFAULT 0,
    "exportedCount" INTEGER NOT NULL DEFAULT 0,
    "rejectedCount" INTEGER NOT NULL DEFAULT 0,
    "failureReason" TEXT,
    "rejectionReason" TEXT,
    "receiptId" TEXT,
    "deliveredAt" TIMESTAMP(3),
    "preparedBundlePayload" TEXT,
    "createdBy" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fhir_export_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pilot_cohort_enrollments" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ENROLLED',
    "enrolledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "enrolledBy" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pilot_cohort_enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "incidents" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT,
    "ruleId" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "title" TEXT NOT NULL,
    "safeSummary" TEXT NOT NULL,
    "correlationId" TEXT,
    "deduplicationKey" TEXT NOT NULL,
    "firstDetectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastDetectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acknowledgedAt" TIMESTAMP(3),
    "acknowledgedBy" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "resolvedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "incidents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_destinations" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "destinationType" TEXT NOT NULL DEFAULT 'DEMO',
    "environment" TEXT NOT NULL DEFAULT 'DEMO',
    "hospitalId" TEXT,
    "url" TEXT NOT NULL,
    "secretHash" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "webhook_destinations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_delivery_logs" (
    "id" TEXT NOT NULL,
    "destinationId" TEXT NOT NULL,
    "incidentId" TEXT,
    "eventType" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "lastStatusCode" INTEGER,
    "failureReason" TEXT,
    "deliveredAt" TIMESTAMP(3),
    "nextRetryAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "webhook_delivery_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_gates" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "gateKey" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'NOT_VERIFIED',
    "submittedAt" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "reviewerRef" TEXT,
    "evidenceRef" TEXT,
    "expiresAt" TIMESTAMP(3),
    "safeNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_gates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_evidence" (
    "id" TEXT NOT NULL,
    "gateId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "gateKey" TEXT NOT NULL,
    "evidenceType" TEXT NOT NULL,
    "submittedBy" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verificationStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "verifiedBy" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "safeDescription" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "patient_vitals" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "valueNumeric" DOUBLE PRECISION,
    "valueText" TEXT,
    "unit" TEXT NOT NULL,
    "loincCode" TEXT,
    "snomedCode" TEXT,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recordedBy" TEXT NOT NULL DEFAULT 'PATIENT',
    "recorderId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NORMAL',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "patient_vitals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vital_threshold_rules" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "vitalType" TEXT NOT NULL,
    "minNormal" DOUBLE PRECISION,
    "maxNormal" DOUBLE PRECISION,
    "minCritical" DOUBLE PRECISION,
    "maxCritical" DOUBLE PRECISION,
    "unit" TEXT NOT NULL,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vital_threshold_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "medication_adherence_logs" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "prescriptionId" TEXT,
    "medicationName" TEXT NOT NULL,
    "scheduledTime" TIMESTAMP(3) NOT NULL,
    "takenAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'TAKEN',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "medication_adherence_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinical_adverse_events" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "reporterId" TEXT NOT NULL,
    "reporterRole" TEXT NOT NULL DEFAULT 'PATIENT',
    "suspectMedication" TEXT,
    "vitalCorrelationType" TEXT,
    "vitalCorrelationValue" TEXT,
    "severity" TEXT NOT NULL DEFAULT 'MODERATE',
    "status" TEXT NOT NULL DEFAULT 'REPORTED',
    "description" TEXT NOT NULL,
    "resolutionNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clinical_adverse_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "drug_vital_interaction_rules" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "drugKeyword" TEXT NOT NULL,
    "vitalType" TEXT NOT NULL,
    "conditionOperator" TEXT NOT NULL DEFAULT 'LT',
    "thresholdValue" DOUBLE PRECISION NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'HIGH',
    "clinicalWarning" TEXT NOT NULL,
    "recommendation" TEXT NOT NULL,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "drug_vital_interaction_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cds_alert_logs" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "prescriptionId" TEXT,
    "vitalRecordId" TEXT,
    "alertType" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'HIGH',
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "recommendation" TEXT NOT NULL,
    "acknowledged" BOOLEAN NOT NULL DEFAULT false,
    "acknowledgedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cds_alert_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinical_consultations" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "clinicianUserId" TEXT NOT NULL,
    "clinicianRole" TEXT NOT NULL DEFAULT 'DOCTOR',
    "reasonForVisit" TEXT NOT NULL,
    "summaryText" TEXT NOT NULL,
    "isAiGenerated" BOOLEAN NOT NULL DEFAULT true,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "finalizedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clinical_consultations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinical_note_drafts" (
    "id" TEXT NOT NULL,
    "consultationId" TEXT,
    "patientId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "authorUserId" TEXT NOT NULL,
    "chiefConcern" TEXT NOT NULL,
    "historyPresentIllness" TEXT,
    "medicationReview" TEXT,
    "vitalSignsSummary" TEXT,
    "assessmentDraft" TEXT NOT NULL,
    "planDraft" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'AI_DRAFT',
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clinical_note_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "care_plans" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "authorUserId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PROPOSED',
    "proposedByAi" BOOLEAN NOT NULL DEFAULT true,
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "reviewDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "care_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "care_plan_tasks" (
    "id" TEXT NOT NULL,
    "carePlanId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT NOT NULL DEFAULT 'MONITORING',
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "responsibleRole" TEXT NOT NULL DEFAULT 'PATIENT',
    "dueDate" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "completedAt" TIMESTAMP(3),
    "completedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "care_plan_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinical_risk_assessments" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "evaluatedBy" TEXT NOT NULL DEFAULT 'SYSTEM_ENGINE',
    "news2Score" INTEGER NOT NULL DEFAULT 0,
    "mewsScore" INTEGER NOT NULL DEFAULT 0,
    "riskCategory" TEXT NOT NULL DEFAULT 'LOW',
    "contributingFactors" TEXT NOT NULL,
    "recommendedAction" TEXT NOT NULL,
    "isEscalated" BOOLEAN NOT NULL DEFAULT false,
    "escalatedAt" TIMESTAMP(3),
    "acknowledgedBy" TEXT,
    "acknowledgedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clinical_risk_assessments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinical_escalation_protocols" (
    "id" TEXT NOT NULL,
    "riskAssessmentId" TEXT,
    "patientId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "triggerReason" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'HIGH',
    "targetRole" TEXT NOT NULL DEFAULT 'DOCTOR',
    "actionStatus" TEXT NOT NULL DEFAULT 'ACTIVE',
    "actionNotes" TEXT,
    "resolvedBy" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clinical_escalation_protocols_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "safety_remediation_tasks" (
    "id" TEXT NOT NULL,
    "patientId" TEXT,
    "hospitalId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL DEFAULT 'CDS_ALERT',
    "sourceId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "riskCategory" TEXT NOT NULL DEFAULT 'HIGH',
    "assignedRole" TEXT NOT NULL DEFAULT 'DOCTOR',
    "assignedUserId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DETECTED',
    "acknowledgedBy" TEXT,
    "acknowledgedAt" TIMESTAMP(3),
    "completedBy" TEXT,
    "completedAt" TIMESTAMP(3),
    "verifiedBy" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "verificationNotes" TEXT,
    "resolvedBy" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "dueDate" TIMESTAMP(3),
    "isOverdue" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "safety_remediation_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinical_shift_handovers" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "shiftType" TEXT NOT NULL DEFAULT 'DAY_TO_NIGHT',
    "outgoingUserId" TEXT NOT NULL,
    "outgoingRole" TEXT NOT NULL,
    "incomingUserId" TEXT,
    "incomingRole" TEXT DEFAULT 'DOCTOR',
    "handoverSummary" TEXT NOT NULL,
    "unresolvedTaskIds" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'CREATED',
    "signedAt" TIMESTAMP(3),
    "acknowledgedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clinical_shift_handovers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_evidence_packages" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "packageVersion" TEXT NOT NULL DEFAULT '1.0.0',
    "generatedBy" TEXT NOT NULL,
    "packageScope" TEXT NOT NULL DEFAULT 'SAFETY_REMEDIATION_SUMMARY',
    "itemCount" INTEGER NOT NULL DEFAULT 0,
    "packageDataJson" TEXT NOT NULL,
    "checksumSha256" TEXT NOT NULL,
    "governanceReviewStatus" TEXT NOT NULL DEFAULT 'READY_FOR_REVIEW',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_evidence_packages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_verification_results" (
    "id" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "verifiedBy" TEXT NOT NULL,
    "verifiedRole" TEXT NOT NULL,
    "checksumStatus" TEXT NOT NULL DEFAULT 'VALID',
    "calculatedChecksum" TEXT NOT NULL,
    "storedChecksum" TEXT NOT NULL,
    "readinessState" TEXT NOT NULL DEFAULT 'READY_FOR_HUMAN_REVIEW',
    "evidenceMatrixJson" TEXT NOT NULL,
    "missingEvidenceList" TEXT NOT NULL,
    "conflictNotes" TEXT,
    "verificationTimestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_verification_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "compliance_inspection_reports" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "packageId" TEXT,
    "reportScope" TEXT NOT NULL DEFAULT 'GOVERNANCE_READINESS_INSPECTION',
    "generatedBy" TEXT NOT NULL,
    "overallReadiness" TEXT NOT NULL DEFAULT 'READY_FOR_HUMAN_REVIEW',
    "integrityResult" TEXT NOT NULL DEFAULT 'VALID',
    "fiveGateStatusJson" TEXT NOT NULL,
    "humanReviewRequired" BOOLEAN NOT NULL DEFAULT true,
    "reportMetadataJson" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "compliance_inspection_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_reviews" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "gateKey" TEXT NOT NULL,
    "reviewStatus" TEXT NOT NULL DEFAULT 'NOT_STARTED',
    "assignedReviewerId" TEXT,
    "assignedReviewerRole" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_review_findings" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "gateKey" TEXT NOT NULL,
    "findingType" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "details" TEXT,
    "createdById" TEXT NOT NULL,
    "createdByRole" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "governance_review_findings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_evidence_requests" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "gateKey" TEXT NOT NULL,
    "requestDescription" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "requestedByRole" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "evidenceReference" TEXT,
    "fulfilledById" TEXT,
    "fulfilledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_evidence_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_signoffs" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "gateKey" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "rationale" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "reviewerRole" TEXT NOT NULL,
    "checksumAtSignoff" TEXT NOT NULL,
    "revalidatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "m25TransitionStatus" TEXT NOT NULL DEFAULT 'M25_UPDATED',
    "auditReference" TEXT NOT NULL,
    "signedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "governance_signoffs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_decision_integrity_checks" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "reviewId" TEXT,
    "packageId" TEXT NOT NULL,
    "gateKey" TEXT NOT NULL,
    "checkedBy" TEXT NOT NULL,
    "checkedRole" TEXT NOT NULL,
    "overallIntegrity" TEXT NOT NULL DEFAULT 'PASS',
    "preconditionsJson" TEXT NOT NULL,
    "blockingReasonsJson" TEXT NOT NULL,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "governance_decision_integrity_checks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_readiness_snapshots" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "calculatedBy" TEXT NOT NULL,
    "readinessState" TEXT NOT NULL DEFAULT 'NOT_READY',
    "fiveGateSummaryJson" TEXT NOT NULL,
    "technicalPrerequisitesJson" TEXT NOT NULL,
    "blockingConditionsJson" TEXT NOT NULL,
    "calculatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "governance_readiness_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_decision_ledger_entries" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "gateKey" TEXT NOT NULL,
    "currentStatus" TEXT NOT NULL DEFAULT 'NOT_STARTED',
    "reviewId" TEXT,
    "packageId" TEXT,
    "reviewerId" TEXT,
    "reviewerRole" TEXT,
    "decision" TEXT,
    "decisionTimestamp" TIMESTAMP(3),
    "checksumResult" TEXT NOT NULL DEFAULT 'VALID',
    "freshnessStatus" TEXT NOT NULL DEFAULT 'FRESH',
    "expiryDate" TIMESTAMP(3),
    "revalidationStatus" TEXT NOT NULL DEFAULT 'CURRENT',
    "findingCount" INTEGER NOT NULL DEFAULT 0,
    "evidenceRequestCount" INTEGER NOT NULL DEFAULT 0,
    "decisionRationale" TEXT,
    "provenanceValid" BOOLEAN NOT NULL DEFAULT true,
    "conflictDetected" BOOLEAN NOT NULL DEFAULT false,
    "conflictDetails" TEXT,
    "ledgerVersion" INTEGER NOT NULL DEFAULT 1,
    "auditReference" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_decision_ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_evidence_change_events" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "gateKey" TEXT NOT NULL,
    "packageId" TEXT,
    "changeType" TEXT NOT NULL,
    "previousStateJson" TEXT,
    "currentStateJson" TEXT,
    "severity" TEXT NOT NULL DEFAULT 'HIGH',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "detectedBy" TEXT NOT NULL DEFAULT 'SYSTEM',
    "deduplicationKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_evidence_change_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_safety_freezes" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "freezeScope" TEXT NOT NULL,
    "affectedGateKey" TEXT,
    "reason" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'CRITICAL',
    "isFrozen" BOOLEAN NOT NULL DEFAULT true,
    "frozenBy" TEXT NOT NULL DEFAULT 'SYSTEM',
    "frozenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "releasedBy" TEXT,
    "releasedAt" TIMESTAMP(3),
    "releaseRationale" TEXT,
    "auditReference" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_safety_freezes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_revalidation_records" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "gateKey" TEXT NOT NULL,
    "reviewId" TEXT,
    "triggerEventId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'REVALIDATION_REQUIRED',
    "requestedBy" TEXT NOT NULL,
    "revalidatedBy" TEXT,
    "revalidatedRole" TEXT,
    "outcome" TEXT,
    "revalidationNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revalidatedAt" TIMESTAMP(3),

    CONSTRAINT "governance_revalidation_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_incidents" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "gateKey" TEXT NOT NULL,
    "sourceEventId" TEXT,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'HIGH',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "assignedOwnerId" TEXT,
    "assignedOwnerRole" TEXT,
    "acknowledgedBy" TEXT,
    "acknowledgedAt" TIMESTAMP(3),
    "isOverdue" BOOLEAN NOT NULL DEFAULT false,
    "isEscalated" BOOLEAN NOT NULL DEFAULT false,
    "escalationLevel" INTEGER NOT NULL DEFAULT 0,
    "slaDueAt" TIMESTAMP(3) NOT NULL,
    "resolutionSummary" TEXT,
    "resolvedBy" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "closedBy" TEXT,
    "closedAt" TIMESTAMP(3),
    "closureVerificationJson" TEXT,
    "deduplicationKey" TEXT NOT NULL,
    "auditReference" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_incidents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_incident_events" (
    "id" TEXT NOT NULL,
    "incidentId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorRole" TEXT NOT NULL,
    "detailsJson" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "governance_incident_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_early_warnings" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "governanceGate" TEXT NOT NULL,
    "warningType" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'WARNING',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "sourceType" TEXT NOT NULL,
    "sourceReference" TEXT,
    "metricValue" TEXT,
    "thresholdValue" TEXT,
    "trajectory" TEXT NOT NULL DEFAULT 'STABLE',
    "riskHorizon" TEXT NOT NULL DEFAULT '30D',
    "recommendedAction" TEXT NOT NULL,
    "responsibleArea" TEXT NOT NULL,
    "deduplicationKey" TEXT NOT NULL,
    "firstDetectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastDetectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "acknowledgedAt" TIMESTAMP(3),
    "acknowledgedBy" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "clearedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_early_warnings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_capas" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "governanceGate" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceReference" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "status" TEXT NOT NULL DEFAULT 'PROPOSED',
    "ownerId" TEXT,
    "ownerRole" TEXT,
    "proposedById" TEXT,
    "proposedByRole" TEXT,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "overdueAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "verificationAt" TIMESTAMP(3),
    "closureAt" TIMESTAMP(3),
    "deduplicationKey" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_capas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_capa_events" (
    "id" TEXT NOT NULL,
    "capaId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorRole" TEXT NOT NULL,
    "detailsJson" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "governance_capa_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_capa_evidences" (
    "id" TEXT NOT NULL,
    "capaId" TEXT NOT NULL,
    "evidenceDescription" TEXT NOT NULL,
    "evidenceReference" TEXT NOT NULL,
    "submittedBy" TEXT NOT NULL,
    "submittedRole" TEXT NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verificationState" TEXT NOT NULL DEFAULT 'PENDING',
    "verificationNotes" TEXT,
    "verifiedBy" TEXT,
    "verifiedRole" TEXT,
    "verifiedAt" TIMESTAMP(3),

    CONSTRAINT "governance_capa_evidences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_capa_effectiveness_reviews" (
    "id" TEXT NOT NULL,
    "capaId" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "rationale" TEXT NOT NULL,
    "reviewedBy" TEXT NOT NULL,
    "reviewedRole" TEXT NOT NULL,
    "reviewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reopenedCapaId" TEXT,

    CONSTRAINT "governance_capa_effectiveness_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_capa_effectiveness_assessments" (
    "id" TEXT NOT NULL,
    "capaId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "baselineWindow" TEXT NOT NULL DEFAULT '30D',
    "observationWindow" TEXT NOT NULL DEFAULT '30D',
    "baselineMetricValue" TEXT,
    "postMetricValue" TEXT,
    "changePercentage" DOUBLE PRECISION,
    "recurrenceCount" INTEGER NOT NULL DEFAULT 0,
    "recurrenceSeverity" TEXT NOT NULL DEFAULT 'NONE',
    "assessmentState" TEXT NOT NULL DEFAULT 'NOT_ASSESSED',
    "trajectory" TEXT NOT NULL DEFAULT 'STABLE',
    "recommendation" TEXT,
    "reopenRecommended" BOOLEAN NOT NULL DEFAULT false,
    "reviewedBy" TEXT,
    "reviewedRole" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "humanDecision" TEXT,
    "humanNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_capa_effectiveness_assessments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_improvement_opportunities" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "governanceGate" TEXT NOT NULL DEFAULT 'ALL',
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceReference" TEXT,
    "status" TEXT NOT NULL DEFAULT 'IDENTIFIED',
    "severity" TEXT NOT NULL DEFAULT 'MEDIUM',
    "deduplicationKey" TEXT NOT NULL,
    "systemicReviewRecommended" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_improvement_opportunities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_root_cause_reviews" (
    "id" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "theme" TEXT NOT NULL,
    "contributingFactors" TEXT NOT NULL,
    "suspectedFactors" TEXT,
    "rejectedHypotheses" TEXT,
    "reviewNotes" TEXT NOT NULL,
    "reviewedBy" TEXT NOT NULL,
    "reviewedRole" TEXT NOT NULL,
    "reviewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "governance_root_cause_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_improvement_plans" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "opportunityId" TEXT,
    "governanceGate" TEXT NOT NULL DEFAULT 'ALL',
    "title" TEXT NOT NULL,
    "objective" TEXT NOT NULL,
    "problemStatement" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "status" TEXT NOT NULL DEFAULT 'PLAN_PROPOSED',
    "ownerId" TEXT,
    "ownerRole" TEXT,
    "proposedById" TEXT NOT NULL,
    "proposedByRole" TEXT NOT NULL,
    "approvedById" TEXT,
    "approvedByRole" TEXT,
    "approvedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "targetDate" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_improvement_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_improvement_tasks" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "ownerId" TEXT,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "evidenceRequirement" TEXT,
    "evidenceSubmitted" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "verifiedBy" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_improvement_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_control_validations" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "controlName" TEXT NOT NULL,
    "baselineMetricValue" TEXT,
    "currentMetricValue" TEXT,
    "changePercentage" DOUBLE PRECISION,
    "observationPeriodDays" INTEGER NOT NULL DEFAULT 30,
    "validationState" TEXT NOT NULL DEFAULT 'NOT_VALIDATED',
    "validatedBy" TEXT,
    "validatedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_control_validations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_institutional_lessons" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "governanceGate" TEXT NOT NULL DEFAULT 'ALL',
    "title" TEXT NOT NULL,
    "lesson" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceReference" TEXT,
    "contributingFactors" TEXT,
    "preventiveRecommendation" TEXT NOT NULL,
    "applicability" TEXT NOT NULL DEFAULT 'GENERAL',
    "createdBy" TEXT NOT NULL,
    "reviewedBy" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_institutional_lessons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_controls" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "owner" TEXT,
    "gate" TEXT NOT NULL DEFAULT 'ALL',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "criticality" TEXT NOT NULL DEFAULT 'MEDIUM',
    "targetMaturity" TEXT NOT NULL DEFAULT 'LEVEL_3_MONITORED',
    "currentMaturity" TEXT NOT NULL DEFAULT 'LEVEL_1_DEFINED',
    "currentHealth" TEXT NOT NULL DEFAULT 'HEALTHY',
    "evidenceFreshness" TEXT NOT NULL DEFAULT 'CURRENT',
    "reviewIntervalDays" INTEGER NOT NULL DEFAULT 30,
    "lastReviewedAt" TIMESTAMP(3),
    "nextReviewAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_controls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_control_evidences" (
    "id" TEXT NOT NULL,
    "controlId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceReference" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "verifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "freshnessStatus" TEXT NOT NULL DEFAULT 'CURRENT',
    "verifiedBy" TEXT NOT NULL,
    "verifiedRole" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "governance_control_evidences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_control_assessments" (
    "id" TEXT NOT NULL,
    "controlId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "assessedMaturity" TEXT NOT NULL,
    "assessedHealth" TEXT NOT NULL,
    "evidenceCount" INTEGER NOT NULL DEFAULT 0,
    "openGapCount" INTEGER NOT NULL DEFAULT 0,
    "rationale" TEXT NOT NULL,
    "assessedBy" TEXT NOT NULL DEFAULT 'SYSTEM_DETERMINISTIC',
    "assessedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "governance_control_assessments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_assurance_gaps" (
    "id" TEXT NOT NULL,
    "controlId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "gate" TEXT NOT NULL DEFAULT 'ALL',
    "category" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'MEDIUM',
    "title" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceReference" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DETECTED',
    "deduplicationKey" TEXT NOT NULL,
    "assignedTo" TEXT,
    "assignedRole" TEXT,
    "acknowledgedAt" TIMESTAMP(3),
    "acknowledgedBy" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "resolvedBy" TEXT,
    "resolutionNotes" TEXT,
    "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_assurance_gaps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_assurance_reviews" (
    "id" TEXT NOT NULL,
    "gapId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "rationale" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "reviewerRole" TEXT NOT NULL,
    "reviewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "governance_assurance_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_control_reviews" (
    "id" TEXT NOT NULL,
    "controlId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "reviewDecision" TEXT NOT NULL,
    "assignedMaturity" TEXT,
    "notes" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "reviewerRole" TEXT NOT NULL,
    "reviewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "governance_control_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_evidence_items" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "evidenceCode" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceReference" TEXT,
    "gate" TEXT NOT NULL DEFAULT 'ALL',
    "status" TEXT NOT NULL DEFAULT 'COLLECTED',
    "verificationStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "freshnessStatus" TEXT NOT NULL DEFAULT 'CURRENT',
    "currentVersion" INTEGER NOT NULL DEFAULT 1,
    "checksum" TEXT NOT NULL,
    "storageReference" TEXT,
    "collectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validUntil" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdByRole" TEXT NOT NULL DEFAULT 'HOSPITAL_ADMIN',
    "verifiedBy" TEXT,
    "verifiedByRole" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_evidence_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_evidence_versions" (
    "id" TEXT NOT NULL,
    "evidenceId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "checksum" TEXT NOT NULL,
    "storageReference" TEXT,
    "description" TEXT NOT NULL,
    "supersedesId" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdByRole" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "governance_evidence_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_evidence_control_links" (
    "id" TEXT NOT NULL,
    "evidenceId" TEXT NOT NULL,
    "controlId" TEXT NOT NULL,
    "relationshipType" TEXT NOT NULL DEFAULT 'PRIMARY_SUPPORT',
    "linkedBy" TEXT NOT NULL,
    "linkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "governance_evidence_control_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_evidence_lifecycle_requests" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "gate" TEXT NOT NULL DEFAULT 'ALL',
    "requirementCategory" TEXT NOT NULL,
    "requestedFromId" TEXT,
    "requestedFromRole" TEXT,
    "requestedById" TEXT NOT NULL,
    "requestedByRole" TEXT NOT NULL,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "rationale" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "fulfilledEvidenceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_evidence_lifecycle_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_evidence_packages" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "packageCode" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "gate" TEXT NOT NULL DEFAULT 'ALL',
    "version" INTEGER NOT NULL DEFAULT 1,
    "packageStatus" TEXT NOT NULL DEFAULT 'DRAFT',
    "completenessState" TEXT NOT NULL DEFAULT 'PARTIALLY_COMPLETE',
    "readinessStatus" TEXT NOT NULL DEFAULT 'PARTIALLY_READY',
    "packageChecksum" TEXT NOT NULL,
    "snapshotPayload" TEXT,
    "itemCount" INTEGER NOT NULL DEFAULT 0,
    "verifiedCount" INTEGER NOT NULL DEFAULT 0,
    "expiredCount" INTEGER NOT NULL DEFAULT 0,
    "finalizedBy" TEXT,
    "finalizedByRole" TEXT,
    "finalizedAt" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdByRole" TEXT NOT NULL DEFAULT 'HOSPITAL_ADMIN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_evidence_packages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_evidence_package_items" (
    "id" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "evidenceId" TEXT NOT NULL,
    "evidenceVersion" INTEGER NOT NULL,
    "checksum" TEXT NOT NULL,
    "verificationStatus" TEXT NOT NULL,
    "freshnessStatus" TEXT NOT NULL,

    CONSTRAINT "governance_evidence_package_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_trace_graphs" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "rootType" TEXT NOT NULL,
    "rootId" TEXT NOT NULL,
    "graphVersion" INTEGER NOT NULL DEFAULT 1,
    "generatedBy" TEXT NOT NULL,
    "generatedByRole" TEXT NOT NULL DEFAULT 'HOSPITAL_ADMIN',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "checksum" TEXT NOT NULL,
    "nodeCount" INTEGER NOT NULL DEFAULT 0,
    "edgeCount" INTEGER NOT NULL DEFAULT 0,
    "completenessState" TEXT NOT NULL DEFAULT 'COMPLETE',
    "metadataJson" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_trace_graphs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_trace_nodes" (
    "id" TEXT NOT NULL,
    "graphId" TEXT NOT NULL,
    "nodeType" TEXT NOT NULL,
    "sourceEntityId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "severity" TEXT,
    "assuranceState" TEXT,
    "metadataJson" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "governance_trace_nodes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_trace_edges" (
    "id" TEXT NOT NULL,
    "graphId" TEXT NOT NULL,
    "fromNodeId" TEXT NOT NULL,
    "toNodeId" TEXT NOT NULL,
    "edgeType" TEXT NOT NULL,
    "confidence" TEXT NOT NULL DEFAULT 'DETERMINISTIC',
    "explanation" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "governance_trace_edges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_review_workspaces" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "reviewerRole" TEXT NOT NULL DEFAULT 'HOSPITAL_ADMIN',
    "subjectType" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastViewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "correlationId" TEXT NOT NULL,
    "metadataJson" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_review_workspaces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_review_workspace_events" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorRole" TEXT NOT NULL,
    "detailsJson" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "governance_review_workspace_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_evidence_review_requests" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT,
    "hospitalId" TEXT NOT NULL,
    "subjectType" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "requirementCategory" TEXT NOT NULL,
    "rationale" TEXT NOT NULL,
    "requestedFromId" TEXT,
    "requestedFromRole" TEXT,
    "requestedById" TEXT NOT NULL,
    "requestedByRole" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'REQUESTED',
    "dueAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_evidence_review_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_decision_execution_contexts" (
    "id" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "gateKey" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "reviewerRole" TEXT NOT NULL DEFAULT 'HOSPITAL_ADMIN',
    "workspaceId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PRECHECK',
    "precheckResult" TEXT NOT NULL DEFAULT 'NOT_VERIFIED',
    "reasonCodesJson" TEXT,
    "preconditionsSnapshotJson" TEXT,
    "executionResultJson" TEXT,
    "stateHash" TEXT NOT NULL,
    "correlationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "governance_decision_execution_contexts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "governance_decision_execution_records" (
    "id" TEXT NOT NULL,
    "contextId" TEXT NOT NULL,
    "hospitalId" TEXT NOT NULL,
    "gateKey" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "reviewerRole" TEXT NOT NULL,
    "decisionType" TEXT NOT NULL,
    "m25StateBefore" TEXT NOT NULL,
    "m25StateAfter" TEXT NOT NULL,
    "m33DecisionId" TEXT,
    "m34IntegrityId" TEXT,
    "m35LedgerId" TEXT,
    "m36FreezeId" TEXT,
    "m45TraceId" TEXT,
    "m46WorkspaceId" TEXT,
    "executionStatus" TEXT NOT NULL DEFAULT 'COMPLETED',
    "correlationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "governance_decision_execution_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "patients_userId_key" ON "patients"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "hospitals_code_key" ON "hospitals"("code");

-- CreateIndex
CREATE UNIQUE INDEX "hospitals_email_key" ON "hospitals"("email");

-- CreateIndex
CREATE UNIQUE INDEX "doctors_userId_key" ON "doctors"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "hospital_staff_userId_key" ON "hospital_staff"("userId");

-- CreateIndex
CREATE INDEX "appointments_patientId_status_idx" ON "appointments"("patientId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "appointments_doctorId_appointmentDate_slotTime_key" ON "appointments"("doctorId", "appointmentDate", "slotTime");

-- CreateIndex
CREATE INDEX "medical_records_patientId_idx" ON "medical_records"("patientId");

-- CreateIndex
CREATE UNIQUE INDEX "documents_storageKey_key" ON "documents"("storageKey");

-- CreateIndex
CREATE INDEX "documents_patientId_category_idx" ON "documents"("patientId", "category");

-- CreateIndex
CREATE INDEX "prescriptions_patientId_idx" ON "prescriptions"("patientId");

-- CreateIndex
CREATE UNIQUE INDEX "consents_accessRequestId_key" ON "consents"("accessRequestId");

-- CreateIndex
CREATE INDEX "consents_patientId_requestingDoctorId_status_idx" ON "consents"("patientId", "requestingDoctorId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "emergency_profiles_patientId_key" ON "emergency_profiles"("patientId");

-- CreateIndex
CREATE INDEX "referrals_patientId_status_idx" ON "referrals"("patientId", "status");

-- CreateIndex
CREATE INDEX "referrals_receivingHospitalId_status_idx" ON "referrals"("receivingHospitalId", "status");

-- CreateIndex
CREATE INDEX "audit_logs_actorId_timestamp_idx" ON "audit_logs"("actorId", "timestamp");

-- CreateIndex
CREATE INDEX "audit_logs_resource_idx" ON "audit_logs"("resource");

-- CreateIndex
CREATE INDEX "ai_interactions_userId_patientId_idx" ON "ai_interactions"("userId", "patientId");

-- CreateIndex
CREATE UNIQUE INDEX "caregiver_access_invitationToken_key" ON "caregiver_access"("invitationToken");

-- CreateIndex
CREATE INDEX "caregiver_access_patientId_caregiverUserId_status_idx" ON "caregiver_access"("patientId", "caregiverUserId", "status");

-- CreateIndex
CREATE INDEX "departments_hospitalId_isActive_idx" ON "departments"("hospitalId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "departments_hospitalId_code_key" ON "departments"("hospitalId", "code");

-- CreateIndex
CREATE INDEX "doctor_schedules_doctorId_scheduleDate_idx" ON "doctor_schedules"("doctorId", "scheduleDate");

-- CreateIndex
CREATE INDEX "doctor_schedules_hospitalId_scheduleDate_idx" ON "doctor_schedules"("hospitalId", "scheduleDate");

-- CreateIndex
CREATE UNIQUE INDEX "queue_entries_appointmentId_key" ON "queue_entries"("appointmentId");

-- CreateIndex
CREATE INDEX "queue_entries_hospitalId_status_idx" ON "queue_entries"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "queue_entries_doctorId_status_idx" ON "queue_entries"("doctorId", "status");

-- CreateIndex
CREATE INDEX "queue_entries_departmentId_status_idx" ON "queue_entries"("departmentId", "status");

-- CreateIndex
CREATE INDEX "queue_entries_patientId_status_idx" ON "queue_entries"("patientId", "status");

-- CreateIndex
CREATE INDEX "hospital_resources_hospitalId_type_idx" ON "hospital_resources"("hospitalId", "type");

-- CreateIndex
CREATE INDEX "hospital_resources_hospitalId_status_idx" ON "hospital_resources"("hospitalId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "hospital_verifications_hospitalId_key" ON "hospital_verifications"("hospitalId");

-- CreateIndex
CREATE INDEX "hospital_integrations_hospitalId_status_idx" ON "hospital_integrations"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "hospital_integrations_hospitalId_environment_idx" ON "hospital_integrations"("hospitalId", "environment");

-- CreateIndex
CREATE INDEX "external_identifiers_internalEntityId_entityType_idx" ON "external_identifiers"("internalEntityId", "entityType");

-- CreateIndex
CREATE UNIQUE INDEX "external_identifiers_hospitalId_entityType_externalSystem_e_key" ON "external_identifiers"("hospitalId", "entityType", "externalSystem", "externalId");

-- CreateIndex
CREATE INDEX "external_consents_patientId_externalOrganizationId_status_idx" ON "external_consents"("patientId", "externalOrganizationId", "status");

-- CreateIndex
CREATE INDEX "imported_record_provenances_patientId_resourceType_idx" ON "imported_record_provenances"("patientId", "resourceType");

-- CreateIndex
CREATE INDEX "imported_record_provenances_sourceOrganizationId_resourceTy_idx" ON "imported_record_provenances"("sourceOrganizationId", "resourceType");

-- CreateIndex
CREATE INDEX "fhir_import_requests_hospitalId_status_idx" ON "fhir_import_requests"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "fhir_import_requests_targetPatientId_status_idx" ON "fhir_import_requests"("targetPatientId", "status");

-- CreateIndex
CREATE INDEX "fhir_export_requests_targetOrganizationId_status_idx" ON "fhir_export_requests"("targetOrganizationId", "status");

-- CreateIndex
CREATE INDEX "fhir_export_requests_patientId_status_idx" ON "fhir_export_requests"("patientId", "status");

-- CreateIndex
CREATE INDEX "pilot_cohort_enrollments_hospitalId_status_idx" ON "pilot_cohort_enrollments"("hospitalId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "pilot_cohort_enrollments_patientId_hospitalId_key" ON "pilot_cohort_enrollments"("patientId", "hospitalId");

-- CreateIndex
CREATE UNIQUE INDEX "incidents_deduplicationKey_key" ON "incidents"("deduplicationKey");

-- CreateIndex
CREATE INDEX "incidents_hospitalId_status_idx" ON "incidents"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "incidents_ruleId_status_idx" ON "incidents"("ruleId", "status");

-- CreateIndex
CREATE INDEX "webhook_destinations_hospitalId_enabled_idx" ON "webhook_destinations"("hospitalId", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "webhook_delivery_logs_idempotencyKey_key" ON "webhook_delivery_logs"("idempotencyKey");

-- CreateIndex
CREATE INDEX "webhook_delivery_logs_destinationId_status_idx" ON "webhook_delivery_logs"("destinationId", "status");

-- CreateIndex
CREATE INDEX "webhook_delivery_logs_incidentId_idx" ON "webhook_delivery_logs"("incidentId");

-- CreateIndex
CREATE INDEX "governance_gates_hospitalId_status_idx" ON "governance_gates"("hospitalId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "governance_gates_hospitalId_gateKey_key" ON "governance_gates"("hospitalId", "gateKey");

-- CreateIndex
CREATE INDEX "governance_evidence_gateId_idx" ON "governance_evidence"("gateId");

-- CreateIndex
CREATE INDEX "governance_evidence_hospitalId_verificationStatus_idx" ON "governance_evidence"("hospitalId", "verificationStatus");

-- CreateIndex
CREATE INDEX "patient_vitals_patientId_type_recordedAt_idx" ON "patient_vitals"("patientId", "type", "recordedAt");

-- CreateIndex
CREATE INDEX "patient_vitals_hospitalId_status_idx" ON "patient_vitals"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "patient_vitals_recordedAt_idx" ON "patient_vitals"("recordedAt");

-- CreateIndex
CREATE UNIQUE INDEX "vital_threshold_rules_hospitalId_vitalType_key" ON "vital_threshold_rules"("hospitalId", "vitalType");

-- CreateIndex
CREATE INDEX "medication_adherence_logs_patientId_status_idx" ON "medication_adherence_logs"("patientId", "status");

-- CreateIndex
CREATE INDEX "medication_adherence_logs_hospitalId_status_idx" ON "medication_adherence_logs"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "clinical_adverse_events_patientId_status_idx" ON "clinical_adverse_events"("patientId", "status");

-- CreateIndex
CREATE INDEX "clinical_adverse_events_hospitalId_status_idx" ON "clinical_adverse_events"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "clinical_adverse_events_severity_idx" ON "clinical_adverse_events"("severity");

-- CreateIndex
CREATE INDEX "drug_vital_interaction_rules_hospitalId_drugKeyword_idx" ON "drug_vital_interaction_rules"("hospitalId", "drugKeyword");

-- CreateIndex
CREATE INDEX "cds_alert_logs_patientId_alertType_idx" ON "cds_alert_logs"("patientId", "alertType");

-- CreateIndex
CREATE INDEX "cds_alert_logs_hospitalId_acknowledged_idx" ON "cds_alert_logs"("hospitalId", "acknowledged");

-- CreateIndex
CREATE INDEX "clinical_consultations_patientId_status_idx" ON "clinical_consultations"("patientId", "status");

-- CreateIndex
CREATE INDEX "clinical_consultations_hospitalId_clinicianUserId_idx" ON "clinical_consultations"("hospitalId", "clinicianUserId");

-- CreateIndex
CREATE INDEX "clinical_note_drafts_patientId_status_idx" ON "clinical_note_drafts"("patientId", "status");

-- CreateIndex
CREATE INDEX "clinical_note_drafts_hospitalId_authorUserId_idx" ON "clinical_note_drafts"("hospitalId", "authorUserId");

-- CreateIndex
CREATE INDEX "care_plans_patientId_status_idx" ON "care_plans"("patientId", "status");

-- CreateIndex
CREATE INDEX "care_plans_hospitalId_status_idx" ON "care_plans"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "care_plan_tasks_carePlanId_status_idx" ON "care_plan_tasks"("carePlanId", "status");

-- CreateIndex
CREATE INDEX "care_plan_tasks_patientId_status_idx" ON "care_plan_tasks"("patientId", "status");

-- CreateIndex
CREATE INDEX "care_plan_tasks_dueDate_idx" ON "care_plan_tasks"("dueDate");

-- CreateIndex
CREATE INDEX "clinical_risk_assessments_patientId_riskCategory_idx" ON "clinical_risk_assessments"("patientId", "riskCategory");

-- CreateIndex
CREATE INDEX "clinical_risk_assessments_hospitalId_isEscalated_idx" ON "clinical_risk_assessments"("hospitalId", "isEscalated");

-- CreateIndex
CREATE INDEX "clinical_escalation_protocols_hospitalId_actionStatus_idx" ON "clinical_escalation_protocols"("hospitalId", "actionStatus");

-- CreateIndex
CREATE INDEX "clinical_escalation_protocols_patientId_severity_idx" ON "clinical_escalation_protocols"("patientId", "severity");

-- CreateIndex
CREATE INDEX "safety_remediation_tasks_hospitalId_status_idx" ON "safety_remediation_tasks"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "safety_remediation_tasks_patientId_riskCategory_idx" ON "safety_remediation_tasks"("patientId", "riskCategory");

-- CreateIndex
CREATE INDEX "safety_remediation_tasks_dueDate_idx" ON "safety_remediation_tasks"("dueDate");

-- CreateIndex
CREATE INDEX "clinical_shift_handovers_hospitalId_status_idx" ON "clinical_shift_handovers"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "audit_evidence_packages_hospitalId_governanceReviewStatus_idx" ON "audit_evidence_packages"("hospitalId", "governanceReviewStatus");

-- CreateIndex
CREATE INDEX "audit_verification_results_packageId_checksumStatus_idx" ON "audit_verification_results"("packageId", "checksumStatus");

-- CreateIndex
CREATE INDEX "audit_verification_results_hospitalId_readinessState_idx" ON "audit_verification_results"("hospitalId", "readinessState");

-- CreateIndex
CREATE INDEX "compliance_inspection_reports_hospitalId_overallReadiness_idx" ON "compliance_inspection_reports"("hospitalId", "overallReadiness");

-- CreateIndex
CREATE INDEX "governance_reviews_hospitalId_gateKey_idx" ON "governance_reviews"("hospitalId", "gateKey");

-- CreateIndex
CREATE INDEX "governance_reviews_packageId_reviewStatus_idx" ON "governance_reviews"("packageId", "reviewStatus");

-- CreateIndex
CREATE INDEX "governance_review_findings_reviewId_findingType_idx" ON "governance_review_findings"("reviewId", "findingType");

-- CreateIndex
CREATE INDEX "governance_review_findings_hospitalId_gateKey_idx" ON "governance_review_findings"("hospitalId", "gateKey");

-- CreateIndex
CREATE INDEX "governance_evidence_requests_reviewId_status_idx" ON "governance_evidence_requests"("reviewId", "status");

-- CreateIndex
CREATE INDEX "governance_evidence_requests_hospitalId_gateKey_idx" ON "governance_evidence_requests"("hospitalId", "gateKey");

-- CreateIndex
CREATE INDEX "governance_signoffs_reviewId_decision_idx" ON "governance_signoffs"("reviewId", "decision");

-- CreateIndex
CREATE INDEX "governance_signoffs_hospitalId_gateKey_idx" ON "governance_signoffs"("hospitalId", "gateKey");

-- CreateIndex
CREATE INDEX "governance_decision_integrity_checks_hospitalId_gateKey_idx" ON "governance_decision_integrity_checks"("hospitalId", "gateKey");

-- CreateIndex
CREATE INDEX "governance_decision_integrity_checks_packageId_overallInteg_idx" ON "governance_decision_integrity_checks"("packageId", "overallIntegrity");

-- CreateIndex
CREATE INDEX "governance_readiness_snapshots_hospitalId_readinessState_idx" ON "governance_readiness_snapshots"("hospitalId", "readinessState");

-- CreateIndex
CREATE INDEX "governance_decision_ledger_entries_hospitalId_gateKey_idx" ON "governance_decision_ledger_entries"("hospitalId", "gateKey");

-- CreateIndex
CREATE INDEX "governance_decision_ledger_entries_hospitalId_currentStatus_idx" ON "governance_decision_ledger_entries"("hospitalId", "currentStatus");

-- CreateIndex
CREATE UNIQUE INDEX "governance_evidence_change_events_deduplicationKey_key" ON "governance_evidence_change_events"("deduplicationKey");

-- CreateIndex
CREATE INDEX "governance_evidence_change_events_hospitalId_gateKey_idx" ON "governance_evidence_change_events"("hospitalId", "gateKey");

-- CreateIndex
CREATE INDEX "governance_evidence_change_events_hospitalId_severity_idx" ON "governance_evidence_change_events"("hospitalId", "severity");

-- CreateIndex
CREATE INDEX "governance_safety_freezes_hospitalId_isFrozen_idx" ON "governance_safety_freezes"("hospitalId", "isFrozen");

-- CreateIndex
CREATE INDEX "governance_safety_freezes_hospitalId_affectedGateKey_idx" ON "governance_safety_freezes"("hospitalId", "affectedGateKey");

-- CreateIndex
CREATE INDEX "governance_revalidation_records_hospitalId_gateKey_idx" ON "governance_revalidation_records"("hospitalId", "gateKey");

-- CreateIndex
CREATE INDEX "governance_revalidation_records_hospitalId_status_idx" ON "governance_revalidation_records"("hospitalId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "governance_incidents_deduplicationKey_key" ON "governance_incidents"("deduplicationKey");

-- CreateIndex
CREATE INDEX "governance_incidents_hospitalId_status_idx" ON "governance_incidents"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "governance_incidents_hospitalId_gateKey_idx" ON "governance_incidents"("hospitalId", "gateKey");

-- CreateIndex
CREATE INDEX "governance_incidents_hospitalId_severity_idx" ON "governance_incidents"("hospitalId", "severity");

-- CreateIndex
CREATE INDEX "governance_incident_events_incidentId_createdAt_idx" ON "governance_incident_events"("incidentId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "governance_early_warnings_deduplicationKey_key" ON "governance_early_warnings"("deduplicationKey");

-- CreateIndex
CREATE INDEX "governance_early_warnings_hospitalId_status_idx" ON "governance_early_warnings"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "governance_early_warnings_hospitalId_governanceGate_idx" ON "governance_early_warnings"("hospitalId", "governanceGate");

-- CreateIndex
CREATE INDEX "governance_early_warnings_hospitalId_severity_idx" ON "governance_early_warnings"("hospitalId", "severity");

-- CreateIndex
CREATE UNIQUE INDEX "governance_capas_deduplicationKey_key" ON "governance_capas"("deduplicationKey");

-- CreateIndex
CREATE INDEX "governance_capas_hospitalId_status_idx" ON "governance_capas"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "governance_capas_hospitalId_governanceGate_idx" ON "governance_capas"("hospitalId", "governanceGate");

-- CreateIndex
CREATE INDEX "governance_capas_hospitalId_priority_idx" ON "governance_capas"("hospitalId", "priority");

-- CreateIndex
CREATE INDEX "governance_capa_events_capaId_createdAt_idx" ON "governance_capa_events"("capaId", "createdAt");

-- CreateIndex
CREATE INDEX "governance_capa_evidences_capaId_verificationState_idx" ON "governance_capa_evidences"("capaId", "verificationState");

-- CreateIndex
CREATE INDEX "governance_capa_effectiveness_reviews_capaId_outcome_idx" ON "governance_capa_effectiveness_reviews"("capaId", "outcome");

-- CreateIndex
CREATE INDEX "governance_capa_effectiveness_assessments_hospitalId_assess_idx" ON "governance_capa_effectiveness_assessments"("hospitalId", "assessmentState");

-- CreateIndex
CREATE INDEX "governance_capa_effectiveness_assessments_capaId_createdAt_idx" ON "governance_capa_effectiveness_assessments"("capaId", "createdAt");

-- CreateIndex
CREATE INDEX "governance_capa_effectiveness_assessments_hospitalId_recurr_idx" ON "governance_capa_effectiveness_assessments"("hospitalId", "recurrenceSeverity");

-- CreateIndex
CREATE UNIQUE INDEX "governance_improvement_opportunities_deduplicationKey_key" ON "governance_improvement_opportunities"("deduplicationKey");

-- CreateIndex
CREATE INDEX "governance_improvement_opportunities_hospitalId_status_idx" ON "governance_improvement_opportunities"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "governance_improvement_opportunities_hospitalId_category_idx" ON "governance_improvement_opportunities"("hospitalId", "category");

-- CreateIndex
CREATE INDEX "governance_improvement_opportunities_hospitalId_governanceG_idx" ON "governance_improvement_opportunities"("hospitalId", "governanceGate");

-- CreateIndex
CREATE INDEX "governance_root_cause_reviews_opportunityId_createdAt_idx" ON "governance_root_cause_reviews"("opportunityId", "createdAt");

-- CreateIndex
CREATE INDEX "governance_improvement_plans_hospitalId_status_idx" ON "governance_improvement_plans"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "governance_improvement_plans_hospitalId_priority_idx" ON "governance_improvement_plans"("hospitalId", "priority");

-- CreateIndex
CREATE INDEX "governance_improvement_tasks_planId_status_idx" ON "governance_improvement_tasks"("planId", "status");

-- CreateIndex
CREATE INDEX "governance_control_validations_planId_validationState_idx" ON "governance_control_validations"("planId", "validationState");

-- CreateIndex
CREATE INDEX "governance_control_validations_hospitalId_validationState_idx" ON "governance_control_validations"("hospitalId", "validationState");

-- CreateIndex
CREATE INDEX "governance_institutional_lessons_hospitalId_status_idx" ON "governance_institutional_lessons"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "governance_institutional_lessons_hospitalId_governanceGate_idx" ON "governance_institutional_lessons"("hospitalId", "governanceGate");

-- CreateIndex
CREATE INDEX "governance_controls_hospitalId_currentHealth_idx" ON "governance_controls"("hospitalId", "currentHealth");

-- CreateIndex
CREATE INDEX "governance_controls_hospitalId_gate_idx" ON "governance_controls"("hospitalId", "gate");

-- CreateIndex
CREATE INDEX "governance_controls_hospitalId_category_idx" ON "governance_controls"("hospitalId", "category");

-- CreateIndex
CREATE UNIQUE INDEX "governance_controls_hospitalId_code_key" ON "governance_controls"("hospitalId", "code");

-- CreateIndex
CREATE INDEX "governance_control_evidences_controlId_freshnessStatus_idx" ON "governance_control_evidences"("controlId", "freshnessStatus");

-- CreateIndex
CREATE INDEX "governance_control_assessments_controlId_assessedAt_idx" ON "governance_control_assessments"("controlId", "assessedAt");

-- CreateIndex
CREATE INDEX "governance_control_assessments_hospitalId_assessedHealth_idx" ON "governance_control_assessments"("hospitalId", "assessedHealth");

-- CreateIndex
CREATE UNIQUE INDEX "governance_assurance_gaps_deduplicationKey_key" ON "governance_assurance_gaps"("deduplicationKey");

-- CreateIndex
CREATE INDEX "governance_assurance_gaps_hospitalId_status_idx" ON "governance_assurance_gaps"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "governance_assurance_gaps_hospitalId_severity_idx" ON "governance_assurance_gaps"("hospitalId", "severity");

-- CreateIndex
CREATE INDEX "governance_assurance_gaps_controlId_status_idx" ON "governance_assurance_gaps"("controlId", "status");

-- CreateIndex
CREATE INDEX "governance_assurance_reviews_gapId_reviewedAt_idx" ON "governance_assurance_reviews"("gapId", "reviewedAt");

-- CreateIndex
CREATE INDEX "governance_control_reviews_controlId_reviewedAt_idx" ON "governance_control_reviews"("controlId", "reviewedAt");

-- CreateIndex
CREATE INDEX "governance_evidence_items_hospitalId_status_idx" ON "governance_evidence_items"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "governance_evidence_items_hospitalId_category_idx" ON "governance_evidence_items"("hospitalId", "category");

-- CreateIndex
CREATE INDEX "governance_evidence_items_hospitalId_gate_idx" ON "governance_evidence_items"("hospitalId", "gate");

-- CreateIndex
CREATE UNIQUE INDEX "governance_evidence_items_hospitalId_evidenceCode_key" ON "governance_evidence_items"("hospitalId", "evidenceCode");

-- CreateIndex
CREATE INDEX "governance_evidence_versions_evidenceId_version_idx" ON "governance_evidence_versions"("evidenceId", "version");

-- CreateIndex
CREATE INDEX "governance_evidence_control_links_controlId_idx" ON "governance_evidence_control_links"("controlId");

-- CreateIndex
CREATE UNIQUE INDEX "governance_evidence_control_links_evidenceId_controlId_key" ON "governance_evidence_control_links"("evidenceId", "controlId");

-- CreateIndex
CREATE INDEX "governance_evidence_lifecycle_requests_hospitalId_status_idx" ON "governance_evidence_lifecycle_requests"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "governance_evidence_packages_hospitalId_packageStatus_idx" ON "governance_evidence_packages"("hospitalId", "packageStatus");

-- CreateIndex
CREATE UNIQUE INDEX "governance_evidence_packages_hospitalId_packageCode_version_key" ON "governance_evidence_packages"("hospitalId", "packageCode", "version");

-- CreateIndex
CREATE UNIQUE INDEX "governance_evidence_package_items_packageId_evidenceId_key" ON "governance_evidence_package_items"("packageId", "evidenceId");

-- CreateIndex
CREATE INDEX "governance_trace_graphs_hospitalId_rootType_rootId_idx" ON "governance_trace_graphs"("hospitalId", "rootType", "rootId");

-- CreateIndex
CREATE INDEX "governance_trace_graphs_hospitalId_status_idx" ON "governance_trace_graphs"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "governance_trace_nodes_graphId_nodeType_idx" ON "governance_trace_nodes"("graphId", "nodeType");

-- CreateIndex
CREATE INDEX "governance_trace_nodes_graphId_sourceEntityId_idx" ON "governance_trace_nodes"("graphId", "sourceEntityId");

-- CreateIndex
CREATE INDEX "governance_trace_edges_graphId_edgeType_idx" ON "governance_trace_edges"("graphId", "edgeType");

-- CreateIndex
CREATE INDEX "governance_trace_edges_fromNodeId_toNodeId_idx" ON "governance_trace_edges"("fromNodeId", "toNodeId");

-- CreateIndex
CREATE INDEX "governance_review_workspaces_hospitalId_subjectType_subject_idx" ON "governance_review_workspaces"("hospitalId", "subjectType", "subjectId");

-- CreateIndex
CREATE INDEX "governance_review_workspaces_hospitalId_status_idx" ON "governance_review_workspaces"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "governance_review_workspace_events_workspaceId_eventType_idx" ON "governance_review_workspace_events"("workspaceId", "eventType");

-- CreateIndex
CREATE INDEX "governance_evidence_review_requests_hospitalId_status_idx" ON "governance_evidence_review_requests"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "governance_evidence_review_requests_workspaceId_idx" ON "governance_evidence_review_requests"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "governance_decision_execution_contexts_idempotencyKey_key" ON "governance_decision_execution_contexts"("idempotencyKey");

-- CreateIndex
CREATE INDEX "governance_decision_execution_contexts_hospitalId_gateKey_idx" ON "governance_decision_execution_contexts"("hospitalId", "gateKey");

-- CreateIndex
CREATE INDEX "governance_decision_execution_contexts_hospitalId_status_idx" ON "governance_decision_execution_contexts"("hospitalId", "status");

-- CreateIndex
CREATE INDEX "governance_decision_execution_records_contextId_idx" ON "governance_decision_execution_records"("contextId");

-- CreateIndex
CREATE INDEX "governance_decision_execution_records_hospitalId_gateKey_idx" ON "governance_decision_execution_records"("hospitalId", "gateKey");

-- AddForeignKey
ALTER TABLE "patients" ADD CONSTRAINT "patients_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctors" ADD CONSTRAINT "doctors_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctors" ADD CONSTRAINT "doctors_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hospital_staff" ADD CONSTRAINT "hospital_staff_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hospital_staff" ADD CONSTRAINT "hospital_staff_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "doctors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medical_records" ADD CONSTRAINT "medical_records_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medical_records" ADD CONSTRAINT "medical_records_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "doctors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medical_records" ADD CONSTRAINT "medical_records_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "doctors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_medications" ADD CONSTRAINT "prescription_medications_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "prescriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_requests" ADD CONSTRAINT "access_requests_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "doctors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_requests" ADD CONSTRAINT "access_requests_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_requests" ADD CONSTRAINT "access_requests_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consents" ADD CONSTRAINT "consents_accessRequestId_fkey" FOREIGN KEY ("accessRequestId") REFERENCES "access_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consents" ADD CONSTRAINT "consents_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consents" ADD CONSTRAINT "consents_requestingHospitalId_fkey" FOREIGN KEY ("requestingHospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consents" ADD CONSTRAINT "consents_requestingDoctorId_fkey" FOREIGN KEY ("requestingDoctorId") REFERENCES "doctors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "emergency_profiles" ADD CONSTRAINT "emergency_profiles_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_referringDoctorId_fkey" FOREIGN KEY ("referringDoctorId") REFERENCES "doctors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_sendingHospitalId_fkey" FOREIGN KEY ("sendingHospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_receivingHospitalId_fkey" FOREIGN KEY ("receivingHospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_receivingDoctorId_fkey" FOREIGN KEY ("receivingDoctorId") REFERENCES "doctors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caregiver_access" ADD CONSTRAINT "caregiver_access_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caregiver_access" ADD CONSTRAINT "caregiver_access_caregiverUserId_fkey" FOREIGN KEY ("caregiverUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctor_schedules" ADD CONSTRAINT "doctor_schedules_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "doctors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctor_schedules" ADD CONSTRAINT "doctor_schedules_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctor_schedules" ADD CONSTRAINT "doctor_schedules_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue_entries" ADD CONSTRAINT "queue_entries_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue_entries" ADD CONSTRAINT "queue_entries_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue_entries" ADD CONSTRAINT "queue_entries_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "doctors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue_entries" ADD CONSTRAINT "queue_entries_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "queue_entries" ADD CONSTRAINT "queue_entries_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hospital_resources" ADD CONSTRAINT "hospital_resources_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hospital_resources" ADD CONSTRAINT "hospital_resources_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hospital_verifications" ADD CONSTRAINT "hospital_verifications_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hospital_integrations" ADD CONSTRAINT "hospital_integrations_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "external_identifiers" ADD CONSTRAINT "external_identifiers_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "external_identifiers" ADD CONSTRAINT "external_identifiers_integrationId_fkey" FOREIGN KEY ("integrationId") REFERENCES "hospital_integrations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "external_consents" ADD CONSTRAINT "external_consents_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "external_consents" ADD CONSTRAINT "external_consents_externalOrganizationId_fkey" FOREIGN KEY ("externalOrganizationId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imported_record_provenances" ADD CONSTRAINT "imported_record_provenances_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imported_record_provenances" ADD CONSTRAINT "imported_record_provenances_sourceOrganizationId_fkey" FOREIGN KEY ("sourceOrganizationId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "imported_record_provenances" ADD CONSTRAINT "imported_record_provenances_integrationId_fkey" FOREIGN KEY ("integrationId") REFERENCES "hospital_integrations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fhir_import_requests" ADD CONSTRAINT "fhir_import_requests_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fhir_import_requests" ADD CONSTRAINT "fhir_import_requests_integrationId_fkey" FOREIGN KEY ("integrationId") REFERENCES "hospital_integrations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fhir_import_requests" ADD CONSTRAINT "fhir_import_requests_targetPatientId_fkey" FOREIGN KEY ("targetPatientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fhir_export_requests" ADD CONSTRAINT "fhir_export_requests_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fhir_export_requests" ADD CONSTRAINT "fhir_export_requests_targetOrganizationId_fkey" FOREIGN KEY ("targetOrganizationId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fhir_export_requests" ADD CONSTRAINT "fhir_export_requests_integrationId_fkey" FOREIGN KEY ("integrationId") REFERENCES "hospital_integrations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pilot_cohort_enrollments" ADD CONSTRAINT "pilot_cohort_enrollments_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pilot_cohort_enrollments" ADD CONSTRAINT "pilot_cohort_enrollments_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhook_destinations" ADD CONSTRAINT "webhook_destinations_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhook_delivery_logs" ADD CONSTRAINT "webhook_delivery_logs_destinationId_fkey" FOREIGN KEY ("destinationId") REFERENCES "webhook_destinations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "webhook_delivery_logs" ADD CONSTRAINT "webhook_delivery_logs_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "incidents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_gates" ADD CONSTRAINT "governance_gates_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_evidence" ADD CONSTRAINT "governance_evidence_gateId_fkey" FOREIGN KEY ("gateId") REFERENCES "governance_gates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_evidence" ADD CONSTRAINT "governance_evidence_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_vitals" ADD CONSTRAINT "patient_vitals_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "patient_vitals" ADD CONSTRAINT "patient_vitals_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vital_threshold_rules" ADD CONSTRAINT "vital_threshold_rules_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medication_adherence_logs" ADD CONSTRAINT "medication_adherence_logs_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medication_adherence_logs" ADD CONSTRAINT "medication_adherence_logs_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_adverse_events" ADD CONSTRAINT "clinical_adverse_events_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_adverse_events" ADD CONSTRAINT "clinical_adverse_events_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drug_vital_interaction_rules" ADD CONSTRAINT "drug_vital_interaction_rules_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cds_alert_logs" ADD CONSTRAINT "cds_alert_logs_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cds_alert_logs" ADD CONSTRAINT "cds_alert_logs_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_consultations" ADD CONSTRAINT "clinical_consultations_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_consultations" ADD CONSTRAINT "clinical_consultations_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_note_drafts" ADD CONSTRAINT "clinical_note_drafts_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "clinical_consultations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_note_drafts" ADD CONSTRAINT "clinical_note_drafts_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_note_drafts" ADD CONSTRAINT "clinical_note_drafts_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "care_plans" ADD CONSTRAINT "care_plans_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "care_plans" ADD CONSTRAINT "care_plans_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "care_plan_tasks" ADD CONSTRAINT "care_plan_tasks_carePlanId_fkey" FOREIGN KEY ("carePlanId") REFERENCES "care_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "care_plan_tasks" ADD CONSTRAINT "care_plan_tasks_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "care_plan_tasks" ADD CONSTRAINT "care_plan_tasks_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_risk_assessments" ADD CONSTRAINT "clinical_risk_assessments_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_risk_assessments" ADD CONSTRAINT "clinical_risk_assessments_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_escalation_protocols" ADD CONSTRAINT "clinical_escalation_protocols_riskAssessmentId_fkey" FOREIGN KEY ("riskAssessmentId") REFERENCES "clinical_risk_assessments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_escalation_protocols" ADD CONSTRAINT "clinical_escalation_protocols_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_escalation_protocols" ADD CONSTRAINT "clinical_escalation_protocols_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "safety_remediation_tasks" ADD CONSTRAINT "safety_remediation_tasks_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "safety_remediation_tasks" ADD CONSTRAINT "safety_remediation_tasks_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinical_shift_handovers" ADD CONSTRAINT "clinical_shift_handovers_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_evidence_packages" ADD CONSTRAINT "audit_evidence_packages_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_verification_results" ADD CONSTRAINT "audit_verification_results_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "audit_evidence_packages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_verification_results" ADD CONSTRAINT "audit_verification_results_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "compliance_inspection_reports" ADD CONSTRAINT "compliance_inspection_reports_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_reviews" ADD CONSTRAINT "governance_reviews_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_reviews" ADD CONSTRAINT "governance_reviews_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "audit_evidence_packages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_review_findings" ADD CONSTRAINT "governance_review_findings_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "governance_reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_review_findings" ADD CONSTRAINT "governance_review_findings_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_evidence_requests" ADD CONSTRAINT "governance_evidence_requests_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "governance_reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_evidence_requests" ADD CONSTRAINT "governance_evidence_requests_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_signoffs" ADD CONSTRAINT "governance_signoffs_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "governance_reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_signoffs" ADD CONSTRAINT "governance_signoffs_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_decision_integrity_checks" ADD CONSTRAINT "governance_decision_integrity_checks_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_readiness_snapshots" ADD CONSTRAINT "governance_readiness_snapshots_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_decision_ledger_entries" ADD CONSTRAINT "governance_decision_ledger_entries_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_evidence_change_events" ADD CONSTRAINT "governance_evidence_change_events_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_safety_freezes" ADD CONSTRAINT "governance_safety_freezes_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_revalidation_records" ADD CONSTRAINT "governance_revalidation_records_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_incidents" ADD CONSTRAINT "governance_incidents_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_incident_events" ADD CONSTRAINT "governance_incident_events_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "governance_incidents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_early_warnings" ADD CONSTRAINT "governance_early_warnings_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_capas" ADD CONSTRAINT "governance_capas_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_capa_events" ADD CONSTRAINT "governance_capa_events_capaId_fkey" FOREIGN KEY ("capaId") REFERENCES "governance_capas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_capa_evidences" ADD CONSTRAINT "governance_capa_evidences_capaId_fkey" FOREIGN KEY ("capaId") REFERENCES "governance_capas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_capa_effectiveness_reviews" ADD CONSTRAINT "governance_capa_effectiveness_reviews_capaId_fkey" FOREIGN KEY ("capaId") REFERENCES "governance_capas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_capa_effectiveness_assessments" ADD CONSTRAINT "governance_capa_effectiveness_assessments_capaId_fkey" FOREIGN KEY ("capaId") REFERENCES "governance_capas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_capa_effectiveness_assessments" ADD CONSTRAINT "governance_capa_effectiveness_assessments_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_improvement_opportunities" ADD CONSTRAINT "governance_improvement_opportunities_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_root_cause_reviews" ADD CONSTRAINT "governance_root_cause_reviews_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "governance_improvement_opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_improvement_plans" ADD CONSTRAINT "governance_improvement_plans_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_improvement_plans" ADD CONSTRAINT "governance_improvement_plans_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "governance_improvement_opportunities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_improvement_tasks" ADD CONSTRAINT "governance_improvement_tasks_planId_fkey" FOREIGN KEY ("planId") REFERENCES "governance_improvement_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_control_validations" ADD CONSTRAINT "governance_control_validations_planId_fkey" FOREIGN KEY ("planId") REFERENCES "governance_improvement_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_institutional_lessons" ADD CONSTRAINT "governance_institutional_lessons_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_controls" ADD CONSTRAINT "governance_controls_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_control_evidences" ADD CONSTRAINT "governance_control_evidences_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "governance_controls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_control_assessments" ADD CONSTRAINT "governance_control_assessments_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "governance_controls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_control_assessments" ADD CONSTRAINT "governance_control_assessments_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_assurance_gaps" ADD CONSTRAINT "governance_assurance_gaps_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "governance_controls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_assurance_gaps" ADD CONSTRAINT "governance_assurance_gaps_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_assurance_reviews" ADD CONSTRAINT "governance_assurance_reviews_gapId_fkey" FOREIGN KEY ("gapId") REFERENCES "governance_assurance_gaps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_assurance_reviews" ADD CONSTRAINT "governance_assurance_reviews_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_control_reviews" ADD CONSTRAINT "governance_control_reviews_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "governance_controls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_control_reviews" ADD CONSTRAINT "governance_control_reviews_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_evidence_items" ADD CONSTRAINT "governance_evidence_items_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_evidence_versions" ADD CONSTRAINT "governance_evidence_versions_evidenceId_fkey" FOREIGN KEY ("evidenceId") REFERENCES "governance_evidence_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_evidence_control_links" ADD CONSTRAINT "governance_evidence_control_links_evidenceId_fkey" FOREIGN KEY ("evidenceId") REFERENCES "governance_evidence_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_evidence_control_links" ADD CONSTRAINT "governance_evidence_control_links_controlId_fkey" FOREIGN KEY ("controlId") REFERENCES "governance_controls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_evidence_lifecycle_requests" ADD CONSTRAINT "governance_evidence_lifecycle_requests_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_evidence_packages" ADD CONSTRAINT "governance_evidence_packages_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_evidence_package_items" ADD CONSTRAINT "governance_evidence_package_items_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "governance_evidence_packages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_evidence_package_items" ADD CONSTRAINT "governance_evidence_package_items_evidenceId_fkey" FOREIGN KEY ("evidenceId") REFERENCES "governance_evidence_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_trace_graphs" ADD CONSTRAINT "governance_trace_graphs_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_trace_nodes" ADD CONSTRAINT "governance_trace_nodes_graphId_fkey" FOREIGN KEY ("graphId") REFERENCES "governance_trace_graphs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_trace_edges" ADD CONSTRAINT "governance_trace_edges_graphId_fkey" FOREIGN KEY ("graphId") REFERENCES "governance_trace_graphs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_trace_edges" ADD CONSTRAINT "governance_trace_edges_fromNodeId_fkey" FOREIGN KEY ("fromNodeId") REFERENCES "governance_trace_nodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_trace_edges" ADD CONSTRAINT "governance_trace_edges_toNodeId_fkey" FOREIGN KEY ("toNodeId") REFERENCES "governance_trace_nodes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_review_workspaces" ADD CONSTRAINT "governance_review_workspaces_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_review_workspace_events" ADD CONSTRAINT "governance_review_workspace_events_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "governance_review_workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_evidence_review_requests" ADD CONSTRAINT "governance_evidence_review_requests_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "governance_review_workspaces"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_evidence_review_requests" ADD CONSTRAINT "governance_evidence_review_requests_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_decision_execution_contexts" ADD CONSTRAINT "governance_decision_execution_contexts_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "hospitals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "governance_decision_execution_records" ADD CONSTRAINT "governance_decision_execution_records_contextId_fkey" FOREIGN KEY ("contextId") REFERENCES "governance_decision_execution_contexts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
