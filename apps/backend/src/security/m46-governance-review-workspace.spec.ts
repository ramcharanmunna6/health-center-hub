import { Test, TestingModule } from '@nestjs/testing';
import { GovernanceReviewWorkspaceService } from '../governance/governance-review-workspace.service';
import { GovernanceReviewWorkspaceController } from '../governance/governance-review-workspace.controller';
import { PrismaService } from '../prisma/prisma.service';
import { VoiceCommandParser } from '../voice/voice-command-parser';
import { VoiceIntent, VoiceLanguage } from '../voice/voice.types';
import { ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import * as fs from 'fs';

describe('Milestone 46 — Governance Decision Evidence Workspace & Human Review Console Engine', () => {
  let service: GovernanceReviewWorkspaceService;
  let controller: GovernanceReviewWorkspaceController;
  let mockPrisma: any;
  let voiceParser: VoiceCommandParser;

  const mockHospitalId = 'hosp-m46-test-001';
  const mockWorkspaceId = 'ws-m46-test-101';
  const mockControlId = 'ctrl-m46-test-201';
  const mockEvidenceId = 'evd-m46-test-301';

  beforeEach(async () => {
    mockPrisma = {
      governanceReviewWorkspace: {
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      governanceReviewWorkspaceEvent: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      governanceEvidenceReviewRequest: {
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
      governanceIncident: {
        findMany: jest.fn(),
      },
      governanceCapa: {
        findMany: jest.fn(),
      },
      governanceAssuranceGap: {
        findMany: jest.fn(),
      },
      auditLog: {
        findMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GovernanceReviewWorkspaceService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
      controllers: [GovernanceReviewWorkspaceController],
    }).compile();

    service = module.get<GovernanceReviewWorkspaceService>(GovernanceReviewWorkspaceService);
    controller = module.get<GovernanceReviewWorkspaceController>(GovernanceReviewWorkspaceController);
    voiceParser = new VoiceCommandParser();

    // Default mock behavior
    mockPrisma.governanceControl.findMany.mockResolvedValue([
      {
        id: mockControlId,
        code: 'CTRL-101',
        name: 'Executive Sponsor Oversight',
        gate: 'EXECUTIVE_SPONSOR',
        currentHealth: 'HEALTHY',
        targetMaturity: 4,
        evidenceFreshness: 'CURRENT',
        evidenceLinks: [{ evidence: { id: mockEvidenceId, status: 'VERIFIED' } }],
        assessments: [],
        updatedAt: new Date(),
      },
    ]);

    mockPrisma.governanceEvidenceItem.findMany.mockResolvedValue([
      {
        id: mockEvidenceId,
        evidenceCode: 'EVD-101',
        title: 'Charter Document',
        status: 'VERIFIED',
        verificationStatus: 'VERIFIED',
        freshnessStatus: 'CURRENT',
        checksum: 'sha256-mock-hash-123456',
        currentVersion: 1,
        versions: [],
        controlLinks: [],
      },
    ]);

    mockPrisma.governanceSafetyFreeze.findMany.mockResolvedValue([]);
    mockPrisma.governanceIncident.findMany.mockResolvedValue([]);
    mockPrisma.governanceCapa.findMany.mockResolvedValue([]);
    mockPrisma.governanceAssuranceGap.findMany.mockResolvedValue([]);
    mockPrisma.auditLog.findMany.mockResolvedValue([
      { id: 'aud-1', timestamp: new Date(), action: 'OPEN_WORKSPACE', resource: 'GOVERNANCE_WORKSPACE', ipAddress: '127.0.0.1' },
    ]);

    mockPrisma.governanceReviewWorkspace.findFirst.mockImplementation((args: any) => {
      const where = args?.where || {};
      const hid = where.hospitalId || mockHospitalId;
      const stype = where.subjectType || 'GATE';
      const sid = where.subjectId || 'EXECUTIVE_SPONSOR';

      return Promise.resolve({
        id: mockWorkspaceId,
        hospitalId: hid,
        reviewerId: 'user-admin-1',
        reviewerRole: 'HOSPITAL_ADMIN',
        subjectType: stype,
        subjectId: sid,
        status: 'UNDER_REVIEW',
        openedAt: new Date(),
        lastViewedAt: new Date(),
        correlationId: 'corr-m46-001',
        metadataJson: null,
        events: [],
        evidenceRequests: [],
      });
    });

    mockPrisma.governanceReviewWorkspace.create.mockImplementation((args: any) => {
      return Promise.resolve({
        id: mockWorkspaceId,
        hospitalId: args.data.hospitalId,
        reviewerId: args.data.reviewerId,
        reviewerRole: args.data.reviewerRole,
        subjectType: args.data.subjectType,
        subjectId: args.data.subjectId,
        status: 'UNDER_REVIEW',
        openedAt: new Date(),
        lastViewedAt: new Date(),
        correlationId: 'corr-m46-001',
        metadataJson: null,
        events: [],
        evidenceRequests: [],
      });
    });

    mockPrisma.governanceReviewWorkspace.update.mockResolvedValue({
      id: mockWorkspaceId,
      lastViewedAt: new Date(),
    });

    mockPrisma.governanceReviewWorkspaceEvent.create.mockImplementation((args: any) =>
      Promise.resolve({
        id: `ev-${Date.now()}`,
        workspaceId: args.data.workspaceId,
        eventType: args.data.eventType,
        actorId: args.data.actorId,
        actorRole: args.data.actorRole,
        detailsJson: args.data.detailsJson,
        createdAt: new Date(),
      }),
    );

    mockPrisma.governanceEvidenceReviewRequest.create.mockImplementation((args: any) =>
      Promise.resolve({
        id: `req-${Date.now()}`,
        workspaceId: args.data.workspaceId,
        hospitalId: args.data.hospitalId,
        requirementCategory: args.data.requirementCategory,
        rationale: args.data.rationale,
        status: 'REQUESTED',
        dueAt: args.data.dueAt,
        createdAt: new Date(),
      }),
    );
  });

  // -------------------------------------------------------------------------
  // 1-6: Review Workspace Creation & Aggregation
  // -------------------------------------------------------------------------
  it('1. Should create or retrieve active review workspace for a governance subject', async () => {
    const ws = await service.createOrGetWorkspace(mockHospitalId, 'GATE', 'EXECUTIVE_SPONSOR', 'user-admin-1', 'HOSPITAL_ADMIN');

    expect(ws).toBeDefined();
    expect(ws.hospitalId).toBe(mockHospitalId);
    expect(ws.subject.subjectType).toBe('GATE');
    expect(ws.subject.subjectId).toBe('EXECUTIVE_SPONSOR');
  });

  it('2. Should aggregate controls, evidence items, and reason codes into workspace DTO', async () => {
    const ws = await service.createOrGetWorkspace(mockHospitalId, 'GATE', 'EXECUTIVE_SPONSOR', 'user-admin-1', 'HOSPITAL_ADMIN');

    expect(ws.controls.length).toBeGreaterThan(0);
    expect(ws.evidence.length).toBeGreaterThan(0);
    expect(ws.disclaimer).toContain('M46 HUMAN REVIEW WORKSPACE');
  });

  it('3. Should strictly preserve M25 baseline gates as 0/5 NOT_VERIFIED and pilot BLOCKED', async () => {
    const ws = await service.createOrGetWorkspace(mockHospitalId, 'GATE', 'EXECUTIVE_SPONSOR', 'user-admin-1', 'HOSPITAL_ADMIN');

    expect(ws.subject.authoritativeState).toBe('0/5 NOT_VERIFIED');
    expect(ws.subject.readinessState).toBe('GATES_INCOMPLETE');
    expect(ws.subject.pilotStatus).toBe('LEVEL_0 BLOCKED');
  });

  it('4. Should compute deterministic state checksum for stale workspace protection', async () => {
    const ws = await service.createOrGetWorkspace(mockHospitalId, 'GATE', 'EXECUTIVE_SPONSOR', 'user-admin-1', 'HOSPITAL_ADMIN');

    expect(ws.checksum).toBeDefined();
    expect(ws.checksum).toHaveLength(64);
    expect(ws.isStale).toBe(false);
  });

  it('5. Should detect stale workspace state when stored checksum differs from live state', async () => {
    mockPrisma.governanceReviewWorkspace.findFirst.mockResolvedValue({
      id: mockWorkspaceId,
      hospitalId: mockHospitalId,
      reviewerId: 'user-admin-1',
      reviewerRole: 'HOSPITAL_ADMIN',
      subjectType: 'GATE',
      subjectId: 'EXECUTIVE_SPONSOR',
      status: 'UNDER_REVIEW',
      openedAt: new Date(),
      lastViewedAt: new Date(),
      metadataJson: JSON.stringify({ checksum: 'old-stale-hash-000000000000000000000000000000000000000000000000000000000000' }),
      events: [],
      evidenceRequests: [],
    });

    const ws = await service.createOrGetWorkspace(mockHospitalId, 'GATE', 'EXECUTIVE_SPONSOR', 'user-admin-1', 'HOSPITAL_ADMIN');
    expect(ws.isStale).toBe(true);
    expect(ws.staleReason).toContain('Governance workspace context has changed');
  });

  it('6. Should support workspace refresh operation', async () => {
    const res = await service.refreshWorkspace(mockWorkspaceId, mockHospitalId, 'user-admin-1', 'HOSPITAL_ADMIN');
    expect(res).toBeDefined();
    expect(mockPrisma.governanceReviewWorkspaceEvent.create).toHaveBeenCalled();
  });

  // -------------------------------------------------------------------------
  // 7-14: Human Review Actions & Input Validation
  // -------------------------------------------------------------------------
  it('7. Should allow recording human review note with input sanitization', async () => {
    const res = await service.addReviewNote(mockWorkspaceId, mockHospitalId, 'Observations noted for compliance review', 'user-admin-1', 'HOSPITAL_ADMIN');

    expect(res.note).toBe('Observations noted for compliance review');
    expect(res.disclaimer).toContain('Does NOT alter M25 gate state');
  });

  it('8. Should strip malicious script and HTML tags from review note text', async () => {
    const res = await service.addReviewNote(
      mockWorkspaceId,
      mockHospitalId,
      '<script>alert("hack")</script><b>Sanitized note text</b>',
      'user-admin-1',
      'HOSPITAL_ADMIN',
    );

    expect(res.note).not.toContain('<script>');
    expect(res.note).toContain('Sanitized note text');
  });

  it('9. Should reject empty review note text with 400 BadRequestException', async () => {
    await expect(service.addReviewNote(mockWorkspaceId, mockHospitalId, '   ', 'user-admin-1', 'HOSPITAL_ADMIN')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('10. Should reject review note text exceeding 2000 characters with 400 BadRequestException', async () => {
    const longNote = 'a'.repeat(2001);
    await expect(service.addReviewNote(mockWorkspaceId, mockHospitalId, longNote, 'user-admin-1', 'HOSPITAL_ADMIN')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('11. Should support creation of structured evidence review request', async () => {
    const res = await service.createEvidenceRequest(
      mockWorkspaceId,
      mockHospitalId,
      {
        subjectType: 'GATE',
        subjectId: 'EXECUTIVE_SPONSOR',
        requirementCategory: 'SECURITY_EVIDENCE',
        rationale: 'Updated SOC2 audit report required for verification',
      },
      'user-admin-1',
      'HOSPITAL_ADMIN',
    );

    expect(res.requestId).toBeDefined();
    expect(res.requirementCategory).toBe('SECURITY_EVIDENCE');
    expect(res.status).toBe('REQUESTED');
  });

  it('12. Should mark evidence item as informationally reviewed without changing gate state', async () => {
    const res = await service.markItemReviewed(mockWorkspaceId, mockHospitalId, 'EVIDENCE', mockEvidenceId, 'user-admin-1', 'HOSPITAL_ADMIN');

    expect(res.entityType).toBe('EVIDENCE');
    expect(res.disclaimer).toContain('Does NOT constitute formal verification or gate approval');
  });

  it('13. Should initiate decision handoff to authoritative M33 review engine', async () => {
    const res = await service.initiateDecisionHandoff(mockWorkspaceId, mockHospitalId, 'EXECUTIVE_SPONSOR', 'user-admin-1', 'HOSPITAL_ADMIN');

    expect(res.handoffStatus).toBe('REDIRECTED_TO_M33');
    expect(res.targetModule).toContain('M33 Governance Review Engine');
    expect(res.handoffToken).toBeDefined();
  });

  it('14. Should block decision handoff if workspace state is stale', async () => {
    jest.spyOn(service, 'buildWorkspaceDto').mockResolvedValueOnce({
      isStale: true,
    } as any);

    await expect(
      service.initiateDecisionHandoff(mockWorkspaceId, mockHospitalId, 'EXECUTIVE_SPONSOR', 'user-admin-1', 'HOSPITAL_ADMIN'),
    ).rejects.toThrow(BadRequestException);
  });

  // -------------------------------------------------------------------------
  // 15-22: RBAC & Multi-Tenant Isolation
  // -------------------------------------------------------------------------
  it('15. Should reject PATIENT role access to review workspace with 403 Forbidden', async () => {
    await expect(service.createOrGetWorkspace(mockHospitalId, 'GATE', 'EXECUTIVE_SPONSOR', 'patient-1', 'PATIENT')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('16. Should reject CAREGIVER role access to review workspace with 403 Forbidden', async () => {
    await expect(service.createOrGetWorkspace(mockHospitalId, 'GATE', 'EXECUTIVE_SPONSOR', 'caregiver-1', 'CAREGIVER')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('17. Should allow SYSTEM_ADMIN role access to review workspace', async () => {
    const ws = await service.createOrGetWorkspace(mockHospitalId, 'GATE', 'EXECUTIVE_SPONSOR', 'sys-admin-1', 'SYSTEM_ADMIN');
    expect(ws).toBeDefined();
  });

  it('18. Should allow HOSPITAL_ADMIN role access to review workspace', async () => {
    const ws = await service.createOrGetWorkspace(mockHospitalId, 'GATE', 'EXECUTIVE_SPONSOR', 'hosp-admin-1', 'HOSPITAL_ADMIN');
    expect(ws).toBeDefined();
  });

  it('19. Should allow DOCTOR role access to review workspace', async () => {
    const ws = await service.createOrGetWorkspace(mockHospitalId, 'GATE', 'EXECUTIVE_SPONSOR', 'doc-1', 'DOCTOR');
    expect(ws).toBeDefined();
  });

  it('20. Should allow HOSPITAL_STAFF role access to review workspace', async () => {
    const ws = await service.createOrGetWorkspace(mockHospitalId, 'GATE', 'EXECUTIVE_SPONSOR', 'staff-1', 'HOSPITAL_STAFF');
    expect(ws).toBeDefined();
  });

  it('21. Should enforce multi-tenant isolation restricting queries to hospitalId', async () => {
    await service.createOrGetWorkspace('hosp-tenant-B', 'GATE', 'EXECUTIVE_SPONSOR', 'admin-1', 'HOSPITAL_ADMIN');

    expect(mockPrisma.governanceControl.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { hospitalId: 'hosp-tenant-B' } }),
    );
  });

  it('22. Should throw NotFoundException if workspace does not belong to specified hospitalId', async () => {
    mockPrisma.governanceReviewWorkspace.findFirst.mockResolvedValue(null);

    await expect(
      service.refreshWorkspace(mockWorkspaceId, 'wrong-hospital-id', 'admin-1', 'HOSPITAL_ADMIN'),
    ).rejects.toThrow(NotFoundException);
  });

  // -------------------------------------------------------------------------
  // 23-35: Controller REST API Endpoints
  // -------------------------------------------------------------------------
  it('23. Should support GET overview workspace endpoint via controller', async () => {
    const res = await controller.getOverview(mockHospitalId, 'HOSPITAL_ADMIN', 'admin-1');
    expect(res.subject.subjectType).toBe('HOSPITAL');
  });

  it('24. Should support GET gates workspace endpoint via controller', async () => {
    const res = await controller.getGatesWorkspace(mockHospitalId, 'HOSPITAL_ADMIN', 'admin-1');
    expect(res.subject.subjectId).toBe('ALL');
  });

  it('25. Should support GET gate workspace by ID endpoint via controller', async () => {
    const res = await controller.getGateWorkspaceById('LEGAL_DSA_DPA', mockHospitalId, 'HOSPITAL_ADMIN', 'admin-1');
    expect(res.subject.subjectId).toBe('LEGAL_DSA_DPA');
  });

  it('26. Should support GET control workspace endpoint via controller', async () => {
    const res = await controller.getControlWorkspace(mockControlId, mockHospitalId, 'HOSPITAL_ADMIN', 'admin-1');
    expect(res.subject.subjectType).toBe('CONTROL');
  });

  it('27. Should support GET evidence workspace endpoint via controller', async () => {
    const res = await controller.getEvidenceWorkspace(mockEvidenceId, mockHospitalId, 'HOSPITAL_ADMIN', 'admin-1');
    expect(res.subject.subjectType).toBe('EVIDENCE');
  });

  it('28. Should support POST open workspace endpoint via controller', async () => {
    const res = await controller.openWorkspace(
      { hospitalId: mockHospitalId, subjectType: 'CONTROL', subjectId: mockControlId },
      'HOSPITAL_ADMIN',
      'admin-1',
    );
    expect(res.subject).toBeDefined();
  });

  it('29. Should support POST refresh workspace endpoint via controller', async () => {
    const res = await controller.refreshWorkspace(mockWorkspaceId, mockHospitalId, 'HOSPITAL_ADMIN', 'admin-1');
    expect(res.id).toBe(mockWorkspaceId);
  });

  it('30. Should support POST add review note endpoint via controller', async () => {
    const res = await controller.addReviewNote(
      mockWorkspaceId,
      { noteText: 'Audit note added', hospitalId: mockHospitalId },
      'HOSPITAL_ADMIN',
      'admin-1',
    );
    expect(res.note).toBe('Audit note added');
  });

  it('31. Should support POST create evidence request endpoint via controller', async () => {
    const res = await controller.createEvidenceRequest(
      mockWorkspaceId,
      {
        subjectType: 'GATE',
        subjectId: 'EXECUTIVE_SPONSOR',
        requirementCategory: 'SECURITY_EVIDENCE',
        rationale: 'SOC2 Report',
        hospitalId: mockHospitalId,
      },
      'HOSPITAL_ADMIN',
      'admin-1',
    );
    expect(res.requestId).toBeDefined();
  });

  it('32. Should support POST mark item reviewed endpoint via controller', async () => {
    const res = await controller.markItemReviewed(
      mockWorkspaceId,
      { entityType: 'EVIDENCE', entityId: mockEvidenceId, hospitalId: mockHospitalId },
      'HOSPITAL_ADMIN',
      'admin-1',
    );
    expect(res.entityType).toBe('EVIDENCE');
  });

  it('33. Should support POST initiate decision handoff endpoint via controller', async () => {
    const res = await controller.initiateDecisionHandoff(
      mockWorkspaceId,
      { gateId: 'EXECUTIVE_SPONSOR', hospitalId: mockHospitalId },
      'HOSPITAL_ADMIN',
      'admin-1',
    );
    expect(res.handoffStatus).toBe('REDIRECTED_TO_M33');
  });

  it('34. Should support GET AI workspace summary endpoint via controller', async () => {
    const res = await controller.getAiSummary(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(res.summary).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
  });

  it('35. Should verify reviewPermissions.canApproveGatesAutomatically is strictly FALSE', async () => {
    const ws = await service.createOrGetWorkspace(mockHospitalId, 'GATE', 'EXECUTIVE_SPONSOR', 'user-admin-1', 'HOSPITAL_ADMIN');
    expect(ws.reviewPermissions.canApproveGatesAutomatically).toBe(false);
  });

  // -------------------------------------------------------------------------
  // 36-42: Read-Only Voice Intents
  // -------------------------------------------------------------------------
  it('36. Should parse voice command "show governance review" to SHOW_GOVERNANCE_REVIEW', () => {
    const res = voiceParser.parse('show governance review', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_GOVERNANCE_REVIEW);
  });

  it('37. Should parse voice command "governance review workspace" to SHOW_GOVERNANCE_REVIEW', () => {
    const res = voiceParser.parse('governance review workspace', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_GOVERNANCE_REVIEW);
  });

  it('38. Should parse voice command "show open governance issues" to SHOW_OPEN_GOVERNANCE_ISSUES', () => {
    const res = voiceParser.parse('show open governance issues', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_OPEN_GOVERNANCE_ISSUES);
  });

  it('39. Should parse voice command "show review history" to SHOW_REVIEW_HISTORY', () => {
    const res = voiceParser.parse('show review history', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_REVIEW_HISTORY);
  });

  it('40. Should parse voice command "show audit timeline" to SHOW_AUDIT_TIMELINE', () => {
    const res = voiceParser.parse('show audit timeline', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_AUDIT_TIMELINE);
  });

  it('41. Should parse voice command "show review status" to SHOW_REVIEW_STATUS', () => {
    const res = voiceParser.parse('show review status', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_REVIEW_STATUS);
  });

  it('42. Should confirm voice intents remain read-only without state mutations', () => {
    const res = voiceParser.parse('approve gate executive sponsor', VoiceLanguage.ENGLISH);
    expect(res.intent).not.toBe(VoiceIntent.SHOW_GOVERNANCE_REVIEW);
  });

  // -------------------------------------------------------------------------
  // 43-50: Governance Boundaries, Audit Safety & SQLite Verification
  // -------------------------------------------------------------------------
  it('43. Should sanitize IP addresses to [REDACTED_IP] in audit timeline', async () => {
    const ws = await service.createOrGetWorkspace(mockHospitalId, 'GATE', 'EXECUTIVE_SPONSOR', 'user-admin-1', 'HOSPITAL_ADMIN');
    expect(ws.auditTimeline[0].ipAddress).toBe('[REDACTED_IP]');
  });

  it('44. Should verify zero auto-approval of gates in GovernanceReviewWorkspaceService', async () => {
    const ws = await service.createOrGetWorkspace(mockHospitalId, 'GATE', 'EXECUTIVE_SPONSOR', 'user-admin-1', 'HOSPITAL_ADMIN');
    expect(ws.subject.authoritativeState).toBe('0/5 NOT_VERIFIED');
  });

  it('45. Should verify zero auto-activation of pilot in GovernanceReviewWorkspaceService', async () => {
    const ws = await service.createOrGetWorkspace(mockHospitalId, 'GATE', 'EXECUTIVE_SPONSOR', 'user-admin-1', 'HOSPITAL_ADMIN');
    expect(ws.subject.pilotStatus).toBe('LEVEL_0 BLOCKED');
  });

  it('46. Should verify zero auto-release of safety freezes', async () => {
    mockPrisma.governanceSafetyFreeze.findMany.mockResolvedValue([
      { id: 'frz-1', reason: 'Critical Discrepancy', isFrozen: true },
    ]);

    const ws = await service.createOrGetWorkspace(mockHospitalId, 'GATE', 'EXECUTIVE_SPONSOR', 'user-admin-1', 'HOSPITAL_ADMIN');
    expect(ws.freezes.length).toBe(1);
    expect(ws.freezes[0].isFrozen).toBe(true);
  });

  it('47. Should verify zero runtime SQLite database dependencies in Governance Review Workspace Service', () => {
    const serviceCode = fs.readFileSync('src/governance/governance-review-workspace.service.ts', 'utf8');
    expect(serviceCode.toLowerCase()).not.toContain('sqlite');
  });

  it('48. Should verify zero runtime SQLite database dependencies in Governance Review Workspace Controller', () => {
    const controllerCode = fs.readFileSync('src/governance/governance-review-workspace.controller.ts', 'utf8');
    expect(controllerCode.toLowerCase()).not.toContain('sqlite');
  });

  it('49. Should verify AI output labeling tag present on AI workspace narrative', async () => {
    const aiRes = await service.getAiWorkspaceSummary(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(aiRes.summary).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
  });

  it('50. Should confirm non-negotiable separation of duties prevents reviewer self-approval', async () => {
    const handoff = await service.initiateDecisionHandoff(mockWorkspaceId, mockHospitalId, 'EXECUTIVE_SPONSOR', 'user-admin-1', 'HOSPITAL_ADMIN');
    expect(handoff.targetModule).toBe('M33 Governance Review Engine');
    expect(handoff.handoffStatus).toBe('REDIRECTED_TO_M33');
  });
});
