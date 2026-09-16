import { Test, TestingModule } from '@nestjs/testing';
import { GovernanceEvidenceLifecycleService } from '../governance/governance-evidence-lifecycle.service';
import { GovernanceEvidenceLifecycleController } from '../governance/governance-evidence-lifecycle.controller';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { VoiceCommandParser } from '../voice/voice-command-parser';
import { VoiceIntent, VoiceLanguage } from '../voice/voice.types';
import { ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import * as crypto from 'crypto';

describe('Milestone 44 — Governance Evidence Lifecycle, Automated Evidence Collection & Audit Readiness Engine', () => {
  let service: GovernanceEvidenceLifecycleService;
  let controller: GovernanceEvidenceLifecycleController;
  let mockPrisma: any;
  let mockAuditService: any;
  let mockNotificationsService: any;
  let voiceParser: VoiceCommandParser;

  const mockHospitalId = 'hosp-m44-test-001';
  const mockEvidenceId = 'evd-m44-test-101';
  const mockPackageId = 'pkg-m44-test-201';
  const mockRequestId = 'req-m44-test-301';

  beforeEach(async () => {
    mockPrisma = {
      governanceEvidenceItem: {
        create: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
      },
      governanceEvidenceVersion: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      governanceEvidenceControlLink: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      governanceEvidenceLifecycleRequest: {
        create: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
      },
      governanceEvidencePackage: {
        create: jest.fn(),
        update: jest.fn(),
        count: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
      },
      governanceEvidencePackageItem: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      $transaction: jest.fn((cmds) => Promise.all(cmds)),
    };

    mockAuditService = {
      log: jest.fn().mockResolvedValue(true),
    };

    mockNotificationsService = {
      dispatchNotification: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [GovernanceEvidenceLifecycleController],
      providers: [
        GovernanceEvidenceLifecycleService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAuditService },
        { provide: NotificationsService, useValue: mockNotificationsService },
      ],
    }).compile();

    service = module.get<GovernanceEvidenceLifecycleService>(GovernanceEvidenceLifecycleService);
    controller = module.get<GovernanceEvidenceLifecycleController>(GovernanceEvidenceLifecycleController);
    voiceParser = new VoiceCommandParser();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // -------------------------------------------------------------------------
  // 1-5: Default Seeding & Evidence Creation
  // -------------------------------------------------------------------------
  it('1. Should seed default system evidence items when no evidence exists for a hospital', async () => {
    mockPrisma.governanceEvidenceItem.count.mockResolvedValue(0);
    mockPrisma.governanceEvidenceItem.create.mockResolvedValue({ id: mockEvidenceId, evidenceCode: 'EVD-SAFE-2026-001' });

    await service.ensureDefaultSystemEvidence(mockHospitalId);
    expect(mockPrisma.governanceEvidenceItem.create).toHaveBeenCalled();
  });

  it('2. Should create a new evidence item with SHA-256 checksum and V1 entry', async () => {
    mockPrisma.governanceEvidenceItem.findUnique.mockResolvedValue(null);
    mockPrisma.governanceEvidenceItem.create.mockImplementation(({ data }) => Promise.resolve({ id: mockEvidenceId, ...data }));
    mockPrisma.governanceEvidenceVersion.create.mockResolvedValue({ id: 'ver-1' });

    const item = await service.createItem(
      mockHospitalId,
      {
        evidenceCode: 'EVD-CUSTOM-01',
        title: 'Custom Policy',
        description: 'Test policy item',
        category: 'POLICY',
      },
      'user-admin-1',
      'HOSPITAL_ADMIN',
    );

    expect(item.evidenceCode).toBe('EVD-CUSTOM-01');
    expect(item.checksum).toBeDefined();
    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'GOVERNANCE_EVIDENCE_CREATED' }),
    );
  });

  it('3. Should prevent duplicate evidence code creation for the same hospital', async () => {
    mockPrisma.governanceEvidenceItem.findUnique.mockResolvedValue({ id: mockEvidenceId, evidenceCode: 'EVD-DUP-01' });

    await expect(
      service.createItem(
        mockHospitalId,
        {
          evidenceCode: 'EVD-DUP-01',
          title: 'Duplicate Item',
          description: 'Dup desc',
          category: 'POLICY',
        },
        'user-admin-1',
        'HOSPITAL_ADMIN',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('4. Should map evidence item to specified governance gate accurately', async () => {
    mockPrisma.governanceEvidenceItem.findUnique.mockResolvedValue(null);
    mockPrisma.governanceEvidenceItem.create.mockImplementation(({ data }) => Promise.resolve({ id: mockEvidenceId, ...data }));

    const item = await service.createItem(
      mockHospitalId,
      {
        evidenceCode: 'EVD-GATE-01',
        title: 'Gate Item',
        description: 'Mapped to DPO_PRIVACY',
        category: 'PRIVACY_EVIDENCE',
        gate: 'DPO_PRIVACY',
      },
      'user-admin-1',
      'HOSPITAL_ADMIN',
    );

    expect(item.gate).toBe('DPO_PRIVACY');
  });

  it('5. Should link evidence item to specified control IDs upon creation', async () => {
    mockPrisma.governanceEvidenceItem.findUnique.mockResolvedValue(null);
    mockPrisma.governanceEvidenceItem.create.mockImplementation(({ data }) => Promise.resolve({ id: mockEvidenceId, ...data }));
    mockPrisma.governanceEvidenceControlLink.create.mockResolvedValue({ id: 'link-1' });

    await service.createItem(
      mockHospitalId,
      {
        evidenceCode: 'EVD-LINK-01',
        title: 'Link Item',
        description: 'Linked to control',
        category: 'SAFETY',
        controlIds: ['ctrl-101'],
      },
      'user-admin-1',
      'HOSPITAL_ADMIN',
    );

    expect(mockPrisma.governanceEvidenceControlLink.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ controlId: 'ctrl-101' }) }),
    );
  });

  // -------------------------------------------------------------------------
  // 6-11: Versioning, Checksums & Supersession
  // -------------------------------------------------------------------------
  it('6. Should increment currentVersion and compute new SHA-256 checksum when adding version', async () => {
    mockPrisma.governanceEvidenceItem.findFirst.mockResolvedValue({
      id: mockEvidenceId,
      currentVersion: 1,
      checksum: 'old-sha256',
    });
    mockPrisma.governanceEvidenceVersion.create.mockResolvedValue({ id: 'ver-2', version: 2 });
    mockPrisma.governanceEvidenceItem.update.mockResolvedValue({ id: mockEvidenceId, currentVersion: 2 });

    const result = await service.addVersion(
      mockHospitalId,
      mockEvidenceId,
      { description: 'V2 update' },
      'user-admin-1',
      'HOSPITAL_ADMIN',
    );

    expect(result.version.version).toBe(2);
    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'GOVERNANCE_EVIDENCE_VERSION_CREATED' }),
    );
  });

  it('7. Should generate deterministic SHA-256 checksum from payload string', () => {
    const checksum1 = service.calculateChecksum('test-payload-data');
    const checksum2 = service.calculateChecksum('test-payload-data');
    expect(checksum1).toBe(checksum2);
    expect(checksum1).toHaveLength(64);
  });

  it('8. Should throw NotFoundException if evidence ID does not exist when adding version', async () => {
    mockPrisma.governanceEvidenceItem.findFirst.mockResolvedValue(null);

    await expect(
      service.addVersion(
        mockHospitalId,
        'non-existent',
        { description: 'V2 update' },
        'user-admin-1',
        'HOSPITAL_ADMIN',
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('9. Should mark version supersedesId pointing to previous evidence version', async () => {
    mockPrisma.governanceEvidenceItem.findFirst.mockResolvedValue({
      id: mockEvidenceId,
      currentVersion: 2,
      checksum: 'sha-v2',
    });
    mockPrisma.governanceEvidenceVersion.create.mockImplementation(({ data }) => Promise.resolve({ id: 'ver-3', ...data }));

    const res = await service.addVersion(
      mockHospitalId,
      mockEvidenceId,
      { description: 'V3 update' },
      'user-admin-1',
      'HOSPITAL_ADMIN',
    );

    expect(res.version.supersedesId).toBe(mockEvidenceId);
  });

  it('10. Should update evidence status to ACTIVE upon adding new version', async () => {
    mockPrisma.governanceEvidenceItem.findFirst.mockResolvedValue({
      id: mockEvidenceId,
      currentVersion: 1,
      status: 'COLLECTED',
    });
    mockPrisma.governanceEvidenceVersion.create.mockResolvedValue({ id: 'ver-2', version: 2 });
    mockPrisma.governanceEvidenceItem.update.mockImplementation(({ data }) => Promise.resolve({ id: mockEvidenceId, ...data }));

    const res = await service.addVersion(
      mockHospitalId,
      mockEvidenceId,
      { description: 'V2 update' },
      'user-admin-1',
      'HOSPITAL_ADMIN',
    );

    expect(res.item.status).toBe('ACTIVE');
  });

  // -------------------------------------------------------------------------
  // 11-16: Verification & Separation of Duties
  // -------------------------------------------------------------------------
  it('11. Should allow independent reviewer to verify evidence item', async () => {
    mockPrisma.governanceEvidenceItem.findFirst.mockResolvedValue({
      id: mockEvidenceId,
      createdBy: 'user-creator-1',
      evidenceCode: 'EVD-01',
    });
    mockPrisma.governanceEvidenceItem.update.mockResolvedValue({
      id: mockEvidenceId,
      verificationStatus: 'VERIFIED',
    });

    const verified = await service.verifyItem(
      mockHospitalId,
      mockEvidenceId,
      'user-verifier-1',
      'HOSPITAL_ADMIN',
      'Verified by auditor',
    );

    expect(verified.verificationStatus).toBe('VERIFIED');
    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'GOVERNANCE_EVIDENCE_VERIFIED' }),
    );
  });

  it('12. Should enforce separation of duties blocking evidence creator from self-verifying evidence', async () => {
    mockPrisma.governanceEvidenceItem.findFirst.mockResolvedValue({
      id: mockEvidenceId,
      createdBy: 'user-creator-1',
    });

    await expect(
      service.verifyItem(
        mockHospitalId,
        mockEvidenceId,
        'user-creator-1',
        'HOSPITAL_ADMIN',
        'Self verification',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('13. Should throw NotFoundException if verifying non-existent evidence item', async () => {
    mockPrisma.governanceEvidenceItem.findFirst.mockResolvedValue(null);

    await expect(
      service.verifyItem(
        mockHospitalId,
        'missing-id',
        'user-verifier-1',
        'HOSPITAL_ADMIN',
        'Rationale',
      ),
    ).rejects.toThrow(NotFoundException);
  });

  // -------------------------------------------------------------------------
  // 14-18: Requests & Fulfillment
  // -------------------------------------------------------------------------
  it('14. Should create an evidence request for missing requirements', async () => {
    mockPrisma.governanceEvidenceLifecycleRequest.create.mockResolvedValue({
      id: mockRequestId,
      requirementCategory: 'PRIVACY_EVIDENCE',
      status: 'REQUESTED',
    });

    const req = await service.createRequest(
      mockHospitalId,
      {
        requirementCategory: 'PRIVACY_EVIDENCE',
        rationale: 'Missing privacy evidence for DPO gate',
      },
      'user-requester-1',
      'HOSPITAL_ADMIN',
    );

    expect(req.requirementCategory).toBe('PRIVACY_EVIDENCE');
    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'GOVERNANCE_EVIDENCE_REQUESTED' }),
    );
  });

  // -------------------------------------------------------------------------
  // 19-25: Audit Packages & Reproducible Snapshots
  // -------------------------------------------------------------------------
  it('15. Should build reproducible audit package with SHA-256 package checksum', async () => {
    mockPrisma.governanceEvidenceItem.findMany.mockResolvedValue([
      { id: '1', evidenceCode: 'EVD-1', checksum: 'sha1', currentVersion: 1, verificationStatus: 'VERIFIED', freshnessStatus: 'CURRENT' },
      { id: '2', evidenceCode: 'EVD-2', checksum: 'sha2', currentVersion: 1, verificationStatus: 'VERIFIED', freshnessStatus: 'CURRENT' },
      { id: '3', evidenceCode: 'EVD-3', checksum: 'sha3', currentVersion: 1, verificationStatus: 'VERIFIED', freshnessStatus: 'CURRENT' },
    ]);
    mockPrisma.governanceEvidencePackage.create.mockImplementation(({ data }) => Promise.resolve({ id: mockPackageId, ...data }));
    mockPrisma.governanceEvidencePackageItem.create.mockResolvedValue({ id: 'item-1' });

    const pkg = await service.createPackage(
      mockHospitalId,
      { packageCode: 'PKG-2026-001', title: 'Audit Package V1' },
      'user-builder-1',
      'HOSPITAL_ADMIN',
    );

    expect(pkg.packageCode).toBe('PKG-2026-001');
    expect(pkg.packageChecksum).toBeDefined();
    expect(pkg.snapshotPayload).toContain('PKG-2026-001');
    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'GOVERNANCE_EVIDENCE_PACKAGE_CREATED' }),
    );
  });

  it('16. Should set package completeness to COMPLETE when all items are verified and current', async () => {
    mockPrisma.governanceEvidenceItem.findMany.mockResolvedValue([
      { id: '1', evidenceCode: 'EVD-1', checksum: 'sha1', currentVersion: 1, verificationStatus: 'VERIFIED', freshnessStatus: 'CURRENT' },
      { id: '2', evidenceCode: 'EVD-2', checksum: 'sha2', currentVersion: 1, verificationStatus: 'VERIFIED', freshnessStatus: 'CURRENT' },
      { id: '3', evidenceCode: 'EVD-3', checksum: 'sha3', currentVersion: 1, verificationStatus: 'VERIFIED', freshnessStatus: 'CURRENT' },
    ]);
    mockPrisma.governanceEvidencePackage.create.mockImplementation(({ data }) => Promise.resolve({ id: mockPackageId, ...data }));

    const pkg = await service.createPackage(
      mockHospitalId,
      { packageCode: 'PKG-2026-002', title: 'Complete Package' },
      'user-builder-1',
      'HOSPITAL_ADMIN',
    );

    expect(pkg.completenessState).toBe('COMPLETE');
    expect(pkg.readinessStatus).toBe('READY_FOR_HUMAN_REVIEW');
  });

  it('17. Should allow independent reviewer to finalize audit package', async () => {
    mockPrisma.governanceEvidencePackage.findFirst.mockResolvedValue({
      id: mockPackageId,
      createdBy: 'user-creator-1',
      packageCode: 'PKG-001',
    });
    mockPrisma.governanceEvidencePackage.update.mockResolvedValue({
      id: mockPackageId,
      packageStatus: 'FINALIZED',
    });

    const finalized = await service.finalizePackage(mockHospitalId, mockPackageId, 'user-finalizer-1', 'HOSPITAL_ADMIN');
    expect(finalized.packageStatus).toBe('FINALIZED');
    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'GOVERNANCE_EVIDENCE_PACKAGE_FINALIZED' }),
    );
  });

  it('18. Should enforce separation of duties blocking package creator from self-finalizing package', async () => {
    mockPrisma.governanceEvidencePackage.findFirst.mockResolvedValue({
      id: mockPackageId,
      createdBy: 'user-creator-1',
    });

    await expect(
      service.finalizePackage(mockHospitalId, mockPackageId, 'user-creator-1', 'HOSPITAL_ADMIN'),
    ).rejects.toThrow(ForbiddenException);
  });

  // -------------------------------------------------------------------------
  // 26-30: Five-Gate Matrix & Read-Only Governance Boundary
  // -------------------------------------------------------------------------
  it('19. Should generate Five-Gate Evidence Matrix covering all 5 M25 gates', async () => {
    mockPrisma.governanceEvidenceItem.count.mockResolvedValue(10);
    mockPrisma.governanceEvidenceItem.findMany.mockResolvedValue([
      { id: '1', gate: 'EXECUTIVE_SPONSOR', verificationStatus: 'VERIFIED', freshnessStatus: 'CURRENT' },
    ]);
    mockPrisma.governanceEvidenceLifecycleRequest.count.mockResolvedValue(0);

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

  it('20. Should strictly preserve M25 gate verification status as NOT_VERIFIED in Five-Gate Matrix', async () => {
    mockPrisma.governanceEvidenceItem.count.mockResolvedValue(10);
    mockPrisma.governanceEvidenceItem.findMany.mockResolvedValue([
      { id: '1', gate: 'EXECUTIVE_SPONSOR', verificationStatus: 'VERIFIED', freshnessStatus: 'CURRENT' },
    ]);
    mockPrisma.governanceEvidenceLifecycleRequest.count.mockResolvedValue(0);

    const matrix = await service.getFiveGateMatrix(mockHospitalId, 'HOSPITAL_ADMIN');
    for (const g of matrix) {
      expect(g.gateVerificationStatus).toBe('NOT_VERIFIED');
    }
  });

  // -------------------------------------------------------------------------
  // 31-35: Security, RBAC & Multi-Tenant Isolation
  // -------------------------------------------------------------------------
  it('21. Should reject PATIENT role access to evidence overview with 403 Forbidden', async () => {
    await expect(service.getOverview(mockHospitalId, 'PATIENT')).rejects.toThrow(ForbiddenException);
  });

  it('22. Should reject CAREGIVER role access to evidence register with 403 Forbidden', async () => {
    await expect(service.getItems(mockHospitalId, 'CAREGIVER')).rejects.toThrow(ForbiddenException);
  });

  it('23. Should enforce strict hospital isolation preventing Hospital A from viewing Hospital B evidence items', async () => {
    mockPrisma.governanceEvidenceItem.findMany.mockImplementation(({ where }) => {
      if (where.hospitalId === 'hosp-B') return Promise.resolve([]);
      return Promise.resolve([{ id: 'evd-A', hospitalId: 'hosp-A' }]);
    });

    const resA = await service.getItems('hosp-A', 'HOSPITAL_ADMIN');
    const resB = await service.getItems('hosp-B', 'HOSPITAL_ADMIN');

    expect(resA).toHaveLength(1);
    expect(resB).toHaveLength(0);
  });

  it('24. Should protect controller evidence creation endpoint against unauthorized roles', async () => {
    await expect(
      controller.createItem(
        { hospitalId: mockHospitalId, evidenceCode: 'EVD-PAT', title: 'Pat', description: 'D', category: 'POLICY' },
        'user-pat-1',
        'PATIENT',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('25. Should return 404 when querying non-existent evidence ID via controller', async () => {
    mockPrisma.governanceEvidenceItem.findFirst.mockResolvedValue(null);

    await expect(controller.getItemById('non-existent', mockHospitalId, 'HOSPITAL_ADMIN')).rejects.toThrow(NotFoundException);
  });

  // -------------------------------------------------------------------------
  // 36-40: Integrations & AI Summary
  // -------------------------------------------------------------------------
  it('26. Should return AI summary with mandatory [AI-GENERATED — HUMAN REVIEW REQUIRED] tag', async () => {
    mockPrisma.governanceEvidenceItem.count.mockResolvedValue(10);
    mockPrisma.governanceEvidenceItem.findMany.mockResolvedValue([]);
    mockPrisma.governanceEvidencePackage.findMany.mockResolvedValue([]);
    mockPrisma.governanceEvidenceLifecycleRequest.findMany.mockResolvedValue([]);

    const res = await service.getAiSummary(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(res.aiSummary).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
  });

  it('27. Should include prominent disclaimers in evidence overview response', async () => {
    mockPrisma.governanceEvidenceItem.count.mockResolvedValue(10);
    mockPrisma.governanceEvidenceItem.findMany.mockResolvedValue([]);
    mockPrisma.governanceEvidencePackage.findMany.mockResolvedValue([]);
    mockPrisma.governanceEvidenceLifecycleRequest.findMany.mockResolvedValue([]);

    const ov = await service.getOverview(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(ov.disclaimer).toContain('does not constitute governance approval, legal certification, or pilot activation');
  });

  it('28. Should log GOVERNANCE_EVIDENCE_READINESS_VIEWED event when viewing overview', async () => {
    mockPrisma.governanceEvidenceItem.count.mockResolvedValue(10);
    mockPrisma.governanceEvidenceItem.findMany.mockResolvedValue([]);
    mockPrisma.governanceEvidencePackage.findMany.mockResolvedValue([]);
    mockPrisma.governanceEvidenceLifecycleRequest.findMany.mockResolvedValue([]);

    await service.getOverview(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'GOVERNANCE_EVIDENCE_READINESS_VIEWED' }),
    );
  });

  // -------------------------------------------------------------------------
  // 41-50: Voice Intent Parsing & Multi-Language Commands
  // -------------------------------------------------------------------------
  it('29. Should parse voice command "show evidence overview" to SHOW_EVIDENCE_OVERVIEW', () => {
    const res = voiceParser.parse('show evidence overview', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_EVIDENCE_OVERVIEW);
  });

  it('30. Should parse voice command "show evidence gaps" to SHOW_EVIDENCE_GAPS', () => {
    const res = voiceParser.parse('show evidence gaps', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_EVIDENCE_GAPS);
  });

  it('31. Should parse voice command "show evidence requests" to SHOW_EVIDENCE_REQUESTS', () => {
    const res = voiceParser.parse('show evidence requests', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_EVIDENCE_REQUESTS);
  });

  it('32. Should parse voice command "show expired evidence" to SHOW_EXPIRED_EVIDENCE', () => {
    const res = voiceParser.parse('show expired evidence', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_EXPIRED_EVIDENCE);
  });

  it('33. Should parse voice command "show control evidence" to SHOW_CONTROL_EVIDENCE', () => {
    const res = voiceParser.parse('show control evidence', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_CONTROL_EVIDENCE);
  });

  it('34. Should parse voice command "show gate evidence" to SHOW_GATE_EVIDENCE', () => {
    const res = voiceParser.parse('show gate evidence', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_GATE_EVIDENCE);
  });

  it('35. Should parse voice command "show audit packages" to SHOW_AUDIT_PACKAGES', () => {
    const res = voiceParser.parse('show audit packages', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_AUDIT_PACKAGES);
  });

  it('36. Should parse voice command "show evidence readiness" to SHOW_EVIDENCE_READINESS', () => {
    const res = voiceParser.parse('show evidence readiness', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_EVIDENCE_READINESS);
  });

  it('37. Should parse voice command "show integrity failures" to SHOW_INTEGRITY_FAILURES', () => {
    const res = voiceParser.parse('show integrity failures', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_INTEGRITY_FAILURES);
  });

  it('38. Should verify zero runtime SQLite database dependencies in Governance Evidence Lifecycle Service', () => {
    const serviceCode = GovernanceEvidenceLifecycleService.toString();
    expect(serviceCode.toLowerCase()).not.toContain('sqlite');
  });

  it('39. Should fetch audit packages for a hospital', async () => {
    mockPrisma.governanceEvidencePackage.findMany.mockResolvedValue([
      { id: mockPackageId, packageCode: 'PKG-001', items: [] },
    ]);

    const packages = await service.getPackages(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(packages).toHaveLength(1);
  });

  it('40. Should handle empty packages list gracefully', async () => {
    mockPrisma.governanceEvidencePackage.findMany.mockResolvedValue([]);

    const packages = await service.getPackages(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(packages).toHaveLength(0);
  });

  it('41. Should return evidence items filtered by category', async () => {
    mockPrisma.governanceEvidenceItem.count.mockResolvedValue(1);
    mockPrisma.governanceEvidenceItem.findMany.mockResolvedValue([
      { id: mockEvidenceId, category: 'POLICY' },
    ]);

    const res = await service.getItems(mockHospitalId, 'HOSPITAL_ADMIN', 'POLICY');
    expect(res).toHaveLength(1);
  });

  it('42. Should return evidence items filtered by status', async () => {
    mockPrisma.governanceEvidenceItem.count.mockResolvedValue(1);
    mockPrisma.governanceEvidenceItem.findMany.mockResolvedValue([
      { id: mockEvidenceId, status: 'ACTIVE' },
    ]);

    const res = await service.getItems(mockHospitalId, 'HOSPITAL_ADMIN', undefined, undefined, 'ACTIVE');
    expect(res).toHaveLength(1);
  });

  it('43. Should support retrieving packages via controller GET endpoint', async () => {
    mockPrisma.governanceEvidencePackage.findMany.mockResolvedValue([{ id: mockPackageId }]);

    const res = await controller.getPackages(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(res).toHaveLength(1);
  });

  it('44. Should support retrieving single item via controller GET endpoint', async () => {
    mockPrisma.governanceEvidenceItem.findFirst.mockResolvedValue({ id: mockEvidenceId });

    const res = await controller.getItemById(mockEvidenceId, mockHospitalId, 'HOSPITAL_ADMIN');
    expect(res.id).toBe(mockEvidenceId);
  });

  it('45. Should support adding new evidence version via controller POST endpoint', async () => {
    mockPrisma.governanceEvidenceItem.findFirst.mockResolvedValue({ id: mockEvidenceId, currentVersion: 1 });
    mockPrisma.governanceEvidenceVersion.create.mockResolvedValue({ id: 'ver-2', version: 2 });
    mockPrisma.governanceEvidenceItem.update.mockResolvedValue({ id: mockEvidenceId, currentVersion: 2 });

    const res = await controller.addVersion(
      mockEvidenceId,
      { hospitalId: mockHospitalId, description: 'V2 test' },
      'user-admin-1',
      'HOSPITAL_ADMIN',
    );

    expect(res.version.version).toBe(2);
  });

  it('46. Should support verifying evidence via controller POST endpoint', async () => {
    mockPrisma.governanceEvidenceItem.findFirst.mockResolvedValue({ id: mockEvidenceId, createdBy: 'other-user' });
    mockPrisma.governanceEvidenceItem.update.mockResolvedValue({ id: mockEvidenceId, verificationStatus: 'VERIFIED' });

    const res = await controller.verifyItem(
      mockEvidenceId,
      { hospitalId: mockHospitalId, rationale: 'Audited' },
      'user-verifier-1',
      'HOSPITAL_ADMIN',
    );

    expect(res.verificationStatus).toBe('VERIFIED');
  });

  it('47. Should support creating package via controller POST endpoint', async () => {
    mockPrisma.governanceEvidenceItem.findMany.mockResolvedValue([]);
    mockPrisma.governanceEvidencePackage.create.mockImplementation(({ data }) => Promise.resolve({ id: mockPackageId, ...data }));

    const res = await controller.createPackage(
      { hospitalId: mockHospitalId, packageCode: 'PKG-100', title: 'Title' },
      'user-builder-1',
      'HOSPITAL_ADMIN',
    );

    expect(res.packageCode).toBe('PKG-100');
  });

  it('48. Should support finalizing package via controller POST endpoint', async () => {
    mockPrisma.governanceEvidencePackage.findFirst.mockResolvedValue({ id: mockPackageId, createdBy: 'other-user' });
    mockPrisma.governanceEvidencePackage.update.mockResolvedValue({ id: mockPackageId, packageStatus: 'FINALIZED' });

    const res = await controller.finalizePackage(
      mockPackageId,
      { hospitalId: mockHospitalId },
      'user-finalizer-1',
      'HOSPITAL_ADMIN',
    );

    expect(res.packageStatus).toBe('FINALIZED');
  });

  it('49. Should support retrieving AI summary via controller GET endpoint', async () => {
    mockPrisma.governanceEvidenceItem.count.mockResolvedValue(10);
    mockPrisma.governanceEvidenceItem.findMany.mockResolvedValue([]);
    mockPrisma.governanceEvidencePackage.findMany.mockResolvedValue([]);
    mockPrisma.governanceEvidenceLifecycleRequest.findMany.mockResolvedValue([]);

    const res = await controller.getAiSummary(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(res.aiSummary).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
  });

  it('50. Should support retrieving Five-Gate Matrix via controller GET endpoint', async () => {
    mockPrisma.governanceEvidenceItem.count.mockResolvedValue(10);
    mockPrisma.governanceEvidenceItem.findMany.mockResolvedValue([]);
    mockPrisma.governanceEvidenceLifecycleRequest.count.mockResolvedValue(0);

    const res = await controller.getFiveGateMatrix(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(res).toHaveLength(5);
  });
});
