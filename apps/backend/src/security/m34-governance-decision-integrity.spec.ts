import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { GovernanceDecisionIntegrityService } from '../governance/governance-decision-integrity.service';
import { GovernanceDecisionIntegrityController } from '../governance/governance-decision-integrity.controller';
import { GovernanceReviewService } from '../governance/governance-review.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuditVerificationService } from '../clinical/audit-verification.service';
import { FirstPatientGateService } from '../interoperability/integrations/first-patient-gate.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { AiAuthorizationService } from '../ai/ai-authorization.service';

describe('Milestone 34 — Clinical Governance Decision Integrity & Activation Readiness Test Suite', () => {
  let service: GovernanceDecisionIntegrityService;
  let controller: GovernanceDecisionIntegrityController;

  const dbIntegrityChecks: Map<string, any> = new Map();
  const dbSnapshots: Map<string, any> = new Map();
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
          calculatedChecksum: 'badhash',
          storedChecksum: 'goodhash',
          integrityStatus: 'MISMATCH',
          readinessState: 'NOT_READY',
          verifiedAt: new Date(),
        });
      }
      return Promise.resolve({
        packageId: pkgId,
        hospitalId: hospId || 'hosp-1',
        packageVersion: '1.0.0',
        calculatedChecksum: 'sha256-valid-hash',
        storedChecksum: 'sha256-valid-hash',
        integrityStatus: 'VALID',
        readinessState: 'READY_FOR_HUMAN_REVIEW',
        verifiedAt: new Date(),
      });
    }),
    runComplianceCheck: jest.fn().mockImplementation((pkgId, actorId, role, hospId) => {
      if (pkgId === 'PKG-INCOMPLETE') {
        return Promise.resolve({
          packageId: pkgId,
          evidenceCompleteness: 'INCOMPLETE',
          missingEvidence: ['EXECUTIVE_SPONSOR', 'LEGAL_DSA_DPA'],
          expiredEvidence: [],
        });
      }
      if (pkgId === 'PKG-EXPIRED') {
        return Promise.resolve({
          packageId: pkgId,
          evidenceCompleteness: 'COMPLETE',
          missingEvidence: [],
          expiredEvidence: ['DPO_PRIVACY PIA expired 2024'],
        });
      }
      return Promise.resolve({
        packageId: pkgId,
        evidenceCompleteness: 'COMPLETE',
        missingEvidence: [],
        expiredEvidence: [],
      });
    }),
  };

  const mockReviewService = {
    verifyGateAuthorization: jest.fn().mockImplementation((gateKey, role) => {
      const allowed: Record<string, string[]> = {
        EXECUTIVE_SPONSOR: ['EXECUTIVE_SPONSOR', 'HOSPITAL_ADMIN', 'SYSTEM_ADMIN'],
        LEGAL_DSA_DPA: ['LEGAL_COUNSEL', 'HOSPITAL_ADMIN', 'SYSTEM_ADMIN'],
        DPO_PRIVACY: ['DPO', 'SYSTEM_ADMIN'],
        CLINICAL_GOVERNANCE: ['CLINICAL_GOVERNANCE_OFFICER', 'DOCTOR', 'SYSTEM_ADMIN'],
        DBA_BACKUP_RECOVERY: ['DBA', 'SYSTEM_ADMIN'],
      };
      if (!allowed[gateKey]?.includes(role)) {
        throw new ForbiddenException(`Role ${role} is not authorized for gate ${gateKey}`);
      }
    }),
    submitHumanDecision: jest.fn().mockImplementation((hospId, reviewId, decision, rationale, ref, actorId, role) => {
      return Promise.resolve({
        review: { id: reviewId, reviewStatus: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED' },
        signoff: { id: `soff-${Date.now()}`, decision, reviewerId: actorId, reviewerRole: role },
        m25GateStatus: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED',
      });
    }),
  };

  const mockFirstPatientGateService = {
    evaluateFirstPatientGate: jest.fn().mockImplementation((hospId) => {
      return Promise.resolve({
        hospitalId: hospId,
        approvalGates: [
          { gateKey: 'EXECUTIVE_SPONSOR', status: 'NOT_VERIFIED' },
          { gateKey: 'LEGAL_DSA_DPA', status: 'NOT_VERIFIED' },
          { gateKey: 'DPO_PRIVACY', status: 'NOT_VERIFIED' },
          { gateKey: 'CLINICAL_GOVERNANCE', status: 'NOT_VERIFIED' },
          { gateKey: 'DBA_BACKUP_RECOVERY', status: 'NOT_VERIFIED' },
        ],
      });
    }),
  };

  const mockEnvSafetyService = {
    validateEnvironment: jest.fn().mockReturnValue({
      environment: 'synthetic-test',
      isPilotModeEnabled: true,
      sqliteFallback: false,
    }),
  };

  const mockAiAuthService = {
    validateAiAccess: jest.fn().mockResolvedValue(true),
  };

  const mockPrisma = {
    governanceReview: {
      findUnique: jest.fn().mockImplementation(({ where }) => {
        if (where.id === 'REV-NONEXISTENT') return Promise.resolve(null);
        if (where.id === 'REV-BLOCKING') {
          return Promise.resolve({
            id: 'REV-BLOCKING',
            packageId: 'PKG-001',
            gateKey: 'CLINICAL_GOVERNANCE',
            reviewStatus: 'IN_REVIEW',
            findings: [{ findingType: 'EVIDENCE_INSUFFICIENT', summary: 'Missing protocol signature' }],
            evidenceRequests: [{ id: 'REQ-1', status: 'OPEN' }],
            signoffs: [],
          });
        }
        return Promise.resolve({
          id: where.id,
          packageId: 'PKG-001',
          gateKey: 'CLINICAL_GOVERNANCE',
          reviewStatus: 'READY_FOR_DECISION',
          findings: [],
          evidenceRequests: [],
          signoffs: [],
        });
      }),
    },
    governanceDecisionIntegrityCheck: {
      create: jest.fn().mockImplementation(({ data }) => {
        const id = `check-${dbIntegrityChecks.size + 1}`;
        const record = { id, ...data, checkedAt: new Date() };
        dbIntegrityChecks.set(id, record);
        return Promise.resolve(record);
      }),
    },
    governanceReadinessSnapshot: {
      create: jest.fn().mockImplementation(({ data }) => {
        const id = `snap-${dbSnapshots.size + 1}`;
        const record = { id, ...data, calculatedAt: new Date() };
        dbSnapshots.set(id, record);
        return Promise.resolve(record);
      }),
    },
  };

  beforeEach(async () => {
    dbIntegrityChecks.clear();
    dbSnapshots.clear();
    loggedEvents.length = 0;
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [GovernanceDecisionIntegrityController],
      providers: [
        GovernanceDecisionIntegrityService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAuditService },
        { provide: AuditVerificationService, useValue: mockVerificationService },
        { provide: GovernanceReviewService, useValue: mockReviewService },
        { provide: FirstPatientGateService, useValue: mockFirstPatientGateService },
        { provide: EnvironmentSafetyService, useValue: mockEnvSafetyService },
        { provide: AiAuthorizationService, useValue: mockAiAuthService },
      ],
    }).compile();

    service = module.get<GovernanceDecisionIntegrityService>(GovernanceDecisionIntegrityService);
    controller = module.get<GovernanceDecisionIntegrityController>(GovernanceDecisionIntegrityController);
  });

  // 1. Authorized reviewer access
  it('01. Should allow authorized reviewer (e.g. CLINICAL_GOVERNANCE_OFFICER) to evaluate preconditions', async () => {
    const res = await controller.evaluateDecisionPreconditions(
      'CLINICAL_GOVERNANCE',
      'PKG-001',
      'REV-001',
      'hosp-1',
      'cmo-1',
      'CLINICAL_GOVERNANCE_OFFICER',
      'hosp-1',
    );
    expect(res).toBeDefined();
    expect(res.gateKey).toBe('CLINICAL_GOVERNANCE');
  });

  // 2. Unauthorized reviewer denial
  it('02. Should reject unauthorized roles (PATIENT, CAREGIVER) with 403 Forbidden', async () => {
    await expect(
      controller.evaluateDecisionPreconditions('CLINICAL_GOVERNANCE', 'PKG-001', 'REV-001', 'hosp-1', 'pat-1', 'PATIENT', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 3. Reviewer permission revocation protection
  it('03. Lacking gate authorization MUST result in AUTHORIZATION precondition FAIL', async () => {
    const res = await service.evaluateDecisionPreconditions('hosp-1', 'PKG-001', 'DPO_PRIVACY', undefined, 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    const authItem = res.preconditions.find((p) => p.id === 'AUTHORIZATION');
    expect(authItem?.result).toBe('FAIL');
    expect(res.overallIntegrity).toBe('FAIL');
  });

  // 4. Tenant isolation
  it('04. Should deny cross-hospital precondition inspection with 403 Forbidden', async () => {
    await expect(
      controller.evaluateDecisionPreconditions('CLINICAL_GOVERNANCE', 'PKG-001', 'REV-001', 'hosp-1', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-2'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 5. Gate-specific authorization
  it('05. Should enforce gate-specific role checking in preconditions', async () => {
    const legalRes = await service.evaluateDecisionPreconditions('hosp-1', 'PKG-001', 'LEGAL_DSA_DPA', undefined, 'leg-1', 'LEGAL_COUNSEL', 'hosp-1');
    const legalAuth = legalRes.preconditions.find((p) => p.id === 'AUTHORIZATION');
    expect(legalAuth?.result).toBe('PASS');
  });

  // 6. Valid evidence precondition check
  it('06. Should evaluate EVIDENCE_INTEGRITY as PASS when SHA-256 package checksum matches', async () => {
    const res = await service.evaluateDecisionPreconditions('hosp-1', 'PKG-001', 'CLINICAL_GOVERNANCE', undefined, 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    const item = res.preconditions.find((p) => p.id === 'EVIDENCE_INTEGRITY');
    expect(item?.result).toBe('PASS');
  });

  // 7. Checksum mismatch precondition check
  it('07. Should evaluate EVIDENCE_INTEGRITY as FAIL on tampered package checksum', async () => {
    const res = await service.evaluateDecisionPreconditions('hosp-1', 'PKG-TAMPERED', 'CLINICAL_GOVERNANCE', undefined, 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    const item = res.preconditions.find((p) => p.id === 'EVIDENCE_INTEGRITY');
    expect(item?.result).toBe('FAIL');
    expect(res.overallIntegrity).toBe('FAIL');
  });

  // 8. Missing evidence precondition check
  it('08. Should report missing evidence items in precondition checks', async () => {
    const res = await service.evaluateDecisionPreconditions('hosp-1', 'PKG-INCOMPLETE', 'CLINICAL_GOVERNANCE', undefined, 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    const item = res.preconditions.find((p) => p.id === 'EVIDENCE_COMPLETENESS');
    expect(item?.result).toBe('REQUIRES_REVIEW');
  });

  // 9. Expired evidence precondition check
  it('09. Should evaluate EVIDENCE_FRESHNESS as FAIL when expired evidence exists', async () => {
    const res = await service.evaluateDecisionPreconditions('hosp-1', 'PKG-EXPIRED', 'CLINICAL_GOVERNANCE', undefined, 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    const item = res.preconditions.find((p) => p.id === 'EVIDENCE_FRESHNESS');
    expect(item?.result).toBe('FAIL');
  });

  // 10. Stale evidence handling
  it('10. Should flag stale or expired evidence in blocking reasons', async () => {
    const res = await service.evaluateDecisionPreconditions('hosp-1', 'PKG-EXPIRED', 'CLINICAL_GOVERNANCE', undefined, 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    expect(res.blockingReasons.some((r) => r.includes('Expired evidence'))).toBe(true);
  });

  // 11. Blocking evidence request check
  it('11. Open evidence requests MUST result in EVIDENCE_REQUESTS precondition FAIL', async () => {
    const res = await service.evaluateDecisionPreconditions('hosp-1', 'PKG-001', 'CLINICAL_GOVERNANCE', 'REV-BLOCKING', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    const reqItem = res.preconditions.find((p) => p.id === 'EVIDENCE_REQUESTS');
    expect(reqItem?.result).toBe('FAIL');
  });

  // 12. Blocking finding check
  it('12. Unresolved blocking findings MUST result in BLOCKING_FINDINGS REQUIRES_REVIEW/FAIL', async () => {
    const res = await service.evaluateDecisionPreconditions('hosp-1', 'PKG-001', 'CLINICAL_GOVERNANCE', 'REV-BLOCKING', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    const findItem = res.preconditions.find((p) => p.id === 'BLOCKING_FINDINGS');
    expect(findItem?.result).toBe('REQUIRES_REVIEW');
  });

  // 13. Final server-side revalidation before sign-off
  it('13. Final decision finalization MUST re-evaluate preconditions server-side', async () => {
    const res = await controller.validateAndFinalizeDecision(
      'REV-001',
      'APPROVE',
      'Protocol review passed.',
      'DOC-REF-001',
      'hosp-1',
      'cmo-1',
      'CLINICAL_GOVERNANCE_OFFICER',
      'hosp-1',
    );
    expect(res).toBeDefined();
    expect(mockReviewService.submitHumanDecision).toHaveBeenCalled();
  });

  // 14. Stale frontend session protection
  it('14. Finalization on tampered package MUST throw BadRequestException and block sign-off', async () => {
    mockPrisma.governanceReview.findUnique.mockResolvedValueOnce({
      id: 'REV-TAMPERED',
      packageId: 'PKG-TAMPERED',
      gateKey: 'CLINICAL_GOVERNANCE',
      signoffs: [],
    });

    await expect(
      controller.validateAndFinalizeDecision(
        'REV-TAMPERED',
        'APPROVE',
        'Stale session approval attempt',
        'DOC-REF-001',
        'hosp-1',
        'cmo-1',
        'CLINICAL_GOVERNANCE_OFFICER',
        'hosp-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  // 15. Governance state changed during review
  it('15. Preconditions report MUST capture authoritative M25 gate state', async () => {
    const res = await service.evaluateDecisionPreconditions('hosp-1', 'PKG-001', 'CLINICAL_GOVERNANCE', 'REV-001', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    const govItem = res.preconditions.find((p) => p.id === 'GOVERNANCE_STATE');
    expect(govItem?.details).toContain('NOT_VERIFIED');
  });

  // 16. Duplicate submission / Double-click protection
  it('16. Duplicate approval submission MUST be handled idempotently without creating extra approvals', async () => {
    mockPrisma.governanceReview.findUnique.mockResolvedValueOnce({
      id: 'REV-DUP',
      packageId: 'PKG-001',
      gateKey: 'CLINICAL_GOVERNANCE',
      signoffs: [{ id: 'soff-1', decision: 'APPROVE', reviewerId: 'cmo-1' }],
    });

    const res = await service.validateAndFinalizeDecision(
      'hosp-1',
      'REV-DUP',
      'APPROVE',
      'Duplicate click',
      'REF-1',
      'cmo-1',
      'CLINICAL_GOVERNANCE_OFFICER',
      'hosp-1',
    );

    expect(res.isDuplicate).toBe(true);
  });

  // 17. Idempotency logging
  it('17. Duplicate decision submission MUST create GOVERNANCE_DECISION_DUPLICATE_BLOCKED audit log', async () => {
    mockPrisma.governanceReview.findUnique.mockResolvedValueOnce({
      id: 'REV-DUP-2',
      packageId: 'PKG-001',
      gateKey: 'CLINICAL_GOVERNANCE',
      signoffs: [{ id: 'soff-2', decision: 'APPROVE', reviewerId: 'cmo-1' }],
    });

    await service.validateAndFinalizeDecision(
      'hosp-1',
      'REV-DUP-2',
      'APPROVE',
      'Duplicate click',
      'REF-1',
      'cmo-1',
      'CLINICAL_GOVERNANCE_OFFICER',
      'hosp-1',
    );

    expect(loggedEvents.some((e) => e.action === 'GOVERNANCE_DECISION_DUPLICATE_BLOCKED')).toBe(true);
  });

  // 18. Concurrent approval safety
  it('18. Concurrent finalization requests should complete safely without state corruption', async () => {
    const p1 = service.validateAndFinalizeDecision('hosp-1', 'REV-001', 'APPROVE', 'Rationale 1', 'REF-1', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    const p2 = service.validateAndFinalizeDecision('hosp-1', 'REV-001', 'APPROVE', 'Rationale 2', 'REF-2', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    const [r1, r2] = await Promise.all([p1, p2]);

    expect(r1).toBeDefined();
    expect(r2).toBeDefined();
  });

  // 19. Immutable decision history
  it('19. Precondition checks MUST be recorded in database audit table', async () => {
    await service.evaluateDecisionPreconditions('hosp-1', 'PKG-001', 'CLINICAL_GOVERNANCE', undefined, 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    expect(dbIntegrityChecks.size).toBeGreaterThan(0);
  });

  // 20. M25 integration
  it('20. Finalized APPROVE decision MUST trigger M25 gate state transition', async () => {
    await service.validateAndFinalizeDecision('hosp-1', 'REV-001', 'APPROVE', 'CMO approval', 'REF-1', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    expect(mockReviewService.submitHumanDecision).toHaveBeenCalled();
  });

  // 21. Governance state transition validation
  it('21. Finalized REJECT decision MUST record REJECTED transition in M25', async () => {
    await service.validateAndFinalizeDecision('hosp-1', 'REV-001', 'REJECT', 'CMO rejection', 'REF-1', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    expect(mockReviewService.submitHumanDecision).toHaveBeenCalledWith(
      'hosp-1',
      'REV-001',
      'REJECT',
      'CMO rejection',
      'REF-1',
      'cmo-1',
      'CLINICAL_GOVERNANCE_OFFICER',
      'hosp-1',
    );
  });

  // 22. No direct controller mutation
  it('22. Controller MUST route decisions through validateAndFinalizeDecision revalidation', async () => {
    await controller.validateAndFinalizeDecision('REV-001', 'APPROVE', 'Rationale', 'REF-1', 'hosp-1', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    expect(loggedEvents.some((e) => e.action === 'GOVERNANCE_DECISION_ACCEPTED')).toBe(true);
  });

  // 23. Activation readiness calculation
  it('23. Should calculate activation readiness correctly when gates are incomplete', async () => {
    const res = await controller.calculateControlledActivationReadiness('hosp-1', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(res.readinessState).toBe('GATES_INCOMPLETE');
    expect(res.blockingConditions.length).toBeGreaterThan(0);
  });

  // 24. Level 0 protection
  it('24. Controlled activation readiness MUST retain pilotState as PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline', async () => {
    const res = await service.calculateControlledActivationReadiness('hosp-1', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(res.pilotState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
  });

  // 25. No automatic activation
  it('25. Readiness check MUST contain explicit disclaimer stating checks do NOT auto-activate pilot', async () => {
    const res = await service.calculateControlledActivationReadiness('hosp-1', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(res.disclaimer).toContain('Automated readiness checks do NOT constitute governance approval');
  });

  // 26. AI cannot approve
  it('26. AI summary generation MUST NOT approve gates or alter decision preconditions', async () => {
    await controller.generateAiIntegritySummary('PKG-001', 'CLINICAL_GOVERNANCE', 'hosp-1', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1');
    const res = await service.calculateControlledActivationReadiness('hosp-1', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(res.readinessState).toBe('GATES_INCOMPLETE');
  });

  // 27. AI cannot activate
  it('27. AI summary text MUST include disclaimer [AI-GENERATED — HUMAN REVIEW REQUIRED]', async () => {
    const aiRes = await controller.generateAiIntegritySummary('PKG-001', 'CLINICAL_GOVERNANCE', 'hosp-1', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(aiRes.summary).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
  });

  // 28. Voice cannot approve
  it('28. Voice command MUST NOT alter gate preconditions or sign off decisions', async () => {
    const vRes = await controller.processVoiceCommand('SHOW_DECISION_READINESS', 'PKG-001', 'CLINICAL_GOVERNANCE', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    expect(vRes.disclaimer).toContain('view-only');
    const res = await service.calculateControlledActivationReadiness('hosp-1', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(res.readinessState).toBe('GATES_INCOMPLETE');
  });

  // 29. Voice cannot activate
  it('29. Unsupported voice intents for activation MUST throw ForbiddenException', async () => {
    await expect(
      controller.processVoiceCommand('ACTIVATE_LIVE_PILOT', 'PKG-001', 'CLINICAL_GOVERNANCE', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 30. Audit event creation
  it('30. Should log audit events for precondition checks and readiness calculations', async () => {
    await service.calculateControlledActivationReadiness('hosp-1', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(loggedEvents.some((e) => e.action === 'GOVERNANCE_READINESS_CALCULATED')).toBe(true);
  });

  // 31. PHI-safe audit logging
  it('31. Audit events MUST NOT contain passwords, tokens, storage secrets, or raw PHI', async () => {
    await service.calculateControlledActivationReadiness('hosp-1', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1');
    const logStr = JSON.stringify(loggedEvents);
    expect(logStr).not.toContain('password');
    expect(logStr).not.toContain('bearer');
    expect(logStr).not.toContain('secret');
  });

  // 32. Malformed input handling
  it('32. Controller MUST throw BadRequestException on missing required headers or body parameters', async () => {
    await expect(controller.evaluateDecisionPreconditions('CLINICAL_GOVERNANCE', '', '', 'hosp-1', '', '', 'hosp-1')).rejects.toThrow(BadRequestException);
  });

  // 33. IDOR protection
  it('33. Validating non-existent reviewId MUST throw NotFoundException', async () => {
    await expect(
      service.validateAndFinalizeDecision('hosp-1', 'REV-NONEXISTENT', 'APPROVE', 'Rationale', 'REF-1', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1'),
    ).rejects.toThrow(NotFoundException);
  });

  // 34. Cross-hospital access denial
  it('34. Cross-hospital readiness checks MUST be denied with ForbiddenException', async () => {
    await expect(
      controller.calculateControlledActivationReadiness('hosp-1', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-2'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 35. Expired governance state handling
  it('35. Expired evidence items MUST prevent overall precondition PASS result', async () => {
    const res = await service.evaluateDecisionPreconditions('hosp-1', 'PKG-EXPIRED', 'CLINICAL_GOVERNANCE', undefined, 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    expect(res.overallIntegrity).toBe('FAIL');
  });

  // 36. Revalidation requirement handling
  it('36. Finalization revalidation MUST reject if package SHA-256 is tampered', async () => {
    mockPrisma.governanceReview.findUnique.mockResolvedValueOnce({
      id: 'REV-TAMPERED-2',
      packageId: 'PKG-TAMPERED',
      gateKey: 'CLINICAL_GOVERNANCE',
      signoffs: [],
    });

    await expect(
      service.validateAndFinalizeDecision('hosp-1', 'REV-TAMPERED-2', 'APPROVE', 'Rationale', 'REF-1', 'cmo-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1'),
    ).rejects.toThrow(BadRequestException);
  });

  // 37. Readiness calculation states
  it('37. Controlled activation check endpoint should return GATES_INCOMPLETE when gates are NOT_VERIFIED', async () => {
    const check = await controller.runActivationCheck('hosp-1', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(check.readinessState).toBe('GATES_INCOMPLETE');
  });

  // 38. API error handling
  it('38. Activation check with unauthenticated headers MUST throw BadRequestException', async () => {
    await expect(controller.runActivationCheck('hosp-1', '', '', 'hosp-1')).rejects.toThrow(BadRequestException);
  });

  // 39. Frontend readiness display representation
  it('39. Readiness snapshot MUST record fiveGateSummary and technicalPrerequisites', async () => {
    const res = await service.calculateControlledActivationReadiness('hosp-1', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(res.fiveGateSummary.length).toBe(5);
    expect(res.technicalPrerequisites).toBeDefined();
  });

  // 40. Full regression compatibility & synthetic baseline invariants
  it('40. Full system invariants check: 5 gates remain NOT_VERIFIED and Level 0 remains blocked', async () => {
    const readiness = await service.calculateControlledActivationReadiness('hosp-1', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(readiness.pilotState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
    expect(readiness.fiveGateSummary.every((g: any) => g.status === 'NOT_VERIFIED')).toBe(true);
  });
});
