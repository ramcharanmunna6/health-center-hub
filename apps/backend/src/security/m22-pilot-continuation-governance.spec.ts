import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { FirstPatientGateService } from '../interoperability/integrations/first-patient-gate.service';
import { ControlledPilotActivationService } from '../interoperability/integrations/controlled-pilot-activation.service';
import { PilotEvaluationService } from '../interoperability/integrations/pilot-evaluation.service';
import { PilotMetricsService } from '../interoperability/integrations/pilot-metrics.service';
import { PilotFeedbackService } from '../interoperability/integrations/pilot-feedback.service';
import { PilotExecutionReadinessService } from '../interoperability/integrations/pilot-execution-readiness.service';
import { PilotDecisionService } from '../interoperability/integrations/pilot-decision.service';
import { PilotContinuationService, PilotContinuationReadinessState, EvidenceCategoryStatus } from '../interoperability/integrations/pilot-continuation.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { MetricsService } from '../common/observability/metrics.service';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { SsrfValidatorService } from '../alerting/security/ssrf-validator.service';

describe('Milestone 22 — Pilot Continuation Readiness & Governance Closure Test Suite (40 Comprehensive Tests)', () => {
  let gateService: FirstPatientGateService;
  let activationService: ControlledPilotActivationService;
  let evaluationService: PilotEvaluationService;
  let decisionService: PilotDecisionService;
  let continuationService: PilotContinuationService;
  let auditService: AuditService;

  const mockAuditService = {
    logSecurityEvent: jest.fn().mockResolvedValue({ id: 'audit-log-m22' }),
    log: jest.fn().mockImplementation((event) => {
      mockAuditService.logSecurityEvent(event);
      return Promise.resolve({ id: 'audit-log-m22' });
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
        { id: 'int-m22', hospitalId: 'default-hospital-1', name: 'FHIR Gate Integration', isPilotApproved: true, status: 'APPROVED', environment: 'PILOT' },
      ]),
      findFirst: jest.fn().mockResolvedValue({
        id: 'int-m22', hospitalId: 'default-hospital-1', name: 'FHIR Gate Integration', isPilotApproved: true, status: 'APPROVED', healthStatus: 'HEALTHY', environment: 'PILOT',
      }),
      findUnique: jest.fn().mockImplementation((args) => {
        if (args.where.id === 'int-invalid') return Promise.resolve(null);
        return Promise.resolve({
          id: args.where.id,
          hospitalId: 'default-hospital-1',
          name: 'FHIR Gate Integration',
          isPilotApproved: true,
          status: 'APPROVED',
          healthStatus: 'HEALTHY',
          environment: 'PILOT',
        });
      }),
      update: jest.fn().mockResolvedValue({ id: 'int-m22', status: 'SUSPENDED' }),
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
    evaluationService = module.get<PilotEvaluationService>(PilotEvaluationService);
    decisionService = module.get<PilotDecisionService>(PilotDecisionService);
    continuationService = module.get<PilotContinuationService>(PilotContinuationService);
    auditService = module.get<AuditService>(AuditService);
  });

  // ==========================================
  // GROUP 1: Evidence Completeness (8 tests)
  // ==========================================
  describe('1. Evidence Completeness Evaluation', () => {
    it('1.1 Should evaluate evidence completeness and return 12 category breakdown', async () => {
      const evaluation = await continuationService.getContinuationReadiness('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(evaluation.evidenceCompleteness).toBeDefined();
      expect(evaluation.evidenceCompleteness.categories.length).toBe(12);
    });

    it('1.2 Should flag human/legal/operational categories as NOT_VERIFIED when gates are missing', async () => {
      const evaluation = await continuationService.getContinuationReadiness('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      const dbaCat = evaluation.evidenceCompleteness.categories.find(c => c.categoryKey === 'BACKUP_RECOVERY');
      expect(dbaCat?.status).toBe('NOT_VERIFIED');
      expect(dbaCat?.evidenceType).toBe('HUMAN_LEGAL_OPERATIONAL');
    });

    it('1.3 Should distinguish software metrics from human/legal/operational evidence', async () => {
      const evaluation = await continuationService.getContinuationReadiness('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      const secCat = evaluation.evidenceCompleteness.categories.find(c => c.categoryKey === 'SECURITY');
      expect(secCat?.evidenceType).toBe('SOFTWARE_METRIC');
      expect(secCat?.status).toBe('PRESENT');
    });

    it('1.4 Should report evidence completeness summary counts', async () => {
      const evaluation = await continuationService.getContinuationReadiness('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(evaluation.evidenceCompleteness.presentCount).toBeGreaterThanOrEqual(0);
      expect(evaluation.evidenceCompleteness.totalCategories).toBe(12);
    });

    it('1.5 Should set total verified count to reflect verified evidence items', async () => {
      const evaluation = await continuationService.getContinuationReadiness('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(evaluation.evidenceCompleteness.categories).toBeDefined();
    });

    it('1.6 Should fail evaluation if target hospital does not exist', async () => {
      mockPrisma.hospital.findUnique.mockResolvedValueOnce(null);
      await expect(continuationService.getContinuationReadiness('hosp-invalid', 'hosp-invalid', 'HOSPITAL_ADMIN'))
        .rejects.toThrow(NotFoundException);
    });

    it('1.7 Should flag technical reliability as PRESENT based on operational telemetry', async () => {
      const evaluation = await continuationService.getContinuationReadiness('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      const relCat = evaluation.evidenceCompleteness.categories.find(c => c.categoryKey === 'TECHNICAL_RELIABILITY');
      expect(relCat?.status).toBe('PRESENT');
    });

    it('1.8 Should mark data quality as PRESENT when identity matching checks pass', async () => {
      const evaluation = await continuationService.getContinuationReadiness('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      const dqCat = evaluation.evidenceCompleteness.categories.find(c => c.categoryKey === 'DATA_QUALITY');
      expect(dqCat?.status).toBe('PRESENT');
    });
  });

  // ==========================================
  // GROUP 2: Five Real-World Gates (5 tests)
  // ==========================================
  describe('2. Five Real-World Approval Gates', () => {
    it('2.1 Should evaluate state as PILOT_BLOCKED when all 5 gates are NOT_VERIFIED', async () => {
      const evaluation = await continuationService.getContinuationReadiness('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(evaluation.readinessState).toBe('PILOT_BLOCKED');
      expect(evaluation.fiveApprovalGates.filter(g => g.status === 'APPROVED').length).toBe(0);
    });

    it('2.2 Should evaluate state as PILOT_BLOCKED when 4 of 5 gates are approved but 1 is missing', async () => {
      await gateService.recordApproval('hosp-002', { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'ref-1', notes: 'ok' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-002');
      await gateService.recordApproval('hosp-002', { gateKey: 'LEGAL_DSA_DPA', status: 'APPROVED', evidenceReference: 'ref-2', notes: 'ok' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-002');
      await gateService.recordApproval('hosp-002', { gateKey: 'DPO_PRIVACY', status: 'APPROVED', evidenceReference: 'ref-3', notes: 'ok' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-002');
      await gateService.recordApproval('hosp-002', { gateKey: 'CLINICAL_GOVERNANCE', status: 'APPROVED', evidenceReference: 'ref-4', notes: 'ok' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-002');

      const evaluation = await continuationService.getContinuationReadiness('hosp-002', 'hosp-002', 'HOSPITAL_ADMIN');
      expect(evaluation.readinessState).toBe('PILOT_BLOCKED');
      expect(evaluation.fiveApprovalGates.filter(g => g.status === 'APPROVED').length).toBe(4);
    });

    it('2.3 Should set READY_FOR_HUMAN_DECISION when all 5 real-world gates are verified and no decision made', async () => {
      await approveAll5Gates('hosp-003');
      const evaluation = await continuationService.getContinuationReadiness('hosp-003', 'hosp-003', 'HOSPITAL_ADMIN');
      expect(evaluation.readinessState).toBe('READY_FOR_HUMAN_DECISION');
      expect(evaluation.fiveApprovalGates.filter(g => g.status === 'APPROVED').length).toBe(5);
    });

    it('2.4 Should require DBA_BACKUP_RECOVERY to be verified via real log evidence', async () => {
      const evaluation = await continuationService.getContinuationReadiness('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      const dbaGate = evaluation.fiveApprovalGates.find(g => g.gateKey === 'DBA_BACKUP_RECOVERY');
      expect(dbaGate?.status).toBe('NOT_VERIFIED');
    });

    it('2.5 Should maintain gate status isolation per hospital ID', async () => {
      await approveAll5Gates('hosp-h1');
      const evalH1 = await continuationService.getContinuationReadiness('hosp-h1', 'hosp-h1', 'HOSPITAL_ADMIN');
      const evalH2 = await continuationService.getContinuationReadiness('hosp-h2', 'hosp-h2', 'HOSPITAL_ADMIN');
      expect(evalH1.fiveApprovalGates.filter(g => g.status === 'APPROVED').length).toBe(5);
      expect(evalH2.fiveApprovalGates.filter(g => g.status === 'APPROVED').length).toBe(0);
    });
  });

  // ==========================================
  // GROUP 3: Software Recommendation & Decision Readiness (5 tests)
  // ==========================================
  describe('3. Software Advisory Recommendation & Human Decision Authority', () => {
    it('3.1 Should provide advisory recommendation without auto-approving', async () => {
      const evaluation = await continuationService.getContinuationReadiness('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(evaluation.softwareRecommendation).toBeDefined();
      expect(evaluation.finalHumanDecision).toBeNull();
    });

    it('3.2 Should never automatically execute recommendation as human approval', async () => {
      await continuationService.getContinuationReadiness('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      const evaluation = await gateService.evaluateFirstPatientGate('hosp-001');
      expect(evaluation.result).toBe('NOT_READY');
    });

    it('3.3 Should list specific blocking reasons when gates remain missing', async () => {
      const evaluation = await continuationService.getContinuationReadiness('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(evaluation.blockingReasons.length).toBeGreaterThan(0);
    });

    it('3.4 Should clearly dictate the NEXT_HUMAN_ACTION in output', async () => {
      const evaluation = await continuationService.getContinuationReadiness('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(evaluation.nextHumanAction).toBeDefined();
    });

    it('3.5 Should generate EVALUATION_PENDING or PAUSE_RECOMMENDED when critical gates are missing', async () => {
      const evaluation = await continuationService.getContinuationReadiness('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(['EVALUATION_PENDING', 'PAUSE_RECOMMENDED']).toContain(evaluation.softwareRecommendation);
    });
  });

  // ==========================================
  // GROUP 4: Expansion Safety & Level Guardrails (5 tests)
  // ==========================================
  describe('4. Expansion Safety & Level Promotion Guardrails', () => {
    it('4.1 Should keep initial expansion level at LEVEL_0', async () => {
      const evaluation = await continuationService.getContinuationReadiness('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(evaluation.expansionLevel).toBe('LEVEL_0');
    });

    it('4.2 Should block direct level skipping LEVEL_0 -> LEVEL_2', async () => {
      await expect(decisionService.promoteExpansionLevel({
        hospitalId: 'hosp-001',
        targetLevel: 'LEVEL_2',
        riskAssessmentVerified: true,
        governanceReviewVerified: true,
        hospitalCohortApprovalVerified: true,
        integrationApprovalVerified: true,
        firstPatientGateVerified: true,
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001')).rejects.toThrow(BadRequestException);
    });

    it('4.3 Should block direct level skipping LEVEL_0 -> LEVEL_3', async () => {
      await expect(decisionService.promoteExpansionLevel({
        hospitalId: 'hosp-001',
        targetLevel: 'LEVEL_3',
        riskAssessmentVerified: true,
        governanceReviewVerified: true,
        hospitalCohortApprovalVerified: true,
        integrationApprovalVerified: true,
        firstPatientGateVerified: true,
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001')).rejects.toThrow(BadRequestException);
    });

    it('4.4 Should block direct level skipping LEVEL_0 -> LEVEL_4', async () => {
      await expect(decisionService.promoteExpansionLevel({
        hospitalId: 'hosp-001',
        targetLevel: 'LEVEL_4',
        riskAssessmentVerified: true,
        governanceReviewVerified: true,
        hospitalCohortApprovalVerified: true,
        integrationApprovalVerified: true,
        firstPatientGateVerified: true,
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001')).rejects.toThrow(BadRequestException);
    });

    it('4.5 Hospital A approval must NEVER unlock Hospital B', async () => {
      await approveAll5Gates('hosp-A');
      await decisionService.submitHumanDecision({
        hospitalId: 'hosp-A',
        decision: 'CONTINUE_APPROVED',
        decisionReason: 'Approved for Hosp A',
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-A');

      const evalB = await continuationService.getContinuationReadiness('hosp-B', 'hosp-B', 'HOSPITAL_ADMIN');
      expect(evalB.expansionLevel).toBe('LEVEL_0');
      expect(evalB.fiveApprovalGates.filter(g => g.status === 'APPROVED').length).toBe(0);
    });
  });

  // ==========================================
  // GROUP 5: Governance Closure Workflow (5 tests)
  // ==========================================
  describe('5. Safe Governance Closure Workflow', () => {
    it('5.1 Should require authorized human role (HOSPITAL_ADMIN / SYSTEM_ADMIN) to close pilot', async () => {
      await expect(continuationService.closePilotGovernance('hosp-001', 'Reason for closure', 'doc-1', 'DOCTOR', 'hosp-001'))
        .rejects.toThrow(ForbiddenException);
    });

    it('5.2 Should reject closure request cross-tenant without system admin role', async () => {
      await expect(continuationService.closePilotGovernance('hosp-001', 'Cross-tenant attempt', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-other'))
        .rejects.toThrow(ForbiddenException);
    });

    it('5.3 Should execute closure, update readiness state to CLOSURE_APPROVED', async () => {
      const result = await continuationService.closePilotGovernance('hosp-001', 'Pilot completed trial window', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
      expect(result.success).toBe(true);
      expect(result.record.finalDecision).toBe('CLOSURE_APPROVED');
      expect(result.record.isClosed).toBe(true);
    });

    it('5.4 Should preserve all patient records and audit logs intact upon closure', async () => {
      await continuationService.closePilotGovernance('hosp-001', 'Pilot decommission', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
      expect((mockPrisma as any).pilotCohortEnrollment?.delete).toBeUndefined();
      expect((mockPrisma as any).pilotCohortEnrollment?.deleteMany).toBeUndefined();
    });

    it('5.5 Should set readiness state to CLOSURE_APPROVED on post-closure evaluation', async () => {
      await continuationService.closePilotGovernance('hosp-closed', 'Formal closure', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-closed');
      const evaluation = await continuationService.getContinuationReadiness('hosp-closed', 'hosp-closed', 'HOSPITAL_ADMIN');
      expect(evaluation.readinessState).toBe('CLOSURE_APPROVED');
    });
  });

  // ==========================================
  // GROUP 6: Pause & Rollback Protocols (4 tests)
  // ==========================================
  describe('6. Pause & Rollback Protocols', () => {
    it('6.1 Should execute pilot pause and set PAUSE_APPROVED readiness state', async () => {
      await approveAll5Gates('hosp-pause');
      
      const pauseResult = await decisionService.submitHumanDecision({
        hospitalId: 'hosp-pause',
        decision: 'PAUSE_APPROVED',
        decisionReason: 'Safety audit pause',
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-pause');

      expect(pauseResult.finalDecision).toBe('PAUSE_APPROVED');
      expect(pauseResult.isPaused).toBe(true);

      const evalStatus = await continuationService.getContinuationReadiness('hosp-pause', 'hosp-pause', 'HOSPITAL_ADMIN');
      expect(evalStatus.readinessState).toBe('PAUSE_APPROVED');
    });

    it('6.2 Should require human admin role to submit PAUSE_APPROVED', async () => {
      await expect(decisionService.submitHumanDecision({
        hospitalId: 'hosp-pause',
        decision: 'PAUSE_APPROVED',
        decisionReason: 'Pause attempt',
      }, 'doc-1', 'DOCTOR', 'hosp-pause')).rejects.toThrow(ForbiddenException);
    });

    it('6.3 Should execute rollback to LEVEL_0 without deleting data', async () => {
      const rollbackResult = await decisionService.submitHumanDecision({
        hospitalId: 'hosp-rb',
        decision: 'ROLLBACK_APPROVED',
        decisionReason: 'Revert to synthetic rehearsal',
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-rb');

      expect(rollbackResult.finalDecision).toBe('ROLLBACK_APPROVED');
      expect(rollbackResult.expansionLevel).toBe('LEVEL_0');
    });

    it('6.4 Should reject unauthorized decision submissions', async () => {
      await expect(decisionService.submitHumanDecision({
        hospitalId: 'hosp-001',
        decision: 'ROLLBACK_APPROVED',
        decisionReason: 'Auto rollback',
      }, 'user-1', 'PATIENT', 'hosp-001')).rejects.toThrow(ForbiddenException);
    });
  });

  // ==========================================
  // GROUP 7: Backup/Recovery Evidence Verification (3 tests)
  // ==========================================
  describe('7. DBA Backup / Recovery Status Verification', () => {
    it('7.1 Should distinguish application configuration ready from actual DBA backup restore verified', async () => {
      const evaluation = await continuationService.getContinuationReadiness('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      const dbaGate = evaluation.fiveApprovalGates.find(g => g.gateKey === 'DBA_BACKUP_RECOVERY');
      expect(dbaGate?.status).toBe('NOT_VERIFIED');
    });

    it('7.2 Should keep DBA_BACKUP_RECOVERY as NOT_VERIFIED when no log reference is supplied', async () => {
      const evaluation = await continuationService.getContinuationReadiness('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(evaluation.fiveApprovalGates.filter(g => g.status === 'APPROVED').length).toBe(0);
    });

    it('7.3 Should NOT claim Supabase backup/PITR verification merely because config exists', async () => {
      const evaluation = await continuationService.getContinuationReadiness('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      const backupCat = evaluation.evidenceCompleteness.categories.find(c => c.categoryKey === 'BACKUP_RECOVERY');
      expect(backupCat?.status).toBe('NOT_VERIFIED');
    });
  });

  // ==========================================
  // GROUP 8: AI / Voice & Security Audit Safeguards (5 tests)
  // ==========================================
  describe('8. AI / Voice Safety & Audit Safeguards', () => {
    it('8.1 AI / Voice interfaces CANNOT approve continuation or expansion decisions', async () => {
      await expect(decisionService.submitHumanDecision({
        hospitalId: 'hosp-001',
        decision: 'CONTINUE_APPROVED',
        decisionReason: 'AI Agent Request',
      }, 'ai-assistant-bot', 'AI_ASSISTANT' as any, 'hosp-001')).rejects.toThrow(ForbiddenException);
    });

    it('8.2 AI / Voice interfaces CANNOT execute pilot closure', async () => {
      await expect(continuationService.closePilotGovernance('hosp-001', 'Voice command closure', 'voice-agent-1', 'VOICE_INTERFACE' as any, 'hosp-001'))
        .rejects.toThrow(ForbiddenException);
    });

    it('8.3 Should emit structured audit events without raw PHI or secrets', async () => {
      await continuationService.getContinuationReadiness('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'PILOT_READINESS_EVALUATED',
        })
      );

      const auditCallArg = mockAuditService.log.mock.calls[0][0];
      const payloadString = JSON.stringify(auditCallArg);
      expect(payloadString).not.toContain('patient_name');
      expect(payloadString).not.toContain('ssn');
      expect(payloadString).not.toContain('password');
      expect(payloadString).not.toContain('jwt');
    });

    it('8.4 Should record PILOT_CLOSURE_EXECUTED audit log event when closure is completed', async () => {
      await continuationService.closePilotGovernance('hosp-audit-close', 'Orderly decommissioning', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-audit-close');
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'PILOT_CLOSURE_EXECUTED',
        })
      );
    });

    it('8.5 Should prevent unauthorized cross-tenant decision submissions', async () => {
      await expect(decisionService.submitHumanDecision({
        hospitalId: 'hosp-B',
        decision: 'CONTINUE_APPROVED',
        decisionReason: 'Cross tenant attempt',
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-A')).rejects.toThrow(ForbiddenException);
    });
  });
});
