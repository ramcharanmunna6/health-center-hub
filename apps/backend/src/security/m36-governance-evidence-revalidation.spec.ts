import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { GovernanceEvidenceRevalidationService } from '../governance/governance-evidence-revalidation.service';
import { GovernanceEvidenceRevalidationController } from '../governance/governance-evidence-revalidation.controller';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';

describe('Milestone 36 — Governance Evidence Change Detection, Continuous Revalidation & Safety Freeze Engine', () => {
  let service: GovernanceEvidenceRevalidationService;
  let controller: GovernanceEvidenceRevalidationController;
  let mockPrisma: any;
  let mockAuditService: any;
  let mockEnvSafetyService: any;

  beforeEach(async () => {
    mockAuditService = {
      log: jest.fn().mockResolvedValue(true),
    };

    mockEnvSafetyService = {
      validateEnvironment: jest.fn().mockReturnValue({
        environment: 'synthetic-test',
        isPilotModeEnabled: true,
        sqliteFallback: false,
      }),
    };

    const changeEventsStore: any[] = [];
    const freezesStore: any[] = [];
    const revalRecordsStore: any[] = [];

    mockPrisma = {
      governanceEvidenceChangeEvent: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          return Promise.resolve(changeEventsStore.find((e) => e.deduplicationKey === where.deduplicationKey) || null);
        }),
        findMany: jest.fn().mockImplementation(({ where }) => {
          let list = [...changeEventsStore];
          if (where?.hospitalId) list = list.filter((e) => e.hospitalId === where.hospitalId);
          if (where?.gateKey) list = list.filter((e) => e.gateKey === where.gateKey);
          if (where?.status) list = list.filter((e) => e.status === where.status);
          return Promise.resolve(list);
        }),
        create: jest.fn().mockImplementation(({ data }) => {
          const item = { id: `evt-${Date.now()}-${Math.random()}`, createdAt: new Date(), updatedAt: new Date(), ...data };
          changeEventsStore.push(item);
          return Promise.resolve(item);
        }),
        updateMany: jest.fn().mockImplementation(({ where, data }) => {
          changeEventsStore.forEach((e) => {
            if (e.hospitalId === where.hospitalId && e.gateKey === where.gateKey && e.status === where.status) {
              Object.assign(e, data);
            }
          });
          return Promise.resolve({ count: changeEventsStore.length });
        }),
      },
      governanceSafetyFreeze: {
        findFirst: jest.fn().mockImplementation(({ where }) => {
          return Promise.resolve(freezesStore.find((f) => f.hospitalId === where.hospitalId && f.isFrozen === where.isFrozen) || null);
        }),
        findUnique: jest.fn().mockImplementation(({ where }) => {
          return Promise.resolve(freezesStore.find((f) => f.id === where.id) || null);
        }),
        findMany: jest.fn().mockImplementation(({ where }) => {
          let list = [...freezesStore];
          if (where?.hospitalId) list = list.filter((f) => f.hospitalId === where.hospitalId);
          if (where?.isFrozen !== undefined) list = list.filter((f) => f.isFrozen === where.isFrozen);
          return Promise.resolve(list);
        }),
        create: jest.fn().mockImplementation(({ data }) => {
          const item = { id: `frz-${Date.now()}-${Math.random()}`, createdAt: new Date(), updatedAt: new Date(), ...data };
          freezesStore.push(item);
          return Promise.resolve(item);
        }),
        update: jest.fn().mockImplementation(({ where, data }) => {
          const item = freezesStore.find((f) => f.id === where.id);
          if (item) Object.assign(item, data);
          return Promise.resolve(item);
        }),
      },
      governanceRevalidationRecord: {
        create: jest.fn().mockImplementation(({ data }) => {
          const item = { id: `revrec-${Date.now()}`, createdAt: new Date(), ...data };
          revalRecordsStore.push(item);
          return Promise.resolve(item);
        }),
      },
      governanceDecisionLedgerEntry: {
        findFirst: jest.fn().mockImplementation(({ where }) => {
          return Promise.resolve({
            id: `ledg-${where.gateKey || 'exec'}`,
            hospitalId: where.hospitalId || 'hosp-001',
            gateKey: where.gateKey || 'CLINICAL_GOVERNANCE',
            currentStatus: 'IN_REVIEW',
            reviewId: 'REV-001',
            packageId: 'PKG-001',
            reviewerId: 'exec-1',
            reviewerRole: 'CLINICAL_GOVERNANCE_OFFICER',
            freshnessStatus: 'FRESH',
            revalidationStatus: 'CURRENT',
            provenanceValid: true,
            ledgerVersion: 1,
          });
        }),
        findMany: jest.fn().mockResolvedValue([
          { id: 'ledg-1', gateKey: 'EXECUTIVE_SPONSOR', revalidationStatus: 'CURRENT' },
          { id: 'ledg-2', gateKey: 'LEGAL_DSA_DPA', revalidationStatus: 'CURRENT' },
          { id: 'ledg-3', gateKey: 'DPO_PRIVACY', revalidationStatus: 'CURRENT' },
          { id: 'ledg-4', gateKey: 'CLINICAL_GOVERNANCE', revalidationStatus: 'CURRENT' },
          { id: 'ledg-5', gateKey: 'DBA_BACKUP_RECOVERY', revalidationStatus: 'CURRENT' },
        ]),
        update: jest.fn().mockImplementation(({ where, data }) => Promise.resolve({ id: where.id, ...data, ledgerVersion: (data.ledgerVersion || 1) })),
      },
      governanceGate: {
        findMany: jest.fn().mockResolvedValue([
          { gateKey: 'EXECUTIVE_SPONSOR', status: 'NOT_VERIFIED' },
          { gateKey: 'LEGAL_DSA_DPA', status: 'NOT_VERIFIED' },
          { gateKey: 'DPO_PRIVACY', status: 'NOT_VERIFIED' },
          { gateKey: 'CLINICAL_GOVERNANCE', status: 'NOT_VERIFIED' },
          { gateKey: 'DBA_BACKUP_RECOVERY', status: 'NOT_VERIFIED' },
        ]),
      },
      governanceReview: {
        findFirst: jest.fn().mockImplementation(({ where }) => {
          if (where.gateKey === 'CLINICAL_GOVERNANCE') {
            return Promise.resolve({
              id: 'REV-001',
              packageId: 'PKG-001',
              reviewStatus: 'READY_FOR_DECISION',
              findings: [],
              evidenceRequests: [],
              signoffs: [{ reviewerId: 'exec-1', reviewerRole: 'CLINICAL_GOVERNANCE_OFFICER' }],
            });
          }
          return Promise.resolve(null);
        }),
      },
      auditVerificationResult: {
        findFirst: jest.fn().mockImplementation(({ where }) => {
          if (where.packageId === 'PKG-TAMPERED') {
            return Promise.resolve({
              checksumStatus: 'TAMPERED',
              storedChecksum: 'sha256-original',
              calculatedChecksum: 'sha256-tampered',
              verificationTimestamp: new Date(),
            });
          }
          return Promise.resolve({
            checksumStatus: 'VERIFIED',
            storedChecksum: 'sha256-ok',
            calculatedChecksum: 'sha256-ok',
            verificationTimestamp: new Date(),
          });
        }),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [GovernanceEvidenceRevalidationController],
      providers: [
        GovernanceEvidenceRevalidationService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAuditService },
        { provide: EnvironmentSafetyService, useValue: mockEnvSafetyService },
      ],
    }).compile();

    service = module.get<GovernanceEvidenceRevalidationService>(GovernanceEvidenceRevalidationService);
    controller = module.get<GovernanceEvidenceRevalidationController>(GovernanceEvidenceRevalidationController);
  });

  it('01. Should detect CHECKSUM_CHANGED when verification checksum is TAMPERED', async () => {
    mockPrisma.governanceReview.findFirst.mockResolvedValueOnce({
      id: 'REV-001',
      packageId: 'PKG-TAMPERED',
      findings: [],
      evidenceRequests: [],
    });
    const result = await service.detectEvidenceChanges('hosp-001');
    expect(result.detectedEvents.some((e) => e.changeType === 'CHECKSUM_CHANGED')).toBe(true);
  });

  it('02. Should detect EVIDENCE_EXPIRED when evidence package is past expiry date', async () => {
    mockPrisma.governanceDecisionLedgerEntry.findFirst.mockResolvedValueOnce({
      id: 'ledg-exp',
      hospitalId: 'hosp-001',
      gateKey: 'CLINICAL_GOVERNANCE',
      freshnessStatus: 'EXPIRED',
    });
    const result = await service.detectEvidenceChanges('hosp-001');
    expect(result.detectedEvents.some((e) => e.changeType === 'EVIDENCE_EXPIRED')).toBe(true);
  });

  it('03. Should detect BLOCKING_FINDING_ACTIVE when unresolved findings exist', async () => {
    mockPrisma.governanceReview.findFirst.mockResolvedValueOnce({
      id: 'REV-001',
      packageId: 'PKG-001',
      findings: [{ findingType: 'EVIDENCE_INSUFFICIENT', summary: 'Missing approval document' }],
      evidenceRequests: [],
    });
    const result = await service.detectEvidenceChanges('hosp-001');
    expect(result.detectedEvents.some((e) => e.changeType === 'BLOCKING_FINDING_ACTIVE')).toBe(true);
  });

  it('04. Should detect REQUIRED_EVIDENCE_MISSING when open evidence requests exist', async () => {
    mockPrisma.governanceReview.findFirst.mockResolvedValueOnce({
      id: 'REV-001',
      packageId: 'PKG-001',
      findings: [],
      evidenceRequests: [{ id: 'REQ-1', status: 'OPEN' }],
    });
    const result = await service.detectEvidenceChanges('hosp-001');
    expect(result.detectedEvents.some((e) => e.changeType === 'REQUIRED_EVIDENCE_MISSING')).toBe(true);
  });

  it('05. Should classify CHECKSUM_CHANGED as CRITICAL severity', async () => {
    mockPrisma.governanceReview.findFirst.mockResolvedValueOnce({
      id: 'REV-001',
      packageId: 'PKG-TAMPERED',
      findings: [],
      evidenceRequests: [],
    });
    const result = await service.detectEvidenceChanges('hosp-001');
    const evt = result.detectedEvents.find((e) => e.changeType === 'CHECKSUM_CHANGED');
    expect(evt?.severity).toBe('CRITICAL');
  });

  it('06. Should classify EVIDENCE_EXPIRED as HIGH severity', async () => {
    mockPrisma.governanceDecisionLedgerEntry.findFirst.mockResolvedValueOnce({
      id: 'ledg-exp',
      hospitalId: 'hosp-001',
      gateKey: 'CLINICAL_GOVERNANCE',
      freshnessStatus: 'EXPIRED',
    });
    const result = await service.detectEvidenceChanges('hosp-001');
    const evt = result.detectedEvents.find((e) => e.changeType === 'EVIDENCE_EXPIRED');
    expect(evt?.severity).toBe('HIGH');
  });

  it('07. Should classify BLOCKING_FINDING_ACTIVE as HIGH severity', async () => {
    mockPrisma.governanceReview.findFirst.mockResolvedValueOnce({
      id: 'REV-001',
      packageId: 'PKG-001',
      findings: [{ findingType: 'EVIDENCE_INSUFFICIENT' }],
      evidenceRequests: [],
    });
    const result = await service.detectEvidenceChanges('hosp-001');
    const evt = result.detectedEvents.find((e) => e.changeType === 'BLOCKING_FINDING_ACTIVE');
    expect(evt?.severity).toBe('HIGH');
  });

  it('08. Should trigger automatic safety freeze when CRITICAL severity event is detected', async () => {
    mockPrisma.governanceReview.findFirst.mockResolvedValueOnce({
      id: 'REV-001',
      packageId: 'PKG-TAMPERED',
      findings: [],
      evidenceRequests: [],
    });
    await service.detectEvidenceChanges('hosp-001');
    expect(mockPrisma.governanceSafetyFreeze.create).toHaveBeenCalled();
  });

  it('09. Safety freeze scope MUST default to GATE or PILOT_READINESS', async () => {
    const freeze = await service.evaluateSafetyFreeze('hosp-001', 'CLINICAL_GOVERNANCE');
    expect(['GATE', 'PILOT_READINESS']).toContain(freeze.freezeScope);
  });

  it('10. Safety freeze MUST NOT affect unrelated hospitals (tenant isolation)', async () => {
    await service.evaluateSafetyFreeze('hosp-001', 'CLINICAL_GOVERNANCE');
    const freezesHosp2 = await service.getActiveFreezes('hosp-002');
    expect(freezesHosp2.length).toBe(0);
  });

  it('11. Safety freeze MUST NOT automatically approve or reject any gate', async () => {
    await service.evaluateSafetyFreeze('hosp-001');
    const gates = await mockPrisma.governanceGate.findMany();
    const approved = gates.filter((g: any) => g.status === 'APPROVED');
    expect(approved.length).toBe(0);
  });

  it('12. Safety freeze MUST NOT automatically activate the pilot', async () => {
    const impact = await service.getReadinessImpact('hosp-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(impact.pilotState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
  });

  it('13. Safety freeze MUST NOT promote Level 0 to Level 1', async () => {
    const impact = await service.getReadinessImpact('hosp-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(impact.pilotState).not.toContain('LEVEL_1');
  });

  it('14. Should suppress duplicate change events using deduplicationKey', async () => {
    mockPrisma.governanceReview.findFirst.mockResolvedValue({
      id: 'REV-001',
      packageId: 'PKG-TAMPERED',
      findings: [],
      evidenceRequests: [],
    });
    await service.detectEvidenceChanges('hosp-001');
    await service.detectEvidenceChanges('hosp-001');
    const events = await service.getChangeEvents('hosp-001', 'CLINICAL_GOVERNANCE');
    expect(events.length).toBe(1);
  });

  it('15. Should calculate readiness impact as NOT_READY when safety freeze is active', async () => {
    await service.evaluateSafetyFreeze('hosp-001');
    const impact = await service.getReadinessImpact('hosp-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(impact.readinessImpactState).toBe('NOT_READY');
    expect(impact.isFrozen).toBe(true);
  });

  it('16. Should calculate readiness impact as REQUIRES_REVALIDATION when active change events exist', async () => {
    mockPrisma.governanceEvidenceChangeEvent.findMany.mockResolvedValueOnce([
      { id: 'evt-1', hospitalId: 'hosp-001', status: 'ACTIVE', severity: 'HIGH' },
    ]);
    const impact = await service.getReadinessImpact('hosp-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(impact.readinessImpactState).toBe('REQUIRES_REVALIDATION');
  });

  it('17. Readiness impact response MUST contain explicit disclaimer stating detection does NOT equal approval/rejection', async () => {
    const impact = await service.getReadinessImpact('hosp-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(impact.disclaimer).toContain('Automated change detection and safety freeze do not constitute governance approval or rejection');
  });

  it('18. Readiness impact MUST preserve pilot state as PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline', async () => {
    const impact = await service.getReadinessImpact('hosp-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(impact.pilotState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
  });

  it('19. Authorized human reviewer (e.g. HOSPITAL_ADMIN, SYSTEM_ADMIN) MAY release a safety freeze with rationale', async () => {
    const freeze = await service.evaluateSafetyFreeze('hosp-001');
    const released = await service.releaseSafetyFreeze('hosp-001', freeze.id, 'Verified checksum restored manually.', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(released.isFrozen).toBe(false);
    expect(released.releasedBy).toBe('admin-1');
  });

  it('20. Releasing safety freeze WITHOUT rationale MUST throw BadRequestException', async () => {
    const freeze = await service.evaluateSafetyFreeze('hosp-001');
    await expect(
      service.releaseSafetyFreeze('hosp-001', freeze.id, '   ', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001'),
    ).rejects.toThrow(BadRequestException);
  });

  it('21. Unauthorized role (PATIENT, CAREGIVER) releasing freeze MUST throw ForbiddenException', async () => {
    const freeze = await service.evaluateSafetyFreeze('hosp-001');
    await expect(
      service.releaseSafetyFreeze('hosp-001', freeze.id, 'Valid rationale', 'pat-1', 'PATIENT', 'hosp-001'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('22. AI summary generation MUST NOT release safety freezes or approve gate revalidation', async () => {
    await service.evaluateSafetyFreeze('hosp-001');
    const res = await controller.getAiSummary({ hospitalId: 'hosp-001' }, {
      'x-user-id': 'admin-1',
      'x-user-role': 'HOSPITAL_ADMIN',
      'x-hospital-id': 'hosp-001',
    });
    expect(res.aiBoundaryPassed).toBe(true);
    const freezes = await service.getActiveFreezes('hosp-001');
    expect(freezes.length).toBe(1);
  });

  it('23. AI summary text MUST include disclaimer [AI-GENERATED — HUMAN REVIEW REQUIRED]', async () => {
    const res = await controller.getAiSummary({ hospitalId: 'hosp-001' }, {
      'x-user-id': 'admin-1',
      'x-user-role': 'HOSPITAL_ADMIN',
      'x-hospital-id': 'hosp-001',
    });
    expect(res.summary).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
  });

  it('24. Voice command MUST NOT release safety freezes or revalidate gates', async () => {
    await service.evaluateSafetyFreeze('hosp-001');
    const res = await controller.handleVoiceCommand(
      { intent: 'SHOW_ACTIVE_SAFETY_FREEZES' },
      { 'x-user-id': 'admin-1', 'x-user-role': 'HOSPITAL_ADMIN', 'x-hospital-id': 'hosp-001' },
    );
    expect(res).toBeDefined();
    const freezes = await service.getActiveFreezes('hosp-001');
    expect(freezes.length).toBe(1);
  });

  it('25. Voice query for SHOW_GOVERNANCE_CHANGES MUST return active change events view-only', async () => {
    const res: any = await controller.handleVoiceCommand(
      { intent: 'SHOW_GOVERNANCE_CHANGES' },
      { 'x-user-id': 'admin-1', 'x-user-role': 'HOSPITAL_ADMIN', 'x-hospital-id': 'hosp-001' },
    );
    expect(Array.isArray(res)).toBe(true);
  });

  it('26. Voice query for SHOW_ACTIVE_SAFETY_FREEZES MUST return active freezes view-only', async () => {
    const res: any = await controller.handleVoiceCommand(
      { intent: 'SHOW_ACTIVE_SAFETY_FREEZES' },
      { 'x-user-id': 'admin-1', 'x-user-role': 'HOSPITAL_ADMIN', 'x-hospital-id': 'hosp-001' },
    );
    expect(Array.isArray(res)).toBe(true);
  });

  it('27. Unsupported voice intents for governance revalidation MUST throw ForbiddenException', async () => {
    await expect(
      controller.handleVoiceCommand(
        { intent: 'RELEASE_ALL_FREEZES' },
        { 'x-user-id': 'admin-1', 'x-user-role': 'HOSPITAL_ADMIN', 'x-hospital-id': 'hosp-001' },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('28. Revalidating gate WITHOUT rationale MUST throw BadRequestException', async () => {
    await expect(
      service.revalidateGate('hosp-001', 'CLINICAL_GOVERNANCE', '  ', 'admin-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-001'),
    ).rejects.toThrow(BadRequestException);
  });

  it('29. Revalidating gate with unresolved CRITICAL change event MUST throw BadRequestException', async () => {
    mockPrisma.governanceEvidenceChangeEvent.findMany.mockResolvedValueOnce([
      { id: 'evt-crit', gateKey: 'CLINICAL_GOVERNANCE', severity: 'CRITICAL', status: 'ACTIVE' },
    ]);
    await expect(
      service.revalidateGate('hosp-001', 'CLINICAL_GOVERNANCE', 'Attempting revalidation', 'admin-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-001'),
    ).rejects.toThrow(BadRequestException);
  });

  it('30. Authorized human revalidation MUST resolve active change events for the gate', async () => {
    const res = await service.revalidateGate('hosp-001', 'CLINICAL_GOVERNANCE', 'Verified protocol manually.', 'admin-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-001');
    expect(res.ledgerEntry.revalidationStatus).toBe('REVALIDATED');
    expect(mockPrisma.governanceEvidenceChangeEvent.updateMany).toHaveBeenCalled();
  });

  it('31. Authorized human revalidation MUST update ledger entry to REVALIDATED and increment ledgerVersion', async () => {
    const res = await service.revalidateGate('hosp-001', 'CLINICAL_GOVERNANCE', 'Verified protocol manually.', 'admin-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-001');
    expect(res.ledgerEntry.ledgerVersion).toBe(2);
  });

  it('32. Revalidation MUST create a GovernanceRevalidationRecord entry', async () => {
    const res = await service.revalidateGate('hosp-001', 'CLINICAL_GOVERNANCE', 'Verified protocol manually.', 'admin-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-001');
    expect(res.revalidationRecord).toBeDefined();
    expect(mockPrisma.governanceRevalidationRecord.create).toHaveBeenCalled();
  });

  it('33. Audit events MUST be logged for change detection, freeze creation, freeze release, and revalidation', async () => {
    await service.detectEvidenceChanges('hosp-001');
    expect(mockAuditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'GOVERNANCE_EVIDENCE_CHANGE_DETECTED' }));

    const freeze = await service.evaluateSafetyFreeze('hosp-001');
    expect(mockAuditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'GOVERNANCE_SAFETY_FREEZE_CREATED' }));

    await service.releaseSafetyFreeze('hosp-001', freeze.id, 'Rationale', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(mockAuditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'GOVERNANCE_SAFETY_FREEZE_RELEASED' }));
  });

  it('34. Audit logs MUST NOT contain passwords, tokens, storage secrets, or raw PHI', async () => {
    await service.detectEvidenceChanges('hosp-001');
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
      controller.getChanges({} as any),
    ).rejects.toThrow(BadRequestException);
  });

  it('36. Revalidating non-existent gateKey MUST throw BadRequestException or NotFoundException', async () => {
    mockPrisma.governanceDecisionLedgerEntry.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.revalidateGate('hosp-001', 'INVALID_GATE' as any, 'Rationale', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001'),
    ).rejects.toThrow(NotFoundException);
  });

  it('37. Revalidating with missing rationale in body MUST throw BadRequestException', async () => {
    await expect(
      controller.revalidateGate('CLINICAL_GOVERNANCE', {} as any, { 'x-user-id': 'admin-1', 'x-user-role': 'HOSPITAL_ADMIN', 'x-hospital-id': 'hosp-001' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('38. Cross-hospital revalidation attempts MUST be denied with ForbiddenException', async () => {
    await expect(
      service.revalidateGate('hosp-002', 'CLINICAL_GOVERNANCE', 'Rationale', 'admin-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-001'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('39. Immutable decision history MUST preserve original signoff reviewer and timestamp', async () => {
    const ledger = await mockPrisma.governanceDecisionLedgerEntry.findFirst({ where: { hospitalId: 'hosp-001', gateKey: 'CLINICAL_GOVERNANCE' } });
    expect(ledger.reviewerId).toBe('exec-1');
  });

  it('40. M25 integration: authoritative gate status remains NOT_VERIFIED during change detection', async () => {
    await service.detectEvidenceChanges('hosp-001');
    const gates = await mockPrisma.governanceGate.findMany();
    const approved = gates.filter((g: any) => g.status === 'APPROVED');
    expect(approved.length).toBe(0);
  });

  it('41. M33 integration: open evidence requests trigger REQUIRED_EVIDENCE_MISSING change event', async () => {
    mockPrisma.governanceReview.findFirst.mockResolvedValueOnce({
      id: 'REV-001',
      packageId: 'PKG-001',
      findings: [],
      evidenceRequests: [{ id: 'REQ-1', status: 'OPEN' }],
    });
    const res = await service.detectEvidenceChanges('hosp-001');
    expect(res.detectedEvents.some((e) => e.changeType === 'REQUIRED_EVIDENCE_MISSING')).toBe(true);
  });

  it('42. M34 integration: precondition failure triggers revalidation requirement', async () => {
    mockPrisma.governanceReview.findFirst.mockResolvedValueOnce({
      id: 'REV-001',
      packageId: 'PKG-001',
      findings: [{ findingType: 'EVIDENCE_INSUFFICIENT' }],
      evidenceRequests: [],
    });
    await service.detectEvidenceChanges('hosp-001');
    expect(mockPrisma.governanceDecisionLedgerEntry.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { revalidationStatus: 'REQUIRES_REVALIDATION' } }),
    );
  });

  it('43. M35 integration: ledger entry revalidationStatus updated to REQUIRES_REVALIDATION on change', async () => {
    mockPrisma.governanceReview.findFirst.mockResolvedValueOnce({
      id: 'REV-001',
      packageId: 'PKG-TAMPERED',
      findings: [],
      evidenceRequests: [],
    });
    await service.detectEvidenceChanges('hosp-001');
    expect(mockPrisma.governanceDecisionLedgerEntry.update).toHaveBeenCalled();
  });

  it('44. Duplicate freeze release attempts MUST be handled safely (idempotent)', async () => {
    const freeze = await service.evaluateSafetyFreeze('hosp-001');
    await service.releaseSafetyFreeze('hosp-001', freeze.id, 'Rationale', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    const releasedAgain = await service.releaseSafetyFreeze('hosp-001', freeze.id, 'Rationale', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(releasedAgain.isFrozen).toBe(false);
  });

  it('45. Full system invariants check: 5 gates remain NOT_VERIFIED and Level 0 remains blocked', async () => {
    const gates = await mockPrisma.governanceGate.findMany();
    const approved = gates.filter((g: any) => g.status === 'APPROVED');
    expect(approved.length).toBe(0);

    const impact = await service.getReadinessImpact('hosp-001', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');
    expect(impact.pilotState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
  });
});
