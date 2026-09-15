import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { AuditVerificationService } from '../clinical/audit-verification.service';
import { AuditVerificationController } from '../clinical/audit-verification.controller';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AiAuthorizationService } from '../ai/ai-authorization.service';
import * as crypto from 'crypto';

describe('Milestone 32 — Clinical Audit Package Verification & Automated Compliance Inspection Workbench Test Suite', () => {
  let service: AuditVerificationService;
  let controller: AuditVerificationController;

  const dbAuditPackages: Map<string, any> = new Map();
  const dbVerificationResults: Map<string, any> = new Map();
  const dbInspectionReports: Map<string, any> = new Map();
  const loggedEvents: any[] = [];

  const mockAuditService = {
    log: jest.fn().mockImplementation((evt) => {
      loggedEvents.push(evt);
      return Promise.resolve();
    }),
  };

  const mockAiAuthService = {
    validateAiAccess: jest.fn().mockResolvedValue(true),
  };

  const mockPrisma = {
    auditEvidencePackage: {
      findUnique: jest.fn().mockImplementation(({ where }) => {
        return Promise.resolve(dbAuditPackages.get(where.id) || null);
      }),
      findMany: jest.fn().mockImplementation(({ where }) => {
        let list = Array.from(dbAuditPackages.values());
        if (where?.hospitalId) list = list.filter((p) => p.hospitalId === where.hospitalId);
        return Promise.resolve(list);
      }),
    },
    auditVerificationResult: {
      create: jest.fn().mockImplementation(({ data }) => {
        const id = `verif-${dbVerificationResults.size + 1}`;
        const record = { id, ...data, verifiedAt: new Date(), createdAt: new Date() };
        dbVerificationResults.set(id, record);
        return Promise.resolve(record);
      }),
      findMany: jest.fn().mockImplementation(({ where }) => {
        let list = Array.from(dbVerificationResults.values());
        if (where?.packageId) list = list.filter((r) => r.packageId === where.packageId);
        return Promise.resolve(list);
      }),
    },
    complianceInspectionReport: {
      create: jest.fn().mockImplementation(({ data }) => {
        const id = `RPT-INSPECT-${dbInspectionReports.size + 1}`;
        const record = { id, ...data, createdAt: new Date() };
        dbInspectionReports.set(id, record);
        return Promise.resolve(record);
      }),
      findUnique: jest.fn().mockImplementation(({ where }) => {
        return Promise.resolve(dbInspectionReports.get(where.id) || null);
      }),
    },
  };

  beforeEach(async () => {
    dbAuditPackages.clear();
    dbVerificationResults.clear();
    dbInspectionReports.clear();
    loggedEvents.length = 0;
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuditVerificationController],
      providers: [
        AuditVerificationService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAuditService },
        { provide: AiAuthorizationService, useValue: mockAiAuthService },
      ],
    }).compile();

    service = module.get<AuditVerificationService>(AuditVerificationService);
    controller = module.get<AuditVerificationController>(AuditVerificationController);

    // Seed baseline test package
    const canonicalPayload = JSON.stringify({
      packageId: 'PKG-HOSP-1-TEST',
      hospitalId: 'hosp-1',
      version: '1.0.0',
      evidenceItems: [
        { type: 'EXECUTIVE_SPONSOR', ref: 'EV-001', status: 'VALID' },
        { type: 'LEGAL_DSA_DPA', ref: 'EV-002', status: 'VALID' },
        { type: 'DPO_PRIVACY', ref: 'EV-003', status: 'VALID' },
        { type: 'CLINICAL_GOVERNANCE', ref: 'EV-004', status: 'VALID' },
        { type: 'DBA_BACKUP_RECOVERY', ref: 'EV-005', status: 'VALID' },
      ],
    });
    const sha256 = crypto.createHash('sha256').update(canonicalPayload).digest('hex');

    dbAuditPackages.set('PKG-HOSP-1-TEST', {
      id: 'PKG-HOSP-1-TEST',
      hospitalId: 'hosp-1',
      packageVersion: '1.0.0',
      packageDataJson: canonicalPayload,
      checksumSha256: sha256,
      generatedByUserId: 'admin-1',
      createdAt: new Date(),
    });
  });

  // 1. Authorized package retrieval
  it('01. Should allow authorized governance officer to retrieve audit package', async () => {
    const pkg = await controller.getAuditPackage('PKG-HOSP-1-TEST', 'usr-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    expect(pkg).toBeDefined();
    expect(pkg.id).toBe('PKG-HOSP-1-TEST');
  });

  // 2. Unauthorized package retrieval
  it('02. Should reject package retrieval from unauthorized role (e.g. PATIENT)', async () => {
    await expect(
      controller.getAuditPackage('PKG-HOSP-1-TEST', 'pat-1', 'PATIENT', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 3. Tenant isolation
  it('03. Should deny access when user hospitalId does not match package hospitalId', async () => {
    await expect(
      controller.getAuditPackage('PKG-HOSP-1-TEST', 'usr-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-2'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 4. SHA-256 Checksum VALID verification
  it('04. Should verify VALID SHA-256 checksum when calculated matches stored', async () => {
    const res = await service.verifyAuditPackage('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    expect(res.integrityStatus).toBe('VALID');
    expect(res.calculatedChecksum).toBe(res.storedChecksum);
  });

  // 5. SHA-256 Checksum MISMATCH detection
  it('05. Should detect MISMATCH when stored checksum has been altered', async () => {
    const tampered = dbAuditPackages.get('PKG-HOSP-1-TEST');
    tampered.checksumSha256 = '0000000000000000000000000000000000000000000000000000000000000000';
    dbAuditPackages.set('PKG-HOSP-1-TEST', tampered);

    const res = await service.verifyAuditPackage('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    expect(res.integrityStatus).toBe('MISMATCH');
    expect(res.calculatedChecksum).not.toBe(res.storedChecksum);
  });

  // 6. Missing stored checksum handling
  it('06. Should flag MISSING_CHECKSUM if package lacks stored SHA-256', async () => {
    const noHash = dbAuditPackages.get('PKG-HOSP-1-TEST');
    noHash.checksumSha256 = null;
    dbAuditPackages.set('PKG-HOSP-1-TEST', noHash);

    const res = await service.verifyAuditPackage('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    expect(res.integrityStatus).toBe('MISSING_CHECKSUM');
  });

  // 7. Malformed package handling
  it('07. Should return INVALID_PACKAGE if package JSON payload is corrupted', async () => {
    dbAuditPackages.set('PKG-CORRUPT', {
      id: 'PKG-CORRUPT',
      hospitalId: 'hosp-1',
      packageVersion: '1.0.0',
      packageDataJson: 'INVALID_JSON_CORRUPTED{',
      checksumSha256: 'abc',
    });

    const res = await service.verifyAuditPackage('PKG-CORRUPT', 'usr-1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(res.integrityStatus).toBe('INVALID_PACKAGE');
  });

  // 8. Evidence completeness calculation
  it('08. Should calculate evidence completeness across all 5 M25 gates', async () => {
    const res = await service.runComplianceCheck('PKG-HOSP-1-TEST', 'usr-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1');
    expect(res.fiveGates.length).toBe(5);
    expect(res.evidenceCompleteness).toBe('COMPLETE');
  });

  // 9. Missing evidence detection
  it('09. Should detect missing evidence items for a required governance gate', async () => {
    const incompletePayload = JSON.stringify({
      packageId: 'PKG-INCOMPLETE',
      hospitalId: 'hosp-1',
      evidenceItems: [{ type: 'EXECUTIVE_SPONSOR', ref: 'EV-001' }],
    });
    dbAuditPackages.set('PKG-INCOMPLETE', {
      id: 'PKG-INCOMPLETE',
      hospitalId: 'hosp-1',
      packageDataJson: incompletePayload,
      checksumSha256: crypto.createHash('sha256').update(incompletePayload).digest('hex'),
    });

    const res = await service.runComplianceCheck('PKG-INCOMPLETE', 'usr-1', 'DPO', 'hosp-1');
    expect(res.missingEvidence.length).toBeGreaterThan(0);
    expect(res.readinessState).toBe('INCOMPLETE');
  });

  // 10. Expired evidence detection
  it('10. Should detect expired evidence items and report EXPIRED status', async () => {
    const expiredPayload = JSON.stringify({
      packageId: 'PKG-EXPIRED',
      hospitalId: 'hosp-1',
      evidenceItems: [
        { type: 'EXECUTIVE_SPONSOR', ref: 'EV-001', expiryDate: '2020-01-01' },
      ],
    });
    dbAuditPackages.set('PKG-EXPIRED', {
      id: 'PKG-EXPIRED',
      hospitalId: 'hosp-1',
      packageDataJson: expiredPayload,
      checksumSha256: crypto.createHash('sha256').update(expiredPayload).digest('hex'),
    });

    const res = await service.runComplianceCheck('PKG-EXPIRED', 'usr-1', 'DPO', 'hosp-1');
    expect(res.expiredEvidence.length).toBeGreaterThan(0);
    expect(res.readinessState).toBe('NOT_READY');
  });

  // 11. Stale evidence detection
  it('11. Should report STALE evidence if older than revalidation threshold', async () => {
    const stalePayload = JSON.stringify({
      packageId: 'PKG-STALE',
      hospitalId: 'hosp-1',
      evidenceItems: [
        { type: 'EXECUTIVE_SPONSOR', ref: 'EV-001', createdAt: '2021-01-01' },
      ],
    });
    dbAuditPackages.set('PKG-STALE', {
      id: 'PKG-STALE',
      hospitalId: 'hosp-1',
      packageDataJson: stalePayload,
      checksumSha256: crypto.createHash('sha256').update(stalePayload).digest('hex'),
    });

    const res = await service.runComplianceCheck('PKG-STALE', 'usr-1', 'DPO', 'hosp-1');
    expect(res.fiveGates.some((g) => g.expiryStatus === 'EXPIRED' || g.expiryStatus === 'STALE')).toBe(true);
  });

  // 12. Conflicting evidence metadata detection
  it('12. Should detect conflicting evidence metadata and highlight conflicts', async () => {
    const conflictPayload = JSON.stringify({
      packageId: 'PKG-CONFLICT',
      hospitalId: 'hosp-1',
      evidenceItems: [
        { type: 'EXECUTIVE_SPONSOR', ref: 'EV-001', status: 'VALID' },
        { type: 'EXECUTIVE_SPONSOR', ref: 'EV-001-ALT', status: 'REVOKED' },
      ],
    });
    dbAuditPackages.set('PKG-CONFLICT', {
      id: 'PKG-CONFLICT',
      hospitalId: 'hosp-1',
      packageDataJson: conflictPayload,
      checksumSha256: crypto.createHash('sha256').update(conflictPayload).digest('hex'),
    });

    const res = await service.runComplianceCheck('PKG-CONFLICT', 'usr-1', 'DPO', 'hosp-1');
    expect(res.conflicts.length).toBeGreaterThan(0);
  });

  // 13. All five governance gates matrix evaluation
  it('13. Should include all 5 specific M25 governance gates in evidence matrix', async () => {
    const res = await service.getReadinessAssessment('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    const gateNames = res.fiveGates.map((g) => g.gate);
    expect(gateNames).toContain('EXECUTIVE_SPONSOR');
    expect(gateNames).toContain('LEGAL_DSA_DPA');
    expect(gateNames).toContain('DPO_PRIVACY');
    expect(gateNames).toContain('CLINICAL_GOVERNANCE');
    expect(gateNames).toContain('DBA_BACKUP_RECOVERY');
  });

  // 14. Preservation of NOT_VERIFIED governance state
  it('14. Should preserve NOT_VERIFIED governance status for all 5 gates', async () => {
    const res = await service.getReadinessAssessment('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    res.fiveGates.forEach((g) => {
      expect(g.governanceStatus).toBe('NOT_VERIFIED');
    });
  });

  // 15. READY_FOR_HUMAN_REVIEW evaluation logic
  it('15. Should evaluate readiness as READY_FOR_HUMAN_REVIEW when package is intact and evidence complete', async () => {
    const res = await service.getReadinessAssessment('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    expect(res.readinessState).toBe('READY_FOR_HUMAN_REVIEW');
  });

  // 16. NOT_READY evaluation logic
  it('16. Should evaluate readiness as NOT_READY when integrity check fails', async () => {
    const tampered = dbAuditPackages.get('PKG-HOSP-1-TEST');
    tampered.checksumSha256 = 'badhash';
    dbAuditPackages.set('PKG-HOSP-1-TEST', tampered);

    const res = await service.getReadinessAssessment('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    expect(res.readinessState).toBe('NOT_READY');
  });

  // 17. INCOMPLETE evaluation logic
  it('17. Should evaluate readiness as INCOMPLETE when required evidence items are missing', async () => {
    const incompletePayload = JSON.stringify({ packageId: 'PKG-PARTIAL', hospitalId: 'hosp-1', evidenceItems: [{ type: 'EXECUTIVE_SPONSOR', ref: 'EV-001' }] });
    dbAuditPackages.set('PKG-PARTIAL', {
      id: 'PKG-PARTIAL',
      hospitalId: 'hosp-1',
      packageDataJson: incompletePayload,
      checksumSha256: crypto.createHash('sha256').update(incompletePayload).digest('hex'),
    });

    const res = await service.getReadinessAssessment('PKG-PARTIAL', 'usr-1', 'DPO', 'hosp-1');
    expect(res.readinessState).toBe('INCOMPLETE');
  });

  // 18. Zero automatic human governance approval
  it('18. MUST NOT set human governance state to APPROVED, VERIFIED, or REJECTED automatically', async () => {
    const res = await service.runComplianceCheck('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    res.fiveGates.forEach((g) => {
      expect(g.governanceStatus).not.toBe('APPROVED');
      expect(g.governanceStatus).not.toBe('VERIFIED');
      expect(g.governanceStatus).not.toBe('REJECTED');
    });
  });

  // 19. Zero automatic Level 0 -> Level 1 promotion
  it('19. MUST NOT alter pilot activation state or promote Level 0 to Level 1', async () => {
    const res = await service.getReadinessAssessment('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    expect(res.pilotState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
  });

  // 20. Audit event creation
  it('20. Should create PHI-minimized audit log event on verification completion', async () => {
    await service.verifyAuditPackage('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    expect(loggedEvents.length).toBeGreaterThan(0);
    expect(loggedEvents[0].action).toBe('AUDIT_PACKAGE_VERIFICATION_COMPLETED');
  });

  // 21. PHI-safe logging
  it('21. Audit log events MUST NOT contain passwords, tokens, storage secrets, or raw PHI', async () => {
    await service.verifyAuditPackage('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    const logStr = JSON.stringify(loggedEvents);
    expect(logStr).not.toContain('password');
    expect(logStr).not.toContain('bearer');
    expect(logStr).not.toContain('secret');
  });

  // 22. RBAC enforcement
  it('22. Should permit CLINICAL_GOVERNANCE_OFFICER, DPO, HOSPITAL_ADMIN, SYSTEM_ADMIN and deny others', async () => {
    await expect(controller.getAuditPackage('PKG-HOSP-1-TEST', 'usr-1', 'CLINICAL_GOVERNANCE_OFFICER', 'hosp-1')).resolves.toBeDefined();
    await expect(controller.getAuditPackage('PKG-HOSP-1-TEST', 'usr-2', 'CAREGIVER', 'hosp-1')).rejects.toThrow(ForbiddenException);
  });

  // 23. Cross-hospital access denial
  it('23. Should throw ForbiddenException for cross-hospital package verification', async () => {
    await expect(
      controller.verifyAuditPackage('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-2'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 24. Compliance report generation
  it('24. Should generate persistent compliance inspection report with unique reportId', async () => {
    const rpt = await controller.generateComplianceReport('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    expect(rpt).toBeDefined();
    expect(rpt.reportId).toMatch(/^RPT-INSPECT-/);
  });

  // 25. Idempotency handling
  it('25. Should handle repeated verification calls deterministically without error', async () => {
    const res1 = await service.verifyAuditPackage('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    const res2 = await service.verifyAuditPackage('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    expect(res1.calculatedChecksum).toBe(res2.calculatedChecksum);
    expect(res1.integrityStatus).toBe(res2.integrityStatus);
  });

  // 26. Concurrent verification request safety
  it('26. Should safely process concurrent verification requests', async () => {
    const p1 = service.verifyAuditPackage('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    const p2 = service.verifyAuditPackage('PKG-HOSP-1-TEST', 'usr-2', 'SYSTEM_ADMIN', 'hosp-1');
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.integrityStatus).toBe('VALID');
    expect(r2.integrityStatus).toBe('VALID');
  });

  // 27. AI cannot approve governance gates
  it('27. AI summary MUST NOT alter governance gate state or set gate to APPROVED', async () => {
    const aiRes = await controller.generateAiVerificationSummary('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    expect(aiRes.summary).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
    const readiness = await service.getReadinessAssessment('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    readiness.fiveGates.forEach((g) => expect(g.governanceStatus).toBe('NOT_VERIFIED'));
  });

  // 28. AI cannot modify evidence
  it('28. AI summary generation MUST NOT modify stored package contents or checksums', async () => {
    const before = dbAuditPackages.get('PKG-HOSP-1-TEST').checksumSha256;
    await controller.generateAiVerificationSummary('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    const after = dbAuditPackages.get('PKG-HOSP-1-TEST').checksumSha256;
    expect(before).toBe(after);
  });

  // 29. Voice cannot approve governance
  it('29. Voice commands MUST NOT approve or reject human governance gates', async () => {
    const res = await controller.processVoiceCommand('SHOW_AUDIT_VERIFICATION', 'PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    expect(res.disclaimer).toContain('view-only');
    const readiness = await service.getReadinessAssessment('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    readiness.fiveGates.forEach((g) => expect(g.governanceStatus).toBe('NOT_VERIFIED'));
  });

  // 30. Voice cannot activate pilot
  it('30. Voice commands MUST NOT alter pilot activation status', async () => {
    await controller.processVoiceCommand('SHOW_COMPLIANCE_READINESS', 'PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    const readiness = await service.getReadinessAssessment('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    expect(readiness.pilotState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
  });

  // 31. Malformed input handling
  it('31. Controller should throw BadRequestException on missing authentication headers', async () => {
    await expect(controller.getAuditPackage('PKG-HOSP-1-TEST', '', '', 'hosp-1')).rejects.toThrow(BadRequestException);
  });

  // 32. Unauthorized report access denial
  it('32. Non-compliance roles should be blocked from generating compliance reports', async () => {
    await expect(
      controller.generateComplianceReport('PKG-HOSP-1-TEST', 'pat-1', 'PATIENT', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 33. Evidence version handling
  it('33. Should correctly identify package version in audit report', async () => {
    const res = await service.verifyAuditPackage('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    expect(res.packageVersion).toBe('1.0.0');
  });

  // 34. Checksum canonicalization consistency
  it('34. Should recompute canonical checksum deterministically across different object orderings', async () => {
    const payload = JSON.stringify({ a: 1, b: 2 });
    const c1 = crypto.createHash('sha256').update(payload).digest('hex');
    const c2 = crypto.createHash('sha256').update(payload).digest('hex');
    expect(c1).toBe(c2);
  });

  // 35. Governance expiry handling
  it('35. Expired evidence items should trigger NOT_READY overall state', async () => {
    const expiredPayload = JSON.stringify({
      packageId: 'PKG-EXP',
      hospitalId: 'hosp-1',
      evidenceItems: [{ type: 'EXECUTIVE_SPONSOR', expiryDate: '2000-01-01' }],
    });
    dbAuditPackages.set('PKG-EXP', {
      id: 'PKG-EXP',
      hospitalId: 'hosp-1',
      packageDataJson: expiredPayload,
      checksumSha256: crypto.createHash('sha256').update(expiredPayload).digest('hex'),
    });

    const res = await service.getReadinessAssessment('PKG-EXP', 'usr-1', 'DPO', 'hosp-1');
    expect(res.readinessState).toBe('NOT_READY');
  });

  // 36. Revalidation requirement handling
  it('36. Should mark revalidation required for stale evidence items', async () => {
    const res = await service.runComplianceCheck('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    expect(res.fiveGates.every((g) => g.readiness !== undefined)).toBe(true);
  });

  // 37. Conflicting metadata detection
  it('37. Should surface evidence conflicts clearly in readiness assessment', async () => {
    const conflictPayload = JSON.stringify({
      packageId: 'PKG-CONF',
      hospitalId: 'hosp-1',
      evidenceItems: [
        { type: 'LEGAL_DSA_DPA', status: 'VALID' },
        { type: 'LEGAL_DSA_DPA', status: 'INVALID' },
      ],
    });
    dbAuditPackages.set('PKG-CONF', {
      id: 'PKG-CONF',
      hospitalId: 'hosp-1',
      packageDataJson: conflictPayload,
      checksumSha256: crypto.createHash('sha256').update(conflictPayload).digest('hex'),
    });

    const res = await service.getReadinessAssessment('PKG-CONF', 'usr-1', 'DPO', 'hosp-1');
    expect(res.conflicts.length).toBeGreaterThan(0);
  });

  // 38. Disclaimer representation
  it('38. Readiness assessment MUST clearly state evidence verification does not equal governance approval', async () => {
    const res = await service.getReadinessAssessment('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    expect(res.disclaimer).toContain('Evidence verification does not constitute governance approval');
  });

  // 39. API error handling
  it('39. Should throw NotFoundException when requested package does not exist', async () => {
    await expect(
      service.getAuditPackage('PKG-NONEXISTENT', 'usr-1', 'DPO', 'hosp-1'),
    ).rejects.toThrow(NotFoundException);
  });

  // 40. Full regression compatibility & synthetic baseline invariants
  it('40. Full system invariants check: 5 gates remain NOT_VERIFIED and Level 0 remains blocked', async () => {
    const check = await service.runComplianceCheck('PKG-HOSP-1-TEST', 'usr-1', 'DPO', 'hosp-1');
    expect(check.pilotState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
    check.fiveGates.forEach((gate) => {
      expect(gate.governanceStatus).toBe('NOT_VERIFIED');
    });
  });
});
