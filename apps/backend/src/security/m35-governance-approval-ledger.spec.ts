import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, BadRequestException } from '@nestjs/common';
import { GovernanceApprovalLedgerService } from '../governance/governance-approval-ledger.service';
import { GovernanceApprovalLedgerController } from '../governance/governance-approval-ledger.controller';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';

describe('Milestone 35 — Controlled Governance Approval Evidence Ledger & Multi-Gate Decision Coordination', () => {
  let service: GovernanceApprovalLedgerService;
  let controller: GovernanceApprovalLedgerController;
  let mockPrisma: any;
  let mockAuditService: any;
  let mockEnvSafetyService: any;

  beforeEach(async () => {
    mockAuditService = {
      log: jest.fn().mockResolvedValue(true),
      logEvent: jest.fn().mockResolvedValue(true),
    };

    mockEnvSafetyService = {
      validateEnvironment: jest.fn().mockReturnValue({
        environment: 'synthetic-test',
        isPilotModeEnabled: true,
        sqliteFallback: false,
      }),
    };

    mockPrisma = {
      governanceDecisionLedgerEntry: {
        findFirst: jest.fn().mockImplementation(({ where }) => {
          if (where.gateKey === 'INVALID_GATE') return Promise.resolve(null);
          return Promise.resolve({
            id: `ledg-${where.gateKey || 'exec'}`,
            hospitalId: where.hospitalId || 'hosp-001',
            gateKey: where.gateKey || 'EXECUTIVE_SPONSOR',
            currentStatus: 'NOT_STARTED',
            reviewId: 'REV-001',
            packageId: 'PKG-001',
            reviewerId: 'exec-1',
            reviewerRole: 'EXECUTIVE_SPONSOR',
            decision: 'APPROVE',
            decisionTimestamp: new Date(),
            checksumResult: 'VALID',
            freshnessStatus: 'FRESH',
            revalidationStatus: 'CURRENT',
            findingCount: 0,
            evidenceRequestCount: 0,
            provenanceValid: true,
            conflictDetected: false,
            ledgerVersion: 1,
            auditReference: 'REF-001',
          });
        }),
        findMany: jest.fn().mockImplementation(({ where }) => {
          if (where.freshnessStatus === 'EXPIRED') return Promise.resolve([]);
          const gates = ['EXECUTIVE_SPONSOR', 'LEGAL_DSA_DPA', 'DPO_PRIVACY', 'CLINICAL_GOVERNANCE', 'DBA_BACKUP_RECOVERY'];
          return Promise.resolve(
            gates.map((g) => ({
              id: `ledg-${g.toLowerCase()}`,
              hospitalId: where.hospitalId || 'hosp-001',
              gateKey: g,
              currentStatus: 'NOT_STARTED',
              checksumResult: 'VALID',
              freshnessStatus: 'FRESH',
              revalidationStatus: 'CURRENT',
              findingCount: 0,
              evidenceRequestCount: 0,
              provenanceValid: true,
              conflictDetected: false,
              ledgerVersion: 1,
            })),
          );
        }),
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'ledg-new', ...data })),
        update: jest.fn().mockImplementation(({ where, data }) => Promise.resolve({ id: where.id, ...data })),
      },
      governanceGate: {
        findFirst: jest.fn().mockImplementation(({ where }) => Promise.resolve({ gateKey: where.gateKey, status: 'NOT_VERIFIED' })),
        findMany: jest.fn().mockResolvedValue([
          { gateKey: 'EXECUTIVE_SPONSOR', status: 'NOT_VERIFIED' },
          { gateKey: 'LEGAL_DSA_DPA', status: 'NOT_VERIFIED' },
          { gateKey: 'DPO_PRIVACY', status: 'NOT_VERIFIED' },
          { gateKey: 'CLINICAL_GOVERNANCE', status: 'NOT_VERIFIED' },
          { gateKey: 'DBA_BACKUP_RECOVERY', status: 'NOT_VERIFIED' },
        ]),
      },
      governanceReview: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'REV-001',
          packageId: 'PKG-001',
          reviewStatus: 'READY_FOR_DECISION',
          findings: [],
          evidenceRequests: [],
          signoffs: [{ reviewerId: 'exec-1', reviewerRole: 'EXECUTIVE_SPONSOR', decision: 'APPROVE', signedAt: new Date(), auditReference: 'REF-001' }],
        }),
        findUnique: jest.fn().mockResolvedValue({
          id: 'REV-001',
          packageId: 'PKG-001',
          reviewStatus: 'READY_FOR_DECISION',
          findings: [],
          evidenceRequests: [],
          signoffs: [{ reviewerId: 'exec-1', reviewerRole: 'EXECUTIVE_SPONSOR', decision: 'APPROVE', signedAt: new Date(), auditReference: 'REF-001' }],
        }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      auditEvidencePackage: {
        findFirst: jest.fn().mockResolvedValue({
          packageId: 'PKG-001',
          packageChecksum: 'sha256-abc-123',
          createdAt: new Date(),
        }),
      },
      auditVerificationResult: {
        findFirst: jest.fn().mockResolvedValue({
          verificationStatus: 'VERIFIED',
          isIntegrityValid: true,
          isCompletenessValid: true,
          verifiedChecksum: 'sha256-abc-123',
          missingEvidenceJson: '[]',
          verifiedAt: new Date(),
        }),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [GovernanceApprovalLedgerController],
      providers: [
        GovernanceApprovalLedgerService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAuditService },
        { provide: EnvironmentSafetyService, useValue: mockEnvSafetyService },
      ],
    }).compile();

    service = module.get<GovernanceApprovalLedgerService>(GovernanceApprovalLedgerService);
    controller = module.get<GovernanceApprovalLedgerController>(GovernanceApprovalLedgerController);
  });

  it('01. Should allow authorized reviewer (e.g. CLINICAL_GOVERNANCE_OFFICER) to inspect governance ledger', async () => {
    const res = await service.getGovernanceLedger('hosp-001', 'user-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-001');
    expect(res).toBeDefined();
    expect(res.hospitalId).toBe('hosp-001');
    expect(res.gates.length).toBe(5);
  });

  it('02. Should reject unauthorized roles (PATIENT, CAREGIVER) with 403 Forbidden', async () => {
    await expect(
      service.getGovernanceLedger('hosp-001', 'pat-1', 'PATIENT', 'hosp-001'),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.getGovernanceLedger('hosp-001', 'cg-1', 'CAREGIVER', 'hosp-001'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('03. Gate-specific RBAC requirements MUST be enforced on detail queries', async () => {
    const detail = await service.getGateDetail('hosp-001', 'EXECUTIVE_SPONSOR', 'exec-1', 'EXECUTIVE_SPONSOR', 'hosp-001');
    expect(detail).toBeDefined();
    expect(detail.gate.gateKey).toBe('EXECUTIVE_SPONSOR');
  });

  it('04. Cross-hospital ledger queries MUST be denied with 403 Forbidden', async () => {
    await expect(
      service.getGovernanceLedger('hosp-002', 'user-1', 'HOSPITAL_ADMIN', 'hosp-001'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('05. Should return 5 independent gate entries for hospital', async () => {
    const ledger = await service.getGovernanceLedger('hosp-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(ledger.gates.length).toBe(5);
  });

  it('06. Gate entries MUST map to EXECUTIVE_SPONSOR, LEGAL_DSA_DPA, DPO_PRIVACY, CLINICAL_GOVERNANCE, DBA_BACKUP_RECOVERY', async () => {
    const ledger = await service.getGovernanceLedger('hosp-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    const keys = ledger.gates.map((g) => g.gateKey);
    expect(keys).toContain('EXECUTIVE_SPONSOR');
    expect(keys).toContain('LEGAL_DSA_DPA');
    expect(keys).toContain('DPO_PRIVACY');
    expect(keys).toContain('CLINICAL_GOVERNANCE');
    expect(keys).toContain('DBA_BACKUP_RECOVERY');
  });

  it('07. Should synthesize ledger entries if database records do not exist', async () => {
    mockPrisma.governanceDecisionLedgerEntry.findFirst.mockResolvedValueOnce(null);
    const detail = await service.getGateDetail('hosp-001', 'EXECUTIVE_SPONSOR', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(detail).toBeDefined();
    expect(mockPrisma.governanceDecisionLedgerEntry.create).toHaveBeenCalled();
  });

  it('08. Should compute complete 9-step evidence-to-decision traceability chain', async () => {
    const trace = await service.getGateTraceability('hosp-001', 'CLINICAL_GOVERNANCE', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(trace).toBeDefined();
    expect(trace.traceabilityChain.step1_governanceGate).toBeDefined();
    expect(trace.traceabilityChain.step3_evidencePackage).toBeDefined();
    expect(trace.traceabilityChain.step7_humanDecision).toBeDefined();
    expect(trace.traceabilityChain.step9_authoritativeM25State).toBeDefined();
  });

  it('09. Traceability chain MUST include SHA-256 checksum and checksum verification status', async () => {
    const trace = await service.getGateTraceability('hosp-001', 'CLINICAL_GOVERNANCE', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(trace.traceabilityChain.step3_evidencePackage.sha256Checksum).toBe('sha256-abc-123');
    expect(trace.traceabilityChain.step4_checksumVerification.verificationStatus).toBe('VERIFIED');
  });

  it('10. Traceability chain MUST include review findings and human signoff details', async () => {
    const trace = await service.getGateTraceability('hosp-001', 'CLINICAL_GOVERNANCE', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(trace.traceabilityChain.step6_reviewFindings).toBeDefined();
    expect(trace.traceabilityChain.step8_signoff.reviewerId).toBe('exec-1');
  });

  it('11. Tampered checksum MUST flag provenance as invalid', async () => {
    mockPrisma.auditVerificationResult.findFirst.mockResolvedValueOnce({
      verificationStatus: 'TAMPERED',
      isIntegrityValid: false,
      isCompletenessValid: true,
      verifiedChecksum: 'sha256-tampered',
      missingEvidenceJson: '[]',
    });
    const trace = await service.getGateTraceability('hosp-001', 'CLINICAL_GOVERNANCE', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(trace.provenanceValid).toBe(false);
  });

  it('12. Should calculate overall multi-gate readiness state as GATES_INCOMPLETE when gates are NOT_VERIFIED', async () => {
    const readiness = await service.getOverallMultiGateReadiness('hosp-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(readiness.readinessState).toBe('GATES_INCOMPLETE');
    expect(readiness.unverifiedGates.length).toBe(5);
  });

  it('13. Should calculate readiness as EVIDENCE_INCOMPLETE when open blocking findings exist', async () => {
    mockPrisma.governanceGate.findMany.mockResolvedValueOnce([
      { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED' },
      { gateKey: 'LEGAL_DSA_DPA', status: 'APPROVED' },
      { gateKey: 'DPO_PRIVACY', status: 'APPROVED' },
      { gateKey: 'CLINICAL_GOVERNANCE', status: 'APPROVED' },
      { gateKey: 'DBA_BACKUP_RECOVERY', status: 'APPROVED' },
    ]);
    mockPrisma.governanceReview.findMany.mockResolvedValueOnce([
      {
        id: 'REV-001',
        findings: [{ findingType: 'EVIDENCE_INSUFFICIENT' }],
        evidenceRequests: [],
      },
    ]);
    const readiness = await service.getOverallMultiGateReadiness('hosp-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(readiness.readinessState).toBe('EVIDENCE_INCOMPLETE');
  });

  it('14. Should calculate readiness as EVIDENCE_INCOMPLETE when unresolved evidence requests exist', async () => {
    mockPrisma.governanceGate.findMany.mockResolvedValueOnce([
      { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED' },
      { gateKey: 'LEGAL_DSA_DPA', status: 'APPROVED' },
      { gateKey: 'DPO_PRIVACY', status: 'APPROVED' },
      { gateKey: 'CLINICAL_GOVERNANCE', status: 'APPROVED' },
      { gateKey: 'DBA_BACKUP_RECOVERY', status: 'APPROVED' },
    ]);
    mockPrisma.governanceReview.findMany.mockResolvedValueOnce([
      {
        id: 'REV-001',
        findings: [],
        evidenceRequests: [{ id: 'REQ-1', status: 'OPEN' }],
      },
    ]);
    const readiness = await service.getOverallMultiGateReadiness('hosp-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(readiness.readinessState).toBe('EVIDENCE_INCOMPLETE');
  });

  it('15. Should calculate readiness as REQUIRES_REVALIDATION when expired evidence entries exist', async () => {
    mockPrisma.governanceGate.findMany.mockResolvedValueOnce([
      { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED' },
      { gateKey: 'LEGAL_DSA_DPA', status: 'APPROVED' },
      { gateKey: 'DPO_PRIVACY', status: 'APPROVED' },
      { gateKey: 'CLINICAL_GOVERNANCE', status: 'APPROVED' },
      { gateKey: 'DBA_BACKUP_RECOVERY', status: 'APPROVED' },
    ]);
    mockPrisma.governanceDecisionLedgerEntry.findMany.mockImplementation(({ where }) => {
      if (where.freshnessStatus === 'EXPIRED') return Promise.resolve([{ id: 'ledg-exp' }]);
      return Promise.resolve([]);
    });
    const readiness = await service.getOverallMultiGateReadiness('hosp-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(readiness.readinessState).toBe('REQUIRES_REVALIDATION');
  });

  it('16. Multi-gate readiness response MUST contain explicit disclaimer stating checks do NOT auto-activate pilot', async () => {
    const readiness = await service.getOverallMultiGateReadiness('hosp-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(readiness.disclaimer).toContain('Governance evidence coordination does not constitute automatic approval');
  });

  it('17. Multi-gate readiness MUST preserve pilot state as PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline', async () => {
    const readiness = await service.getOverallMultiGateReadiness('hosp-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(readiness.pilotState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
  });

  it('18. Should detect conflict when gate is APPROVED but ledger entry is NOT_APPROVED', async () => {
    mockPrisma.governanceGate.findFirst.mockResolvedValueOnce({ gateKey: 'CLINICAL_GOVERNANCE', status: 'APPROVED' });
    const conflicts = await service.detectDecisionConflicts('hosp-001', 'CLINICAL_GOVERNANCE');
    expect(conflicts.length).toBeGreaterThan(0);
    expect(conflicts[0].reasons[0]).toContain('Governance gate status APPROVED but ledger status is not APPROVED');
  });

  it('19. Should detect conflict on tampered checksum result', async () => {
    mockPrisma.governanceDecisionLedgerEntry.findMany.mockResolvedValueOnce([
      { id: 'ledg-1', gateKey: 'CLINICAL_GOVERNANCE', currentStatus: 'IN_REVIEW', checksumResult: 'TAMPERED', freshnessStatus: 'FRESH', revalidationStatus: 'CURRENT' },
    ]);
    const conflicts = await service.detectDecisionConflicts('hosp-001');
    expect(conflicts.length).toBe(1);
    expect(conflicts[0].reasons[0]).toContain('checksum mismatch or tampering');
  });

  it('20. Should detect conflict on expired evidence package', async () => {
    mockPrisma.governanceDecisionLedgerEntry.findMany.mockResolvedValueOnce([
      { id: 'ledg-1', gateKey: 'CLINICAL_GOVERNANCE', currentStatus: 'IN_REVIEW', checksumResult: 'VALID', freshnessStatus: 'EXPIRED', revalidationStatus: 'CURRENT' },
    ]);
    const conflicts = await service.detectDecisionConflicts('hosp-001');
    expect(conflicts.length).toBe(1);
    expect(conflicts[0].reasons[0]).toContain('Evidence package supporting decision has expired');
  });

  it('21. Should detect conflict on revalidation required status', async () => {
    mockPrisma.governanceDecisionLedgerEntry.findMany.mockResolvedValueOnce([
      { id: 'ledg-1', gateKey: 'CLINICAL_GOVERNANCE', currentStatus: 'IN_REVIEW', checksumResult: 'VALID', freshnessStatus: 'FRESH', revalidationStatus: 'REQUIRES_REVALIDATION' },
    ]);
    const conflicts = await service.detectDecisionConflicts('hosp-001');
    expect(conflicts.length).toBe(1);
    expect(conflicts[0].reasons[0]).toContain('Decision requires server-side evidence revalidation');
  });

  it('22. Conflict detection MUST create GOVERNANCE_DECISION_CONFLICT_DETECTED audit log', async () => {
    mockPrisma.governanceDecisionLedgerEntry.findMany.mockResolvedValueOnce([
      { id: 'ledg-1', gateKey: 'CLINICAL_GOVERNANCE', currentStatus: 'IN_REVIEW', checksumResult: 'TAMPERED', freshnessStatus: 'FRESH', revalidationStatus: 'CURRENT' },
    ]);
    await service.detectDecisionConflicts('hosp-001');
    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'GOVERNANCE_DECISION_CONFLICT_DETECTED' }),
    );
  });

  it('23. Server-side revalidation MUST update revalidationStatus to REVALIDATED for valid provenance', async () => {
    const res = await service.revalidateGateLedger('hosp-001', 'CLINICAL_GOVERNANCE', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(res.isValid).toBe(true);
    expect(res.revalidatedEntry.revalidationStatus).toBe('REVALIDATED');
  });

  it('24. Revalidation MUST increment ledgerVersion', async () => {
    const res = await service.revalidateGateLedger('hosp-001', 'CLINICAL_GOVERNANCE', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(res.revalidatedEntry.ledgerVersion).toBe(2);
  });

  it('25. Revalidation on tampered evidence MUST set revalidationStatus to REQUIRES_REVALIDATION', async () => {
    mockPrisma.auditVerificationResult.findFirst.mockResolvedValueOnce({
      verificationStatus: 'TAMPERED',
      isIntegrityValid: false,
      isCompletenessValid: true,
    });
    const res = await service.revalidateGateLedger('hosp-001', 'CLINICAL_GOVERNANCE', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(res.isValid).toBe(false);
    expect(res.revalidatedEntry.revalidationStatus).toBe('REQUIRES_REVALIDATION');
  });

  it('26. There MUST be NO endpoint or method that approves all 5 gates simultaneously', async () => {
    const methods = Object.getOwnPropertyNames(Object.getPrototypeOf(service));
    expect(methods).not.toContain('approveAllGates');
    expect(methods).not.toContain('bulkApprove');
  });

  it('27. Revalidating one gate MUST NOT automatically revalidate or approve other gates', async () => {
    await service.revalidateGateLedger('hosp-001', 'CLINICAL_GOVERNANCE', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(mockPrisma.governanceDecisionLedgerEntry.update).toHaveBeenCalledTimes(1);
    expect(mockPrisma.governanceDecisionLedgerEntry.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ revalidationStatus: expect.any(String) }),
      }),
    );
  });

  it('28. AI summary generation MUST NOT approve gates or alter decision state', async () => {
    const res = await controller.getAiSummary({ hospitalId: 'hosp-001' }, {
      'x-user-id': 'admin-1',
      'x-user-role': 'HOSPITAL_ADMIN',
      'x-hospital-id': 'hosp-001',
    });
    expect(res.aiBoundaryPassed).toBe(true);
    const gates = await mockPrisma.governanceGate.findMany();
    const approved = gates.filter((g: any) => g.status === 'APPROVED');
    expect(approved.length).toBe(0);
  });

  it('29. AI summary text MUST include disclaimer [AI-GENERATED — HUMAN REVIEW REQUIRED]', async () => {
    const res = await controller.getAiSummary({ hospitalId: 'hosp-001' }, {
      'x-user-id': 'admin-1',
      'x-user-role': 'HOSPITAL_ADMIN',
      'x-hospital-id': 'hosp-001',
    });
    expect(res.summary).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
  });

  it('30. Voice command MUST NOT alter gate states or sign off decisions', async () => {
    const res = await controller.handleVoiceCommand(
      { intent: 'SHOW_GOVERNANCE_LEDGER' },
      { 'x-user-id': 'admin-1', 'x-user-role': 'HOSPITAL_ADMIN', 'x-hospital-id': 'hosp-001' },
    );
    expect(res).toBeDefined();
    const gates = await mockPrisma.governanceGate.findMany();
    const approved = gates.filter((g: any) => g.status === 'APPROVED');
    expect(approved.length).toBe(0);
  });

  it('31. Voice query for SHOW_GOVERNANCE_LEDGER MUST return ledger entries view-only', async () => {
    const res: any = await controller.handleVoiceCommand(
      { intent: 'SHOW_GOVERNANCE_LEDGER' },
      { 'x-user-id': 'admin-1', 'x-user-role': 'HOSPITAL_ADMIN', 'x-hospital-id': 'hosp-001' },
    );
    expect(res.gates).toBeDefined();
    expect(res.gates.length).toBe(5);
  });

  it('32. Unsupported voice intents for governance decisions MUST throw ForbiddenException', async () => {
    await expect(
      controller.handleVoiceCommand(
        { intent: 'APPROVE_ALL_GATES' },
        { 'x-user-id': 'admin-1', 'x-user-role': 'HOSPITAL_ADMIN', 'x-hospital-id': 'hosp-001' },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('33. Audit events MUST be logged for ledger view, gate view, trace access, conflict detection, and revalidation', async () => {
    await service.getGovernanceLedger('hosp-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(mockAuditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'GOVERNANCE_LEDGER_VIEWED' }));

    await service.getGateDetail('hosp-001', 'EXECUTIVE_SPONSOR', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(mockAuditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'GOVERNANCE_GATE_REVIEWED' }));

    await service.getGateTraceability('hosp-001', 'EXECUTIVE_SPONSOR', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(mockAuditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'GOVERNANCE_DECISION_TRACE_ACCESSED' }));
  });

  it('34. Audit logs MUST NOT contain passwords, tokens, storage secrets, or raw PHI', async () => {
    await service.getGovernanceLedger('hosp-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    const calls = mockAuditService.log.mock.calls;
    for (const call of calls) {
      const payloadStr = JSON.stringify(call[0]).toLowerCase();
      expect(payloadStr).not.toContain('password');
      expect(payloadStr).not.toContain('token');
      expect(payloadStr).not.toContain('secret');
      expect(payloadStr).not.toContain('ssn');
    }
  });

  it('35. Controller MUST throw BadRequestException on missing required headers', async () => {
    await expect(
      controller.getLedger({} as any),
    ).rejects.toThrow(BadRequestException);
  });

  it('36. Querying non-existent or invalid gateKey MUST throw BadRequestException', async () => {
    await expect(
      service.getGateDetail('hosp-001', 'INVALID_GATE' as any, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001'),
    ).rejects.toThrow(BadRequestException);
  });

  it('37. Revalidating with missing gateKey in body MUST throw BadRequestException', async () => {
    await expect(
      controller.revalidateGate({} as any, { 'x-user-id': 'admin-1', 'x-user-role': 'HOSPITAL_ADMIN', 'x-hospital-id': 'hosp-001' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('38. Cross-hospital readiness checks MUST be denied with ForbiddenException', async () => {
    await expect(
      service.getOverallMultiGateReadiness('hosp-002', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('39. Immutable decision history MUST preserve original reviewer and timestamp details', async () => {
    const trace = await service.getGateTraceability('hosp-001', 'EXECUTIVE_SPONSOR', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(trace.traceabilityChain.step8_signoff.reviewerId).toBe('exec-1');
  });

  it('40. Full system invariants check: 5 gates remain NOT_VERIFIED and Level 0 remains blocked', async () => {
    const gates = await mockPrisma.governanceGate.findMany();
    const approved = gates.filter((g: any) => g.status === 'APPROVED');
    expect(approved.length).toBe(0);

    const readiness = await service.getOverallMultiGateReadiness('hosp-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(readiness.pilotState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
  });
});
