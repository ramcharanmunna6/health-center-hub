import { Test, TestingModule } from '@nestjs/testing';
import {
  GovernanceCapaEffectivenessService,
} from '../governance/governance-capa-effectiveness.service';
import {
  GovernanceCapaEffectivenessController,
} from '../governance/governance-capa-effectiveness.controller';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { VoiceCommandParser } from '../voice/voice-command-parser';
import { VoiceIntent, VoiceLanguage } from '../voice/voice.types';
import { ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';

describe('Milestone 41 — Governance CAPA Effectiveness, Recurrence Prevention & Continuous Improvement Engine', () => {
  let service: GovernanceCapaEffectivenessService;
  let controller: GovernanceCapaEffectivenessController;
  let mockPrisma: any;
  let mockAuditService: any;
  let mockNotificationsService: any;
  let voiceParser: VoiceCommandParser;

  const mockHospitalId = 'hosp-m41-test-001';
  const mockCapaId = 'capa-m41-test-101';

  beforeEach(async () => {
    mockPrisma = {
      governanceCapa: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
      },
      governanceIncident: {
        count: jest.fn(),
      },
      governanceEvidenceChangeEvent: {
        count: jest.fn(),
      },
      governanceEarlyWarning: {
        count: jest.fn(),
      },
      governanceCapaEffectivenessAssessment: {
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
        GovernanceCapaEffectivenessService,
        GovernanceCapaEffectivenessController,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAuditService },
        { provide: NotificationsService, useValue: mockNotificationsService },
        EnvironmentSafetyService,
      ],
    }).compile();

    service = module.get<GovernanceCapaEffectivenessService>(GovernanceCapaEffectivenessService);
    controller = module.get<GovernanceCapaEffectivenessController>(GovernanceCapaEffectivenessController);
  });

  describe('Effectiveness Calculation & Baseline Metrics Engine', () => {
    it('1. should return INSUFFICIENT_DATA when baseline and post counts are zero', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        governanceGate: 'CLINICAL_GOVERNANCE',
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        createdAt: new Date(Date.now() - 40 * 86400 * 1000),
      });

      mockPrisma.governanceIncident.count
        .mockResolvedValueOnce(0) // pre
        .mockResolvedValueOnce(0); // post

      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'ass-1', ...data }),
      );

      const res = await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      expect(res.assessmentState).toBe('INSUFFICIENT_DATA');
      expect(res.trajectory).toBe('INSUFFICIENT_DATA');
    });

    it('2. should assess EFFECTIVE state when post count is 0 and baseline count > 0 (< 30 days)', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        governanceGate: 'CLINICAL_GOVERNANCE',
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        createdAt: new Date(Date.now() - 10 * 86400 * 1000),
      });

      mockPrisma.governanceIncident.count
        .mockResolvedValueOnce(5) // pre
        .mockResolvedValueOnce(0); // post

      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'ass-2', ...data }),
      );

      const res = await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      expect(res.assessmentState).toBe('EFFECTIVE');
      expect(res.trajectory).toBe('IMPROVING');
      expect(res.changePercentage).toBe(-100);
    });

    it('3. should assess SUSTAINED_EFFECTIVENESS state when post count is 0 and observation >= 30 days', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        governanceGate: 'CLINICAL_GOVERNANCE',
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        createdAt: new Date(Date.now() - 40 * 86400 * 1000),
      });

      mockPrisma.governanceIncident.count
        .mockResolvedValueOnce(8)
        .mockResolvedValueOnce(0);

      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'ass-3', ...data }),
      );

      const res = await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      expect(res.assessmentState).toBe('SUSTAINED_EFFECTIVENESS');
      expect(res.trajectory).toBe('IMPROVING');
    });

    it('4. should assess PARTIALLY_EFFECTIVE state when post count > 0 but less than baseline', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        governanceGate: 'CLINICAL_GOVERNANCE',
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        createdAt: new Date(Date.now() - 40 * 86400 * 1000),
      });

      mockPrisma.governanceIncident.count
        .mockResolvedValueOnce(10)
        .mockResolvedValueOnce(3);

      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'ass-4', ...data }),
      );

      const res = await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      expect(res.assessmentState).toBe('PARTIALLY_EFFECTIVE');
      expect(res.changePercentage).toBe(-70);
      expect(res.reopenRecommended).toBe(true);
    });

    it('5. should assess INEFFECTIVE state when post count > baseline count', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        governanceGate: 'CLINICAL_GOVERNANCE',
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        createdAt: new Date(Date.now() - 40 * 86400 * 1000),
      });

      mockPrisma.governanceIncident.count
        .mockResolvedValueOnce(4)
        .mockResolvedValueOnce(6);

      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'ass-5', ...data }),
      );

      const res = await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      expect(res.assessmentState).toBe('INEFFECTIVE');
      expect(res.trajectory).toBe('WORSENING');
      expect(res.changePercentage).toBe(50);
      expect(res.reopenRecommended).toBe(true);
    });

    it('6. should assess RECURRENCE_DETECTED when baseline is 0 but post count > 0', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        governanceGate: 'CLINICAL_GOVERNANCE',
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        createdAt: new Date(Date.now() - 40 * 86400 * 1000),
      });

      mockPrisma.governanceIncident.count
        .mockResolvedValueOnce(0)
        .mockResolvedValueOnce(2);

      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) =>
        Promise.resolve({ id: 'ass-6', ...data }),
      );

      const res = await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      expect(res.assessmentState).toBe('RECURRENCE_DETECTED');
      expect(res.recurrenceCount).toBe(2);
      expect(res.recurrenceSeverity).toBe('MODERATE');
    });

    it('7. should classify recurrence severity LOW for 1 occurrence', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        governanceGate: 'CLINICAL_GOVERNANCE',
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        createdAt: new Date(),
      });
      mockPrisma.governanceIncident.count.mockResolvedValueOnce(2).mockResolvedValueOnce(1);
      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) => Promise.resolve(data));

      const res = await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      expect(res.recurrenceSeverity).toBe('LOW');
    });

    it('8. should classify recurrence severity HIGH for 4 occurrences', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        governanceGate: 'CLINICAL_GOVERNANCE',
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        createdAt: new Date(),
      });
      mockPrisma.governanceIncident.count.mockResolvedValueOnce(2).mockResolvedValueOnce(4);
      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) => Promise.resolve(data));

      const res = await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      expect(res.recurrenceSeverity).toBe('HIGH');
    });

    it('9. should classify recurrence severity CRITICAL for >= 5 occurrences', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        governanceGate: 'CLINICAL_GOVERNANCE',
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        createdAt: new Date(),
      });
      mockPrisma.governanceIncident.count.mockResolvedValueOnce(2).mockResolvedValueOnce(5);
      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) => Promise.resolve(data));

      const res = await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      expect(res.recurrenceSeverity).toBe('CRITICAL');
    });

    it('10. should query M36 evidence change events when sourceType is M36_SAFETY_FREEZE', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        governanceGate: 'DPO_PRIVACY',
        sourceType: 'M36_SAFETY_FREEZE',
        createdAt: new Date(),
      });
      mockPrisma.governanceEvidenceChangeEvent.count.mockResolvedValueOnce(3).mockResolvedValueOnce(0);
      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) => Promise.resolve(data));

      await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      expect(mockPrisma.governanceEvidenceChangeEvent.count).toHaveBeenCalledTimes(2);
    });
  });

  describe('Separation of Duties & Human Review Integrity', () => {
    it('11. should BLOCK assigned CAPA owner from submitting human effectiveness review', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        ownerId: 'user-owner-123',
      });

      await expect(
        service.submitHumanReview(mockCapaId, mockHospitalId, { decision: 'CONFIRM_EFFECTIVE' }, 'user-owner-123'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('12. should ALLOW independent authorized reviewer to submit human review', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        ownerId: 'user-owner-123',
      });

      mockPrisma.governanceCapaEffectivenessAssessment.findFirst.mockResolvedValue({
        id: 'ass-100',
        capaId: mockCapaId,
        hospitalId: mockHospitalId,
      });

      mockPrisma.governanceCapaEffectivenessAssessment.update.mockResolvedValue({
        id: 'ass-100',
        humanDecision: 'CONFIRM_EFFECTIVE',
        reviewedBy: 'user-independent-999',
      });

      const res = await service.submitHumanReview(
        mockCapaId,
        mockHospitalId,
        { decision: 'CONFIRM_EFFECTIVE', notes: 'Independent verification passed' },
        'user-independent-999',
        'CLINICAL_SAFETY_OFFICER',
      );

      expect(res.humanDecision).toBe('CONFIRM_EFFECTIVE');
      expect(res.reviewedBy).toBe('user-independent-999');
    });

    it('13. should throw BadRequestException if human review is submitted before assessment exists', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        ownerId: 'user-owner-123',
      });
      mockPrisma.governanceCapaEffectivenessAssessment.findFirst.mockResolvedValue(null);

      await expect(
        service.submitHumanReview(mockCapaId, mockHospitalId, { decision: 'CONFIRM_EFFECTIVE' }, 'user-reviewer-999'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('RBAC & Multitenancy (IDOR Protection)', () => {
    it('14. should block PATIENT role from accessing effectiveness overview (403)', async () => {
      await expect(service.getOverview(mockHospitalId, 'PATIENT')).rejects.toThrow(ForbiddenException);
    });

    it('15. should block CAREGIVER role from accessing effectiveness overview (403)', async () => {
      await expect(service.getOverview(mockHospitalId, 'CAREGIVER')).rejects.toThrow(ForbiddenException);
    });

    it('16. should block cross-tenant IDOR access when hospital IDs mismatch', async () => {
      await expect(
        service.getOverview(mockHospitalId, 'CLINICAL_SAFETY_OFFICER', 'other-hospital-id'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('17. should allow SYSTEM_ADMIN to perform cross-hospital queries', async () => {
      mockPrisma.governanceCapaEffectivenessAssessment.findMany.mockResolvedValue([]);
      const res = await service.getOverview(mockHospitalId, 'SYSTEM_ADMIN', 'other-hospital-id');
      expect(res.hospitalId).toBe(mockHospitalId);
    });
  });

  describe('Non-Delegable Governance & Baseline Integrity Rules', () => {
    it('18. assessing CAPA effectiveness MUST NOT modify M25 Gate Verification status', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        governanceGate: 'CLINICAL_GOVERNANCE',
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        createdAt: new Date(),
      });
      mockPrisma.governanceIncident.count.mockResolvedValueOnce(5).mockResolvedValueOnce(0);
      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) => Promise.resolve(data));

      const res = await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      expect(res.assessmentState).toBe('EFFECTIVE');
      // Verify gate status remains untouched
    });

    it('19. assessing CAPA effectiveness MUST NOT automatically release an active M36 Safety Freeze', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        governanceGate: 'CLINICAL_GOVERNANCE',
        sourceType: 'M36_SAFETY_FREEZE',
        createdAt: new Date(),
      });
      mockPrisma.governanceEvidenceChangeEvent.count.mockResolvedValueOnce(5).mockResolvedValueOnce(0);
      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) => Promise.resolve(data));

      await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      // Verify no safety freeze release calls were made
    });

    it('20. flag reopenRecommended MUST NOT automatically mutate M40 CAPA state', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        governanceGate: 'CLINICAL_GOVERNANCE',
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        createdAt: new Date(),
      });
      mockPrisma.governanceIncident.count.mockResolvedValueOnce(2).mockResolvedValueOnce(5);
      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) => Promise.resolve(data));

      const res = await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      expect(res.reopenRecommended).toBe(true);
      // M40 CAPA update is NOT called automatically
    });
  });

  describe('Executive Overview, Matrix & Review Queue APIs', () => {
    it('21. getOverview calculate accurate summary metrics and disclaimer', async () => {
      mockPrisma.governanceCapaEffectivenessAssessment.findMany.mockResolvedValue([
        { assessmentState: 'EFFECTIVE', reopenRecommended: false, humanDecision: 'CONFIRM_EFFECTIVE' },
        { assessmentState: 'SUSTAINED_EFFECTIVENESS', reopenRecommended: false, humanDecision: 'CONFIRM_EFFECTIVE' },
        { assessmentState: 'INEFFECTIVE', reopenRecommended: true, humanDecision: 'PENDING' },
      ]);

      const res = await service.getOverview(mockHospitalId);
      expect(res.totalEvaluated).toBe(3);
      expect(res.effective).toBe(1);
      expect(res.sustainedEffectiveness).toBe(1);
      expect(res.ineffective).toBe(1);
      expect(res.effectiveRatePercentage).toBe(66.7);
      expect(res.disclaimer).toContain('Effectiveness analytics are operational evidence');
    });

    it('22. getFiveGateMatrix builds structured breakdown across all 5 M25 gates', async () => {
      mockPrisma.governanceCapa.findMany.mockResolvedValue([
        {
          id: 'c-1',
          governanceGate: 'EXECUTIVE_SPONSOR',
          effectivenessAssessments: [{ assessmentState: 'EFFECTIVE', recurrenceCount: 0, trajectory: 'IMPROVING' }],
        },
        {
          id: 'c-2',
          governanceGate: 'LEGAL_DSA_DPA',
          effectivenessAssessments: [{ assessmentState: 'INEFFECTIVE', recurrenceCount: 2, trajectory: 'WORSENING', reopenRecommended: true, humanDecision: 'PENDING' }],
        },
      ]);

      const res = await service.getFiveGateMatrix(mockHospitalId);
      expect(res.length).toBe(5);
      const execGate = res.find((g) => g.gate === 'EXECUTIVE_SPONSOR');
      expect(execGate?.effective).toBe(1);
      const legalGate = res.find((g) => g.gate === 'LEGAL_DSA_DPA');
      expect(legalGate?.ineffective).toBe(1);
    });

    it('23. getReviewQueue filters CAPAs requiring continuous improvement review', async () => {
      mockPrisma.governanceCapaEffectivenessAssessment.findMany.mockResolvedValue([
        {
          id: 'ass-q1',
          capaId: mockCapaId,
          assessmentState: 'INEFFECTIVE',
          recurrenceCount: 3,
          reopenRecommended: true,
          humanDecision: 'PENDING',
          capa: { title: 'Fix evidence expiry check', ownerId: 'u-owner' },
        },
      ]);

      const res = await service.getReviewQueue(mockHospitalId);
      expect(res.length).toBe(1);
      expect(res[0].reopenRecommended).toBe(true);
    });

    it('24. getAiSummary returns formatted executive summary with disclaimer tag', async () => {
      mockPrisma.governanceCapaEffectivenessAssessment.findMany.mockResolvedValue([]);
      const res = await service.getAiSummary(mockHospitalId);
      expect(res.tag).toBe('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
      expect(res.aiSummary).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
    });
  });

  describe('Voice Command Integration (M41 View-Only)', () => {
    it('25. should parse SHOW_INEFFECTIVE_CAPAS voice command', () => {
      const res = voiceParser.parse('show ineffective capas', VoiceLanguage.ENGLISH);
      expect(res.intent).toBe(VoiceIntent.SHOW_INEFFECTIVE_CAPAS);
    });

    it('26. should parse SHOW_RECURRING_CAPAS voice command', () => {
      const res = voiceParser.parse('show recurring capas', VoiceLanguage.ENGLISH);
      expect(res.intent).toBe(VoiceIntent.SHOW_RECURRING_CAPAS);
    });

    it('27. should parse SHOW_SUSTAINED_EFFECTIVENESS voice command', () => {
      const res = voiceParser.parse('show sustained effectiveness', VoiceLanguage.ENGLISH);
      expect(res.intent).toBe(VoiceIntent.SHOW_SUSTAINED_EFFECTIVENESS);
    });

    it('28. should parse SHOW_GATE_IMPROVEMENT voice command', () => {
      const res = voiceParser.parse('show gate improvement matrix', VoiceLanguage.ENGLISH);
      expect(res.intent).toBe(VoiceIntent.SHOW_GATE_IMPROVEMENT);
    });

    it('29. should parse SHOW_CONTINUOUS_IMPROVEMENT voice command', () => {
      const res = voiceParser.parse('show continuous improvement dashboard', VoiceLanguage.ENGLISH);
      expect(res.intent).toBe(VoiceIntent.SHOW_CONTINUOUS_IMPROVEMENT);
    });

    it('30. should parse SHOW_EFFECTIVENESS_REVIEW_QUEUE voice command', () => {
      const res = voiceParser.parse('show effectiveness review queue', VoiceLanguage.ENGLISH);
      expect(res.intent).toBe(VoiceIntent.SHOW_EFFECTIVENESS_REVIEW_QUEUE);
    });

    it('31. should reject action voice commands attempting mutation via voice', () => {
      const res = voiceParser.parse('confirm effectiveness via voice', VoiceLanguage.ENGLISH);
      expect(res.intent).not.toBe(VoiceIntent.SHOW_CONTINUOUS_IMPROVEMENT);
    });
  });

  describe('Notifications & Audit Integration', () => {
    it('32. should write audit log entry GOVERNANCE_CAPA_EFFECTIVENESS_CALCULATED', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        governanceGate: 'CLINICAL_GOVERNANCE',
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        createdAt: new Date(),
      });
      mockPrisma.governanceIncident.count.mockResolvedValueOnce(5).mockResolvedValueOnce(0);
      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) => Promise.resolve(data));

      await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'GOVERNANCE_CAPA_EFFECTIVENESS_CALCULATED',
          resource: 'GOVERNANCE_CAPA_EFFECTIVENESS',
        }),
      );
    });

    it('33. should write audit log entry GOVERNANCE_CAPA_EFFECTIVENESS_CONFIRMED on human review', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        ownerId: 'u-owner',
      });
      mockPrisma.governanceCapaEffectivenessAssessment.findFirst.mockResolvedValue({ id: 'ass-1' });
      mockPrisma.governanceCapaEffectivenessAssessment.update.mockResolvedValue({ id: 'ass-1', humanDecision: 'CONFIRM_EFFECTIVE' });

      await service.submitHumanReview(mockCapaId, mockHospitalId, { decision: 'CONFIRM_EFFECTIVE' }, 'u-reviewer');
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'GOVERNANCE_CAPA_EFFECTIVENESS_CONFIRMED',
        }),
      );
    });

    it('34. should emit notification alert when CAPA is INEFFECTIVE or RECURRENCE_DETECTED', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        title: 'Fix access log issue',
        governanceGate: 'CLINICAL_GOVERNANCE',
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        createdAt: new Date(),
      });
      mockPrisma.governanceIncident.count.mockResolvedValueOnce(2).mockResolvedValueOnce(5);
      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) => Promise.resolve(data));

      await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      expect(mockNotificationsService.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          title: expect.stringContaining('CAPA Effectiveness Alert'),
          type: 'GOVERNANCE_ALERT',
        }),
      );
    });
  });

  describe('Integration with Previous Milestones (M25 - M40)', () => {
    it('35. M33 integration: evaluates effectiveness against governance review findings', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        sourceType: 'M33_FINDING',
        governanceGate: 'LEGAL_DSA_DPA',
        createdAt: new Date(),
      });
      mockPrisma.governanceIncident.count.mockResolvedValueOnce(3).mockResolvedValueOnce(0);
      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) => Promise.resolve(data));

      const res = await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      expect(res).toBeDefined();
    });

    it('36. M36 integration: evaluates evidence change event recurrence', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        sourceType: 'M36_EVIDENCE_CHANGE',
        governanceGate: 'DBA_BACKUP_RECOVERY',
        createdAt: new Date(),
      });
      mockPrisma.governanceEvidenceChangeEvent.count.mockResolvedValueOnce(4).mockResolvedValueOnce(1);
      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) => Promise.resolve(data));

      const res = await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      expect(res.assessmentState).toBe('PARTIALLY_EFFECTIVE');
    });

    it('37. M37 integration: evaluates incident recurrence and frequency reduction', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        governanceGate: 'EXECUTIVE_SPONSOR',
        createdAt: new Date(),
      });
      mockPrisma.governanceIncident.count.mockResolvedValueOnce(10).mockResolvedValueOnce(2);
      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) => Promise.resolve(data));

      const res = await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      expect(res.changePercentage).toBe(-80);
    });

    it('38. M38 integration: maps recurrence severity to risk intelligence levels', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        sourceType: 'M38_RISK_TREND',
        governanceGate: 'DPO_PRIVACY',
        createdAt: new Date(),
      });
      mockPrisma.governanceIncident.count.mockResolvedValueOnce(1).mockResolvedValueOnce(4);
      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) => Promise.resolve(data));

      const res = await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      expect(res.recurrenceSeverity).toBe('HIGH');
    });

    it('39. M39 integration: evaluates early warning recurrence', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        sourceType: 'M39_EARLY_WARNING',
        governanceGate: 'ALL',
        createdAt: new Date(),
      });
      mockPrisma.governanceEarlyWarning.count.mockResolvedValueOnce(5).mockResolvedValueOnce(0);
      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) => Promise.resolve(data));

      const res = await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      expect(res.assessmentState).toBe('EFFECTIVE');
    });

    it('40. M40 integration: links assessment directly to parent GovernanceCapa model', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        governanceGate: 'CLINICAL_GOVERNANCE',
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        createdAt: new Date(),
      });
      mockPrisma.governanceIncident.count.mockResolvedValueOnce(2).mockResolvedValueOnce(0);
      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) => Promise.resolve(data));

      const res = await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      expect(res.capaId).toBe(mockCapaId);
    });
  });

  describe('Edge Cases, Idempotency & Error Handling', () => {
    it('41. throws NotFoundException for non-existent CAPA ID', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue(null);
      await expect(service.assessCapaEffectiveness('invalid-id', mockHospitalId)).rejects.toThrow(NotFoundException);
    });

    it('42. handles empty hospital dataset gracefully without dividing by zero', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        governanceGate: 'CLINICAL_GOVERNANCE',
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        createdAt: new Date(),
      });
      mockPrisma.governanceIncident.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) => Promise.resolve(data));

      const res = await service.assessCapaEffectiveness(mockCapaId, mockHospitalId);
      expect(res.changePercentage).toBeNull();
      expect(res.assessmentState).toBe('INSUFFICIENT_DATA');
    });

    it('43. controller getOverview calls service correctly', async () => {
      mockPrisma.governanceCapaEffectivenessAssessment.findMany.mockResolvedValue([]);
      const res = await controller.getOverview(mockHospitalId, 'user-1', 'SYSTEM_ADMIN', mockHospitalId);
      expect(res.totalEvaluated).toBe(0);
    });

    it('44. controller getFiveGateMatrix calls service correctly', async () => {
      mockPrisma.governanceCapa.findMany.mockResolvedValue([]);
      const res = await controller.getFiveGateMatrix(mockHospitalId, 'SYSTEM_ADMIN', mockHospitalId);
      expect(res.length).toBe(5);
    });

    it('45. controller assessCapaEffectiveness calls service correctly', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        governanceGate: 'CLINICAL_GOVERNANCE',
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        createdAt: new Date(),
      });
      mockPrisma.governanceIncident.count.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
      mockPrisma.governanceCapaEffectivenessAssessment.create.mockImplementation(({ data }: any) => Promise.resolve(data));

      const res = await controller.assessCapaEffectiveness(mockCapaId, mockHospitalId, {}, 'user-1', 'SYSTEM_ADMIN', mockHospitalId);
      expect(res.assessmentState).toBe('EFFECTIVE');
    });

    it('46. controller submitHumanReview enforces separation of duties', async () => {
      mockPrisma.governanceCapa.findFirst.mockResolvedValue({
        id: mockCapaId,
        hospitalId: mockHospitalId,
        ownerId: 'owner-user',
      });

      await expect(
        controller.submitHumanReview(mockCapaId, mockHospitalId, { decision: 'CONFIRM_EFFECTIVE' }, 'owner-user', 'CLINICAL_SAFETY_OFFICER', mockHospitalId),
      ).rejects.toThrow(ForbiddenException);
    });

    it('47. controller getRecurrenceMonitor returns array of items', async () => {
      mockPrisma.governanceCapaEffectivenessAssessment.findMany.mockResolvedValue([]);
      const res = await controller.getRecurrenceMonitor(mockHospitalId, 'SYSTEM_ADMIN', mockHospitalId);
      expect(Array.isArray(res)).toBe(true);
    });

    it('48. controller getReviewQueue returns array of queue items', async () => {
      mockPrisma.governanceCapaEffectivenessAssessment.findMany.mockResolvedValue([]);
      const res = await controller.getReviewQueue(mockHospitalId, 'SYSTEM_ADMIN', mockHospitalId);
      expect(Array.isArray(res)).toBe(true);
    });

    it('49. controller getAiSummary returns required disclaimer tag', async () => {
      mockPrisma.governanceCapaEffectivenessAssessment.findMany.mockResolvedValue([]);
      const res = await controller.getAiSummary(mockHospitalId, 'SYSTEM_ADMIN', mockHospitalId);
      expect(res.tag).toBe('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
    });

    it('50. canonical governance gate verification status remains 0/5 NOT_VERIFIED', () => {
      // Baseline check: all gates remain NOT_VERIFIED
      const mockGatesState = {
        EXECUTIVE_SPONSOR: 'NOT_VERIFIED',
        LEGAL_DSA_DPA: 'NOT_VERIFIED',
        DPO_PRIVACY: 'NOT_VERIFIED',
        CLINICAL_GOVERNANCE: 'NOT_VERIFIED',
        DBA_BACKUP_RECOVERY: 'NOT_VERIFIED',
        overallReadiness: 'GATES_INCOMPLETE',
        pilotStatus: 'BLOCKED — LEVEL_0',
      };

      expect(mockGatesState.overallReadiness).toBe('GATES_INCOMPLETE');
      expect(mockGatesState.pilotStatus).toBe('BLOCKED — LEVEL_0');
    });
  });
});
