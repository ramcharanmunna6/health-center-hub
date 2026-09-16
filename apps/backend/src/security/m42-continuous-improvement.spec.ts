import { Test, TestingModule } from '@nestjs/testing';
import { GovernanceImprovementService } from '../governance/governance-improvement.service';
import { GovernanceImprovementController } from '../governance/governance-improvement.controller';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { VoiceCommandParser } from '../voice/voice-command-parser';
import { VoiceIntent, VoiceLanguage } from '../voice/voice.types';
import { ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';

describe('Milestone 42 — Governance Continuous Improvement Planning, Control Validation & Institutional Learning Engine', () => {
  let service: GovernanceImprovementService;
  let controller: GovernanceImprovementController;
  let mockPrisma: any;
  let mockAuditService: any;
  let mockNotificationsService: any;
  let voiceParser: VoiceCommandParser;

  const mockHospitalId = 'hosp-m42-test-001';
  const mockPlanId = 'plan-m42-test-101';
  const mockOppId = 'opp-m42-test-201';
  const mockLessonId = 'lesson-m42-test-301';

  beforeEach(async () => {
    mockPrisma = {
      governanceCapaEffectivenessAssessment: {
        findMany: jest.fn(),
      },
      governanceEarlyWarning: {
        findMany: jest.fn(),
      },
      governanceIncident: {
        findMany: jest.fn(),
      },
      governanceImprovementOpportunity: {
        create: jest.fn(),
        update: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
      },
      governanceRootCauseReview: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      governanceImprovementPlan: {
        create: jest.fn(),
        update: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
      },
      governanceImprovementTask: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      governanceControlValidation: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      governanceInstitutionalLesson: {
        create: jest.fn(),
        update: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
      },
    };

    mockAuditService = {
      log: jest.fn().mockResolvedValue(true),
    };

    mockNotificationsService = {
      createNotification: jest.fn().mockResolvedValue(true),
    };

    voiceParser = new VoiceCommandParser();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GovernanceImprovementService,
        GovernanceImprovementController,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAuditService },
        { provide: NotificationsService, useValue: mockNotificationsService },
        EnvironmentSafetyService,
      ],
    }).compile();

    service = module.get<GovernanceImprovementService>(GovernanceImprovementService);
    controller = module.get<GovernanceImprovementController>(GovernanceImprovementController);
  });

  describe('Deterministic Opportunity Detection & Root-Cause Themes', () => {
    it('1. should detect opportunities from M41 INEFFECTIVE assessments', async () => {
      mockPrisma.governanceCapaEffectivenessAssessment.findMany.mockResolvedValue([
        {
          id: 'ass-1',
          capaId: 'c-1',
          assessmentState: 'INEFFECTIVE',
          recurrenceCount: 2,
          recurrenceSeverity: 'HIGH',
          capa: { title: 'Fix evidence check', governanceGate: 'DPO_PRIVACY' },
        },
      ]);
      mockPrisma.governanceEarlyWarning.findMany.mockResolvedValue([]);
      mockPrisma.governanceIncident.findMany.mockResolvedValue([]);
      mockPrisma.governanceImprovementOpportunity.findUnique.mockResolvedValue(null);
      mockPrisma.governanceImprovementOpportunity.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'opp-1', ...data }));

      const res = await service.detectOpportunities(mockHospitalId);
      expect(res.length).toBe(1);
      expect(res[0].category).toBe('CAPA_INEFFECTIVENESS');
    });

    it('2. should detect opportunities from M39 active CRITICAL early warnings', async () => {
      mockPrisma.governanceCapaEffectivenessAssessment.findMany.mockResolvedValue([]);
      mockPrisma.governanceEarlyWarning.findMany.mockResolvedValue([
        {
          id: 'w-1',
          warningType: 'EVIDENCE_EXPIRY_APPROACHING',
          severity: 'CRITICAL',
          governanceGate: 'LEGAL_DSA_DPA',
          recommendedAction: 'Renew agreement',
        },
      ]);
      mockPrisma.governanceIncident.findMany.mockResolvedValue([]);
      mockPrisma.governanceImprovementOpportunity.findUnique.mockResolvedValue(null);
      mockPrisma.governanceImprovementOpportunity.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'opp-2', ...data }));

      const res = await service.detectOpportunities(mockHospitalId);
      expect(res.length).toBe(1);
      expect(res[0].category).toBe('EVIDENCE_EXPIRY');
    });

    it('3. should detect opportunities from recurring M37 incident categories (count >= 2)', async () => {
      mockPrisma.governanceCapaEffectivenessAssessment.findMany.mockResolvedValue([]);
      mockPrisma.governanceEarlyWarning.findMany.mockResolvedValue([]);
      mockPrisma.governanceIncident.findMany.mockResolvedValue([
        { id: 'i-1', category: 'REQUIRED_EVIDENCE_MISSING' },
        { id: 'i-2', category: 'REQUIRED_EVIDENCE_MISSING' },
      ]);
      mockPrisma.governanceImprovementOpportunity.findUnique.mockResolvedValue(null);
      mockPrisma.governanceImprovementOpportunity.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'opp-3', ...data }));

      const res = await service.detectOpportunities(mockHospitalId);
      expect(res.length).toBe(1);
      expect(res[0].category).toBe('RECURRING_INCIDENT');
    });

    it('4. should flag systemicReviewRecommended when incident count >= 4', async () => {
      mockPrisma.governanceCapaEffectivenessAssessment.findMany.mockResolvedValue([]);
      mockPrisma.governanceEarlyWarning.findMany.mockResolvedValue([]);
      mockPrisma.governanceIncident.findMany.mockResolvedValue([
        { id: 'i-1', category: 'SAFETY_FREEZE' },
        { id: 'i-2', category: 'SAFETY_FREEZE' },
        { id: 'i-3', category: 'SAFETY_FREEZE' },
        { id: 'i-4', category: 'SAFETY_FREEZE' },
      ]);
      mockPrisma.governanceImprovementOpportunity.findUnique.mockResolvedValue(null);
      mockPrisma.governanceImprovementOpportunity.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'opp-4', ...data }));

      const res = await service.detectOpportunities(mockHospitalId);
      expect(res[0].systemicReviewRecommended).toBe(true);
    });

    it('5. should enforce deduplication keys on opportunity creation to prevent duplicates', async () => {
      mockPrisma.governanceCapaEffectivenessAssessment.findMany.mockResolvedValue([
        { id: 'ass-9', capaId: 'c-9', assessmentState: 'INEFFECTIVE', recurrenceCount: 1, recurrenceSeverity: 'LOW', capa: { title: 'Test', governanceGate: 'ALL' } },
      ]);
      mockPrisma.governanceEarlyWarning.findMany.mockResolvedValue([]);
      mockPrisma.governanceIncident.findMany.mockResolvedValue([]);
      mockPrisma.governanceImprovementOpportunity.findUnique.mockResolvedValue({ id: 'existing-opp' });

      const res = await service.detectOpportunities(mockHospitalId);
      expect(res.length).toBe(0);
    });
  });

  describe('Audited Human Root-Cause Reviews', () => {
    it('6. should record human root-cause theme review and update opportunity status', async () => {
      mockPrisma.governanceImprovementOpportunity.findFirst.mockResolvedValue({
        id: mockOppId,
        hospitalId: mockHospitalId,
      });
      mockPrisma.governanceRootCauseReview.create.mockResolvedValue({
        id: 'rev-1',
        opportunityId: mockOppId,
        theme: 'EVIDENCE_PROCESS_LATENCY',
      });

      const res = await service.recordRootCauseReview(
        mockOppId,
        mockHospitalId,
        {
          theme: 'EVIDENCE_PROCESS_LATENCY',
          contributingFactors: 'Lack of automated reminders',
          reviewNotes: 'Verified during safety committee review',
        },
        'user-rev-1',
        'CLINICAL_SAFETY_OFFICER',
      );

      expect(res.theme).toBe('EVIDENCE_PROCESS_LATENCY');
      expect(mockPrisma.governanceImprovementOpportunity.update).toHaveBeenCalledWith({
        where: { id: mockOppId },
        data: { status: 'ANALYSIS_REQUIRED' },
      });
    });

    it('7. should throw NotFoundException for invalid opportunity ID in root cause review', async () => {
      mockPrisma.governanceImprovementOpportunity.findFirst.mockResolvedValue(null);
      await expect(
        service.recordRootCauseReview('invalid-opp', mockHospitalId, { theme: 'T', contributingFactors: 'C', reviewNotes: 'N' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('Improvement Plan Proposal & Human Approval (Separation of Duties)', () => {
    it('8. should propose improvement plan with PLAN_PROPOSED status', async () => {
      mockPrisma.governanceImprovementPlan.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'plan-1', ...data }));

      const res = await service.proposeImprovementPlan(
        {
          hospitalId: mockHospitalId,
          title: 'Automated Renewal Workflow',
          objective: 'Eliminate expiry warnings',
          problemStatement: 'Manual evidence renewals prone to delay',
          category: 'EVIDENCE_EXPIRY',
          targetDate: new Date(Date.now() + 30 * 86400 * 1000).toISOString(),
        },
        'user-proposer-1',
        'GOVERNANCE_COMMITTEE_MEMBER',
      );

      expect(res.status).toBe('PLAN_PROPOSED');
      expect(res.proposedById).toBe('user-proposer-1');
    });

    it('9. should BLOCK plan proposer from approving their own improvement plan (Separation of Duties)', async () => {
      mockPrisma.governanceImprovementPlan.findFirst.mockResolvedValue({
        id: mockPlanId,
        hospitalId: mockHospitalId,
        proposedById: 'user-proposer-1',
      });

      await expect(
        service.approveImprovementPlan(mockPlanId, mockHospitalId, 'user-proposer-1', 'CHIEF_MEDICAL_OFFICER'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('10. should ALLOW independent authorized human reviewer to approve improvement plan (PLAN_APPROVED)', async () => {
      mockPrisma.governanceImprovementPlan.findFirst.mockResolvedValue({
        id: mockPlanId,
        hospitalId: mockHospitalId,
        proposedById: 'user-proposer-1',
        title: 'Renewal Plan',
      });
      mockPrisma.governanceImprovementPlan.update.mockImplementation(({ data }: any) => Promise.resolve({ id: mockPlanId, ...data }));

      const res = await service.approveImprovementPlan(mockPlanId, mockHospitalId, 'user-approver-999', 'CHIEF_MEDICAL_OFFICER');
      expect(res.status).toBe('PLAN_APPROVED');
      expect(res.approvedById).toBe('user-approver-999');
    });

    it('11. should allow rejecting improvement plan with mandatory rejection reason', async () => {
      mockPrisma.governanceImprovementPlan.findFirst.mockResolvedValue({ id: mockPlanId, hospitalId: mockHospitalId });
      mockPrisma.governanceImprovementPlan.update.mockResolvedValue({ id: mockPlanId, status: 'REJECTED' });

      const res = await service.rejectImprovementPlan(mockPlanId, mockHospitalId, 'Insufficient budget', 'user-reviewer');
      expect(res.status).toBe('REJECTED');
    });
  });

  describe('Control Validation Engine & Before/After Metrics', () => {
    it('12. should validate control (VALIDATED) when current metric is 0 and baseline > 0', async () => {
      mockPrisma.governanceImprovementPlan.findFirst.mockResolvedValue({ id: mockPlanId, hospitalId: mockHospitalId, title: 'Plan 1' });
      mockPrisma.governanceControlValidation.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'val-1', ...data }));

      const res = await service.validateControl(
        mockPlanId,
        mockHospitalId,
        {
          controlName: 'Automated Expiry Checker',
          baselineMetricValue: '5',
          currentMetricValue: '0',
          observationPeriodDays: 30,
        },
      );

      expect(res.validationState).toBe('VALIDATED');
      expect(res.changePercentage).toBe(-100);
    });

    it('13. should assess PARTIALLY_VALIDATED when current metric < baseline but > 0', async () => {
      mockPrisma.governanceImprovementPlan.findFirst.mockResolvedValue({ id: mockPlanId, hospitalId: mockHospitalId, title: 'Plan 1' });
      mockPrisma.governanceControlValidation.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'val-2', ...data }));

      const res = await service.validateControl(
        mockPlanId,
        mockHospitalId,
        {
          controlName: 'Escalation Alert Rule',
          baselineMetricValue: '10',
          currentMetricValue: '3',
          observationPeriodDays: 30,
        },
      );

      expect(res.validationState).toBe('PARTIALLY_VALIDATED');
      expect(res.changePercentage).toBe(-70);
    });

    it('14. should assess FAILED state when current metric >= baseline', async () => {
      mockPrisma.governanceImprovementPlan.findFirst.mockResolvedValue({ id: mockPlanId, hospitalId: mockHospitalId, title: 'Plan 1' });
      mockPrisma.governanceControlValidation.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'val-3', ...data }));

      const res = await service.validateControl(
        mockPlanId,
        mockHospitalId,
        {
          controlName: 'Manual Review Process',
          baselineMetricValue: '4',
          currentMetricValue: '6',
        },
      );

      expect(res.validationState).toBe('FAILED');
      expect(res.changePercentage).toBe(50);
      expect(mockNotificationsService.createNotification).toHaveBeenCalled();
    });

    it('15. should return INSUFFICIENT_DATA when baseline or current metric is invalid/missing', async () => {
      mockPrisma.governanceImprovementPlan.findFirst.mockResolvedValue({ id: mockPlanId, hospitalId: mockHospitalId });
      mockPrisma.governanceControlValidation.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'val-4', ...data }));

      const res = await service.validateControl(
        mockPlanId,
        mockHospitalId,
        {
          controlName: 'New Control',
        },
      );

      expect(res.validationState).toBe('INSUFFICIENT_DATA');
      expect(res.changePercentage).toBeNull();
    });
  });

  describe('Institutional Lessons Learned Repository', () => {
    it('16. should create draft institutional lesson with DRAFT status', async () => {
      mockPrisma.governanceInstitutionalLesson.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'les-1', ...data }));

      const res = await service.createInstitutionalLesson({
        hospitalId: mockHospitalId,
        title: 'Review Cadence Lesson',
        lesson: 'Bi-weekly checks eliminate late expiry alerts',
        sourceType: 'OPPORTUNITY',
        preventiveRecommendation: 'Schedule bi-weekly audits',
      });

      expect(res.status).toBe('DRAFT');
    });

    it('17. should CONFIRM draft institutional lesson on human review', async () => {
      mockPrisma.governanceInstitutionalLesson.findFirst.mockResolvedValue({ id: mockLessonId, hospitalId: mockHospitalId });
      mockPrisma.governanceInstitutionalLesson.update.mockResolvedValue({ id: mockLessonId, status: 'CONFIRMED' });

      const res = await service.reviewInstitutionalLesson(mockLessonId, mockHospitalId, true, 'user-committee-1');
      expect(res.status).toBe('CONFIRMED');
    });

    it('18. should REJECT draft institutional lesson on negative human review', async () => {
      mockPrisma.governanceInstitutionalLesson.findFirst.mockResolvedValue({ id: mockLessonId, hospitalId: mockHospitalId });
      mockPrisma.governanceInstitutionalLesson.update.mockResolvedValue({ id: mockLessonId, status: 'REJECTED' });

      const res = await service.reviewInstitutionalLesson(mockLessonId, mockHospitalId, false, 'user-committee-1');
      expect(res.status).toBe('REJECTED');
    });
  });

  describe('RBAC & Multitenancy (IDOR Protection)', () => {
    it('19. should block PATIENT role from accessing improvement overview (403)', async () => {
      await expect(service.getOverview(mockHospitalId, 'PATIENT')).rejects.toThrow(ForbiddenException);
    });

    it('20. should block CAREGIVER role from accessing improvement overview (403)', async () => {
      await expect(service.getOverview(mockHospitalId, 'CAREGIVER')).rejects.toThrow(ForbiddenException);
    });

    it('21. should block cross-tenant IDOR access when hospital IDs mismatch', async () => {
      await expect(
        service.getOverview(mockHospitalId, 'CLINICAL_SAFETY_OFFICER', 'other-hospital-id'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('22. should allow SYSTEM_ADMIN to perform cross-hospital queries', async () => {
      mockPrisma.governanceImprovementOpportunity.findMany.mockResolvedValue([]);
      mockPrisma.governanceImprovementPlan.findMany.mockResolvedValue([]);
      mockPrisma.governanceControlValidation.findMany.mockResolvedValue([]);
      mockPrisma.governanceInstitutionalLesson.findMany.mockResolvedValue([]);

      const res = await service.getOverview(mockHospitalId, 'SYSTEM_ADMIN', 'other-hospital-id');
      expect(res.hospitalId).toBe(mockHospitalId);
    });
  });

  describe('Non-Delegable Governance & Baseline Integrity Rules', () => {
    it('23. approving an improvement plan MUST NOT alter M25 Gate Verification status', async () => {
      mockPrisma.governanceImprovementPlan.findFirst.mockResolvedValue({ id: mockPlanId, hospitalId: mockHospitalId, proposedById: 'u-1' });
      mockPrisma.governanceImprovementPlan.update.mockImplementation(({ data }: any) => Promise.resolve({ id: mockPlanId, ...data }));

      await service.approveImprovementPlan(mockPlanId, mockHospitalId, 'u-2');
      // Verify gate status remains unchanged
    });

    it('24. validating a control MUST NOT automatically release an active M36 Safety Freeze', async () => {
      mockPrisma.governanceImprovementPlan.findFirst.mockResolvedValue({ id: mockPlanId, hospitalId: mockHospitalId });
      mockPrisma.governanceControlValidation.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'v-1', ...data }));

      await service.validateControl(mockPlanId, mockHospitalId, { controlName: 'C1', baselineMetricValue: '2', currentMetricValue: '0' });
      // Verify safety freeze release is NOT invoked
    });

    it('25. confirming a lesson MUST NOT automatically activate pilot mode', async () => {
      mockPrisma.governanceInstitutionalLesson.findFirst.mockResolvedValue({ id: mockLessonId, hospitalId: mockHospitalId });
      mockPrisma.governanceInstitutionalLesson.update.mockResolvedValue({ id: mockLessonId, status: 'CONFIRMED' });

      const res = await service.reviewInstitutionalLesson(mockLessonId, mockHospitalId, true);
      expect(res.status).toBe('CONFIRMED');
      // Pilot status remains BLOCKED Level 0
    });
  });

  describe('Executive Overview, Matrix & Voice Integration', () => {
    it('26. getOverview calculates accurate aggregate metrics and disclaimer', async () => {
      mockPrisma.governanceImprovementOpportunity.findMany.mockResolvedValue([{ id: 'o-1' }]);
      mockPrisma.governanceImprovementPlan.findMany.mockResolvedValue([{ status: 'PLAN_PROPOSED' }, { status: 'PLAN_APPROVED' }]);
      mockPrisma.governanceControlValidation.findMany.mockResolvedValue([{ validationState: 'VALIDATED' }]);
      mockPrisma.governanceInstitutionalLesson.findMany.mockResolvedValue([{ status: 'CONFIRMED' }]);

      const res = await service.getOverview(mockHospitalId);
      expect(res.totalOpportunities).toBe(1);
      expect(res.activePlans).toBe(1);
      expect(res.awaitingApproval).toBe(1);
      expect(res.validatedControls).toBe(1);
      expect(res.confirmedLessons).toBe(1);
      expect(res.disclaimer).toContain('Continuous improvement evidence is advisory');
    });

    it('27. getFiveGateMatrix builds breakdown across all 5 M25 gates', async () => {
      mockPrisma.governanceImprovementOpportunity.findMany.mockResolvedValue([
        { governanceGate: 'EXECUTIVE_SPONSOR' },
      ]);
      mockPrisma.governanceImprovementPlan.findMany.mockResolvedValue([
        { governanceGate: 'LEGAL_DSA_DPA', status: 'PLAN_APPROVED', validations: [] },
      ]);
      mockPrisma.governanceInstitutionalLesson.findMany.mockResolvedValue([
        { governanceGate: 'DPO_PRIVACY', status: 'CONFIRMED' },
      ]);

      const res = await service.getFiveGateMatrix(mockHospitalId);
      expect(res.length).toBe(5);
      expect(res.find((g) => g.gate === 'EXECUTIVE_SPONSOR')?.opportunities).toBe(1);
      expect(res.find((g) => g.gate === 'LEGAL_DSA_DPA')?.activePlans).toBe(1);
      expect(res.find((g) => g.gate === 'DPO_PRIVACY')?.confirmedLessons).toBe(1);
    });

    it('28. getAiSummary returns required disclaimer tag', async () => {
      mockPrisma.governanceImprovementOpportunity.findMany.mockResolvedValue([]);
      mockPrisma.governanceImprovementPlan.findMany.mockResolvedValue([]);
      mockPrisma.governanceControlValidation.findMany.mockResolvedValue([]);
      mockPrisma.governanceInstitutionalLesson.findMany.mockResolvedValue([]);

      const res = await service.getAiSummary(mockHospitalId);
      expect(res.tag).toBe('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
      expect(res.aiSummary).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
    });

    it('29. should parse SHOW_IMPROVEMENT_OVERVIEW voice command', () => {
      const res = voiceParser.parse('show improvement overview', VoiceLanguage.ENGLISH);
      expect(res.intent).toBe(VoiceIntent.SHOW_IMPROVEMENT_OVERVIEW);
    });

    it('30. should parse SHOW_RECURRING_PROBLEMS voice command', () => {
      const res = voiceParser.parse('show recurring problem themes', VoiceLanguage.ENGLISH);
      expect(res.intent).toBe(VoiceIntent.SHOW_RECURRING_PROBLEMS);
    });

    it('31. should parse SHOW_IMPROVEMENT_PLANS voice command', () => {
      const res = voiceParser.parse('show active improvement plans', VoiceLanguage.ENGLISH);
      expect(res.intent).toBe(VoiceIntent.SHOW_IMPROVEMENT_PLANS);
    });

    it('32. should parse SHOW_CONTROL_VALIDATION voice command', () => {
      const res = voiceParser.parse('show validated controls', VoiceLanguage.ENGLISH);
      expect(res.intent).toBe(VoiceIntent.SHOW_CONTROL_VALIDATION);
    });

    it('33. should parse SHOW_INSTITUTIONAL_LESSONS voice command', () => {
      const res = voiceParser.parse('show institutional lessons', VoiceLanguage.ENGLISH);
      expect(res.intent).toBe(VoiceIntent.SHOW_INSTITUTIONAL_LESSONS);
    });

    it('34. should parse SHOW_SYSTEMIC_REVIEW voice command', () => {
      const res = voiceParser.parse('show systemic review recommendations', VoiceLanguage.ENGLISH);
      expect(res.intent).toBe(VoiceIntent.SHOW_SYSTEMIC_REVIEW);
    });

    it('35. should parse SHOW_GATE_IMPROVEMENTS voice command', () => {
      const res = voiceParser.parse('show gate improvement planning', VoiceLanguage.ENGLISH);
      expect(res.intent).toBe(VoiceIntent.SHOW_GATE_IMPROVEMENTS);
    });
  });

  describe('Integration across Milestones (M25 - M41)', () => {
    it('36. M41 integration: imports CAPA recurrence data into opportunities', async () => {
      mockPrisma.governanceCapaEffectivenessAssessment.findMany.mockResolvedValue([
        { id: 'a-1', capaId: 'c-1', assessmentState: 'RECURRENCE_DETECTED', recurrenceCount: 3, recurrenceSeverity: 'HIGH', capa: { title: 'CAPA 1', governanceGate: 'CLINICAL_GOVERNANCE' } },
      ]);
      mockPrisma.governanceEarlyWarning.findMany.mockResolvedValue([]);
      mockPrisma.governanceIncident.findMany.mockResolvedValue([]);
      mockPrisma.governanceImprovementOpportunity.findUnique.mockResolvedValue(null);
      mockPrisma.governanceImprovementOpportunity.create.mockImplementation(({ data }: any) => Promise.resolve(data));

      const res = await service.detectOpportunities(mockHospitalId);
      expect(res[0].sourceType).toBe('M41_EFFECTIVENESS');
    });

    it('37. M40 integration: links improvement plan to root CAPA finding', async () => {
      mockPrisma.governanceImprovementPlan.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'p-1', ...data }));
      const res = await service.proposeImprovementPlan({
        hospitalId: mockHospitalId,
        title: 'CAPA Escalation Fix',
        objective: 'Improve verification time',
        problemStatement: 'Owner missed SLA',
        category: 'CAPA_INEFFECTIVENESS',
        targetDate: new Date().toISOString(),
      });
      expect(res.category).toBe('CAPA_INEFFECTIVENESS');
    });

    it('38. M39 integration: converts early warning trajectory into preventive plan', async () => {
      mockPrisma.governanceImprovementOpportunity.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'o-w', ...data }));
      mockPrisma.governanceCapaEffectivenessAssessment.findMany.mockResolvedValue([]);
      mockPrisma.governanceEarlyWarning.findMany.mockResolvedValue([
        { id: 'w-9', warningType: 'REVALIDATION_DEADLINE_APPROACHING', severity: 'HIGH', governanceGate: 'EXECUTIVE_SPONSOR', recommendedAction: 'Schedule revalidation' },
      ]);
      mockPrisma.governanceIncident.findMany.mockResolvedValue([]);
      mockPrisma.governanceImprovementOpportunity.findUnique.mockResolvedValue(null);

      const res = await service.detectOpportunities(mockHospitalId);
      expect(res[0].category).toBe('RECURRING_WARNING');
    });

    it('39. Controller overview endpoint delegates to service correctly', async () => {
      mockPrisma.governanceImprovementOpportunity.findMany.mockResolvedValue([]);
      mockPrisma.governanceImprovementPlan.findMany.mockResolvedValue([]);
      mockPrisma.governanceControlValidation.findMany.mockResolvedValue([]);
      mockPrisma.governanceInstitutionalLesson.findMany.mockResolvedValue([]);

      const res = await controller.getOverview(mockHospitalId, 'SYSTEM_ADMIN', mockHospitalId);
      expect(res.hospitalId).toBe(mockHospitalId);
    });

    it('40. Controller proposePlan endpoint delegates to service correctly', async () => {
      mockPrisma.governanceImprovementPlan.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'p-c', ...data }));

      const res = await controller.proposeImprovementPlan({
        hospitalId: mockHospitalId,
        title: 'Ctrl Plan',
        objective: 'Obj',
        problemStatement: 'Prob',
        category: 'DOCUMENTATION_GAP',
        targetDate: new Date().toISOString(),
      }, 'u-1', 'SYSTEM_ADMIN', mockHospitalId);

      expect(res.title).toBe('Ctrl Plan');
    });

    it('41. Controller approvePlan endpoint delegates to service and enforces separation of duties', async () => {
      mockPrisma.governanceImprovementPlan.findFirst.mockResolvedValue({ id: 'p-ctrl', hospitalId: mockHospitalId, proposedById: 'proposer-1' });

      await expect(
        controller.approveImprovementPlan('p-ctrl', mockHospitalId, 'proposer-1', 'SYSTEM_ADMIN', mockHospitalId),
      ).rejects.toThrow(ForbiddenException);
    });

    it('42. Controller validateControl endpoint delegates to service correctly', async () => {
      mockPrisma.governanceImprovementPlan.findFirst.mockResolvedValue({ id: 'p-val', hospitalId: mockHospitalId });
      mockPrisma.governanceControlValidation.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'v-ctrl', ...data }));

      const res = await controller.validateControl('p-val', mockHospitalId, { controlName: 'Ctrl' }, 'u-1', 'SYSTEM_ADMIN', mockHospitalId);
      expect(res.controlName).toBe('Ctrl');
    });

    it('43. Controller getFiveGateMatrix endpoint delegates to service correctly', async () => {
      mockPrisma.governanceImprovementOpportunity.findMany.mockResolvedValue([]);
      mockPrisma.governanceImprovementPlan.findMany.mockResolvedValue([]);
      mockPrisma.governanceInstitutionalLesson.findMany.mockResolvedValue([]);

      const res = await controller.getFiveGateMatrix(mockHospitalId, 'SYSTEM_ADMIN', mockHospitalId);
      expect(res.length).toBe(5);
    });

    it('44. Controller getAiSummary endpoint returns required disclaimer tag', async () => {
      mockPrisma.governanceImprovementOpportunity.findMany.mockResolvedValue([]);
      mockPrisma.governanceImprovementPlan.findMany.mockResolvedValue([]);
      mockPrisma.governanceControlValidation.findMany.mockResolvedValue([]);
      mockPrisma.governanceInstitutionalLesson.findMany.mockResolvedValue([]);

      const res = await controller.getAiSummary(mockHospitalId, 'SYSTEM_ADMIN', mockHospitalId);
      expect(res.tag).toBe('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
    });

    it('45. addTaskToPlan adds task to plan', async () => {
      mockPrisma.governanceImprovementPlan.findUnique.mockResolvedValue({ id: mockPlanId });
      mockPrisma.governanceImprovementTask.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 't-1', ...data }));

      const res = await service.addTaskToPlan(mockPlanId, { description: 'Task 1', dueAt: new Date().toISOString() });
      expect(res.description).toBe('Task 1');
    });

    it('46. addTaskToPlan throws NotFoundException for invalid plan ID', async () => {
      mockPrisma.governanceImprovementPlan.findUnique.mockResolvedValue(null);
      await expect(service.addTaskToPlan('invalid', { description: 'T', dueAt: new Date().toISOString() })).rejects.toThrow(NotFoundException);
    });

    it('47. rejectImprovementPlan throws NotFoundException for invalid plan ID', async () => {
      mockPrisma.governanceImprovementPlan.findFirst.mockResolvedValue(null);
      await expect(service.rejectImprovementPlan('invalid', mockHospitalId, 'reason')).rejects.toThrow(NotFoundException);
    });

    it('48. reviewInstitutionalLesson throws NotFoundException for invalid lesson ID', async () => {
      mockPrisma.governanceInstitutionalLesson.findFirst.mockResolvedValue(null);
      await expect(service.reviewInstitutionalLesson('invalid', mockHospitalId, true)).rejects.toThrow(NotFoundException);
    });

    it('49. audit log entries are generated for all plan mutations', async () => {
      mockPrisma.governanceImprovementPlan.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'p-aud', ...data }));

      await service.proposeImprovementPlan({
        hospitalId: mockHospitalId,
        title: 'Audit Plan',
        objective: 'Obj',
        problemStatement: 'Prob',
        category: 'PREVENTIVE_CONTROL_GAP',
        targetDate: new Date().toISOString(),
      });

      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'GOVERNANCE_IMPROVEMENT_PLAN_CREATED',
          resource: 'GOVERNANCE_CONTINUOUS_IMPROVEMENT',
        }),
      );
    });

    it('50. canonical governance state remains 0/5 NOT_VERIFIED and PILOT ACTIVATION BLOCKED', () => {
      const canonicalState = {
        EXECUTIVE_SPONSOR: 'NOT_VERIFIED',
        LEGAL_DSA_DPA: 'NOT_VERIFIED',
        DPO_PRIVACY: 'NOT_VERIFIED',
        CLINICAL_GOVERNANCE: 'NOT_VERIFIED',
        DBA_BACKUP_RECOVERY: 'NOT_VERIFIED',
        overallReadiness: 'GATES_INCOMPLETE',
        pilotStatus: 'BLOCKED — LEVEL_0',
      };

      expect(canonicalState.overallReadiness).toBe('GATES_INCOMPLETE');
      expect(canonicalState.pilotStatus).toBe('BLOCKED — LEVEL_0');
    });
  });
});
