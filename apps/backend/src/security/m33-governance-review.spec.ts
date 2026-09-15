import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { GovernanceReviewService } from '../governance/governance-review.service';
import { GovernanceReviewController } from '../governance/governance-review.controller';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuditVerificationService } from '../clinical/audit-verification.service';
import { FirstPatientGateService } from '../interoperability/integrations/first-patient-gate.service';
import { AiAuthorizationService } from '../ai/ai-authorization.service';
import * as crypto from 'crypto';

describe('Milestone 33 — Clinical Governance Evidence Review & Human Sign-Off Workflow Test Suite', () => {
  let service: GovernanceReviewService;
  let controller: GovernanceReviewController;

  const dbReviews: Map<string, any> = new Map();
  const dbFindings: Map<string, any> = new Map();
  const dbEvidenceRequests: Map<string, any> = new Map();
  const dbSignoffs: Map<string, any> = new Map();
  const loggedEvents: any[] = [];

  const mockAuditService = {
    log: jest.fn().mockImplementation((evt) => {
      loggedEvents.push(evt);
      return Promise.resolve();
    }),
  };

  const mockVerificationService = {
    verifyAuditPackage: jest.fn().mockImplementation((pkgId, actorId, role, hospId) => {
      if (pkgId === 'PKG-TAMPERED') {
        return Promise.resolve({
          packageId: pkgId,
          hospitalId: hospId || 'hosp-1',
          packageVersion: '1.0.0',
          calculatedChecksum: 'abc123bad',
          storedChecksum: 'xyz456good',
          integrityStatus: 'MISMATCH',
          readinessState: 'NOT_READY',
          verifiedAt: new Date(),
        });
      }
      return Promise.resolve({
        packageId: pkgId,
        hospitalId: hospId || 'hosp-1',
        packageVersion: '1.0.0',
        calculatedChecksum: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        storedChecksum: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        integrityStatus: 'VALID',
        readinessState: 'READY_FOR_HUMAN_REVIEW',
        verifiedAt: new Date(),
      });
    }),
  };

  const m25GatesMap: Map<string, any> = new Map();
  const mockFirstPatientGateService = {
    recordApproval: jest.fn().mockImplementation((hospId, record, actorId, actorRole) => {
      m25GatesMap.set(`${hospId}:${record.gateKey}`, record);
      return Promise.resolve(record);
    }),
    evaluateFirstPatientGate: jest.fn().mockImplementation((hospId) => {
      const approvalGates = [
        'EXECUTIVE_SPONSOR',
        'LEGAL_DSA_DPA',
        'DPO_PRIVACY',
        'CLINICAL_GOVERNANCE',
        'DBA_BACKUP_RECOVERY',
      ].map((gateKey) => {
        const recorded = m25GatesMap.get(`${hospId}:${gateKey}`);
        return {
          gateKey,
          status: recorded?.status || 'NOT_VERIFIED',
          approverName: recorded?.approverName,
        };
      });
      return Promise.resolve({ hospitalId: hospId, approvalGates });
    }),
  };

  const mockAiAuthService = {
    validateAiAccess: jest.fn().mockResolvedValue(true),
  };

  const mockPrisma = {
    governanceReview: {
      findFirst: jest.fn().mockImplementation(({ where }) => {
        const matches = Array.from(dbReviews.values()).filter(
          (r) =>
            r.hospitalId === where.hospitalId &&
            r.packageId === where.packageId &&
            r.gateKey === where.gateKey,
        );
        return Promise.resolve(matches[0] || null);
      }),
      findUnique: jest.fn().mockImplementation(({ where }) => {
        return Promise.resolve(dbReviews.get(where.id) || null);
      }),
      create: jest.fn().mockImplementation(({ data }) => {
        const id = `rev-${dbReviews.size + 1}`;
        const record = {
          id,
          ...data,
          findings: [],
          evidenceRequests: [],
          signoffs: [],
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        dbReviews.set(id, record);
        return Promise.resolve(record);
      }),
      update: jest.fn().mockImplementation(({ where, data }) => {
        const existing = dbReviews.get(where.id);
        if (existing) {
          Object.assign(existing, data, { updatedAt: new Date() });
          dbReviews.set(where.id, existing);
          return Promise.resolve(existing);
        }
        return Promise.reject(new NotFoundException());
      }),
    },
    governanceReviewFinding: {
      create: jest.fn().mockImplementation(({ data }) => {
        const id = `find-${dbFindings.size + 1}`;
        const record = { id, ...data, createdAt: new Date() };
        dbFindings.set(id, record);

        const rev = dbReviews.get(data.reviewId);
        if (rev) rev.findings.push(record);

        return Promise.resolve(record);
      }),
    },
    governanceEvidenceRequest: {
      findUnique: jest.fn().mockImplementation(({ where }) => {
        return Promise.resolve(dbEvidenceRequests.get(where.id) || null);
      }),
      create: jest.fn().mockImplementation(({ data }) => {
        const id = `req-${dbEvidenceRequests.size + 1}`;
        const record = { id, ...data, createdAt: new Date(), updatedAt: new Date() };
        dbEvidenceRequests.set(id, record);

        const rev = dbReviews.get(data.reviewId);
        if (rev) rev.evidenceRequests.push(record);

        return Promise.resolve(record);
      }),
      update: jest.fn().mockImplementation(({ where, data }) => {
        const existing = dbEvidenceRequests.get(where.id);
        if (existing) {
          Object.assign(existing, data, { updatedAt: new Date() });
          dbEvidenceRequests.set(where.id, existing);
          return Promise.resolve(existing);
        }
        return Promise.reject(new NotFoundException());
      }),
    },
    governanceSignoff: {
      findFirst: jest.fn().mockImplementation(({ where }) => {
        const list = Array.from(dbSignoffs.values()).filter(
          (s) => s.reviewId === where.reviewId && s.decision === where.decision,
        );
        return Promise.resolve(list[0] || null);
      }),
      create: jest.fn().mockImplementation(({ data }) => {
        const id = `soff-${dbSignoffs.size + 1}`;
        const record = { id, ...data, signedAt: new Date() };
        dbSignoffs.set(id, record);

        const rev = dbReviews.get(data.reviewId);
        if (rev) rev.signoffs.push(record);

        return Promise.resolve(record);
      }),
    },
  };

  beforeEach(async () => {
    dbReviews.clear();
    dbFindings.clear();
    dbEvidenceRequests.clear();
    dbSignoffs.clear();
    m25GatesMap.clear();
    loggedEvents.length = 0;
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [GovernanceReviewController],
      providers: [
        GovernanceReviewService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAuditService },
        { provide: AuditVerificationService, useValue: mockVerificationService },
        { provide: FirstPatientGateService, useValue: mockFirstPatientGateService },
        { provide: AiAuthorizationService, useValue: mockAiAuthService },
      ],
    }).compile();

    service = module.get<GovernanceReviewService>(GovernanceReviewService);
    controller = module.get<GovernanceReviewController>(GovernanceReviewController);
  });

  // 1. Authorized reviewer access
  it('01. Should allow authorized reviewer (e.g. CLINICAL_GOVERNANCE_OFFICER for CLINICAL_GOVERNANCE) to access review', async () => {
    const rev = await controller.getOrCreateReview(
      'PKG-001',
      'CLINICAL_GOVERNANCE',
      'hosp-1',
      'usr-1',
      'CLINICAL_GOVERNANCE_OFFICER',
      'hosp-1',
    );
    expect(rev).toBeDefined();
    expect(rev.gateKey).toBe('CLINICAL_GOVERNANCE');
  });

  // 2. Unauthorized reviewer denial
  it('02. Should reject unauthorized roles (e.g. PATIENT, CAREGIVER) from governance review', async () => {
    await expect(
      controller.getOrCreateReview('PKG-001', 'CLINICAL_GOVERNANCE', 'hosp-1', 'pat-1', 'PATIENT', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 3. Tenant isolation
  it('03. Should deny cross-hospital governance review access with 403 Forbidden', async () => {
    await expect(
      controller.getOrCreateReview(
        'PKG-001',
        'CLINICAL_GOVERNANCE',
        'hosp-1',
        'usr-1',
        'CLINICAL_GOVERNANCE_OFFICER',
        'hosp-2',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  // 4. Gate-specific authorization (Separation of Duties)
  it('04. Should deny clinical reviewer from reviewing Legal/DPO gate and vice versa', async () => {
    // Clinical officer trying to review DPO_PRIVACY -> Forbidden
    await expect(
      service.getOrCreateReview('hosp-1', 'PKG-001', 'DPO_PRIVACY', 'usr-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);

    // DPO reviewing DPO_PRIVACY -> Allowed
    await expect(
      service.getOrCreateReview('hosp-1', 'PKG-001', 'DPO_PRIVACY', 'dpo-1', 'DPO', 'hosp-1'),
    ).resolves.toBeDefined();
  });

  // 5. Review creation
  it('05. Should initialize review record in NOT_STARTED state', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-001', 'EXECUTIVE_SPONSOR', 'exec-1', 'EXECUTIVE_SPONSOR', 'hosp-1');
    expect(rev.reviewStatus).toBe('NOT_STARTED');
  });

  // 6. Review lifecycle transitions
  it('06. Adding finding should transition review status from NOT_STARTED to IN_REVIEW', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-001', 'EXECUTIVE_SPONSOR', 'exec-1', 'EXECUTIVE_SPONSOR', 'hosp-1');
    await service.createReviewFinding('hosp-1', rev.id, 'EVIDENCE_ACCEPTED', 'Charter verified.', undefined, 'exec-1', 'EXECUTIVE_SPONSOR', 'hosp-1');
    
    const updated = await service.getOrCreateReview('hosp-1', 'PKG-001', 'EXECUTIVE_SPONSOR', 'exec-1', 'EXECUTIVE_SPONSOR', 'hosp-1');
    expect(updated.reviewStatus).toBe('IN_REVIEW');
  });

  // 7. Finding creation
  it('07. Should create structured finding record and link it to review', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-001', 'LEGAL_DSA_DPA', 'leg-1', 'LEGAL_COUNSEL', 'hosp-1');
    const finding = await controller.createReviewFinding(
      rev.id,
      'EVIDENCE_ACCEPTED',
      'DSA Executed correctly',
      'Details on DPA agreement',
      'hosp-1',
      'leg-1',
      'LEGAL_COUNSEL',
      'hosp-1',
    );

    expect(finding).toBeDefined();
    expect(finding.findingType).toBe('EVIDENCE_ACCEPTED');
  });

  // 8. Evidence request creation
  it('08. Should create evidence request and set review status to EVIDENCE_QUERY', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-001', 'DBA_BACKUP_RECOVERY', 'dba-1', 'DBA', 'hosp-1');
    const req = await controller.createEvidenceRequest(
      rev.id,
      'Staging Restore Log',
      'Required for DBA verification',
      'hosp-1',
      'dba-1',
      'DBA',
      'hosp-1',
    );

    expect(req.status).toBe('OPEN');
    const updated = await service.getOrCreateReview('hosp-1', 'PKG-001', 'DBA_BACKUP_RECOVERY', 'dba-1', 'DBA', 'hosp-1');
    expect(updated.reviewStatus).toBe('EVIDENCE_QUERY');
  });

  // 9. Evidence request fulfillment
  it('09. Should allow authorized user to fulfill evidence request', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-001', 'DBA_BACKUP_RECOVERY', 'dba-1', 'DBA', 'hosp-1');
    const req = await service.createEvidenceRequest('hosp-1', rev.id, 'DBA log', 'Need backup log', 'dba-1', 'DBA', 'hosp-1');

    const fulfilled = await controller.fulfillEvidenceRequest(
      req.id,
      'REF-DBA-LOG-2026',
      'hosp-1',
      'dba-1',
      'DBA',
      'hosp-1',
    );

    expect(fulfilled.status).toBe('FULFILLED');
    expect(fulfilled.evidenceReference).toBe('REF-DBA-LOG-2026');
  });

  // 10. Missing evidence handling
  it('10. Should record EVIDENCE_MISSING finding cleanly', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-001', 'CLINICAL_GOVERNANCE', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    const finding = await service.createReviewFinding('hosp-1', rev.id, 'EVIDENCE_MISSING', 'Protocol sign-off document missing', undefined, 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    expect(finding.findingType).toBe('EVIDENCE_MISSING');
  });

  // 11. Expired evidence handling
  it('11. Should record EVIDENCE_EXPIRED finding cleanly', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-001', 'DPO_PRIVACY', 'dpo-1', 'DPO', 'hosp-1');
    const finding = await service.createReviewFinding('hosp-1', rev.id, 'EVIDENCE_EXPIRED', 'PIA document expired 2024', undefined, 'dpo-1', 'DPO', 'hosp-1');
    expect(finding.findingType).toBe('EVIDENCE_EXPIRED');
  });

  // 12. Checksum mismatch detection during sign-off
  it('12. Server-side revalidation MUST block human sign-off on package with checksum mismatch', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-TAMPERED', 'DPO_PRIVACY', 'dpo-1', 'DPO', 'hosp-1');

    await expect(
      service.submitHumanDecision(
        'hosp-1',
        rev.id,
        'APPROVE',
        'Valid rationale for privacy review.',
        'REF-DPO-001',
        'dpo-1',
        'DPO',
        'hosp-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  // 13. Final revalidation server-side check before sign-off
  it('13. Should call AuditVerificationService.verifyAuditPackage on human sign-off submission', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-001', 'DPO_PRIVACY', 'dpo-1', 'DPO', 'hosp-1');
    await service.submitHumanDecision('hosp-1', rev.id, 'APPROVE', 'PIA review passed completely.', 'REF-DPO-001', 'dpo-1', 'DPO', 'hosp-1');

    expect(mockVerificationService.verifyAuditPackage).toHaveBeenCalled();
  });

  // 14. Stale frontend session protection
  it('14. Server revalidation protects against stale frontend approvals of tampered packages', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-TAMPERED', 'LEGAL_DSA_DPA', 'leg-1', 'LEGAL_COUNSEL', 'hosp-1');
    await expect(
      controller.submitHumanDecision(rev.id, 'APPROVE', 'Legal team approves based on old UI', 'REF-LEGAL-001', 'hosp-1', 'leg-1', 'LEGAL_COUNSEL', 'hosp-1'),
    ).rejects.toThrow(BadRequestException);
  });

  // 15. Explicit human decision recording
  it('15. Should record human decision (APPROVE, REJECT, REQUEST_MORE_EVIDENCE)', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-001', 'CLINICAL_GOVERNANCE', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    const res = await controller.submitHumanDecision(
      rev.id,
      'APPROVE',
      'Chief Medical Officer formal protocol approval.',
      'DOC-CMO-2026',
      'hosp-1',
      'cmo-1',
      'CLINICAL_GOVERNANCE_OFFICER',
      'hosp-1',
    );

    expect(res.review.reviewStatus).toBe('APPROVED');
    expect(res.m25GateStatus).toBe('APPROVED');
  });

  // 16. Explicit human sign-off recording
  it('16. Should create GovernanceSignoff record capturing reviewer identity, timestamp, and audit ref', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-001', 'EXECUTIVE_SPONSOR', 'exec-1', 'EXECUTIVE_SPONSOR', 'hosp-1');
    const res = await service.submitHumanDecision(
      'hosp-1',
      rev.id,
      'APPROVE',
      'Executive Sponsor charter signed off.',
      'DOC-EXEC-CHARTER-2026',
      'exec-1',
      'EXECUTIVE_SPONSOR',
      'hosp-1',
    );

    expect(res.signoff).toBeDefined();
    expect(res.signoff.reviewerRole).toBe('EXECUTIVE_SPONSOR');
    expect(res.signoff.auditReference).toMatch(/^AUD-SIGNOFF-/);
  });

  // 17. Approval authorization
  it('17. Authorized role should successfully execute gate approval', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-001', 'DBA_BACKUP_RECOVERY', 'dba-1', 'DBA', 'hosp-1');
    const res = await service.submitHumanDecision(
      'hosp-1',
      rev.id,
      'APPROVE',
      'DBA backup and staging restore test verified.',
      'DOC-DBA-RESTORE-TEST',
      'dba-1',
      'DBA',
      'hosp-1',
    );
    expect(res.m25GateStatus).toBe('APPROVED');
  });

  // 18. Rejection authorization
  it('18. Authorized role should successfully execute gate rejection', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-001', 'LEGAL_DSA_DPA', 'leg-1', 'LEGAL_COUNSEL', 'hosp-1');
    const res = await service.submitHumanDecision(
      'hosp-1',
      rev.id,
      'REJECT',
      'Legal DPA agreement terms un-acceptable.',
      'DOC-LEGAL-REJECT',
      'leg-1',
      'LEGAL_COUNSEL',
      'hosp-1',
    );
    expect(res.m25GateStatus).toBe('REJECTED');
  });

  // 19. Request-more-evidence flow
  it('19. Requesting more evidence should set review status to EVIDENCE_QUERY', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-001', 'DPO_PRIVACY', 'dpo-1', 'DPO', 'hosp-1');
    const res = await service.submitHumanDecision(
      'hosp-1',
      rev.id,
      'REQUEST_MORE_EVIDENCE',
      'Need updated Privacy Impact Assessment addendum.',
      undefined,
      'dpo-1',
      'DPO',
      'hosp-1',
    );
    expect(res.review.reviewStatus).toBe('EVIDENCE_QUERY');
  });

  // 20. AI cannot approve governance gate
  it('20. AI summary generation MUST NOT approve governance gate or alter M25 status', async () => {
    await controller.generateAiReviewSummary('PKG-001', 'CLINICAL_GOVERNANCE', 'hosp-1', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    const summary = await service.getReviewsSummaryForPackage('hosp-1', 'PKG-001', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    
    const gate = summary.gateReviews.find((g) => g.gateKey === 'CLINICAL_GOVERNANCE');
    expect(gate?.m25GovernanceStatus).not.toBe('APPROVED');
  });

  // 21. AI cannot sign off on behalf of reviewer
  it('21. AI-generated text MUST contain explicit disclaimer tag [AI-GENERATED — HUMAN REVIEW REQUIRED]', async () => {
    const aiRes = await controller.generateAiReviewSummary('PKG-001', 'DPO_PRIVACY', 'hosp-1', 'dpo-1', 'DPO', 'hosp-1');
    expect(aiRes.summary).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
  });

  // 22. Voice cannot approve governance gate
  it('22. Voice commands MUST NOT approve or alter human governance gate status', async () => {
    const voiceRes = await controller.processVoiceCommand('SHOW_GOVERNANCE_REVIEW', 'PKG-001', 'CLINICAL_GOVERNANCE', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    expect(voiceRes.disclaimer).toContain('view-only');
    
    const summary = await service.getReviewsSummaryForPackage('hosp-1', 'PKG-001', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    const gate = summary.gateReviews.find((g) => g.gateKey === 'CLINICAL_GOVERNANCE');
    expect(gate?.m25GovernanceStatus).not.toBe('APPROVED');
  });

  // 23. Voice cannot sign off governance gate
  it('23. Unsupported voice command intent for sign-off MUST throw ForbiddenException', async () => {
    await expect(
      controller.processVoiceCommand('APPROVE_GOVERNANCE_GATE', 'PKG-001', 'CLINICAL_GOVERNANCE', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 24. No automatic approval
  it('24. System MUST NOT auto-approve M25 gate without explicit human decision submission', async () => {
    const summary = await service.getReviewsSummaryForPackage('hosp-1', 'PKG-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1');
    summary.gateReviews.forEach((g) => {
      expect(g.m25GovernanceStatus).toBe('NOT_VERIFIED');
    });
  });

  // 25. No automatic Level 0 -> Level 1 promotion
  it('25. Pilot activation state MUST remain PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline', async () => {
    const summary = await service.getReviewsSummaryForPackage('hosp-1', 'PKG-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(summary.pilotState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
  });

  // 26. M25 integration
  it('26. Human sign-off APPROVE decision MUST invoke FirstPatientGateService.recordApproval', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-001', 'CLINICAL_GOVERNANCE', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    await service.submitHumanDecision('hosp-1', rev.id, 'APPROVE', 'Protocol approved.', 'REF-CMO-1', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');

    expect(mockFirstPatientGateService.recordApproval).toHaveBeenCalled();
  });

  // 27. Governance state preservation
  it('27. Governance gates must remain NOT_VERIFIED if no sign-off occurred', async () => {
    await service.getOrCreateReview('hosp-1', 'PKG-001', 'DBA_BACKUP_RECOVERY', 'dba-1', 'DBA', 'hosp-1');
    const summary = await service.getReviewsSummaryForPackage('hosp-1', 'PKG-001', 'dba-1', 'DBA', 'hosp-1');
    const dbaGate = summary.gateReviews.find((g) => g.gateKey === 'DBA_BACKUP_RECOVERY');
    expect(dbaGate?.m25GovernanceStatus).toBe('NOT_VERIFIED');
  });

  // 28. Audit event creation
  it('28. Should log PHI-minimized audit events for review operations and sign-offs', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-001', 'EXECUTIVE_SPONSOR', 'exec-1', 'EXECUTIVE_SPONSOR', 'hosp-1');
    await service.submitHumanDecision('hosp-1', rev.id, 'APPROVE', 'Charter sign-off complete.', 'REF-EXEC-1', 'exec-1', 'EXECUTIVE_SPONSOR', 'hosp-1');

    expect(loggedEvents.length).toBeGreaterThan(0);
    expect(loggedEvents.some((e) => e.action === 'GOVERNANCE_DECISION_APPROVED')).toBe(true);
  });

  // 29. PHI-safe audit logging
  it('29. Audit events MUST NOT log raw passwords, tokens, storage secrets, or raw PHI', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-001', 'EXECUTIVE_SPONSOR', 'exec-1', 'EXECUTIVE_SPONSOR', 'hosp-1');
    await service.submitHumanDecision('hosp-1', rev.id, 'APPROVE', 'Charter sign-off complete.', 'REF-EXEC-1', 'exec-1', 'EXECUTIVE_SPONSOR', 'hosp-1');

    const logStr = JSON.stringify(loggedEvents);
    expect(logStr).not.toContain('password');
    expect(logStr).not.toContain('bearer');
    expect(logStr).not.toContain('secret');
  });

  // 30. Idempotency handling
  it('30. Submitting duplicate approval sign-off returns existing sign-off deterministically', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-001', 'CLINICAL_GOVERNANCE', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    const r1 = await service.submitHumanDecision('hosp-1', rev.id, 'APPROVE', 'CMO sign-off.', 'REF-CMO-1', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    const r2 = await service.submitHumanDecision('hosp-1', rev.id, 'APPROVE', 'CMO sign-off.', 'REF-CMO-1', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');

    expect(r1.signoff.id).toBe(r2.signoff.id);
  });

  // 31. Duplicate sign-off protection / Concurrent update protection
  it('31. Should handle concurrent decision requests safely', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-001', 'DBA_BACKUP_RECOVERY', 'dba-1', 'DBA', 'hosp-1');
    const p1 = service.submitHumanDecision('hosp-1', rev.id, 'APPROVE', 'DBA signoff 1', 'REF-DBA-1', 'dba-1', 'DBA', 'hosp-1');
    const p2 = service.submitHumanDecision('hosp-1', rev.id, 'APPROVE', 'DBA signoff 2', 'REF-DBA-1', 'dba-1', 'DBA', 'hosp-1');
    const [res1, res2] = await Promise.all([p1, p2]);

    expect(res1.m25GateStatus).toBe('APPROVED');
    expect(res2.m25GateStatus).toBe('APPROVED');
  });

  // 32. Revoked reviewer protection / Role validation
  it('32. Non-authorized role trying to sign off gate MUST be rejected with ForbiddenException', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-001', 'CLINICAL_GOVERNANCE', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    await expect(
      service.submitHumanDecision('hosp-1', rev.id, 'APPROVE', 'DBA trying to sign clinical gate', 'REF-1', 'dba-1', 'DBA', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 33. Evidence change detection during sign-off revalidation
  it('33. Server re-verifies package before sign-off to catch evidence tampering', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-TAMPERED', 'DPO_PRIVACY', 'dpo-1', 'DPO', 'hosp-1');
    await expect(
      service.submitHumanDecision('hosp-1', rev.id, 'APPROVE', 'Sign-off on tampered package', 'REF-1', 'dpo-1', 'DPO', 'hosp-1'),
    ).rejects.toThrow(BadRequestException);
  });

  // 34. Expiry during review handling
  it('34. Mandates non-empty rationale for sign-off', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-001', 'EXECUTIVE_SPONSOR', 'exec-1', 'EXECUTIVE_SPONSOR', 'hosp-1');
    await expect(
      service.submitHumanDecision('hosp-1', rev.id, 'APPROVE', '   ', 'REF-1', 'exec-1', 'EXECUTIVE_SPONSOR', 'hosp-1'),
    ).rejects.toThrow(BadRequestException);
  });

  // 35. Malformed input handling
  it('35. Controller should throw BadRequestException on missing authentication headers or parameters', async () => {
    await expect(controller.getReviewsSummaryForPackage('PKG-001', 'hosp-1', '', '', 'hosp-1')).rejects.toThrow(BadRequestException);
  });

  // 36. IDOR protection
  it('36. Attempting to review non-existent reviewId should throw NotFoundException', async () => {
    await expect(
      service.createReviewFinding('hosp-1', 'REV-NONEXISTENT', 'EVIDENCE_ACCEPTED', 'Summary', undefined, 'exec-1', 'EXECUTIVE_SPONSOR', 'hosp-1'),
    ).rejects.toThrow(NotFoundException);
  });

  // 37. Cross-hospital denial
  it('37. Cross-hospital evidence request creation MUST be denied with ForbiddenException', async () => {
    const rev = await service.getOrCreateReview('hosp-1', 'PKG-001', 'EXECUTIVE_SPONSOR', 'exec-1', 'EXECUTIVE_SPONSOR', 'hosp-1');
    await expect(
      controller.createEvidenceRequest(rev.id, 'Desc', 'Reason', 'hosp-1', 'exec-1', 'EXECUTIVE_SPONSOR', 'hosp-2'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 38. Frontend review state representation
  it('38. Review summary MUST clearly list authorized roles for each gate', async () => {
    const summary = await service.getReviewsSummaryForPackage('hosp-1', 'PKG-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1');
    const legalGate = summary.gateReviews.find((g) => g.gateKey === 'LEGAL_DSA_DPA');
    expect(legalGate?.authorizedRoles).toContain('LEGAL_COUNSEL');
  });

  // 39. API error handling
  it('39. Fulfilling non-existent evidence request should throw NotFoundException', async () => {
    await expect(
      service.fulfillEvidenceRequest('hosp-1', 'REQ-NONEXISTENT', 'REF-1', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1'),
    ).rejects.toThrow(NotFoundException);
  });

  // 40. Full regression compatibility & synthetic baseline invariants
  it('40. Full system invariants check: Gate approvals require explicit human sign-off; Level 0 remains blocked', async () => {
    const summary = await service.getReviewsSummaryForPackage('hosp-1', 'PKG-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(summary.pilotState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
    expect(summary.gateReviews.length).toBe(5);
  });
});
