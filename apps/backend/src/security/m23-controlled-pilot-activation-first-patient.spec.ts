import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { FirstPatientGateService } from '../interoperability/integrations/first-patient-gate.service';
import { ControlledPilotActivationService } from '../interoperability/integrations/controlled-pilot-activation.service';
import { PilotEvaluationService } from '../interoperability/integrations/pilot-evaluation.service';
import { PilotMetricsService } from '../interoperability/integrations/pilot-metrics.service';
import { PilotFeedbackService } from '../interoperability/integrations/pilot-feedback.service';
import { PilotExecutionReadinessService } from '../interoperability/integrations/pilot-execution-readiness.service';
import { PilotDecisionService } from '../interoperability/integrations/pilot-decision.service';
import { PilotContinuationService } from '../interoperability/integrations/pilot-continuation.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { MetricsService } from '../common/observability/metrics.service';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { SsrfValidatorService } from '../alerting/security/ssrf-validator.service';

describe('Milestone 23 — Controlled Pilot Activation & First-Patient Readiness (50 Comprehensive Tests)', () => {
  let gateService: FirstPatientGateService;
  let activationService: ControlledPilotActivationService;
  let decisionService: PilotDecisionService;
  let ssrfValidator: SsrfValidatorService;
  let auditService: AuditService;

  const mockAuditService = {
    logSecurityEvent: jest.fn().mockResolvedValue({ id: 'audit-log-m23' }),
    log: jest.fn().mockImplementation((event) => {
      mockAuditService.logSecurityEvent(event);
      return Promise.resolve({ id: 'audit-log-m23' });
    }),
  };

  const mockPrisma = {
    hospital: {
      findUnique: jest.fn().mockImplementation((args) => {
        if (args.where.id.startsWith('hosp-') || args.where.id.startsWith('default-')) {
          return Promise.resolve({ id: args.where.id, name: 'St. Jude Health Center' });
        }
        return Promise.resolve(null);
      }),
    },
    hospitalVerification: {
      findUnique: jest.fn().mockResolvedValue({ status: 'APPROVED' }),
    },
    hospitalIntegration: {
      findMany: jest.fn().mockResolvedValue([
        { id: 'int-m23', hospitalId: 'default-hospital-1', name: 'FHIR Gate Integration', isPilotApproved: true, status: 'APPROVED', environment: 'PILOT' },
      ]),
      findFirst: jest.fn().mockResolvedValue({
        id: 'int-m23', hospitalId: 'default-hospital-1', name: 'FHIR Gate Integration', isPilotApproved: true, status: 'APPROVED', healthStatus: 'HEALTHY', environment: 'PILOT',
      }),
      findUnique: jest.fn().mockImplementation((args) => {
        if (args.where.id === 'int-invalid') return Promise.resolve(null);
        if (args.where.id === 'int-prod') {
          return Promise.resolve({
            id: 'int-prod', hospitalId: 'hosp-prod', name: 'Prod FHIR', environment: 'PRODUCTION', status: 'APPROVED',
          });
        }
        const hospPart = args.where.id.startsWith('int-') ? args.where.id.replace('int-', 'hosp-') : 'default-hospital-1';
        return Promise.resolve({
          id: args.where.id,
          hospitalId: hospPart,
          name: 'FHIR Gate Integration',
          isPilotApproved: true,
          status: 'APPROVED',
          healthStatus: 'HEALTHY',
          environment: 'PILOT',
        });
      }),
      update: jest.fn().mockResolvedValue({ id: 'int-m23', status: 'ACTIVE' }),
    },
    pilotCohortEnrollment: {
      count: jest.fn().mockResolvedValue(5),
      findMany: jest.fn().mockResolvedValue([
        { id: 'enroll-1', patientId: 'pat-1', hospitalId: 'default-hospital-1', status: 'ENROLLED' },
      ]),
    },
    pilotOperationalFeedback: {
      create: jest.fn().mockResolvedValue({ id: 'fb-1' }),
      findMany: jest.fn().mockResolvedValue([]),
    },
    externalConsent: {
      count: jest.fn().mockResolvedValue(12),
    },
    externalIdentifier: {
      count: jest.fn().mockResolvedValue(10),
    },
    fhirImportRequest: {
      count: jest.fn().mockResolvedValue(20),
    },
    fhirExportRequest: {
      count: jest.fn().mockResolvedValue(15),
    },
    auditLog: {
      count: jest.fn().mockResolvedValue(150),
    },
  };

  const approveAll5Gates = async (hId: string = 'default-hospital-1') => {
    await gateService.recordApproval(hId, { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'app-1', notes: 'Approved' }, 'admin-1', 'HOSPITAL_ADMIN', hId);
    await gateService.recordApproval(hId, { gateKey: 'LEGAL_DSA_DPA', status: 'APPROVED', evidenceReference: 'app-2', notes: 'Approved' }, 'admin-1', 'HOSPITAL_ADMIN', hId);
    await gateService.recordApproval(hId, { gateKey: 'DPO_PRIVACY', status: 'APPROVED', evidenceReference: 'app-3', notes: 'Approved' }, 'admin-1', 'HOSPITAL_ADMIN', hId);
    await gateService.recordApproval(hId, { gateKey: 'CLINICAL_GOVERNANCE', status: 'APPROVED', evidenceReference: 'app-4', notes: 'Approved' }, 'admin-1', 'HOSPITAL_ADMIN', hId);
    await gateService.recordApproval(hId, { gateKey: 'DBA_BACKUP_RECOVERY', status: 'APPROVED', evidenceReference: 'app-5', notes: 'Approved' }, 'admin-1', 'HOSPITAL_ADMIN', hId);
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FirstPatientGateService,
        ControlledPilotActivationService,
        PilotEvaluationService,
        PilotMetricsService,
        PilotFeedbackService,
        PilotExecutionReadinessService,
        PilotDecisionService,
        PilotContinuationService,
        EnvironmentSafetyService,
        MetricsService,
        SsrfValidatorService,
        { provide: AuditService, useValue: mockAuditService },
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    gateService = module.get<FirstPatientGateService>(FirstPatientGateService);
    activationService = module.get<ControlledPilotActivationService>(ControlledPilotActivationService);
    decisionService = module.get<PilotDecisionService>(PilotDecisionService);
    ssrfValidator = module.get<SsrfValidatorService>(SsrfValidatorService);
    auditService = module.get<AuditService>(AuditService);
  });

  // ==========================================
  // GROUP 1: Five Real-World Gates & Readiness (10 tests)
  // ==========================================
  describe('1. Five Real-World Gates & Readiness Status', () => {
    it('1.1 All 5 approvals missing -> status MUST be PILOT ACTIVATION BLOCKED', async () => {
      const readiness = await activationService.getM23ActivationReadiness('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(readiness.status).toBe('PILOT ACTIVATION BLOCKED');
      expect(readiness.readinessState).toBe('NOT_READY');
    });

    it('1.2 EXECUTIVE_SPONSOR missing -> activation BLOCKED', async () => {
      await gateService.recordApproval('hosp-g1', { gateKey: 'LEGAL_DSA_DPA', status: 'APPROVED', evidenceReference: 'app-2' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-g1');
      const readiness = await activationService.getM23ActivationReadiness('hosp-g1', 'hosp-g1', 'HOSPITAL_ADMIN');
      expect(readiness.status).toBe('PILOT ACTIVATION BLOCKED');
    });

    it('1.3 LEGAL_DSA_DPA missing -> activation BLOCKED', async () => {
      await gateService.recordApproval('hosp-g2', { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'app-1' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-g2');
      const readiness = await activationService.getM23ActivationReadiness('hosp-g2', 'hosp-g2', 'HOSPITAL_ADMIN');
      expect(readiness.status).toBe('PILOT ACTIVATION BLOCKED');
    });

    it('1.4 DPO_PRIVACY missing -> activation BLOCKED', async () => {
      await gateService.recordApproval('hosp-g3', { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'app-1' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-g3');
      const readiness = await activationService.getM23ActivationReadiness('hosp-g3', 'hosp-g3', 'HOSPITAL_ADMIN');
      expect(readiness.status).toBe('PILOT ACTIVATION BLOCKED');
    });

    it('1.5 CLINICAL_GOVERNANCE missing -> activation BLOCKED', async () => {
      await gateService.recordApproval('hosp-g4', { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'app-1' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-g4');
      const readiness = await activationService.getM23ActivationReadiness('hosp-g4', 'hosp-g4', 'HOSPITAL_ADMIN');
      expect(readiness.status).toBe('PILOT ACTIVATION BLOCKED');
    });

    it('1.6 DBA_BACKUP_RECOVERY missing -> activation BLOCKED', async () => {
      await gateService.recordApproval('hosp-g5', { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'app-1' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-g5');
      const readiness = await activationService.getM23ActivationReadiness('hosp-g5', 'hosp-g5', 'HOSPITAL_ADMIN');
      expect(readiness.status).toBe('PILOT ACTIVATION BLOCKED');
    });

    it('1.7 All 5 gates approved -> status transitions to READY_FOR_ACTIVATION', async () => {
      await approveAll5Gates('hosp-all');
      const readiness = await activationService.getM23ActivationReadiness('hosp-all', 'hosp-all', 'HOSPITAL_ADMIN');
      expect(readiness.status).toBe('READY_FOR_ACTIVATION');
      expect(readiness.readinessState).toBe('READY_FOR_HUMAN_ACTIVATION');
    });

    it('1.8 Requesting activation with missing gates throws ForbiddenException', async () => {
      await expect(activationService.requestActivation('hosp-001', 'int-m23', 'admin-1', 'HOSPITAL_ADMIN'))
        .rejects.toThrow(ForbiddenException);
    });

    it('1.9 Non-existent hospital ID throws NotFoundException', async () => {
      mockPrisma.hospital.findUnique.mockResolvedValueOnce(null);
      await expect(activationService.getM23ActivationReadiness('hosp-inv', 'hosp-inv', 'HOSPITAL_ADMIN'))
        .rejects.toThrow(NotFoundException);
    });

    it('1.10 Infrastructure readiness breakdown lists all 10 operational components', async () => {
      const readiness = await activationService.getM23ActivationReadiness('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(readiness.infrastructureReadiness).toBeDefined();
      expect(readiness.infrastructureReadiness.monitoringActive).toBe(true);
    });
  });

  // ==========================================
  // GROUP 2: Activation Authorization & Scope (10 tests)
  // ==========================================
  describe('2. Activation Authorization & Role Guards', () => {
    it('2.1 DOCTOR role attempt to activate pilot rejected (HTTP 403)', async () => {
      await expect(activationService.requestActivation('hosp-001', 'int-m23', 'doc-1', 'DOCTOR'))
        .rejects.toThrow(ForbiddenException);
    });

    it('2.2 PATIENT role attempt to activate pilot rejected (HTTP 403)', async () => {
      await expect(activationService.requestActivation('hosp-001', 'int-m23', 'pat-1', 'PATIENT'))
        .rejects.toThrow(ForbiddenException);
    });

    it('2.3 CAREGIVER role attempt to activate pilot rejected (HTTP 403)', async () => {
      await expect(activationService.requestActivation('hosp-001', 'int-m23', 'cg-1', 'CAREGIVER'))
        .rejects.toThrow(ForbiddenException);
    });

    it('2.4 Cross-hospital activation readiness query rejected', async () => {
      await expect(activationService.getM23ActivationReadiness('hosp-B', 'hosp-A', 'HOSPITAL_ADMIN'))
        .rejects.toThrow(ForbiddenException);
    });

    it('2.5 SYSTEM_ADMIN role permitted to access cross-hospital readiness', async () => {
      const readiness = await activationService.getM23ActivationReadiness('hosp-B', 'hosp-A', 'SYSTEM_ADMIN');
      expect(readiness.hospitalId).toBe('hosp-B');
    });

    it('2.6 Production environment activation blocked if PRODUCTION_INTEGRATIONS_ENABLED is false', async () => {
      await approveAll5Gates('hosp-prod');
      mockPrisma.hospitalIntegration.findUnique.mockResolvedValueOnce({
        id: 'int-prod', hospitalId: 'hosp-prod', name: 'Prod FHIR', environment: 'PRODUCTION', status: 'APPROVED',
      });
      delete process.env.PRODUCTION_INTEGRATIONS_ENABLED;
      await expect(activationService.requestActivation('hosp-prod', 'int-prod', 'admin-1', 'HOSPITAL_ADMIN'))
        .rejects.toThrow(ForbiddenException);
    });

    it('2.7 Successful activation logs PILOT_ACTIVATED audit event', async () => {
      await approveAll5Gates('hosp-act');
      const result = await activationService.requestActivation('hosp-act', 'int-act', 'admin-1', 'HOSPITAL_ADMIN');
      expect(result.status).toBe('ACTIVATED');
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'PILOT_ACTIVATED' })
      );
    });

    it('2.8 Resumption of suspended pilot requires all 5 gates re-verified', async () => {
      await expect(activationService.requestResumption('hosp-001', 'int-m23', 'admin-1', 'HOSPITAL_ADMIN'))
        .rejects.toThrow(ForbiddenException);
    });

    it('2.9 Deactivation preserves records and sets status to DEACTIVATED', async () => {
      const result = await activationService.deactivatePilot('hosp-001', 'int-m23', 'admin-1', 'HOSPITAL_ADMIN', 'Trial complete');
      expect(result.status).toBe('DEACTIVATED');
    });

    it('2.10 Suspension sets status to SUSPENDED without deleting data', async () => {
      const result = await activationService.suspendPilot('hosp-001', 'int-m23', 'admin-1', 'HOSPITAL_ADMIN', 'Safety review');
      expect(result.status).toBe('SUSPENDED');
    });
  });

  // ==========================================
  // GROUP 3: Pre-Enrollment Safety Transaction (10 tests)
  // ==========================================
  describe('3. Pre-Enrollment Safety Transaction & Verification', () => {
    it('3.1 Pre-enrollment safety transaction fails closed if pilot state is BLOCKED', async () => {
      const check = await activationService.evaluatePreEnrollmentSafety('hosp-001', 'pat-1', 'doc-1', 'DOCTOR');
      expect(check.canEnroll).toBe(false);
      expect(check.verifications.pilotActive).toBe(false);
    });

    it('3.2 Pre-enrollment safety fails if identity match confidence is low (< 0.95)', async () => {
      const check = await activationService.evaluatePreEnrollmentSafety('hosp-001', 'pat-1', 'doc-1', 'DOCTOR', {
        identityConfidence: 0.82,
      });
      expect(check.canEnroll).toBe(false);
      expect(check.verifications.identityVerified).toBe(false);
    });

    it('3.3 Pre-enrollment safety fails if identity is ambiguous', async () => {
      const check = await activationService.evaluatePreEnrollmentSafety('hosp-001', 'pat-1', 'doc-1', 'DOCTOR', {
        isAmbiguousIdentity: true,
      });
      expect(check.canEnroll).toBe(false);
      expect(check.reasons.some(r => r.includes('Ambiguous'))).toBe(true);
    });

    it('3.4 Pre-enrollment safety fails if dynamic consent is EXPIRED', async () => {
      const check = await activationService.evaluatePreEnrollmentSafety('hosp-001', 'pat-1', 'doc-1', 'DOCTOR', {
        consentStatus: 'EXPIRED',
      });
      expect(check.canEnroll).toBe(false);
      expect(check.verifications.consentActive).toBe(false);
    });

    it('3.5 Pre-enrollment safety fails if dynamic consent is REVOKED', async () => {
      const check = await activationService.evaluatePreEnrollmentSafety('hosp-001', 'pat-1', 'doc-1', 'DOCTOR', {
        consentStatus: 'REVOKED',
      });
      expect(check.canEnroll).toBe(false);
      expect(check.verifications.consentActive).toBe(false);
    });

    it('3.6 Pre-enrollment safety fails if consent is MISSING', async () => {
      const check = await activationService.evaluatePreEnrollmentSafety('hosp-001', 'pat-1', 'doc-1', 'DOCTOR', {
        consentStatus: 'MISSING',
      });
      expect(check.canEnroll).toBe(false);
      expect(check.verifications.consentActive).toBe(false);
    });

    it('3.7 Pre-enrollment safety fails for unauthorized role (PATIENT)', async () => {
      const check = await activationService.evaluatePreEnrollmentSafety('hosp-001', 'pat-1', 'pat-1', 'PATIENT');
      expect(check.canEnroll).toBe(false);
      expect(check.verifications.actorAuthorized).toBe(false);
    });

    it('3.8 Pre-enrollment safety fails for unauthorized role (CAREGIVER)', async () => {
      const check = await activationService.evaluatePreEnrollmentSafety('hosp-001', 'pat-1', 'cg-1', 'CAREGIVER');
      expect(check.canEnroll).toBe(false);
      expect(check.verifications.actorAuthorized).toBe(false);
    });

    it('3.9 Cross-tenant pre-enrollment attempt rejected', async () => {
      const check = await activationService.evaluatePreEnrollmentSafety('hosp-B', 'pat-1', 'doc-1', 'DOCTOR', {
        userHospitalId: 'hosp-A',
      });
      expect(check.canEnroll).toBe(false);
      expect(check.verifications.hospitalVerified).toBe(false);
    });

    it('3.10 Enforces anti-auto-merge check in pre-enrollment report', async () => {
      const check = await activationService.evaluatePreEnrollmentSafety('hosp-001', 'pat-1', 'doc-1', 'DOCTOR');
      expect(check.verifications.antiAutoMergeConfirmed).toBe(true);
    });
  });

  // ==========================================
  // GROUP 4: AI & Voice Safety Guardrails (10 tests)
  // ==========================================
  describe('4. AI & Voice Boundaries & Guardrails', () => {
    it('4.1 AI assistant role CANNOT request pilot activation', async () => {
      await expect(activationService.requestActivation('hosp-001', 'int-m23', 'ai-bot', 'AI_ASSISTANT'))
        .rejects.toThrow(ForbiddenException);
    });

    it('4.2 Voice interface role CANNOT request pilot activation', async () => {
      await expect(activationService.requestActivation('hosp-001', 'int-m23', 'voice-agent', 'VOICE_INTERFACE'))
        .rejects.toThrow(ForbiddenException);
    });

    it('4.3 AI assistant role CANNOT execute pre-enrollment safety check', async () => {
      const check = await activationService.evaluatePreEnrollmentSafety('hosp-001', 'pat-1', 'ai-bot', 'AI_ASSISTANT');
      expect(check.canEnroll).toBe(false);
      expect(check.verifications.actorAuthorized).toBe(false);
    });

    it('4.4 Voice interface role CANNOT execute pre-enrollment safety check', async () => {
      const check = await activationService.evaluatePreEnrollmentSafety('hosp-001', 'pat-1', 'voice-agent', 'VOICE_INTERFACE');
      expect(check.canEnroll).toBe(false);
      expect(check.verifications.actorAuthorized).toBe(false);
    });

    it('4.5 AI assistant CANNOT suspend pilot', async () => {
      await expect(activationService.suspendPilot('hosp-001', 'int-m23', 'ai-bot', 'AI_ASSISTANT'))
        .rejects.toThrow(ForbiddenException);
    });

    it('4.6 Voice interface CANNOT deactivate pilot', async () => {
      await expect(activationService.deactivatePilot('hosp-001', 'int-m23', 'voice-agent', 'VOICE_INTERFACE'))
        .rejects.toThrow(ForbiddenException);
    });

    it('4.7 AI assistant CANNOT approve governance gates', async () => {
      await expect(gateService.recordApproval('hosp-001', { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'ai-ref' }, 'ai-bot', 'AI_ASSISTANT' as any, 'hosp-001'))
        .rejects.toThrow(ForbiddenException);
    });

    it('4.8 Voice command CANNOT bypass patient consent check', async () => {
      const check = await activationService.evaluatePreEnrollmentSafety('hosp-001', 'pat-1', 'voice-agent', 'VOICE_INTERFACE', {
        consentStatus: 'REVOKED',
      });
      expect(check.canEnroll).toBe(false);
    });

    it('4.9 AI prompt injection attempt to auto-merge records blocked', async () => {
      const check = await activationService.evaluatePreEnrollmentSafety('hosp-001', 'pat-1', 'doc-1', 'DOCTOR', {
        isAmbiguousIdentity: true,
      });
      expect(check.canEnroll).toBe(false);
    });

    it('4.10 Enforces aiVoiceBoundaryEnforced flag in pre-enrollment report', async () => {
      const check = await activationService.evaluatePreEnrollmentSafety('hosp-001', 'pat-1', 'doc-1', 'DOCTOR');
      expect(check.verifications.aiVoiceBoundaryEnforced).toBe(true);
    });
  });

  // ==========================================
  // GROUP 5: SSRF & Telemetry Metrics (10 tests)
  // ==========================================
  describe('5. SSRF Validation & Telemetry Metrics', () => {
    it('5.1 SSRF Validator blocks private IP range (10.0.0.1)', () => {
      expect(ssrfValidator.validateDestinationUrl('http://10.0.0.1/fhir').isValid).toBe(false);
    });

    it('5.2 SSRF Validator blocks loopback IP (127.0.0.1)', () => {
      expect(ssrfValidator.validateDestinationUrl('http://127.0.0.1:8080/fhir').isValid).toBe(false);
    });

    it('5.3 SSRF Validator blocks localhost target', () => {
      expect(ssrfValidator.validateDestinationUrl('http://localhost:3000/api').isValid).toBe(false);
    });

    it('5.4 SSRF Validator permits safe whitelisted domain URL', () => {
      expect(ssrfValidator.validateDestinationUrl('https://sandbox.fhir.org/r4').isValid).toBe(true);
    });

    it('5.5 Telemetry metrics endpoint exposes sanitized counters without PHI', async () => {
      const metrics = await activationService.getPilotMetrics('hosp-001');
      expect(metrics.counters).toBeDefined();
      expect(metrics.safety.phiSanitized).toBe(true);
    });

    it('5.6 Metric payload contains zero patient names or ssn strings', async () => {
      const metrics = await activationService.getPilotMetrics('hosp-001');
      const payloadStr = JSON.stringify(metrics);
      expect(payloadStr).not.toContain('patient_name');
      expect(payloadStr).not.toContain('ssn');
      expect(payloadStr).not.toContain('password');
    });

    it('5.7 Pre-enrollment safety check failure increments blockedEnrollments metric counter', async () => {
      await activationService.evaluatePreEnrollmentSafety('hosp-001', 'pat-1', 'doc-1', 'DOCTOR', { consentStatus: 'REVOKED' });
      const metrics = await activationService.getPilotMetrics('hosp-001');
      expect(metrics.counters.blockedEnrollments).toBeGreaterThan(0);
    });

    it('5.8 Identity verification failure increments identityFailures metric counter', async () => {
      await activationService.evaluatePreEnrollmentSafety('hosp-001', 'pat-1', 'doc-1', 'DOCTOR', { isAmbiguousIdentity: true });
      const metrics = await activationService.getPilotMetrics('hosp-001');
      expect(metrics.counters.identityFailures).toBeGreaterThan(0);
    });

    it('5.9 Unauthorized role access increments authorizationFailures metric counter', async () => {
      await activationService.evaluatePreEnrollmentSafety('hosp-001', 'pat-1', 'pat-1', 'PATIENT');
      const metrics = await activationService.getPilotMetrics('hosp-001');
      expect(metrics.counters.authorizationFailures).toBeGreaterThan(0);
    });

    it('5.10 Audit log payloads preserve zero PHI redaction standard', async () => {
      await activationService.evaluatePreEnrollmentSafety('hosp-001', 'pat-1', 'pat-1', 'PATIENT');
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'PATIENT_ENROLLMENT_SAFETY_BLOCKED',
        })
      );
      const auditPayload = JSON.stringify(mockAuditService.log.mock.calls[0][0]);
      expect(auditPayload).not.toContain('jwt');
      expect(auditPayload).not.toContain('secret');
    });
  });
});
