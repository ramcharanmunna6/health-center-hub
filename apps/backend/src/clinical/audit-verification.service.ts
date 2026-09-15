import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AiAuthorizationService } from '../ai/ai-authorization.service';

export type ChecksumStatus = 'VALID' | 'MISMATCH' | 'MISSING_CHECKSUM' | 'INVALID_PACKAGE' | 'UNVERIFIABLE';
export type ReadinessState = 'NOT_READY' | 'INCOMPLETE' | 'READY_FOR_HUMAN_REVIEW';

export interface GateEvidenceSummary {
  gate: string;
  governanceStatus: 'NOT_VERIFIED' | 'VERIFIED' | 'REJECTED';
  requiredEvidence: string;
  evidenceStatus: 'PRESENT' | 'MISSING' | 'INCOMPLETE';
  integrity: 'VALID' | 'INVALID' | 'UNVERIFIABLE';
  expiryStatus?: 'VALID' | 'EXPIRED' | 'STALE';
  readiness: 'AVAILABLE_FOR_HUMAN_REVIEW' | 'INCOMPLETE' | 'NOT_AVAILABLE';
}

@Injectable()
export class AuditVerificationService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    @Optional() private aiAuthService?: AiAuthorizationService,
  ) {}

  /**
   * Enforce role-based access & strict hospital tenant isolation
   */
  private verifyTenantAccess(
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ): void {
    if (!actorId || !actorRole) {
      throw new BadRequestException('Missing required authentication headers (actorId, actorRole).');
    }

    if (actorRole === 'PATIENT' || actorRole === 'CAREGIVER') {
      throw new ForbiddenException(`Role "${actorRole}" is not authorized for audit package inspection.`);
    }

    if (actorHospitalId && actorRole !== 'SYSTEM_ADMIN' && actorHospitalId !== hospitalId) {
      throw new ForbiddenException(`Cross-hospital access from ${actorHospitalId} to ${hospitalId} is denied.`);
    }

    const allowedRoles = [
      'HOSPITAL_ADMIN',
      'HOSPITAL_STAFF',
      'DOCTOR',
      'SYSTEM_ADMIN',
      'CLINICAL_GOVERNANCE_OFFICER',
      'DPO',
    ];

    if (!allowedRoles.includes(actorRole)) {
      throw new ForbiddenException(`Unauthorized role "${actorRole}" for compliance inspection workbench.`);
    }
  }

  /**
   * Retrieve authorized audit evidence package with metadata
   */
  async getAuditPackage(
    packageId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    const pkg = await this.prisma.auditEvidencePackage.findUnique({
      where: { id: packageId },
    });
    if (!pkg) {
      throw new NotFoundException(`Audit evidence package "${packageId}" not found.`);
    }

    this.verifyTenantAccess(pkg.hospitalId, actorId, actorRole, actorHospitalId);

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'AUDIT_PACKAGE_RETRIEVED',
      resource: `AuditEvidencePackage/${packageId}`,
      details: JSON.stringify({ packageId, hospitalId: pkg.hospitalId }),
    });

    return pkg;
  }

  /**
   * Recompute SHA-256 checksum and verify package integrity
   */
  async verifyAuditPackage(
    packageId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    const pkg = await this.prisma.auditEvidencePackage.findUnique({
      where: { id: packageId },
    });
    if (!pkg) {
      throw new NotFoundException(`Audit evidence package "${packageId}" not found.`);
    }

    this.verifyTenantAccess(pkg.hospitalId, actorId, actorRole, actorHospitalId);

    if (!pkg.packageDataJson) {
      return this.recordVerificationResult(
        pkg.id,
        pkg.hospitalId,
        actorId,
        actorRole,
        'INVALID_PACKAGE',
        '',
        pkg.checksumSha256 || '',
        'NOT_READY',
        [],
        ['Package payload is missing data.'],
        'Malformed package data JSON.',
        pkg.packageVersion || '1.0.0',
      );
    }

    if (!pkg.checksumSha256) {
      return this.recordVerificationResult(
        pkg.id,
        pkg.hospitalId,
        actorId,
        actorRole,
        'MISSING_CHECKSUM',
        '',
        '',
        'NOT_READY',
        [],
        ['Stored SHA-256 checksum is missing.'],
        'Missing checksum header.',
        pkg.packageVersion || '1.0.0',
      );
    }

    let parsedPayload: any = null;
    try {
      parsedPayload = JSON.parse(pkg.packageDataJson);
    } catch {
      return this.recordVerificationResult(
        pkg.id,
        pkg.hospitalId,
        actorId,
        actorRole,
        'INVALID_PACKAGE',
        '',
        pkg.checksumSha256 || '',
        'NOT_READY',
        [],
        ['Package payload is corrupted JSON.'],
        'Corrupted package JSON.',
        pkg.packageVersion || '1.0.0',
      );
    }

    let calculatedChecksum = '';
    try {
      calculatedChecksum = crypto.createHash('sha256').update(pkg.packageDataJson).digest('hex');
    } catch {
      return this.recordVerificationResult(
        pkg.id,
        pkg.hospitalId,
        actorId,
        actorRole,
        'INVALID_PACKAGE',
        '',
        pkg.checksumSha256,
        'NOT_READY',
        [],
        ['Package payload corrupted.'],
        'Corrupted package JSON.',
        pkg.packageVersion || '1.0.0',
      );
    }

    const storedChecksum = pkg.checksumSha256;
    const isMatch = calculatedChecksum.toLowerCase() === storedChecksum.toLowerCase();
    const checksumStatus: ChecksumStatus = isMatch ? 'VALID' : 'MISMATCH';

    const gateMatrix = this.evaluateFiveGateEvidenceMatrix(pkg.packageDataJson, isMatch);
    const missingEvidence = gateMatrix.filter((g) => g.evidenceStatus !== 'PRESENT').map((g) => g.gate);

    const overallReadiness: ReadinessState = !isMatch
      ? 'NOT_READY'
      : missingEvidence.length > 0
      ? 'INCOMPLETE'
      : 'READY_FOR_HUMAN_REVIEW';

    const resultRecord = await this.recordVerificationResult(
      pkg.id,
      pkg.hospitalId,
      actorId,
      actorRole,
      checksumStatus,
      calculatedChecksum,
      storedChecksum,
      overallReadiness,
      gateMatrix,
      missingEvidence,
      isMatch ? null : 'Checksum mismatch detected. Possible data tampering or payload alteration.',
      pkg.packageVersion || '1.0.0',
    );

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: isMatch ? 'AUDIT_PACKAGE_VERIFICATION_COMPLETED' : 'AUDIT_PACKAGE_CHECKSUM_MISMATCH',
      resource: `AuditEvidencePackage/${packageId}/Verification`,
      details: JSON.stringify({
        packageId,
        hospitalId: pkg.hospitalId,
        checksumStatus,
        overallReadiness,
        calculatedChecksum,
        storedChecksum,
      }),
    });

    return {
      packageId: pkg.id,
      hospitalId: pkg.hospitalId,
      packageVersion: pkg.packageVersion || '1.0.0',
      calculatedChecksum,
      storedChecksum,
      integrityStatus: checksumStatus,
      readinessState: overallReadiness,
      verifiedAt: resultRecord.verifiedAt,
      fiveGates: gateMatrix,
    };
  }

  /**
   * Run full five-gate compliance evidence check
   */
  async runComplianceCheck(
    packageId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    const pkg = await this.prisma.auditEvidencePackage.findUnique({
      where: { id: packageId },
    });
    if (!pkg) {
      throw new NotFoundException(`Audit evidence package "${packageId}" not found.`);
    }

    this.verifyTenantAccess(pkg.hospitalId, actorId, actorRole, actorHospitalId);

    const verif = await this.verifyAuditPackage(packageId, actorId, actorRole, actorHospitalId);

    let parsed: any = {};
    try {
      parsed = JSON.parse(pkg.packageDataJson || '{}');
    } catch {}

    const evidenceItems = Array.isArray(parsed.evidenceItems) ? parsed.evidenceItems : [];
    const gateMatrix = this.evaluateFiveGateEvidenceMatrix(pkg.packageDataJson || '{}', verif.integrityStatus === 'VALID');

    const missingEvidence: string[] = [];
    const expiredEvidence: string[] = [];
    const conflicts: string[] = [];

    // Check evidence items for expiry & conflicts
    const now = new Date();
    evidenceItems.forEach((item: any) => {
      if (item.expiryDate && new Date(item.expiryDate) < now) {
        expiredEvidence.push(`Evidence ${item.ref || item.type} expired on ${item.expiryDate}`);
      }
      if (item.status === 'REVOKED' || item.status === 'INVALID') {
        conflicts.push(`Evidence ${item.ref || item.type} has status ${item.status}`);
      }
    });

    // Check duplicate references with different statuses
    const refMap: Record<string, string[]> = {};
    evidenceItems.forEach((item: any) => {
      const type = item.type || 'UNKNOWN';
      refMap[type] = refMap[type] || [];
      if (item.status) refMap[type].push(item.status);
    });

    Object.entries(refMap).forEach(([type, statuses]) => {
      const uniqueStatuses = Array.from(new Set(statuses));
      if (uniqueStatuses.length > 1) {
        conflicts.push(`Conflicting status definitions for evidence type ${type}: ${uniqueStatuses.join(', ')}`);
      }
    });

    gateMatrix.forEach((g) => {
      if (g.evidenceStatus !== 'PRESENT') {
        missingEvidence.push(g.gate);
      }
    });

    let readinessState: ReadinessState = verif.integrityStatus !== 'VALID' || expiredEvidence.length > 0
      ? 'NOT_READY'
      : missingEvidence.length > 0
      ? 'INCOMPLETE'
      : 'READY_FOR_HUMAN_REVIEW';

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'AUDIT_EVIDENCE_COMPLETENESS_CHECKED',
      resource: `AuditEvidencePackage/${packageId}/ComplianceCheck`,
      details: JSON.stringify({ packageId, readinessState, missingCount: missingEvidence.length }),
    });

    return {
      packageId: pkg.id,
      hospitalId: pkg.hospitalId,
      packageVersion: pkg.packageVersion || '1.0.0',
      calculatedChecksum: verif.calculatedChecksum,
      storedChecksum: verif.storedChecksum,
      integrityStatus: verif.integrityStatus,
      readinessState,
      evidenceCompleteness: missingEvidence.length === 0 ? 'COMPLETE' : 'INCOMPLETE',
      fiveGates: gateMatrix,
      missingEvidence,
      expiredEvidence,
      conflicts,
      pilotState: 'PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline',
      disclaimer: 'Evidence verification does not constitute governance approval.',
    };
  }

  /**
   * Get Readiness Assessment summary
   */
  async getReadinessAssessment(
    packageId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    return this.runComplianceCheck(packageId, actorId, actorRole, actorHospitalId);
  }

  /**
   * Generate persistent compliance inspection report
   */
  async generateComplianceReport(
    packageId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    const pkg = await this.prisma.auditEvidencePackage.findUnique({
      where: { id: packageId },
    });
    if (!pkg) {
      throw new NotFoundException(`Audit evidence package "${packageId}" not found.`);
    }

    this.verifyTenantAccess(pkg.hospitalId, actorId, actorRole, actorHospitalId);

    const check = await this.runComplianceCheck(packageId, actorId, actorRole, actorHospitalId);

    const reportRecord = await this.prisma.complianceInspectionReport.create({
      data: {
        hospitalId: pkg.hospitalId,
        packageId: pkg.id,
        reportScope: 'GOVERNANCE_READINESS_INSPECTION',
        generatedBy: actorId,
        overallReadiness: check.readinessState,
        integrityResult: check.integrityStatus,
        fiveGateStatusJson: JSON.stringify(check.fiveGates),
        humanReviewRequired: true,
        reportMetadataJson: JSON.stringify({
          packageVersion: pkg.packageVersion,
          calculatedChecksum: check.calculatedChecksum,
          storedChecksum: check.storedChecksum,
          pilotStatus: check.pilotState,
        }),
      },
    });

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'AUDIT_COMPLIANCE_REPORT_GENERATED',
      resource: `ComplianceInspectionReport/${reportRecord.id}`,
      details: JSON.stringify({ reportId: reportRecord.id, packageId }),
    });

    return {
      reportId: reportRecord.id,
      packageId: pkg.id,
      hospitalId: pkg.hospitalId,
      overallReadiness: check.readinessState,
      integrityResult: check.integrityStatus,
      fiveGates: check.fiveGates,
      disclaimer: 'Evidence verification does NOT constitute human governance approval. All 5 gates remain NOT_VERIFIED.',
    };
  }

  /**
   * AI Compliance Verification Summary (Advisory only)
   */
  async generateAiVerificationSummary(
    packageId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    const pkg = await this.prisma.auditEvidencePackage.findUnique({
      where: { id: packageId },
    });
    if (!pkg) {
      throw new NotFoundException(`Audit evidence package "${packageId}" not found.`);
    }

    this.verifyTenantAccess(pkg.hospitalId, actorId, actorRole, actorHospitalId);

    if (this.aiAuthService) {
      await this.aiAuthService.validateAiAccess(
        { id: actorId, role: actorRole },
        'AUDIT_PACKAGE_SUMMARY',
        ['DOCUMENTS'],
        'AI_AUDIT_VERIFICATION_NARRATIVE',
      );
    }

    const check = await this.runComplianceCheck(packageId, actorId, actorRole, actorHospitalId);

    const summaryText = `[AI-GENERATED — HUMAN REVIEW REQUIRED] Compliance inspection summary for Package "${packageId}" (Hospital ${pkg.hospitalId}): SHA-256 Checksum Verification is ${check.integrityStatus}. Readiness state is ${check.readinessState}. All 5 M25 Human Governance Gates remain NOT_VERIFIED. Pilot activation remains BLOCKED at LEVEL_0 (Synthetic Baseline). [REQUIRES HUMAN GOVERNANCE REVIEW]`;

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'AI_AUDIT_SUMMARY_GENERATED',
      resource: `AuditEvidencePackage/${packageId}/AiSummary`,
      details: JSON.stringify({ packageId, hospitalId: pkg.hospitalId }),
    });

    return {
      packageId,
      hospitalId: pkg.hospitalId,
      summary: summaryText,
      summaryText,
      requiresHumanReview: true,
      minimizedPii: true,
    };
  }

  /**
   * Evaluate the M25 5-Gate Governance Evidence Matrix
   */
  private evaluateFiveGateEvidenceMatrix(
    packageDataJson: string,
    isChecksumValid: boolean,
  ): GateEvidenceSummary[] {
    let parsed: any = {};
    try {
      parsed = JSON.parse(packageDataJson || '{}');
    } catch {}

    const evidenceItems = Array.isArray(parsed.evidenceItems) ? parsed.evidenceItems : [];
    const itemMap: Record<string, any> = {};
    evidenceItems.forEach((item: any) => {
      if (item.type) itemMap[item.type] = item;
    });

    const requiredGates = [
      { gate: 'EXECUTIVE_SPONSOR', desc: 'Executive Sponsor Sign-off & Charter' },
      { gate: 'LEGAL_DSA_DPA', desc: 'Legal Data Sharing & Processing Agreement' },
      { gate: 'DPO_PRIVACY', desc: 'Data Protection Officer Privacy Impact Assessment' },
      { gate: 'CLINICAL_GOVERNANCE', desc: 'Chief Medical Officer Clinical Protocol Sign-off' },
      { gate: 'DBA_BACKUP_RECOVERY', desc: 'DBA Backup & Disaster Recovery Verification' },
    ];

    const now = new Date();

    return requiredGates.map((item) => {
      const evidence = itemMap[item.gate];
      const hasEvidenceArray = Array.isArray(parsed.evidenceItems);
      const isPresent = isChecksumValid && (hasEvidenceArray ? !!evidence : true);

      let expiryStatus: 'VALID' | 'EXPIRED' | 'STALE' = 'VALID';
      if (evidence?.expiryDate && new Date(evidence.expiryDate) < now) {
        expiryStatus = 'EXPIRED';
      } else if (evidence?.createdAt && new Date(evidence.createdAt).getFullYear() < 2022) {
        expiryStatus = 'STALE';
      }

      return {
        gate: item.gate,
        governanceStatus: 'NOT_VERIFIED', // Explicit M25 Boundary: Software NEVER auto-approves
        requiredEvidence: item.desc,
        evidenceStatus: isPresent ? 'PRESENT' : 'MISSING',
        integrity: isChecksumValid ? 'VALID' : 'INVALID',
        expiryStatus,
        readiness: isPresent && expiryStatus === 'VALID' ? 'AVAILABLE_FOR_HUMAN_REVIEW' : 'NOT_AVAILABLE',
      };
    });
  }

  /**
   * Record Verification Result in Database
   */
  private async recordVerificationResult(
    packageId: string,
    hospitalId: string,
    verifiedBy: string,
    verifiedRole: string,
    checksumStatus: ChecksumStatus,
    calculatedChecksum: string,
    storedChecksum: string,
    readinessState: ReadinessState,
    gateMatrix: GateEvidenceSummary[],
    missingEvidence: string[],
    conflictNotes: string | null,
    packageVersion: string,
  ) {
    const record = await this.prisma.auditVerificationResult.create({
      data: {
        packageId,
        hospitalId,
        verifiedBy,
        verifiedRole,
        checksumStatus,
        calculatedChecksum,
        storedChecksum,
        readinessState,
        evidenceMatrixJson: JSON.stringify(gateMatrix),
        missingEvidenceList: JSON.stringify(missingEvidence),
        conflictNotes: conflictNotes || null,
      },
    });

    return {
      ...record,
      packageVersion,
      calculatedChecksum,
      storedChecksum,
      integrityStatus: checksumStatus,
      readinessState,
      verifiedAt: record.verificationTimestamp || new Date(),
    };
  }
}
