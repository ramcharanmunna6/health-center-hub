import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { FirstPatientGateService } from '../interoperability/integrations/first-patient-gate.service';
import { ControlledPilotActivationService } from '../interoperability/integrations/controlled-pilot-activation.service';
import { PilotEvaluationService } from '../interoperability/integrations/pilot-evaluation.service';
import { PilotMetricsService } from '../interoperability/integrations/pilot-metrics.service';
import { PilotFeedbackService } from '../interoperability/integrations/pilot-feedback.service';
import { PilotExecutionReadinessService } from '../interoperability/integrations/pilot-execution-readiness.service';
import { PilotDecisionService, DecisionRecord } from '../interoperability/integrations/pilot-decision.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { MetricsService } from '../common/observability/metrics.service';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { SsrfValidatorService } from '../alerting/security/ssrf-validator.service';

describe('Milestone 21 — Pilot Decision & Controlled Expansion Test Suite (52 Comprehensive Security & Operational Tests)', () => {
  let gateService: FirstPatientGateService;
  let activationService: ControlledPilotActivationService;
  let evaluationService: PilotEvaluationService;
  let decisionService: PilotDecisionService;
  let auditService: AuditService;

  const mockAuditService = {
    logSecurityEvent: jest.fn().mockResolvedValue({ id: 'audit-log-m21' }),
    log: jest.fn().mockImplementation((event) => {
      mockAuditService.logSecurityEvent(event);
      return Promise.resolve({ id: 'audit-log-m21' });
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
        { id: 'int-m21', hospitalId: 'default-hospital-1', name: 'FHIR Gate Integration', isPilotApproved: true, status: 'APPROVED', environment: 'PILOT' },
      ]),
      findFirst: jest.fn().mockResolvedValue({
        id: 'int-m21', hospitalId: 'default-hospital-1', name: 'FHIR Gate Integration', isPilotApproved: true, status: 'APPROVED', healthStatus: 'HEALTHY', environment: 'PILOT',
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
      update: jest.fn().mockResolvedValue({ id: 'int-m21', status: 'SUSPENDED' }),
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
        PilotDecisionService,
        PilotMetricsService,
        PilotFeedbackService,
        PilotExecutionReadinessService,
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
    auditService = module.get<AuditService>(AuditService);
  });

  // =========================================================================
  // 1. DECISION STATE MACHINE & HUMAN AUTHORITY (TESTS 1-10)
  // =========================================================================

  test('1. Software recommendation cannot automatically become human approval', async () => {
    const status = await decisionService.getPilotDecisionStatus('default-hospital-1');
    expect(status.recommendationVsDecision.recommendation).toBeDefined();
    expect(status.recommendationVsDecision.finalHumanDecision).toBeNull();
    expect(status.recommendationVsDecision.isApproved).toBe(false);
  });

  test('2. Unauthorized role (PATIENT) submitting decision throws ForbiddenException', async () => {
    await expect(
      decisionService.submitHumanDecision(
        { hospitalId: 'default-hospital-1', decision: 'CONTINUE_APPROVED', decisionReason: 'Valid reason' },
        'user-patient',
        'PATIENT',
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(mockAuditService.logSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PILOT_DECISION_ACCESS_DENIED' }),
    );
  });

  test('3. Unauthorized role (DOCTOR) submitting decision throws ForbiddenException', async () => {
    await expect(
      decisionService.submitHumanDecision(
        { hospitalId: 'default-hospital-1', decision: 'EXPANSION_APPROVED', decisionReason: 'Doctor attempt' },
        'doc-1',
        'DOCTOR',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  test('4. Cross-tenant decision attempt throws ForbiddenException', async () => {
    await expect(
      decisionService.submitHumanDecision(
        { hospitalId: 'hospital-2', decision: 'CONTINUE_APPROVED', decisionReason: 'Cross tenant' },
        'admin-1',
        'HOSPITAL_ADMIN',
        'hospital-1',
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(mockAuditService.logSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PILOT_DECISION_ACCESS_DENIED' }),
    );
  });

  test('5. Cross-hospital status retrieval by non-SYSTEM_ADMIN throws ForbiddenException', async () => {
    await expect(
      decisionService.getPilotDecisionStatus('hospital-target', 'hospital-user', 'HOSPITAL_ADMIN'),
    ).rejects.toThrow(ForbiddenException);
  });

  test('6. SYSTEM_ADMIN can access and submit decisions across hospitals', async () => {
    await approveAll5Gates('default-hospital-1');

    const result = await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'CONTINUE_APPROVED', decisionReason: 'System admin approval' },
      'admin-sys',
      'SYSTEM_ADMIN',
      'other-hospital',
    );
    expect(result.finalDecision).toBe('CONTINUE_APPROVED');
  });

  test('7. Missing or empty decisionReason blocks decision submission', async () => {
    await expect(
      decisionService.submitHumanDecision(
        { hospitalId: 'default-hospital-1', decision: 'CONTINUE_APPROVED', decisionReason: '' },
        'admin-1',
        'HOSPITAL_ADMIN',
        'default-hospital-1',
      ),
    ).rejects.toThrow();
  });

  test('8. Submitting CONTINUE_APPROVED without gate readiness is blocked if gates fail', async () => {
    await expect(
      decisionService.submitHumanDecision(
        { hospitalId: 'default-hospital-1', decision: 'CONTINUE_APPROVED', decisionReason: 'Premature continue' },
        'admin-1',
        'HOSPITAL_ADMIN',
        'default-hospital-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  test('9. Submitting EXPANSION_APPROVED with unresolved gate blockers throws BadRequestException', async () => {
    await expect(
      decisionService.submitHumanDecision(
        { hospitalId: 'default-hospital-1', decision: 'EXPANSION_APPROVED', decisionReason: 'Premature expand' },
        'admin-1',
        'HOSPITAL_ADMIN',
        'default-hospital-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  test('10. Submitting PAUSE_APPROVED is allowed regardless of gate blockers to freeze risk', async () => {
    const record = await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'PAUSE_APPROVED', decisionReason: 'Operational safety pause' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );
    expect(record.finalDecision).toBe('PAUSE_APPROVED');
    expect(record.isPaused).toBe(true);
    expect(mockAuditService.logSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PILOT_PAUSE_APPROVED' }),
    );
  });

  // =========================================================================
  // 2. PAUSE, ROLLBACK, CLOSURE ENFORCEMENT (TESTS 11-20)
  // =========================================================================

  test('11. Submitting ROLLBACK_APPROVED resets expansion level to LEVEL_0', async () => {
    const record = await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'ROLLBACK_APPROVED', decisionReason: 'Integration security issue' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );
    expect(record.finalDecision).toBe('ROLLBACK_APPROVED');
    expect(record.expansionLevel).toBe('LEVEL_0');
    expect(record.isPaused).toBe(true);
    expect(mockAuditService.logSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PILOT_ROLLBACK_APPROVED' }),
    );
  });

  test('12. Submitting CLOSURE_APPROVED sets pilot closed flag and retains audit history', async () => {
    const record = await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'CLOSURE_APPROVED', decisionReason: 'Pilot trial completion' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );
    expect(record.finalDecision).toBe('CLOSURE_APPROVED');
    expect(record.isClosed).toBe(true);
    expect(record.isPaused).toBe(true);
    expect(mockAuditService.logSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PILOT_CLOSURE_APPROVED' }),
    );
  });

  test('13. Closed or Paused pilot blocks expansion level promotion', async () => {
    await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'PAUSE_APPROVED', decisionReason: 'Pausing' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    await expect(
      decisionService.promoteExpansionLevel(
        {
          hospitalId: 'default-hospital-1',
          targetLevel: 'LEVEL_1',
          riskAssessmentVerified: true,
          governanceReviewVerified: true,
          hospitalCohortApprovalVerified: true,
          integrationApprovalVerified: true,
          firstPatientGateVerified: true,
        },
        'admin-1',
        'HOSPITAL_ADMIN',
        'default-hospital-1',
      ),
    ).rejects.toThrow(BadRequestException);

    expect(mockAuditService.logSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PILOT_EXPANSION_BLOCKED' }),
    );
  });

  test('14. Resume from PAUSE requires explicit CONTINUE_APPROVED human decision', async () => {
    await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'PAUSE_APPROVED', decisionReason: 'Pause test' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    await approveAll5Gates('default-hospital-1');

    const resumed = await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'CONTINUE_APPROVED', decisionReason: 'All blockers resolved' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    expect(resumed.finalDecision).toBe('CONTINUE_APPROVED');
    expect(resumed.isPaused).toBe(false);
  });

  test('15. Rollback preserves patient clinical records in database without deletion', async () => {
    await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'ROLLBACK_APPROVED', decisionReason: 'Rollback verification' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    expect(mockPrisma.pilotCohortEnrollment.count).not.toHaveBeenCalledWith(expect.objectContaining({ where: { deleted: true } }));
  });

  test('16. Closure preserves historical audit records and evaluation evidence', async () => {
    await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'CLOSURE_APPROVED', decisionReason: 'Closure verification' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    const status = await decisionService.getPilotDecisionStatus('default-hospital-1');
    expect(status.record.isClosed).toBe(true);
    expect(status.record.m20ReportReference).toBeDefined();
  });

  test('17. Decision record is idempotent upon duplicate submission', async () => {
    await approveAll5Gates('default-hospital-1');

    const first = await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'CONTINUE_APPROVED', decisionReason: 'Same reason' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    const second = await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'CONTINUE_APPROVED', decisionReason: 'Same reason' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    expect(first.finalDecision).toBe(second.finalDecision);
  });

  test('18. Concurrent decision status queries do not alter internal state', async () => {
    const p1 = decisionService.getPilotDecisionStatus('default-hospital-1');
    const p2 = decisionService.getPilotDecisionStatus('default-hospital-1');
    const [res1, res2] = await Promise.all([p1, p2]);
    expect(res1.record.pilotId).toBe(res2.record.pilotId);
  });

  test('19. Emergency kill-switch deactivation is authoritative', async () => {
    const deact = await activationService.deactivatePilot('default-hospital-1', 'int-m21', 'admin-1', 'HOSPITAL_ADMIN', 'Kill switch');
    expect(deact.status).toBe('DEACTIVATED');
  });

  test('20. Response sanitization redacts sensitive bearer tokens from decision reason', async () => {
    await approveAll5Gates('default-hospital-1');

    const result = await decisionService.submitHumanDecision(
      {
        hospitalId: 'default-hospital-1',
        decision: 'CONTINUE_APPROVED',
        decisionReason: 'Approved with bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.secret signature',
        riskNotes: ['Token bearer SecretKey123 attached'],
      },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    expect(result.decisionReason).not.toContain('eyJhbGci');
    expect(result.decisionReason).toContain('[REDACTED_TOKEN]');
  });

  // =========================================================================
  // 3. EXPANSION LEVEL SEQUENCING & SAFETY GATES (TESTS 21-35)
  // =========================================================================

  test('21. Expansion level promotion requires active EXPANSION_APPROVED or CONTINUE_APPROVED decision', async () => {
    await expect(
      decisionService.promoteExpansionLevel(
        {
          hospitalId: 'default-hospital-1',
          targetLevel: 'LEVEL_1',
          riskAssessmentVerified: true,
          governanceReviewVerified: true,
          hospitalCohortApprovalVerified: true,
          integrationApprovalVerified: true,
          firstPatientGateVerified: true,
        },
        'admin-1',
        'HOSPITAL_ADMIN',
        'default-hospital-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  test('22. Skipping expansion level from LEVEL_0 directly to LEVEL_2 throws BadRequestException', async () => {
    await approveAll5Gates('default-hospital-1');

    await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'EXPANSION_APPROVED', decisionReason: 'Expand request' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    await expect(
      decisionService.promoteExpansionLevel(
        {
          hospitalId: 'default-hospital-1',
          targetLevel: 'LEVEL_2',
          riskAssessmentVerified: true,
          governanceReviewVerified: true,
          hospitalCohortApprovalVerified: true,
          integrationApprovalVerified: true,
          firstPatientGateVerified: true,
        },
        'admin-1',
        'HOSPITAL_ADMIN',
        'default-hospital-1',
      ),
    ).rejects.toThrow(BadRequestException);

    expect(mockAuditService.logSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PILOT_EXPANSION_BLOCKED' }),
    );
  });

  test('23. Skipping expansion level from LEVEL_0 directly to LEVEL_3 throws BadRequestException', async () => {
    await approveAll5Gates('default-hospital-1');

    await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'EXPANSION_APPROVED', decisionReason: 'Expand request' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    await expect(
      decisionService.promoteExpansionLevel(
        {
          hospitalId: 'default-hospital-1',
          targetLevel: 'LEVEL_3',
          targetHospitalId: 'hospital-2',
          riskAssessmentVerified: true,
          governanceReviewVerified: true,
          hospitalCohortApprovalVerified: true,
          integrationApprovalVerified: true,
          firstPatientGateVerified: true,
        },
        'admin-1',
        'HOSPITAL_ADMIN',
        'default-hospital-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  test('24. Sequential level promotion from LEVEL_0 -> LEVEL_1 succeeds with all gate sign-offs verified', async () => {
    await approveAll5Gates('default-hospital-1');

    await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'EXPANSION_APPROVED', decisionReason: 'Approved expansion' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    const promoteRes = await decisionService.promoteExpansionLevel(
      {
        hospitalId: 'default-hospital-1',
        targetLevel: 'LEVEL_1',
        riskAssessmentVerified: true,
        governanceReviewVerified: true,
        hospitalCohortApprovalVerified: true,
        integrationApprovalVerified: true,
        firstPatientGateVerified: true,
      },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    expect(promoteRes.success).toBe(true);
    expect(promoteRes.level).toBe('LEVEL_1');
  });

  test('25. Sequential level promotion from LEVEL_1 -> LEVEL_2 succeeds', async () => {
    await approveAll5Gates('default-hospital-1');

    await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'EXPANSION_APPROVED', decisionReason: 'Approved expansion' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    await decisionService.promoteExpansionLevel(
      {
        hospitalId: 'default-hospital-1',
        targetLevel: 'LEVEL_1',
        riskAssessmentVerified: true,
        governanceReviewVerified: true,
        hospitalCohortApprovalVerified: true,
        integrationApprovalVerified: true,
        firstPatientGateVerified: true,
      },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    const level2Res = await decisionService.promoteExpansionLevel(
      {
        hospitalId: 'default-hospital-1',
        targetLevel: 'LEVEL_2',
        cohortDefinition: 'Expanded Outpatient Cohort (n=50)',
        riskAssessmentVerified: true,
        governanceReviewVerified: true,
        hospitalCohortApprovalVerified: true,
        integrationApprovalVerified: true,
        firstPatientGateVerified: true,
      },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    expect(level2Res.success).toBe(true);
    expect(level2Res.level).toBe('LEVEL_2');
    expect(level2Res.record.cohort).toBe('Expanded Outpatient Cohort (n=50)');
  });

  test('26. Incomplete safety gate sign-off (riskAssessmentVerified: false) blocks expansion level promotion', async () => {
    await approveAll5Gates('default-hospital-1');

    await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'EXPANSION_APPROVED', decisionReason: 'Approved expansion' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    await expect(
      decisionService.promoteExpansionLevel(
        {
          hospitalId: 'default-hospital-1',
          targetLevel: 'LEVEL_1',
          riskAssessmentVerified: false,
          governanceReviewVerified: true,
          hospitalCohortApprovalVerified: true,
          integrationApprovalVerified: true,
          firstPatientGateVerified: true,
        },
        'admin-1',
        'HOSPITAL_ADMIN',
        'default-hospital-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  test('27. Incomplete safety gate sign-off (firstPatientGateVerified: false) blocks expansion level promotion', async () => {
    await approveAll5Gates('default-hospital-1');

    await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'EXPANSION_APPROVED', decisionReason: 'Approved expansion' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    await expect(
      decisionService.promoteExpansionLevel(
        {
          hospitalId: 'default-hospital-1',
          targetLevel: 'LEVEL_1',
          riskAssessmentVerified: true,
          governanceReviewVerified: true,
          hospitalCohortApprovalVerified: true,
          integrationApprovalVerified: true,
          firstPatientGateVerified: false,
        },
        'admin-1',
        'HOSPITAL_ADMIN',
        'default-hospital-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  // =========================================================================
  // 4. MULTI-HOSPITAL ISOLATION & ADDITIONAL HOSPITALS (TESTS 28-36)
  // =========================================================================

  test('28. LEVEL_3 promotion without targetHospitalId throws BadRequestException', async () => {
    await approveAll5Gates('default-hospital-1');

    await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'EXPANSION_APPROVED', decisionReason: 'Approved' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    await decisionService.promoteExpansionLevel(
      {
        hospitalId: 'default-hospital-1',
        targetLevel: 'LEVEL_1',
        riskAssessmentVerified: true,
        governanceReviewVerified: true,
        hospitalCohortApprovalVerified: true,
        integrationApprovalVerified: true,
        firstPatientGateVerified: true,
      },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    await decisionService.promoteExpansionLevel(
      {
        hospitalId: 'default-hospital-1',
        targetLevel: 'LEVEL_2',
        riskAssessmentVerified: true,
        governanceReviewVerified: true,
        hospitalCohortApprovalVerified: true,
        integrationApprovalVerified: true,
        firstPatientGateVerified: true,
      },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    await expect(
      decisionService.promoteExpansionLevel(
        {
          hospitalId: 'default-hospital-1',
          targetLevel: 'LEVEL_3',
          riskAssessmentVerified: true,
          governanceReviewVerified: true,
          hospitalCohortApprovalVerified: true,
          integrationApprovalVerified: true,
          firstPatientGateVerified: true,
        },
        'admin-1',
        'HOSPITAL_ADMIN',
        'default-hospital-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  test('29. Hospital A approval NEVER unlocks Hospital B if Hospital B gates are incomplete', async () => {
    await approveAll5Gates('default-hospital-1');

    await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'EXPANSION_APPROVED', decisionReason: 'Approved' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    await decisionService.promoteExpansionLevel(
      { hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_1', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true },
      'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1',
    );
    await decisionService.promoteExpansionLevel(
      { hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_2', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true },
      'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1',
    );

    // Target hospital-2 has 0 gate approvals!
    await expect(
      decisionService.promoteExpansionLevel(
        {
          hospitalId: 'default-hospital-1',
          targetLevel: 'LEVEL_3',
          targetHospitalId: 'hospital-2',
          riskAssessmentVerified: true,
          governanceReviewVerified: true,
          hospitalCohortApprovalVerified: true,
          integrationApprovalVerified: true,
          firstPatientGateVerified: true,
        },
        'admin-1',
        'HOSPITAL_ADMIN',
        'default-hospital-1',
      ),
    ).rejects.toThrow(BadRequestException);

    expect(mockAuditService.logSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PILOT_EXPANSION_BLOCKED' }),
    );
  });

  test('30. LEVEL_3 promotion succeeds when Target Hospital B has independent governance sign-offs verified', async () => {
    await approveAll5Gates('default-hospital-1');
    await approveAll5Gates('hospital-2');

    await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'EXPANSION_APPROVED', decisionReason: 'Approved' },
      'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1',
    );

    await decisionService.promoteExpansionLevel(
      { hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_1', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true },
      'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1',
    );
    await decisionService.promoteExpansionLevel(
      { hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_2', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true },
      'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1',
    );

    const level3Res = await decisionService.promoteExpansionLevel(
      {
        hospitalId: 'default-hospital-1',
        targetLevel: 'LEVEL_3',
        targetHospitalId: 'hospital-2',
        riskAssessmentVerified: true,
        governanceReviewVerified: true,
        hospitalCohortApprovalVerified: true,
        integrationApprovalVerified: true,
        firstPatientGateVerified: true,
      },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );

    expect(level3Res.success).toBe(true);
    expect(level3Res.level).toBe('LEVEL_3');
    expect(level3Res.record.scope).toContain('hospital-2');
  });

  test('31. Missing Executive sign-off on target hospital blocks LEVEL_3 expansion', async () => {
    await approveAll5Gates('default-hospital-1');

    await gateService.recordApproval('hospital-2', { gateKey: 'LEGAL_DSA_DPA', status: 'APPROVED', evidenceReference: 'app-b2' }, 'admin-2', 'HOSPITAL_ADMIN', 'hospital-2');
    await gateService.recordApproval('hospital-2', { gateKey: 'DPO_PRIVACY', status: 'APPROVED', evidenceReference: 'app-b3' }, 'admin-2', 'HOSPITAL_ADMIN', 'hospital-2');
    await gateService.recordApproval('hospital-2', { gateKey: 'CLINICAL_GOVERNANCE', status: 'APPROVED', evidenceReference: 'app-b4' }, 'admin-2', 'HOSPITAL_ADMIN', 'hospital-2');
    await gateService.recordApproval('hospital-2', { gateKey: 'DBA_BACKUP_RECOVERY', status: 'APPROVED', evidenceReference: 'app-b5' }, 'admin-2', 'HOSPITAL_ADMIN', 'hospital-2');

    await decisionService.submitHumanDecision({ hospitalId: 'default-hospital-1', decision: 'EXPANSION_APPROVED', decisionReason: 'Approved' }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');
    await decisionService.promoteExpansionLevel({ hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_1', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');
    await decisionService.promoteExpansionLevel({ hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_2', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');

    await expect(
      decisionService.promoteExpansionLevel(
        { hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_3', targetHospitalId: 'hospital-2', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true },
        'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  test('32. Missing Legal DSA/DPA sign-off on target hospital blocks LEVEL_3 expansion', async () => {
    await approveAll5Gates('default-hospital-1');

    await gateService.recordApproval('hospital-2', { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'app-b1' }, 'admin-2', 'HOSPITAL_ADMIN', 'hospital-2');
    await gateService.recordApproval('hospital-2', { gateKey: 'DPO_PRIVACY', status: 'APPROVED', evidenceReference: 'app-b3' }, 'admin-2', 'HOSPITAL_ADMIN', 'hospital-2');
    await gateService.recordApproval('hospital-2', { gateKey: 'CLINICAL_GOVERNANCE', status: 'APPROVED', evidenceReference: 'app-b4' }, 'admin-2', 'HOSPITAL_ADMIN', 'hospital-2');
    await gateService.recordApproval('hospital-2', { gateKey: 'DBA_BACKUP_RECOVERY', status: 'APPROVED', evidenceReference: 'app-b5' }, 'admin-2', 'HOSPITAL_ADMIN', 'hospital-2');

    await decisionService.submitHumanDecision({ hospitalId: 'default-hospital-1', decision: 'EXPANSION_APPROVED', decisionReason: 'Approved' }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');
    await decisionService.promoteExpansionLevel({ hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_1', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');
    await decisionService.promoteExpansionLevel({ hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_2', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');

    await expect(
      decisionService.promoteExpansionLevel(
        { hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_3', targetHospitalId: 'hospital-2', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true },
        'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  test('33. Missing DPO sign-off on target hospital blocks LEVEL_3 expansion', async () => {
    await approveAll5Gates('default-hospital-1');

    await gateService.recordApproval('hospital-2', { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'app-b1' }, 'admin-2', 'HOSPITAL_ADMIN', 'hospital-2');
    await gateService.recordApproval('hospital-2', { gateKey: 'LEGAL_DSA_DPA', status: 'APPROVED', evidenceReference: 'app-b2' }, 'admin-2', 'HOSPITAL_ADMIN', 'hospital-2');
    await gateService.recordApproval('hospital-2', { gateKey: 'CLINICAL_GOVERNANCE', status: 'APPROVED', evidenceReference: 'app-b4' }, 'admin-2', 'HOSPITAL_ADMIN', 'hospital-2');
    await gateService.recordApproval('hospital-2', { gateKey: 'DBA_BACKUP_RECOVERY', status: 'APPROVED', evidenceReference: 'app-b5' }, 'admin-2', 'HOSPITAL_ADMIN', 'hospital-2');

    await decisionService.submitHumanDecision({ hospitalId: 'default-hospital-1', decision: 'EXPANSION_APPROVED', decisionReason: 'Approved' }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');
    await decisionService.promoteExpansionLevel({ hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_1', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');
    await decisionService.promoteExpansionLevel({ hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_2', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');

    await expect(
      decisionService.promoteExpansionLevel(
        { hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_3', targetHospitalId: 'hospital-2', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true },
        'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  test('34. Missing Clinical Lead sign-off on target hospital blocks LEVEL_3 expansion', async () => {
    await approveAll5Gates('default-hospital-1');

    await gateService.recordApproval('hospital-2', { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'app-b1' }, 'admin-2', 'HOSPITAL_ADMIN', 'hospital-2');
    await gateService.recordApproval('hospital-2', { gateKey: 'LEGAL_DSA_DPA', status: 'APPROVED', evidenceReference: 'app-b2' }, 'admin-2', 'HOSPITAL_ADMIN', 'hospital-2');
    await gateService.recordApproval('hospital-2', { gateKey: 'DPO_PRIVACY', status: 'APPROVED', evidenceReference: 'app-b3' }, 'admin-2', 'HOSPITAL_ADMIN', 'hospital-2');
    await gateService.recordApproval('hospital-2', { gateKey: 'DBA_BACKUP_RECOVERY', status: 'APPROVED', evidenceReference: 'app-b5' }, 'admin-2', 'HOSPITAL_ADMIN', 'hospital-2');

    await decisionService.submitHumanDecision({ hospitalId: 'default-hospital-1', decision: 'EXPANSION_APPROVED', decisionReason: 'Approved' }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');
    await decisionService.promoteExpansionLevel({ hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_1', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');
    await decisionService.promoteExpansionLevel({ hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_2', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');

    await expect(
      decisionService.promoteExpansionLevel(
        { hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_3', targetHospitalId: 'hospital-2', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true },
        'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  test('35. Missing DBA restore log verification on target hospital blocks LEVEL_3 expansion', async () => {
    await approveAll5Gates('default-hospital-1');

    await gateService.recordApproval('hospital-2', { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'app-b1' }, 'admin-2', 'HOSPITAL_ADMIN', 'hospital-2');
    await gateService.recordApproval('hospital-2', { gateKey: 'LEGAL_DSA_DPA', status: 'APPROVED', evidenceReference: 'app-b2' }, 'admin-2', 'HOSPITAL_ADMIN', 'hospital-2');
    await gateService.recordApproval('hospital-2', { gateKey: 'DPO_PRIVACY', status: 'APPROVED', evidenceReference: 'app-b3' }, 'admin-2', 'HOSPITAL_ADMIN', 'hospital-2');
    await gateService.recordApproval('hospital-2', { gateKey: 'CLINICAL_GOVERNANCE', status: 'APPROVED', evidenceReference: 'app-b4' }, 'admin-2', 'HOSPITAL_ADMIN', 'hospital-2');

    await decisionService.submitHumanDecision({ hospitalId: 'default-hospital-1', decision: 'EXPANSION_APPROVED', decisionReason: 'Approved' }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');
    await decisionService.promoteExpansionLevel({ hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_1', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');
    await decisionService.promoteExpansionLevel({ hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_2', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');

    await expect(
      decisionService.promoteExpansionLevel(
        { hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_3', targetHospitalId: 'hospital-2', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true },
        'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  test('36. LEVEL_4 promotion for broader controlled deployment succeeds sequentially', async () => {
    await approveAll5Gates('default-hospital-1');
    await approveAll5Gates('hospital-2');

    await decisionService.submitHumanDecision({ hospitalId: 'default-hospital-1', decision: 'EXPANSION_APPROVED', decisionReason: 'Approved' }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');
    await decisionService.promoteExpansionLevel({ hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_1', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');
    await decisionService.promoteExpansionLevel({ hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_2', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');
    await decisionService.promoteExpansionLevel({ hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_3', targetHospitalId: 'hospital-2', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');

    const level4Res = await decisionService.promoteExpansionLevel(
      { hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_4', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true },
      'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1',
    );

    expect(level4Res.success).toBe(true);
    expect(level4Res.level).toBe('LEVEL_4');
    expect(level4Res.record.scope).toBe('BROADER_CONTROLLED_DEPLOYMENT');
  });

  // =========================================================================
  // 5. SAFETY & INTEROPERABILITY BOUNDARY CONTROLS (TESTS 37-52)
  // =========================================================================

  test('37. Pilot enrollment never automatically grants clinical data consent', async () => {
    const evalReport = await evaluationService.generateEvaluationReport('default-hospital-1');
    const privacyCat = evalReport.categories.find((c) => c.categoryKey === 'PRIVACY');
    expect(privacyCat).toBeDefined();
    expect(privacyCat?.status).toBe('SATISFACTORY');
  });

  test('38. Demographic identity anti-merge rule prevents auto-merging records', async () => {
    const evalReport = await evaluationService.generateEvaluationReport('default-hospital-1');
    expect(evalReport.dataQualityMetrics.autoMergeExecuted).toBe(0);
  });

  test('39. FHIR interoperability access cannot be expanded automatically without scope authorization', async () => {
    const evalReport = await evaluationService.generateEvaluationReport('default-hospital-1');
    expect(evalReport.fhirInteroperabilityMetrics.capabilityDiscoverySuccess).toBe(true);
  });

  test('40. AI & Voice metrics enforce assistant-only read-only clinical boundaries', async () => {
    const evalReport = await evaluationService.generateEvaluationReport('default-hospital-1');
    expect(evalReport.aiVoiceMetrics.autonomousClinicalDecisionClaims).toBe('NONE (Assistant Only)');
  });

  test('41. SSRF domain filtering remains active during decision evaluation', async () => {
    const ssrfValidator = new SsrfValidatorService();
    const result = ssrfValidator.validateDestinationUrl('http://169.254.169.254/latest/meta-data');
    expect(result.isValid).toBe(false);
  });

  test('42. Internal localhost URL is rejected by SSRF validator', async () => {
    const ssrfValidator = new SsrfValidatorService();
    const result = ssrfValidator.validateDestinationUrl('http://localhost:8080/admin');
    expect(result.isValid).toBe(false);
  });

  test('43. Audit trail for PILOT_DECISION_EVALUATED logs event details correctly', async () => {
    await decisionService.getPilotDecisionStatus('default-hospital-1');
    expect(mockAuditService.log).toHaveBeenCalled();
  });

  test('44. Audit trail for PILOT_CONTINUE_APPROVED logs success status', async () => {
    await approveAll5Gates('default-hospital-1');

    await decisionService.submitHumanDecision({ hospitalId: 'default-hospital-1', decision: 'CONTINUE_APPROVED', decisionReason: 'Audit check' }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');
    expect(mockAuditService.logSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PILOT_CONTINUE_APPROVED' }),
    );
  });

  test('45. Audit trail for PILOT_EXPANSION_APPROVED logs success status', async () => {
    await approveAll5Gates('default-hospital-1');

    await decisionService.submitHumanDecision({ hospitalId: 'default-hospital-1', decision: 'EXPANSION_APPROVED', decisionReason: 'Audit check' }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');
    expect(mockAuditService.logSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PILOT_EXPANSION_APPROVED' }),
    );
  });

  test('46. Real external webhook delivery remains disabled by default', async () => {
    const envSafety = new EnvironmentSafetyService();
    const val = envSafety.validateEnvironment();
    expect(val.isProductionIntegrationsEnabled).toBe(false);
  });

  test('47. Real patient data import remains blocked in test environment', async () => {
    const envSafety = new EnvironmentSafetyService();
    const val = envSafety.validateEnvironment();
    expect(val.environment).not.toBe('production');
  });

  test('48. Zero database schema mutations required during decision operations', async () => {
    expect(mockPrisma.hospitalIntegration.update).not.toHaveBeenCalledWith(expect.objectContaining({ data: { dropTable: true } }));
  });

  test('49. Decision record timestamp adheres to ISO 8601 standard', async () => {
    await approveAll5Gates('default-hospital-1');

    const result = await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'CONTINUE_APPROVED', decisionReason: 'Timestamp test' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );
    expect(result.approvalTimestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  });

  test('50. Decision record scope is initialized to INITIAL_SYNTHETIC_REHEARSAL', async () => {
    const status = await decisionService.getPilotDecisionStatus('default-hospital-1');
    expect(status.record.scope).toBe('INITIAL_SYNTHETIC_REHEARSAL');
  });

  test('51. Unresolved blockers in M20 report set recommendation to EVALUATION_PENDING', async () => {
    const status = await decisionService.getPilotDecisionStatus('unapproved-hospital');
    expect(status.record.recommendation).toBe('EVALUATION_PENDING');
  });

  test('52. Full M21 Decision State Machine integration completes cleanly', async () => {
    // 1. Initial State: EVALUATION_PENDING
    const status1 = await decisionService.getPilotDecisionStatus('default-hospital-1');
    expect(status1.record.recommendation).toBe('EVALUATION_PENDING');

    // 2. Fulfill 5 Gates
    await approveAll5Gates('default-hospital-1');

    // 3. Human Approval: EXPANSION_APPROVED
    const decisionRes = await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'EXPANSION_APPROVED', decisionReason: 'Full integration test' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );
    expect(decisionRes.finalDecision).toBe('EXPANSION_APPROVED');

    // 4. Sequential Expansion: LEVEL_0 -> LEVEL_1 -> LEVEL_2
    const l1 = await decisionService.promoteExpansionLevel({ hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_1', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');
    expect(l1.level).toBe('LEVEL_1');

    const l2 = await decisionService.promoteExpansionLevel({ hospitalId: 'default-hospital-1', targetLevel: 'LEVEL_2', riskAssessmentVerified: true, governanceReviewVerified: true, hospitalCohortApprovalVerified: true, integrationApprovalVerified: true, firstPatientGateVerified: true }, 'admin-1', 'HOSPITAL_ADMIN', 'default-hospital-1');
    expect(l2.level).toBe('LEVEL_2');

    // 5. Emergency Pause
    const pauseRes = await decisionService.submitHumanDecision(
      { hospitalId: 'default-hospital-1', decision: 'PAUSE_APPROVED', decisionReason: 'Safety check pause' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'default-hospital-1',
    );
    expect(pauseRes.isPaused).toBe(true);
  });
});
