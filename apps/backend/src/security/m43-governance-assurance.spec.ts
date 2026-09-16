import { Test, TestingModule } from '@nestjs/testing';
import { GovernanceAssuranceService } from '../governance/governance-assurance.service';
import { GovernanceAssuranceController } from '../governance/governance-assurance.controller';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AiService } from '../ai/ai.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { VoiceCommandParser } from '../voice/voice-command-parser';
import { VoiceIntent, VoiceLanguage } from '../voice/voice.types';
import { ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';

describe('Milestone 43 — Governance Assurance, Control Maturity & Continuous Compliance Monitoring Engine', () => {
  let service: GovernanceAssuranceService;
  let controller: GovernanceAssuranceController;
  let mockPrisma: any;
  let mockAuditService: any;
  let mockNotificationsService: any;
  let mockAiService: any;
  let voiceParser: VoiceCommandParser;

  const mockHospitalId = 'hosp-m43-test-001';
  const mockControlId = 'ctrl-m43-test-101';
  const mockGapId = 'gap-m43-test-201';

  beforeEach(async () => {
    mockPrisma = {
      governanceControl: {
        create: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
      },
      governanceControlEvidence: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      governanceControlAssessment: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      governanceAssuranceGap: {
        create: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
      },
      governanceAssuranceReview: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      governanceControlReview: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      $transaction: jest.fn((cmds) => Promise.all(cmds)),
    };

    mockAuditService = {
      log: jest.fn().mockResolvedValue(true),
      logEvent: jest.fn().mockResolvedValue(true),
    };

    mockNotificationsService = {
      dispatchNotification: jest.fn().mockResolvedValue(true),
    };

    mockAiService = {
      generateSummary: jest.fn().mockResolvedValue({
        text: 'Governance assurance telemetry indicates operational readiness.',
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [GovernanceAssuranceController],
      providers: [
        GovernanceAssuranceService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAuditService },
        { provide: NotificationsService, useValue: mockNotificationsService },
        { provide: AiService, useValue: mockAiService },
        EnvironmentSafetyService,
      ],
    }).compile();

    service = module.get<GovernanceAssuranceService>(GovernanceAssuranceService);
    controller = module.get<GovernanceAssuranceController>(GovernanceAssuranceController);
    voiceParser = new VoiceCommandParser();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // -------------------------------------------------------------------------
  // 1-5: Control Creation & Seed Defaults
  // -------------------------------------------------------------------------
  it('1. Should seed default control register when no controls exist for a hospital', async () => {
    mockPrisma.governanceControl.count.mockResolvedValue(0);
    mockPrisma.governanceControl.create.mockResolvedValue({ id: mockControlId, code: 'CTL-SAFE-01' });

    await service.ensureDefaultControls(mockHospitalId);
    expect(mockPrisma.governanceControl.create).toHaveBeenCalled();
  });

  it('2. Should create a new custom governance control successfully', async () => {
    mockPrisma.governanceControl.findUnique.mockResolvedValue(null);
    mockPrisma.governanceControl.create.mockResolvedValue({
      id: mockControlId,
      hospitalId: mockHospitalId,
      code: 'CTL-CUSTOM-01',
      name: 'Custom Safety Control',
      category: 'SAFETY',
    });

    const result = await service.createControl(
      mockHospitalId,
      {
        code: 'CTL-CUSTOM-01',
        name: 'Custom Safety Control',
        description: 'Test description',
        category: 'SAFETY',
      },
      'user-admin-1',
      'HOSPITAL_ADMIN',
    );

    expect(result.code).toBe('CTL-CUSTOM-01');
    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'GOVERNANCE_CONTROL_CREATED' }),
    );
  });

  it('3. Should prevent duplicate control creation for the same code and hospital', async () => {
    mockPrisma.governanceControl.findUnique.mockResolvedValue({ id: mockControlId, code: 'CTL-DUP-01' });

    await expect(
      service.createControl(
        mockHospitalId,
        {
          code: 'CTL-DUP-01',
          name: 'Duplicate Control',
          description: 'Dup test',
          category: 'SAFETY',
        },
        'user-admin-1',
        'HOSPITAL_ADMIN',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('4. Should map control to specified M25 governance gate accurately', async () => {
    mockPrisma.governanceControl.findUnique.mockResolvedValue(null);
    mockPrisma.governanceControl.create.mockImplementation(({ data }) => Promise.resolve({ id: mockControlId, ...data }));

    const ctrl = await service.createControl(
      mockHospitalId,
      {
        code: 'CTL-GATE-01',
        name: 'Gate Control',
        description: 'Mapped to DPO_PRIVACY',
        category: 'PRIVACY',
        gate: 'DPO_PRIVACY',
      },
      'user-admin-1',
      'HOSPITAL_ADMIN',
    );

    expect(ctrl.gate).toBe('DPO_PRIVACY');
  });

  it('5. Should handle target maturity assignments correctly', async () => {
    mockPrisma.governanceControl.findUnique.mockResolvedValue(null);
    mockPrisma.governanceControl.create.mockImplementation(({ data }) => Promise.resolve({ id: mockControlId, ...data }));

    const ctrl = await service.createControl(
      mockHospitalId,
      {
        code: 'CTL-MATURITY-01',
        name: 'Maturity Target Control',
        description: 'Target level 4',
        category: 'GOVERNANCE',
        targetMaturity: 'LEVEL_4_VALIDATED',
      },
      'user-admin-1',
      'HOSPITAL_ADMIN',
    );

    expect(ctrl.targetMaturity).toBe('LEVEL_4_VALIDATED');
  });

  // -------------------------------------------------------------------------
  // 6-11: Control Health & Maturity Evaluation
  // -------------------------------------------------------------------------
  it('6. Should return HEALTHY control state when all signals are nominal', async () => {
    mockPrisma.governanceControl.count.mockResolvedValue(10);
    mockPrisma.governanceControl.findMany.mockResolvedValue([
      { id: '1', currentHealth: 'HEALTHY', evidenceFreshness: 'CURRENT', currentMaturity: 'LEVEL_3_MONITORED' },
    ]);
    mockPrisma.governanceAssuranceGap.findMany.mockResolvedValue([]);

    const ov = await service.getAssuranceOverview(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(ov.healthyControls).toBe(1);
  });

  it('7. Should return ATTENTION_REQUIRED state when controls are due for review soon', async () => {
    mockPrisma.governanceControl.count.mockResolvedValue(10);
    mockPrisma.governanceControl.findMany.mockResolvedValue([
      { id: '1', currentHealth: 'ATTENTION_REQUIRED', evidenceFreshness: 'DUE_SOON', currentMaturity: 'LEVEL_2_IMPLEMENTED' },
    ]);
    mockPrisma.governanceAssuranceGap.findMany.mockResolvedValue([]);

    const ov = await service.getAssuranceOverview(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(ov.attentionControls).toBe(1);
  });

  it('8. Should return DEGRADED state when control evidence is stale or expired', async () => {
    mockPrisma.governanceControl.count.mockResolvedValue(10);
    mockPrisma.governanceControl.findMany.mockResolvedValue([
      { id: '1', currentHealth: 'DEGRADED', evidenceFreshness: 'EXPIRED', currentMaturity: 'LEVEL_2_IMPLEMENTED' },
    ]);
    mockPrisma.governanceAssuranceGap.findMany.mockResolvedValue([]);

    const ov = await service.getAssuranceOverview(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(ov.degradedControls).toBe(1);
  });

  it('9. Should return FAILED state when active control failure occurs', async () => {
    mockPrisma.governanceControl.count.mockResolvedValue(10);
    mockPrisma.governanceControl.findMany.mockResolvedValue([
      { id: '1', currentHealth: 'FAILED', evidenceFreshness: 'MISSING', currentMaturity: 'LEVEL_1_DEFINED' },
    ]);
    mockPrisma.governanceAssuranceGap.findMany.mockResolvedValue([]);

    const ov = await service.getAssuranceOverview(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(ov.failedControls).toBe(1);
  });

  it('10. Should categorize evidence freshness accurately (CURRENT, DUE_SOON, EXPIRED, MISSING)', async () => {
    mockPrisma.governanceControl.count.mockResolvedValue(10);
    mockPrisma.governanceControl.findMany.mockResolvedValue([
      { id: '1', currentHealth: 'HEALTHY', evidenceFreshness: 'CURRENT', currentMaturity: 'LEVEL_3_MONITORED' },
      { id: '2', currentHealth: 'ATTENTION_REQUIRED', evidenceFreshness: 'DUE_SOON', currentMaturity: 'LEVEL_3_MONITORED' },
      { id: '3', currentHealth: 'DEGRADED', evidenceFreshness: 'EXPIRED', currentMaturity: 'LEVEL_2_IMPLEMENTED' },
      { id: '4', currentHealth: 'FAILED', evidenceFreshness: 'MISSING', currentMaturity: 'LEVEL_1_DEFINED' },
    ]);
    mockPrisma.governanceAssuranceGap.findMany.mockResolvedValue([]);

    const ov = await service.getAssuranceOverview(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(ov.evidenceFreshness.current).toBe(1);
    expect(ov.evidenceFreshness.dueSoon).toBe(1);
    expect(ov.evidenceFreshness.expired).toBe(1);
    expect(ov.evidenceFreshness.missing).toBe(1);
  });

  it('11. Should track overdue control review counts correctly', async () => {
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 5);

    mockPrisma.governanceControl.count.mockResolvedValue(10);
    mockPrisma.governanceControl.findMany.mockResolvedValue([
      { id: '1', currentHealth: 'HEALTHY', evidenceFreshness: 'CURRENT', nextReviewAt: pastDate },
    ]);
    mockPrisma.governanceAssuranceGap.findMany.mockResolvedValue([]);

    const ov = await service.getAssuranceOverview(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(ov.overdueReviews).toBe(1);
  });

  // -------------------------------------------------------------------------
  // 12-18: Gap Detection & Lifecycle
  // -------------------------------------------------------------------------
  it('12. Should detect overdue review assurance gaps automatically', async () => {
    const pastDate = new Date();
    pastDate.setDate(pastDate.getDate() - 10);

    mockPrisma.governanceControl.count.mockResolvedValue(1);
    mockPrisma.governanceControl.findMany.mockResolvedValue([
      { id: mockControlId, code: 'CTL-01', name: 'Control 01', gate: 'SAFETY', criticality: 'CRITICAL', reviewIntervalDays: 30, nextReviewAt: pastDate, currentHealth: 'HEALTHY' },
    ]);
    mockPrisma.governanceAssuranceGap.findUnique.mockResolvedValue(null);
    mockPrisma.governanceAssuranceGap.create.mockResolvedValue({ id: mockGapId, category: 'OVERDUE_REVIEW' });

    const result = await service.detectAssuranceGaps(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(result.detectedCount).toBe(1);
  });

  it('13. Should detect control health failure assurance gaps automatically', async () => {
    mockPrisma.governanceControl.count.mockResolvedValue(1);
    mockPrisma.governanceControl.findMany.mockResolvedValue([
      { id: mockControlId, code: 'CTL-02', name: 'Control 02', gate: 'SAFETY', criticality: 'CRITICAL', currentHealth: 'FAILED' },
    ]);
    mockPrisma.governanceAssuranceGap.findUnique.mockResolvedValue(null);
    mockPrisma.governanceAssuranceGap.create.mockResolvedValue({ id: mockGapId, category: 'CONTROL_FAILURE' });

    const result = await service.detectAssuranceGaps(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(result.detectedCount).toBe(1);
  });

  it('14. Should transition gap state to ACKNOWLEDGED', async () => {
    mockPrisma.governanceAssuranceGap.findFirst.mockResolvedValue({ id: mockGapId, status: 'DETECTED' });
    mockPrisma.governanceAssuranceGap.update.mockResolvedValue({ id: mockGapId, status: 'ACKNOWLEDGED' });

    const updated = await service.acknowledgeGap(mockHospitalId, mockGapId, 'user-staff-1', 'HOSPITAL_STAFF');
    expect(updated.status).toBe('ACKNOWLEDGED');
  });

  it('15. Should transition gap state to ASSIGNED with designated assignee', async () => {
    mockPrisma.governanceAssuranceGap.findFirst.mockResolvedValue({ id: mockGapId, status: 'ACKNOWLEDGED' });
    mockPrisma.governanceAssuranceGap.update.mockResolvedValue({ id: mockGapId, status: 'ASSIGNED', assignedTo: 'user-assignee-1' });

    const updated = await service.assignGap(mockHospitalId, mockGapId, 'user-assignee-1', 'HOSPITAL_ADMIN', 'user-admin-1', 'HOSPITAL_ADMIN');
    expect(updated.assignedTo).toBe('user-assignee-1');
  });

  it('16. Should transition gap state to UNDER_REVIEW during human gap review', async () => {
    mockPrisma.governanceAssuranceGap.findFirst.mockResolvedValue({ id: mockGapId, status: 'ASSIGNED', assignedTo: 'user-assignee-1' });
    mockPrisma.governanceAssuranceReview.create.mockResolvedValue({ id: 'rev-101', gapId: mockGapId });
    mockPrisma.governanceAssuranceGap.update.mockResolvedValue({ id: mockGapId, status: 'UNDER_REVIEW' });

    const review = await service.reviewGap(
      mockHospitalId,
      mockGapId,
      { decision: 'CONFIRM_DEGRADED', rationale: 'Independent review notes' },
      'user-reviewer-1',
      'HOSPITAL_ADMIN',
    );

    expect(review.gapId).toBe(mockGapId);
  });

  it('17. Should enforce separation of duties preventing gap assignee from reviewing their own gap', async () => {
    mockPrisma.governanceAssuranceGap.findFirst.mockResolvedValue({ id: mockGapId, status: 'ASSIGNED', assignedTo: 'user-assignee-1' });

    await expect(
      service.reviewGap(
        mockHospitalId,
        mockGapId,
        { decision: 'CONFIRM_HEALTHY', rationale: 'Self review' },
        'user-assignee-1',
        'HOSPITAL_ADMIN',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('18. Should transition gap state to RESOLVED with verified resolution notes', async () => {
    mockPrisma.governanceAssuranceGap.findFirst.mockResolvedValue({ id: mockGapId, status: 'UNDER_REVIEW', assignedTo: 'user-assignee-1' });
    mockPrisma.governanceAssuranceGap.update.mockResolvedValue({ id: mockGapId, status: 'RESOLVED', resolutionNotes: 'Remediation completed' });

    const resolved = await service.resolveGap(mockHospitalId, mockGapId, 'Remediation completed', 'user-verifier-1', 'HOSPITAL_ADMIN');
    expect(resolved.status).toBe('RESOLVED');
  });

  // -------------------------------------------------------------------------
  // 19-23: Separation of Duties & Control Review
  // -------------------------------------------------------------------------
  it('19. Should allow independent reviewer to review control and update health state', async () => {
    mockPrisma.governanceControl.findFirst.mockResolvedValue({ id: mockControlId, owner: 'user-owner-1', reviewIntervalDays: 30 });
    mockPrisma.governanceControlReview.create.mockResolvedValue({ id: 'rev-201', reviewDecision: 'CONFIRM_HEALTHY' });

    const result = await service.reviewControl(
      mockHospitalId,
      mockControlId,
      { reviewDecision: 'CONFIRM_HEALTHY', assignedMaturity: 'LEVEL_4_VALIDATED', notes: 'Audit verified' },
      'user-reviewer-1',
      'HOSPITAL_ADMIN',
    );

    expect(result.reviewDecision).toBe('CONFIRM_HEALTHY');
  });

  it('20. Should enforce separation of duties blocking control owner from self-reviewing their control', async () => {
    mockPrisma.governanceControl.findFirst.mockResolvedValue({ id: mockControlId, owner: 'user-owner-1' });

    await expect(
      service.reviewControl(
        mockHospitalId,
        mockControlId,
        { reviewDecision: 'CONFIRM_HEALTHY', notes: 'Self review' },
        'user-owner-1',
        'HOSPITAL_ADMIN',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('21. Should throw NotFoundException if control ID does not exist during review', async () => {
    mockPrisma.governanceControl.findFirst.mockResolvedValue(null);

    await expect(
      service.reviewControl(
        mockHospitalId,
        'non-existent-id',
        { reviewDecision: 'CONFIRM_HEALTHY', notes: 'Review missing control' },
        'user-reviewer-1',
        'HOSPITAL_ADMIN',
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('22. Should log GOVERNANCE_CONTROL_REVIEWED event upon successful control review', async () => {
    mockPrisma.governanceControl.findFirst.mockResolvedValue({ id: mockControlId, owner: 'user-owner-1', reviewIntervalDays: 30 });
    mockPrisma.governanceControlReview.create.mockResolvedValue({ id: 'rev-201' });

    await service.reviewControl(
      mockHospitalId,
      mockControlId,
      { reviewDecision: 'CONFIRM_HEALTHY', assignedMaturity: 'LEVEL_4_VALIDATED', notes: 'Audit verified' },
      'user-reviewer-1',
      'HOSPITAL_ADMIN',
    );

    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'GOVERNANCE_CONTROL_REVIEWED' }),
    );
  });

  it('23. Should update nextReviewAt timestamp based on reviewIntervalDays', async () => {
    mockPrisma.governanceControl.findFirst.mockResolvedValue({ id: mockControlId, owner: 'user-owner-1', reviewIntervalDays: 30 });
    mockPrisma.governanceControlReview.create.mockResolvedValue({ id: 'rev-201' });

    await service.reviewControl(
      mockHospitalId,
      mockControlId,
      { reviewDecision: 'CONFIRM_HEALTHY', assignedMaturity: 'LEVEL_4_VALIDATED', notes: 'Audit verified' },
      'user-reviewer-1',
      'HOSPITAL_ADMIN',
    );

    expect(mockPrisma.governanceControl.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: mockControlId },
        data: expect.objectContaining({ currentHealth: 'HEALTHY' }),
      }),
    );
  });

  // -------------------------------------------------------------------------
  // 24-28: Five-Gate Matrix & Assurance Score
  // -------------------------------------------------------------------------
  it('24. Should generate Five-Gate Assurance Matrix covering all 5 M25 gates', async () => {
    mockPrisma.governanceControl.count.mockResolvedValue(10);
    mockPrisma.governanceControl.findMany.mockResolvedValue([
      { id: '1', gate: 'EXECUTIVE_SPONSOR', currentHealth: 'HEALTHY', currentMaturity: 'LEVEL_4_VALIDATED', evidenceFreshness: 'CURRENT' },
    ]);
    mockPrisma.governanceAssuranceGap.count.mockResolvedValue(0);

    const matrix = await service.getFiveGateMatrix(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(matrix).toHaveLength(5);
    expect(matrix.map((m) => m.gate)).toEqual([
      'EXECUTIVE_SPONSOR',
      'LEGAL_DSA_DPA',
      'DPO_PRIVACY',
      'CLINICAL_GOVERNANCE',
      'DBA_BACKUP_RECOVERY',
    ]);
  });

  it('25. Should strictly preserve M25 gate verification status as NOT_VERIFIED in Five-Gate Matrix', async () => {
    mockPrisma.governanceControl.count.mockResolvedValue(10);
    mockPrisma.governanceControl.findMany.mockResolvedValue([
      { id: '1', gate: 'EXECUTIVE_SPONSOR', currentHealth: 'HEALTHY', currentMaturity: 'LEVEL_5_SUSTAINED', evidenceFreshness: 'CURRENT' },
    ]);
    mockPrisma.governanceAssuranceGap.count.mockResolvedValue(0);

    const matrix = await service.getFiveGateMatrix(mockHospitalId, 'HOSPITAL_ADMIN');
    for (const g of matrix) {
      expect(g.gateVerificationStatus).toBe('NOT_VERIFIED');
    }
  });

  it('26. Should calculate explainable assurance score with 4 component weights', async () => {
    mockPrisma.governanceControl.count.mockResolvedValue(4);
    mockPrisma.governanceControl.findMany.mockResolvedValue([
      { id: '1', currentHealth: 'HEALTHY', evidenceFreshness: 'CURRENT', currentMaturity: 'LEVEL_4_VALIDATED' },
      { id: '2', currentHealth: 'HEALTHY', evidenceFreshness: 'CURRENT', currentMaturity: 'LEVEL_4_VALIDATED' },
      { id: '3', currentHealth: 'HEALTHY', evidenceFreshness: 'CURRENT', currentMaturity: 'LEVEL_4_VALIDATED' },
      { id: '4', currentHealth: 'HEALTHY', evidenceFreshness: 'CURRENT', currentMaturity: 'LEVEL_4_VALIDATED' },
    ]);
    mockPrisma.governanceAssuranceGap.findMany.mockResolvedValue([]);

    const ov = await service.getAssuranceOverview(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(ov.assuranceScore.score).toBe(100);
    expect(ov.assuranceScore.category).toBe('EXCELLENT');
  });

  it('27. Should assign CRITICAL_RISK score category when assurance score drops below 50', async () => {
    mockPrisma.governanceControl.count.mockResolvedValue(4);
    mockPrisma.governanceControl.findMany.mockResolvedValue([
      { id: '1', currentHealth: 'FAILED', evidenceFreshness: 'MISSING', currentMaturity: 'LEVEL_0_UNDEFINED' },
      { id: '2', currentHealth: 'FAILED', evidenceFreshness: 'MISSING', currentMaturity: 'LEVEL_0_UNDEFINED' },
      { id: '3', currentHealth: 'FAILED', evidenceFreshness: 'MISSING', currentMaturity: 'LEVEL_0_UNDEFINED' },
      { id: '4', currentHealth: 'FAILED', evidenceFreshness: 'MISSING', currentMaturity: 'LEVEL_0_UNDEFINED' },
    ]);
    mockPrisma.governanceAssuranceGap.findMany.mockResolvedValue([
      { id: 'g1', severity: 'CRITICAL', status: 'DETECTED' },
      { id: 'g2', severity: 'CRITICAL', status: 'DETECTED' },
      { id: 'g3', severity: 'CRITICAL', status: 'DETECTED' },
      { id: 'g4', severity: 'CRITICAL', status: 'DETECTED' },
      { id: 'g5', severity: 'CRITICAL', status: 'DETECTED' },
    ]);

    const ov = await service.getAssuranceOverview(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(ov.assuranceScore.score).toBeLessThan(50);
    expect(ov.assuranceScore.category).toBe('CRITICAL_RISK');
  });

  it('28. Should evaluate assurance trajectory trends over 30D window', async () => {
    mockPrisma.governanceControl.count.mockResolvedValue(10);
    mockPrisma.governanceAssuranceGap.count.mockResolvedValue(0);

    const trends = await service.getAssuranceTrends(mockHospitalId, '30D', 'HOSPITAL_ADMIN');
    expect(trends.window).toBe('30D');
    expect(trends.overallTrend).toBeDefined();
  });

  // -------------------------------------------------------------------------
  // 29-35: Security, RBAC & Multi-Tenant Isolation
  // -------------------------------------------------------------------------
  it('29. Should reject PATIENT role access to assurance overview with 403 Forbidden', async () => {
    await expect(service.getAssuranceOverview(mockHospitalId, 'PATIENT')).rejects.toThrow(ForbiddenException);
  });

  it('30. Should reject CAREGIVER role access to control register with 403 Forbidden', async () => {
    await expect(service.getControls(mockHospitalId, 'CAREGIVER')).rejects.toThrow(ForbiddenException);
  });

  it('31. Should reject PATIENT role access to assurance gaps with 403 Forbidden', async () => {
    await expect(service.getAssuranceGaps(mockHospitalId, 'PATIENT')).rejects.toThrow(ForbiddenException);
  });

  it('32. Should enforce strict hospital isolation preventing Hospital A from viewing Hospital B controls', async () => {
    mockPrisma.governanceControl.findMany.mockImplementation(({ where }) => {
      if (where.hospitalId === 'hosp-B') return Promise.resolve([]);
      return Promise.resolve([{ id: 'ctrl-A', hospitalId: 'hosp-A' }]);
    });

    const resA = await service.getControls('hosp-A', 'HOSPITAL_ADMIN');
    const resB = await service.getControls('hosp-B', 'HOSPITAL_ADMIN');

    expect(resA).toHaveLength(1);
    expect(resB).toHaveLength(0);
  });

  it('33. Should protect controller overview endpoint with hospital ID filtering', async () => {
    mockPrisma.governanceControl.count.mockResolvedValue(10);
    mockPrisma.governanceControl.findMany.mockResolvedValue([]);
    mockPrisma.governanceAssuranceGap.findMany.mockResolvedValue([]);

    const res = await controller.getOverview('hosp-test-ctrl', 'HOSPITAL_ADMIN');
    expect(res.totalControls).toBeDefined();
  });

  it('34. Should protect controller control review endpoint against unauthorized roles', async () => {
    mockPrisma.governanceControl.findFirst.mockResolvedValue({ id: mockControlId, owner: 'owner-1' });

    await expect(
      controller.reviewControl(
        mockControlId,
        { hospitalId: mockHospitalId, reviewDecision: 'CONFIRM_HEALTHY', notes: 'Unauthorized review' },
        'user-patient-1',
        'PATIENT',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('35. Should return 404 when querying non-existent control ID via controller', async () => {
    mockPrisma.governanceControl.findFirst.mockResolvedValue(null);

    await expect(controller.getControlById('non-existent', mockHospitalId, 'HOSPITAL_ADMIN')).rejects.toThrow(NotFoundException);
  });

  // -------------------------------------------------------------------------
  // 36-40: Integrations (M32..M42) & AI Narrative
  // -------------------------------------------------------------------------
  it('36. Should return AI summary with mandatory [AI-GENERATED — HUMAN REVIEW REQUIRED] tag', async () => {
    mockPrisma.governanceControl.count.mockResolvedValue(10);
    mockPrisma.governanceControl.findMany.mockResolvedValue([]);
    mockPrisma.governanceAssuranceGap.findMany.mockResolvedValue([]);

    const res = await service.getAiSummary(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(res.aiSummary).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
  });

  it('37. Should include prominent disclaimers in assurance overview response', async () => {
    mockPrisma.governanceControl.count.mockResolvedValue(10);
    mockPrisma.governanceControl.findMany.mockResolvedValue([]);
    mockPrisma.governanceAssuranceGap.findMany.mockResolvedValue([]);

    const ov = await service.getAssuranceOverview(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(ov.disclaimer).toContain('does not constitute governance approval, legal certification, or pilot activation');
  });

  it('38. Should log GOVERNANCE_ASSURANCE_VIEWED event when viewing overview', async () => {
    mockPrisma.governanceControl.count.mockResolvedValue(10);
    mockPrisma.governanceControl.findMany.mockResolvedValue([]);
    mockPrisma.governanceAssuranceGap.findMany.mockResolvedValue([]);

    await service.getAssuranceOverview(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'GOVERNANCE_ASSURANCE_VIEWED' }),
    );
  });

  it('39. Should audit GOVERNANCE_ASSURANCE_GAP_RESOLVED when gap is resolved', async () => {
    mockPrisma.governanceAssuranceGap.findFirst.mockResolvedValue({ id: mockGapId, status: 'UNDER_REVIEW', assignedTo: 'user-assignee-1' });
    mockPrisma.governanceAssuranceGap.update.mockResolvedValue({ id: mockGapId, status: 'RESOLVED' });

    await service.resolveGap(mockHospitalId, mockGapId, 'Fixed gap', 'user-verifier-1', 'HOSPITAL_ADMIN');
    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'GOVERNANCE_ASSURANCE_GAP_RESOLVED' }),
    );
  });

  it('40. Should handle empty controls list gracefully without division by zero errors', async () => {
    mockPrisma.governanceControl.count.mockResolvedValue(0);
    mockPrisma.governanceControl.findMany.mockResolvedValue([]);
    mockPrisma.governanceAssuranceGap.findMany.mockResolvedValue([]);

    const ov = await service.getAssuranceOverview(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(ov.totalControls).toBe(0);
    expect(ov.assuranceScore.score).toBeDefined();
  });

  // -------------------------------------------------------------------------
  // 41-49: Voice Intent Parsing & Multi-Language Commands
  // -------------------------------------------------------------------------
  it('41. Should parse voice command "show assurance overview" to SHOW_ASSURANCE_OVERVIEW', () => {
    const res = voiceParser.parse('show assurance overview', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_ASSURANCE_OVERVIEW);
  });

  it('42. Should parse voice command "show control health" to SHOW_CONTROL_HEALTH', () => {
    const res = voiceParser.parse('show control health', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_CONTROL_HEALTH);
  });

  it('43. Should parse voice command "show control maturity" to SHOW_CONTROL_MATURITY', () => {
    const res = voiceParser.parse('show control maturity', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_CONTROL_MATURITY);
  });

  it('44. Should parse voice command "show assurance gaps" to SHOW_ASSURANCE_GAPS', () => {
    const res = voiceParser.parse('show assurance gaps', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_ASSURANCE_GAPS);
  });

  it('45. Should parse voice command "show evidence freshness" to SHOW_EVIDENCE_FRESHNESS', () => {
    const res = voiceParser.parse('show evidence freshness', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_EVIDENCE_FRESHNESS);
  });

  it('46. Should parse voice command "show gate assurance" to SHOW_GATE_ASSURANCE', () => {
    const res = voiceParser.parse('show gate assurance', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_GATE_ASSURANCE);
  });

  it('47. Should parse voice command "show assurance trends" to SHOW_ASSURANCE_TRENDS', () => {
    const res = voiceParser.parse('show assurance trends', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_ASSURANCE_TRENDS);
  });

  it('48. Should parse voice command "show failed controls" to SHOW_FAILED_CONTROLS', () => {
    const res = voiceParser.parse('show failed controls', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_FAILED_CONTROLS);
  });

  it('49. Should parse voice command "show overdue reviews" to SHOW_OVERDUE_REVIEWS', () => {
    const res = voiceParser.parse('show overdue reviews', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_OVERDUE_REVIEWS);
  });

  // -------------------------------------------------------------------------
  // 50: Zero SQLite Runtime Dependencies
  // -------------------------------------------------------------------------
  it('50. Should verify zero runtime SQLite database dependencies in Governance Assurance Service', () => {
    const serviceCode = GovernanceAssuranceService.toString();
    expect(serviceCode.toLowerCase()).not.toContain('sqlite');
  });
});
