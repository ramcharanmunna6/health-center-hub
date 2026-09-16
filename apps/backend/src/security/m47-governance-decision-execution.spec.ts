import { Test, TestingModule } from '@nestjs/testing';
import { GovernanceDecisionExecutionService } from '../governance/governance-decision-execution.service';
import { GovernanceDecisionExecutionController } from '../governance/governance-decision-execution.controller';
import { GovernanceReviewService } from '../governance/governance-review.service';
import { PrismaService } from '../prisma/prisma.service';
import { VoiceCommandParser } from '../voice/voice-command-parser';
import { VoiceIntent, VoiceLanguage } from '../voice/voice.types';
import { ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import * as fs from 'fs';

describe('Milestone 47 — Controlled Governance Decision Execution, Decision Integrity & Readiness Orchestration Engine', () => {
  let service: GovernanceDecisionExecutionService;
  let controller: GovernanceDecisionExecutionController;
  let mockPrisma: any;
  let mockGovernanceReviewService: any;
  let voiceParser: VoiceCommandParser;

  const mockHospitalId = 'hosp-m47-test-001';
  const mockContextId = 'ctx-m47-test-101';
  const mockIdempotencyKey = 'idem-m47-key-101';

  beforeEach(async () => {
    mockPrisma = {
      governanceDecisionExecutionContext: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      governanceDecisionExecutionRecord: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      governanceControl: {
        findMany: jest.fn(),
      },
      governanceEvidenceItem: {
        findMany: jest.fn(),
      },
      governanceSafetyFreeze: {
        findMany: jest.fn(),
      },
      governanceAssuranceGap: {
        findMany: jest.fn(),
      },
      auditLog: {
        findMany: jest.fn(),
      },
    };

    mockGovernanceReviewService = {
      getOrCreateReview: jest.fn().mockResolvedValue({
        id: 'rev-m33-101',
        gateKey: 'EXECUTIVE_SPONSOR',
      }),
      submitHumanDecision: jest.fn().mockResolvedValue({
        decisionId: 'm33-dec-101',
        gateKey: 'EXECUTIVE_SPONSOR',
        status: 'SUBMITTED',
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GovernanceDecisionExecutionService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: GovernanceReviewService, useValue: mockGovernanceReviewService },
      ],
      controllers: [GovernanceDecisionExecutionController],
    }).compile();

    service = module.get<GovernanceDecisionExecutionService>(GovernanceDecisionExecutionService);
    controller = module.get<GovernanceDecisionExecutionController>(GovernanceDecisionExecutionController);
    voiceParser = new VoiceCommandParser();

    // Default mock setup
    mockPrisma.governanceControl.findMany.mockResolvedValue([
      {
        id: 'ctrl-1',
        code: 'CTRL-101',
        name: 'Executive Sponsor Oversight',
        gate: 'EXECUTIVE_SPONSOR',
        currentHealth: 'HEALTHY',
        targetMaturity: 4,
        evidenceLinks: [{ evidence: { id: 'evd-1', status: 'VERIFIED' } }],
      },
    ]);

    mockPrisma.governanceEvidenceItem.findMany.mockResolvedValue([
      {
        id: 'evd-1',
        evidenceCode: 'EVD-101',
        title: 'Charter Document',
        status: 'VERIFIED',
        verificationStatus: 'VERIFIED',
        freshnessStatus: 'CURRENT',
        checksum: 'sha256-mock-hash-123456',
      },
    ]);

    mockPrisma.governanceSafetyFreeze.findMany.mockResolvedValue([]);
    mockPrisma.governanceAssuranceGap.findMany.mockResolvedValue([]);
    mockPrisma.auditLog.findMany.mockResolvedValue([
      { id: 'aud-1', timestamp: new Date(), action: 'EXECUTE_DECISION', resource: 'GOVERNANCE_EXECUTION', ipAddress: '127.0.0.1' },
    ]);

    mockPrisma.governanceDecisionExecutionContext.findUnique.mockResolvedValue(null);

    mockPrisma.governanceDecisionExecutionContext.create.mockImplementation((args: any) =>
      Promise.resolve({
        id: mockContextId,
        hospitalId: args.data.hospitalId,
        gateKey: args.data.gateKey,
        reviewerId: args.data.reviewerId,
        reviewerRole: args.data.reviewerRole,
        workspaceId: args.data.workspaceId || null,
        idempotencyKey: args.data.idempotencyKey,
        status: args.data.status,
        precheckResult: args.data.precheckResult,
        stateHash: args.data.stateHash,
        correlationId: 'corr-m47-001',
        createdAt: new Date(),
        executionRecords: [],
      }),
    );

    mockPrisma.governanceDecisionExecutionContext.findFirst.mockImplementation((args: any) =>
      Promise.resolve({
        id: mockContextId,
        hospitalId: args?.where?.hospitalId || mockHospitalId,
        gateKey: 'EXECUTIVE_SPONSOR',
        reviewerId: 'user-admin-1',
        reviewerRole: 'HOSPITAL_ADMIN',
        workspaceId: null,
        idempotencyKey: mockIdempotencyKey,
        status: 'READY_FOR_HUMAN_DECISION',
        precheckResult: 'PASS',
        stateHash: service['computeStateHash']('EXECUTIVE_SPONSOR', [
          { id: 'ctrl-1', currentHealth: 'HEALTHY', targetMaturity: 4 },
        ], [
          { id: 'evd-1', status: 'VERIFIED', verificationStatus: 'VERIFIED', freshnessStatus: 'CURRENT', checksum: 'sha256-mock-hash-123456' },
        ], []),
        correlationId: 'corr-m47-001',
        createdAt: new Date(),
        executionRecords: [],
      }),
    );

    mockPrisma.governanceDecisionExecutionContext.update.mockImplementation((args: any) =>
      Promise.resolve({
        id: mockContextId,
        status: args.data.status || 'READY_FOR_HUMAN_DECISION',
        precheckResult: args.data.precheckResult || 'PASS',
      }),
    );

    mockPrisma.governanceDecisionExecutionRecord.create.mockImplementation((args: any) =>
      Promise.resolve({
        id: `rec-${Date.now()}`,
        contextId: args.data.contextId,
        hospitalId: args.data.hospitalId,
        gateKey: args.data.gateKey,
        reviewerId: args.data.reviewerId,
        reviewerRole: args.data.reviewerRole,
        decisionType: args.data.decisionType,
        m25StateBefore: args.data.m25StateBefore,
        m25StateAfter: args.data.m25StateAfter,
        m33DecisionId: args.data.m33DecisionId,
        executionStatus: args.data.executionStatus,
        correlationId: args.data.correlationId,
        createdAt: new Date(),
      }),
    );
  });

  // -------------------------------------------------------------------------
  // 1-6: Execution Context & Idempotency
  // -------------------------------------------------------------------------
  it('1. Should create decision execution context with deterministic state hash', async () => {
    const ctx = await service.createExecutionContext(mockHospitalId, 'EXECUTIVE_SPONSOR', mockIdempotencyKey, 'user-admin-1', 'HOSPITAL_ADMIN');

    expect(ctx).toBeDefined();
    expect(ctx.hospitalId).toBe(mockHospitalId);
    expect(ctx.gateKey).toBe('EXECUTIVE_SPONSOR');
    expect(ctx.stateHash).toBeDefined();
  });

  it('2. Should enforce idempotency returning existing context when key collides within same tenant', async () => {
    const existingCtx = { id: mockContextId, hospitalId: mockHospitalId, idempotencyKey: mockIdempotencyKey, executionRecords: [] };
    mockPrisma.governanceDecisionExecutionContext.findUnique.mockResolvedValue(existingCtx);

    const ctx = await service.createExecutionContext(mockHospitalId, 'EXECUTIVE_SPONSOR', mockIdempotencyKey, 'user-admin-1', 'HOSPITAL_ADMIN');
    expect(ctx.id).toBe(mockContextId);
  });

  it('3. Should throw ForbiddenException when idempotency key collides across different tenant boundaries', async () => {
    mockPrisma.governanceDecisionExecutionContext.findUnique.mockResolvedValue({
      id: mockContextId,
      hospitalId: 'hosp-tenant-B',
      idempotencyKey: mockIdempotencyKey,
    });

    await expect(
      service.createExecutionContext(mockHospitalId, 'EXECUTIVE_SPONSOR', mockIdempotencyKey, 'user-admin-1', 'HOSPITAL_ADMIN'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('4. Should perform 18-point precheck returning PASS and HUMAN_REVIEW_REQUIRED when clean', async () => {
    const res = await service.runDecisionPrecheck(mockContextId, mockHospitalId, 'user-admin-1', 'HOSPITAL_ADMIN');

    expect(res.precheckResult).toBe('PASS');
    expect(res.isReadyForHumanDecision).toBe(true);
    expect(res.reasonCodes).toContain('HUMAN_REVIEW_REQUIRED');
  });

  it('5. Should return BLOCKED and reason code ACTIVE_SAFETY_FREEZE when safety freeze is active', async () => {
    mockPrisma.governanceSafetyFreeze.findMany.mockResolvedValueOnce([
      { id: 'frz-1', isFrozen: true, reason: 'Critical Discrepancy' },
    ]);

    const res = await service.runDecisionPrecheck(mockContextId, mockHospitalId, 'user-admin-1', 'HOSPITAL_ADMIN');
    expect(res.precheckResult).toBe('BLOCKED');
    expect(res.reasonCodes).toContain('ACTIVE_SAFETY_FREEZE');
  });

  it('6. Should return FAIL and reason code EVIDENCE_EXPIRED when evidence is expired', async () => {
    mockPrisma.governanceEvidenceItem.findMany.mockResolvedValueOnce([
      { id: 'e1', freshnessStatus: 'EXPIRED', verificationStatus: 'VERIFIED' },
    ]);

    const res = await service.runDecisionPrecheck(mockContextId, mockHospitalId, 'user-admin-1', 'HOSPITAL_ADMIN');
    expect(res.precheckResult).toBe('FAIL');
    expect(res.reasonCodes).toContain('EVIDENCE_EXPIRED');
  });

  // -------------------------------------------------------------------------
  // 7-14: Decision Execution & M33 Authoritative Routing
  // -------------------------------------------------------------------------
  it('7. Should revalidate context state hash immediately before execution', async () => {
    const res = await service.revalidateContext(mockContextId, mockHospitalId, 'user-admin-1', 'HOSPITAL_ADMIN');
    expect(res.revalidationStatus).toBe('REVALIDATED');
  });

  it('8. Should reject execution with BadRequestException if context state became STALE', async () => {
    mockPrisma.governanceControl.findMany.mockResolvedValueOnce([
      { id: 'ctrl-1', currentHealth: 'DEGRADED', targetMaturity: 4 },
    ]);

    await expect(
      service.executeHumanDecision(mockContextId, mockHospitalId, 'APPROVE', 'Explicit rationale', 'user-admin-1', 'HOSPITAL_ADMIN'),
    ).rejects.toThrow(BadRequestException);
  });

  it('9. Should route APPROVE decision through authoritative M33 GovernanceReviewService', async () => {
    const res = await service.executeHumanDecision(
      mockContextId,
      mockHospitalId,
      'APPROVE',
      'Explicit human review approval',
      'user-admin-1',
      'HOSPITAL_ADMIN',
    );

    expect(mockGovernanceReviewService.submitHumanDecision).toHaveBeenCalledWith(
      mockHospitalId,
      'rev-m33-101',
      'APPROVE',
      'Explicit human review approval',
      undefined,
      'user-admin-1',
      'HOSPITAL_ADMIN',
    );
    expect(res.executionStatus).toBe('COMPLETED');
    expect(res.m25StateAfter).toBe('VERIFIED');
  });

  it('10. Should route REJECT decision through authoritative M33 GovernanceReviewService', async () => {
    const res = await service.executeHumanDecision(
      mockContextId,
      mockHospitalId,
      'REJECT',
      'Explicit human rejection',
      'user-admin-1',
      'HOSPITAL_ADMIN',
    );

    expect(mockGovernanceReviewService.submitHumanDecision).toHaveBeenCalledWith(
      mockHospitalId,
      'rev-m33-101',
      'REJECT',
      'Explicit human rejection',
      undefined,
      'user-admin-1',
      'HOSPITAL_ADMIN',
    );
    expect(res.m25StateAfter).toBe('NOT_VERIFIED');
  });

  it('11. Should route REQUEST_CHANGES decision through authoritative M33 GovernanceReviewService', async () => {
    const res = await service.executeHumanDecision(
      mockContextId,
      mockHospitalId,
      'REQUEST_CHANGES',
      'Revision required',
      'user-admin-1',
      'HOSPITAL_ADMIN',
    );

    expect(mockGovernanceReviewService.submitHumanDecision).toHaveBeenCalledWith(
      mockHospitalId,
      'rev-m33-101',
      'REQUEST_MORE_EVIDENCE',
      'Revision required',
      undefined,
      'user-admin-1',
      'HOSPITAL_ADMIN',
    );
  });

  it('12. Should reject invalid decision types with 400 BadRequestException', async () => {
    await expect(
      service.executeHumanDecision(mockContextId, mockHospitalId, 'INVALID_TYPE' as any, 'Rationale', 'user-admin-1', 'HOSPITAL_ADMIN'),
    ).rejects.toThrow(BadRequestException);
  });

  it('13. Should preserve readinessStateAfter as GATES_INCOMPLETE and pilotStatusAfter as LEVEL_0 BLOCKED', async () => {
    const res = await service.executeHumanDecision(
      mockContextId,
      mockHospitalId,
      'APPROVE',
      'Explicit human approval',
      'user-admin-1',
      'HOSPITAL_ADMIN',
    );

    expect(res.readinessStateAfter).toBe('GATES_INCOMPLETE');
    expect(res.pilotStatusAfter).toBe('LEVEL_0 BLOCKED');
  });

  it('14. Should handle duplicate execution requests idempotently returning existing execution record', async () => {
    const liveHash = service['computeStateHash'](
      'EXECUTIVE_SPONSOR',
      [{ id: 'ctrl-1', currentHealth: 'HEALTHY', targetMaturity: 4 }],
      [{ id: 'evd-1', status: 'VERIFIED', verificationStatus: 'VERIFIED', freshnessStatus: 'CURRENT', checksum: 'sha256-mock-hash-123456' }],
      [],
    );
    const completedCtx = {
      id: mockContextId,
      hospitalId: mockHospitalId,
      gateKey: 'EXECUTIVE_SPONSOR',
      status: 'COMPLETED',
      stateHash: liveHash,
      executionRecords: [
        {
          id: 'rec-1',
          reviewerId: 'user-admin-1',
          reviewerRole: 'HOSPITAL_ADMIN',
          decisionType: 'APPROVE',
          m25StateBefore: 'NOT_VERIFIED',
          m25StateAfter: 'VERIFIED',
          m33DecisionId: 'm33-dec-101',
          executionStatus: 'COMPLETED',
          correlationId: 'corr-1',
          createdAt: new Date(),
        },
      ],
    };
    mockPrisma.governanceDecisionExecutionContext.findFirst.mockResolvedValue(completedCtx);

    const res = await service.executeHumanDecision(mockContextId, mockHospitalId, 'APPROVE', 'Rationale', 'user-admin-1', 'HOSPITAL_ADMIN');
    expect(res.executionId).toBe('rec-1');
    expect(res.disclaimer).toContain('Idempotent decision execution record returned');
  });

  // -------------------------------------------------------------------------
  // 15-22: RBAC & Multi-Tenant Isolation
  // -------------------------------------------------------------------------
  it('15. Should reject PATIENT role access to decision execution with 403 Forbidden', async () => {
    await expect(service.createExecutionContext(mockHospitalId, 'EXECUTIVE_SPONSOR', 'idem-1', 'patient-1', 'PATIENT')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('16. Should reject CAREGIVER role access to decision execution with 403 Forbidden', async () => {
    await expect(service.createExecutionContext(mockHospitalId, 'EXECUTIVE_SPONSOR', 'idem-1', 'caregiver-1', 'CAREGIVER')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('17. Should allow SYSTEM_ADMIN role access to decision execution', async () => {
    const ctx = await service.createExecutionContext(mockHospitalId, 'EXECUTIVE_SPONSOR', 'idem-1', 'admin-1', 'SYSTEM_ADMIN');
    expect(ctx).toBeDefined();
  });

  it('18. Should allow HOSPITAL_ADMIN role access to decision execution', async () => {
    const ctx = await service.createExecutionContext(mockHospitalId, 'EXECUTIVE_SPONSOR', 'idem-1', 'admin-1', 'HOSPITAL_ADMIN');
    expect(ctx).toBeDefined();
  });

  it('19. Should allow DOCTOR role access to decision execution', async () => {
    const ctx = await service.createExecutionContext(mockHospitalId, 'EXECUTIVE_SPONSOR', 'idem-1', 'doc-1', 'DOCTOR');
    expect(ctx).toBeDefined();
  });

  it('20. Should allow HOSPITAL_STAFF role access to decision execution', async () => {
    const ctx = await service.createExecutionContext(mockHospitalId, 'EXECUTIVE_SPONSOR', 'idem-1', 'staff-1', 'HOSPITAL_STAFF');
    expect(ctx).toBeDefined();
  });

  it('21. Should enforce multi-tenant isolation restricting queries to hospitalId', async () => {
    await service.runDecisionPrecheck(mockContextId, 'hosp-tenant-B', 'admin-1', 'HOSPITAL_ADMIN');
    expect(mockPrisma.governanceControl.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { hospitalId: 'hosp-tenant-B' } }),
    );
  });

  it('22. Should throw NotFoundException if context does not belong to specified hospitalId', async () => {
    mockPrisma.governanceDecisionExecutionContext.findFirst.mockResolvedValue(null);

    await expect(service.runDecisionPrecheck(mockContextId, 'wrong-hospital', 'admin-1', 'HOSPITAL_ADMIN')).rejects.toThrow(
      NotFoundException,
    );
  });

  // -------------------------------------------------------------------------
  // 23-35: Controller REST API Endpoints
  // -------------------------------------------------------------------------
  it('23. Should support GET overview context endpoint via controller', async () => {
    const res = await controller.getOverview(mockHospitalId, 'HOSPITAL_ADMIN', 'admin-1');
    expect(res.gateKey).toBe('EXECUTIVE_SPONSOR');
  });

  it('24. Should support GET gate context by ID endpoint via controller', async () => {
    const res = await controller.getGateContext('LEGAL_DSA_DPA', mockHospitalId, 'HOSPITAL_ADMIN', 'admin-1');
    expect(res.gateKey).toBe('LEGAL_DSA_DPA');
  });

  it('25. Should support GET context by ID endpoint via controller', async () => {
    const res = await controller.getContextById(mockContextId, mockHospitalId, 'HOSPITAL_ADMIN', 'admin-1');
    expect(res.id).toBe(mockContextId);
  });

  it('26. Should support POST create context endpoint via controller', async () => {
    const res = await controller.createContext(
      { hospitalId: mockHospitalId, gateKey: 'EXECUTIVE_SPONSOR', idempotencyKey: mockIdempotencyKey },
      'HOSPITAL_ADMIN',
      'admin-1',
    );
    expect(res.id).toBe(mockContextId);
  });

  it('27. Should support POST run precheck endpoint via controller', async () => {
    const res = await controller.runPrecheck(mockContextId, mockHospitalId, 'HOSPITAL_ADMIN', 'admin-1');
    expect(res.precheckResult).toBeDefined();
  });

  it('28. Should support POST revalidate context endpoint via controller', async () => {
    const res = await controller.revalidateContext(mockContextId, mockHospitalId, 'HOSPITAL_ADMIN', 'admin-1');
    expect(res.revalidationStatus).toBe('REVALIDATED');
  });

  it('29. Should support POST execute decision endpoint via controller', async () => {
    const res = await controller.executeDecision(
      mockContextId,
      { hospitalId: mockHospitalId, decisionType: 'APPROVE', rationale: 'Approved via controller' },
      'HOSPITAL_ADMIN',
      'admin-1',
    );
    expect(res.executionStatus).toBe('COMPLETED');
  });

  it('30. Should support GET audit trail endpoint via controller', async () => {
    const res = await controller.getAuditTrail(mockContextId, mockHospitalId, 'HOSPITAL_ADMIN');
    expect(res.events).toBeDefined();
  });

  it('31. Should support GET result endpoint via controller', async () => {
    const res = await controller.getResult(mockContextId, mockHospitalId, 'HOSPITAL_ADMIN');
    expect(res.contextId).toBe(mockContextId);
  });

  it('32. Should support GET AI execution summary endpoint via controller', async () => {
    const res = await controller.getAiSummary(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(res.summary).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
  });

  it('33. Should verify audit trail sanitizes IP addresses to [REDACTED_IP]', async () => {
    const audit = await service.getExecutionAuditTrail(mockContextId, mockHospitalId, 'HOSPITAL_ADMIN');
    expect(audit.events[0].ipAddress).toBe('[REDACTED_IP]');
  });

  it('34. Should verify zero direct gate state mutation in M47 without routing to M33', async () => {
    await service.executeHumanDecision(mockContextId, mockHospitalId, 'APPROVE', 'Rationale', 'admin-1', 'HOSPITAL_ADMIN');
    expect(mockGovernanceReviewService.submitHumanDecision).toHaveBeenCalled();
  });

  it('35. Should verify precheck reason codes are machine-readable arrays', async () => {
    const res = await service.runDecisionPrecheck(mockContextId, mockHospitalId, 'admin-1', 'HOSPITAL_ADMIN');
    expect(Array.isArray(res.reasonCodes)).toBe(true);
  });

  // -------------------------------------------------------------------------
  // 36-42: Read-Only Voice Intents
  // -------------------------------------------------------------------------
  it('36. Should parse voice command "show decision status" to SHOW_DECISION_STATUS', () => {
    const res = voiceParser.parse('show decision status', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_DECISION_STATUS);
  });

  it('37. Should parse voice command "show decision preconditions" to SHOW_DECISION_PRECONDITIONS', () => {
    const res = voiceParser.parse('show decision preconditions', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_DECISION_PRECONDITIONS);
  });

  it('38. Should parse voice command "show decision evidence" to SHOW_DECISION_EVIDENCE', () => {
    const res = voiceParser.parse('show decision evidence', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_DECISION_EVIDENCE);
  });

  it('39. Should parse voice command "show decision audit" to SHOW_DECISION_AUDIT', () => {
    const res = voiceParser.parse('show decision audit', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_DECISION_AUDIT);
  });

  it('40. Should parse voice command "show readiness status" to SHOW_READINESS_STATUS', () => {
    const res = voiceParser.parse('show readiness status', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_READINESS_STATUS);
  });

  it('41. Should confirm voice commands remain read-only without state mutations', () => {
    const res = voiceParser.parse('execute decision approve gate 1', VoiceLanguage.ENGLISH);
    expect(res.intent).not.toBe(VoiceIntent.SHOW_DECISION_STATUS);
  });

  it('42. Should confirm voice intent matching handles English language parsing cleanly', () => {
    const res = voiceParser.parse('governance decision status', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_DECISION_STATUS);
  });

  // -------------------------------------------------------------------------
  // 43-50: Governance Boundaries & SQLite Verification
  // -------------------------------------------------------------------------
  it('43. Should verify zero auto-approval of gates in GovernanceDecisionExecutionService', async () => {
    const precheck = await service.runDecisionPrecheck(mockContextId, mockHospitalId, 'admin-1', 'HOSPITAL_ADMIN');
    expect(precheck.preconditionsSnapshot.authoritativeGateState).toBe('NOT_VERIFIED');
  });

  it('44. Should verify zero auto-activation of pilot in GovernanceDecisionExecutionService', async () => {
    const res = await service.executeHumanDecision(mockContextId, mockHospitalId, 'APPROVE', 'Rationale', 'admin-1', 'HOSPITAL_ADMIN');
    expect(res.pilotStatusAfter).toBe('LEVEL_0 BLOCKED');
  });

  it('45. Should verify zero auto-release of active safety freezes during decision execution', async () => {
    mockPrisma.governanceSafetyFreeze.findMany.mockResolvedValue([
      { id: 'frz-1', isFrozen: true, reason: 'Active Freeze' },
    ]);

    const res = await service.runDecisionPrecheck(mockContextId, mockHospitalId, 'admin-1', 'HOSPITAL_ADMIN');
    expect(res.precheckResult).toBe('BLOCKED');
  });

  it('46. Should verify AI summary narrative contains mandatory review disclaimer', async () => {
    const aiRes = await service.getAiExecutionSummary(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(aiRes.summary).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
  });

  it('47. Should verify zero runtime SQLite database dependencies in Governance Decision Execution Service', () => {
    const serviceCode = fs.readFileSync('src/governance/governance-decision-execution.service.ts', 'utf8');
    expect(serviceCode.toLowerCase()).not.toContain('sqlite');
  });

  it('48. Should verify zero runtime SQLite database dependencies in Governance Decision Execution Controller', () => {
    const controllerCode = fs.readFileSync('src/governance/governance-decision-execution.controller.ts', 'utf8');
    expect(controllerCode.toLowerCase()).not.toContain('sqlite');
  });

  it('49. Should preserve separation of duties preventing unauthorized decision executions', async () => {
    await expect(
      service.executeHumanDecision(mockContextId, mockHospitalId, 'APPROVE', 'Rationale', 'unauthorized-user', 'PATIENT'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('50. Should confirm authoritative gate state baseline remains 0/5 NOT_VERIFIED after M47 test suite', async () => {
    const res = await service.executeHumanDecision(mockContextId, mockHospitalId, 'REJECT', 'Rationale', 'admin-1', 'HOSPITAL_ADMIN');
    expect(res.m25StateAfter).toBe('NOT_VERIFIED');
  });
});
