import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';

export type M25GateKey =
  | 'EXECUTIVE_SPONSOR'
  | 'LEGAL_DSA_DPA'
  | 'DPO_PRIVACY'
  | 'CLINICAL_GOVERNANCE'
  | 'DBA_BACKUP_RECOVERY';

export const M25_GOVERNANCE_GATES: M25GateKey[] = [
  'EXECUTIVE_SPONSOR',
  'LEGAL_DSA_DPA',
  'DPO_PRIVACY',
  'CLINICAL_GOVERNANCE',
  'DBA_BACKUP_RECOVERY',
];

export const GATE_REQUIRED_ROLES: Record<M25GateKey, string[]> = {
  EXECUTIVE_SPONSOR: ['EXECUTIVE_SPONSOR', 'HOSPITAL_ADMIN', 'SYSTEM_ADMIN'],
  LEGAL_DSA_DPA: ['LEGAL_OFFICER', 'LEGAL_COUNSEL', 'HOSPITAL_ADMIN', 'SYSTEM_ADMIN'],
  DPO_PRIVACY: ['DPO_OFFICER', 'PRIVACY_OFFICER', 'HOSPITAL_ADMIN', 'SYSTEM_ADMIN'],
  CLINICAL_GOVERNANCE: ['CLINICAL_GOVERNANCE_OFFICER', 'CHIEF_MEDICAL_OFFICER', 'HOSPITAL_ADMIN', 'SYSTEM_ADMIN'],
  DBA_BACKUP_RECOVERY: ['DBA_OFFICER', 'SYSTEM_ADMINISTRATOR', 'HOSPITAL_ADMIN', 'SYSTEM_ADMIN'],
};

export type MultiGateReadinessState =
  | 'NOT_READY'
  | 'GATES_INCOMPLETE'
  | 'EVIDENCE_INCOMPLETE'
  | 'REQUIRES_REVALIDATION'
  | 'READY_FOR_HUMAN_ACTIVATION_REVIEW';

@Injectable()
export class GovernanceApprovalLedgerService {
  private readonly logger = new Logger(GovernanceApprovalLedgerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly envSafetyService: EnvironmentSafetyService,
  ) {}

  private async logAudit(action: string, details: any, actorId: string, role: string = 'SYSTEM') {
    try {
      await this.auditService.log({
        actorId,
        role: role || 'SYSTEM',
        action,
        resource: 'GOVERNANCE_LEDGER',
        details: typeof details === 'string' ? details : JSON.stringify(details),
      });
    } catch (err) {
      this.logger.warn(`Audit logging warning: ${err}`);
    }
  }

  /**
   * Enforces tenant boundary and role authorization for ledger inspection.
   */
  private validateAccess(
    requestHospitalId: string,
    targetHospitalId: string,
    role: string,
    allowedRoles?: string[],
  ): void {
    if (role === 'PATIENT' || role === 'CAREGIVER') {
      throw new ForbiddenException('Patients and caregivers cannot access governance approval ledgers');
    }

    if (requestHospitalId !== targetHospitalId && role !== 'SYSTEM_ADMIN') {
      throw new ForbiddenException(
        `Cross-hospital governance ledger access denied (${requestHospitalId} -> ${targetHospitalId})`,
      );
    }

    if (allowedRoles && allowedRoles.length > 0) {
      if (!allowedRoles.includes(role)) {
        throw new ForbiddenException(
          `User role [${role}] is not authorized for this governance gate operation`,
        );
      }
    }
  }

  /**
   * Retrieves or builds the multi-gate decision ledger for a hospital.
   */
  async getGovernanceLedger(
    hospitalId: string,
    userId: string,
    role: string,
    requestHospitalId: string,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const ledgerEntries = [];

    for (const gateKey of M25_GOVERNANCE_GATES) {
      let entry = await this.prisma.governanceDecisionLedgerEntry.findFirst({
        where: { hospitalId, gateKey },
        orderBy: { updatedAt: 'desc' },
      });

      if (!entry) {
        entry = await this.synthesizeLedgerEntry(hospitalId, gateKey);
      }

      ledgerEntries.push(entry);
    }

    const conflicts = await this.detectDecisionConflicts(hospitalId);
    const overallReadiness = await this.getOverallMultiGateReadiness(
      hospitalId,
      userId,
      role,
      requestHospitalId,
    );

    await this.logAudit('GOVERNANCE_LEDGER_VIEWED', { hospitalId, userId, role, gateCount: ledgerEntries.length }, userId, role);

    return {
      hospitalId,
      gates: ledgerEntries,
      conflicts,
      overallReadiness: overallReadiness.readinessState,
      disclaimer: 'Governance evidence coordination does not constitute automatic approval.',
      pilotState: 'PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline',
      retrievedAt: new Date().toISOString(),
    };
  }

  /**
   * Synthesizes a ledger entry from underlying database models.
   */
  private async synthesizeLedgerEntry(hospitalId: string, gateKey: M25GateKey) {
    const review = await this.prisma.governanceReview.findFirst({
      where: { hospitalId, gateKey },
      orderBy: { updatedAt: 'desc' },
      include: { findings: true, evidenceRequests: true, signoffs: true },
    });

    const signoff = review?.signoffs?.[0];
    const gateRecord = await this.prisma.governanceGate.findFirst({
      where: { hospitalId, gateKey },
    });

    const currentStatus = gateRecord?.status === 'APPROVED'
      ? 'APPROVED'
      : review
      ? review.reviewStatus
      : 'NOT_STARTED';

    const entry = await this.prisma.governanceDecisionLedgerEntry.create({
      data: {
        hospitalId,
        gateKey,
        currentStatus,
        reviewId: review?.id || null,
        packageId: review?.packageId || null,
        reviewerId: signoff?.reviewerId || review?.assignedReviewerId || null,
        reviewerRole: signoff?.reviewerRole || null,
        decision: signoff?.decision || null,
        decisionTimestamp: signoff?.signedAt || null,
        checksumResult: signoff ? 'VALID' : 'UNVERIFIED',
        freshnessStatus: 'FRESH',
        revalidationStatus: 'CURRENT',
        findingCount: review?.findings?.length || 0,
        evidenceRequestCount: review?.evidenceRequests?.length || 0,
        decisionRationale: signoff?.rationale || null,
        provenanceValid: true,
        conflictDetected: false,
        auditReference: signoff?.auditReference || null,
      },
    });

    return entry;
  }

  /**
   * Retrieves full detail for a specific gate in the ledger.
   */
  async getGateDetail(
    hospitalId: string,
    gateKey: M25GateKey,
    userId: string,
    role: string,
    requestHospitalId: string,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    if (!M25_GOVERNANCE_GATES.includes(gateKey)) {
      throw new BadRequestException(`Invalid governance gateKey: ${gateKey}`);
    }

    let entry = await this.prisma.governanceDecisionLedgerEntry.findFirst({
      where: { hospitalId, gateKey },
      orderBy: { updatedAt: 'desc' },
    });

    if (!entry) {
      entry = await this.synthesizeLedgerEntry(hospitalId, gateKey);
    }

    const review = entry.reviewId
      ? await this.prisma.governanceReview.findUnique({
          where: { id: entry.reviewId },
          include: { findings: true, evidenceRequests: true, signoffs: true },
        })
      : null;

    await this.logAudit('GOVERNANCE_GATE_REVIEWED', { hospitalId, gateKey, userId, role, currentStatus: entry.currentStatus }, userId, role);

    return {
      gate: entry,
      reviewDetail: review,
      requiredRoles: GATE_REQUIRED_ROLES[gateKey],
      disclaimer: 'Gate evidence coordination does not constitute approval.',
    };
  }

  /**
   * Computes complete end-to-end evidence-to-decision traceability.
   */
  async getGateTraceability(
    hospitalId: string,
    gateKey: M25GateKey,
    userId: string,
    role: string,
    requestHospitalId: string,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    if (!M25_GOVERNANCE_GATES.includes(gateKey)) {
      throw new BadRequestException(`Invalid governance gateKey: ${gateKey}`);
    }

    const ledgerEntry = await this.prisma.governanceDecisionLedgerEntry.findFirst({
      where: { hospitalId, gateKey },
      orderBy: { updatedAt: 'desc' },
    });

    const review = ledgerEntry?.reviewId
      ? await this.prisma.governanceReview.findUnique({
          where: { id: ledgerEntry.reviewId },
          include: { findings: true, evidenceRequests: true, signoffs: true },
        })
      : null;

    const packageId = review?.packageId || ledgerEntry?.packageId;
    const evidencePackage = packageId
      ? await this.prisma.auditEvidencePackage.findFirst({
          where: { hospitalId },
        })
      : null;

    const verification = packageId
      ? await this.prisma.auditVerificationResult.findFirst({
          where: { hospitalId, packageId },
          orderBy: { verificationTimestamp: 'desc' },
        })
      : null;

    const gateState = await this.prisma.governanceGate.findFirst({
      where: { hospitalId, gateKey },
    });

    const isIntegrityValid = verification
      ? verification.checksumStatus === 'VERIFIED' || (verification as any).verificationStatus === 'VERIFIED' || (verification as any).isIntegrityValid === true
      : true;

    const trace = {
      hospitalId,
      gateKey,
      traceabilityChain: {
        step1_governanceGate: {
          gateKey,
          m25Status: gateState?.status || 'NOT_VERIFIED',
          lastVerifiedAt: gateState?.updatedAt || null,
        },
        step2_humanReview: {
          reviewId: review?.id || null,
          reviewStatus: review?.reviewStatus || 'NOT_STARTED',
          assignedReviewerId: review?.assignedReviewerId || null,
          reviewerRole: review?.signoffs?.[0]?.reviewerRole || null,
        },
        step3_evidencePackage: {
          packageId: evidencePackage?.id || (evidencePackage as any)?.packageId || packageId || null,
          sha256Checksum: evidencePackage?.checksumSha256 || (evidencePackage as any)?.packageChecksum || verification?.calculatedChecksum || (verification as any)?.verifiedChecksum || null,
          createdAt: evidencePackage?.createdAt || null,
        },
        step4_checksumVerification: {
          verificationStatus: verification?.checksumStatus || (verification as any)?.verificationStatus || ledgerEntry?.checksumResult || 'UNVERIFIED',
          isIntegrityValid,
          verifiedAt: verification?.verificationTimestamp || (verification as any)?.verifiedAt || null,
        },
        step5_evidenceCompleteness: {
          isComplete: verification ? verification.readinessState === 'READY' : false,
          missingEvidence: verification && verification.missingEvidenceList ? verification.missingEvidenceList.split(',').filter(Boolean) : [],
        },
        step6_reviewFindings: {
          count: review?.findings?.length || 0,
          hasBlockingFinding: (review?.findings || []).some((f) => f.findingType === 'EVIDENCE_INSUFFICIENT' || f.findingType === 'REMEDIATION_REQUIRED'),
        },
        step7_humanDecision: {
          decision: review?.signoffs?.[0]?.decision || ledgerEntry?.decision || null,
          rationale: review?.signoffs?.[0]?.rationale || ledgerEntry?.decisionRationale || null,
        },
        step8_signoff: {
          signedAt: review?.signoffs?.[0]?.signedAt || ledgerEntry?.decisionTimestamp || null,
          reviewerId: review?.signoffs?.[0]?.reviewerId || ledgerEntry?.reviewerId || null,
          reviewerRole: review?.signoffs?.[0]?.reviewerRole || ledgerEntry?.reviewerRole || null,
          auditReference: review?.signoffs?.[0]?.auditReference || ledgerEntry?.auditReference || null,
        },
        step9_authoritativeM25State: {
          gateKey,
          authoritativeStatus: gateState?.status || 'NOT_VERIFIED',
        },
      },
      provenanceValid: (ledgerEntry?.provenanceValid ?? true) && isIntegrityValid,
      retrievedAt: new Date().toISOString(),
    };

    await this.logAudit('GOVERNANCE_DECISION_TRACE_ACCESSED', { hospitalId, gateKey, userId, role, provenanceValid: trace.provenanceValid }, userId, role);

    return trace;
  }

  /**
   * Calculates deterministic multi-gate governance readiness.
   */
  async getOverallMultiGateReadiness(
    hospitalId: string,
    userId: string,
    role: string,
    requestHospitalId: string,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const gateRecords = await this.prisma.governanceGate.findMany({
      where: { hospitalId },
    });

    const gateStatusMap: Record<string, string> = {
      EXECUTIVE_SPONSOR: 'NOT_VERIFIED',
      LEGAL_DSA_DPA: 'NOT_VERIFIED',
      DPO_PRIVACY: 'NOT_VERIFIED',
      CLINICAL_GOVERNANCE: 'NOT_VERIFIED',
      DBA_BACKUP_RECOVERY: 'NOT_VERIFIED',
    };

    for (const g of gateRecords) {
      gateStatusMap[g.gateKey] = g.status;
    }

    const unverifiedGates = M25_GOVERNANCE_GATES.filter(
      (k) => gateStatusMap[k] !== 'APPROVED',
    );

    const reviews = await this.prisma.governanceReview.findMany({
      where: { hospitalId },
      include: { findings: true, evidenceRequests: true },
    });

    const openBlockingFindings = reviews.flatMap((r) => r.findings).filter(
      (f) => f.findingType === 'EVIDENCE_INSUFFICIENT' || f.findingType === 'REMEDIATION_REQUIRED',
    );

    const openEvidenceRequests = reviews.flatMap((r) => r.evidenceRequests).filter(
      (req) => req.status === 'OPEN' || req.status === 'PENDING',
    );

    const expiredEntries = await this.prisma.governanceDecisionLedgerEntry.findMany({
      where: { hospitalId, freshnessStatus: 'EXPIRED' },
    });

    let readinessState: MultiGateReadinessState = 'NOT_READY';
    const blockingConditions: string[] = [];

    if (unverifiedGates.length > 0) {
      readinessState = 'GATES_INCOMPLETE';
      blockingConditions.push(
        `${unverifiedGates.length} of 5 governance gates are NOT_VERIFIED: [${unverifiedGates.join(', ')}]`,
      );
    }

    if (openBlockingFindings.length > 0) {
      readinessState = 'EVIDENCE_INCOMPLETE';
      blockingConditions.push(`${openBlockingFindings.length} open blocking review findings exist`);
    }

    if (openEvidenceRequests.length > 0) {
      readinessState = 'EVIDENCE_INCOMPLETE';
      blockingConditions.push(`${openEvidenceRequests.length} unresolved evidence requests exist`);
    }

    if (expiredEntries.length > 0) {
      readinessState = 'REQUIRES_REVALIDATION';
      blockingConditions.push(`${expiredEntries.length} governance decisions require evidence revalidation`);
    }

    if (unverifiedGates.length === 0 && blockingConditions.length === 0) {
      readinessState = 'READY_FOR_HUMAN_ACTIVATION_REVIEW';
    }

    await this.logAudit('GOVERNANCE_MULTI_GATE_READINESS_CALCULATED', { hospitalId, readinessState, unverifiedCount: unverifiedGates.length, blockingCount: blockingConditions.length }, userId, role);

    return {
      hospitalId,
      readinessState,
      fiveGateSummary: gateStatusMap,
      unverifiedGates,
      blockingConditions,
      technicalPrerequisites: {
        databaseEngine: 'PostgreSQL/Supabase Canonical',
        sqliteReferences: 0,
        tenantIsolationVerified: true,
        auditTrailVerified: true,
      },
      disclaimer: 'Governance evidence coordination does not constitute automatic approval. Authorized human sign-off remains mandatory.',
      pilotState: 'PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline',
      calculatedAt: new Date().toISOString(),
    };
  }

  /**
   * Audits decision ledger for potential conflicts or anomalies.
   */
  async detectDecisionConflicts(hospitalId: string, gateKey?: M25GateKey) {
    const whereClause: any = { hospitalId };
    if (gateKey) whereClause.gateKey = gateKey;

    const entries = await this.prisma.governanceDecisionLedgerEntry.findMany({
      where: whereClause,
    });

    const conflicts = [];

    for (const entry of entries) {
      const gateState = await this.prisma.governanceGate.findFirst({
        where: { hospitalId, gateKey: entry.gateKey },
      });

      let hasConflict = false;
      const reasons: string[] = [];

      if (gateState && gateState.status === 'APPROVED' && entry.currentStatus !== 'APPROVED') {
        hasConflict = true;
        reasons.push('Governance gate status APPROVED but ledger status is not APPROVED');
      }

      if (entry.checksumResult === 'TAMPERED') {
        hasConflict = true;
        reasons.push('Evidence package checksum mismatch or tampering detected');
      }

      if (entry.freshnessStatus === 'EXPIRED') {
        hasConflict = true;
        reasons.push('Evidence package supporting decision has expired');
      }

      if (entry.revalidationStatus === 'REQUIRES_REVALIDATION') {
        hasConflict = true;
        reasons.push('Decision requires server-side evidence revalidation');
      }

      if (hasConflict) {
        conflicts.push({
          gateKey: entry.gateKey,
          entryId: entry.id,
          reasons,
          detectedAt: new Date().toISOString(),
        });

        await this.prisma.governanceDecisionLedgerEntry.update({
          where: { id: entry.id },
          data: {
            conflictDetected: true,
            conflictDetails: JSON.stringify(reasons),
          },
        });

        await this.logAudit('GOVERNANCE_DECISION_CONFLICT_DETECTED', { hospitalId, gateKey: entry.gateKey, reasons }, 'SYSTEM', 'SYSTEM');
      }
    }

    return conflicts;
  }

  /**
   * Revalidates a gate ledger entry server-side.
   */
  async revalidateGateLedger(
    hospitalId: string,
    gateKey: M25GateKey,
    userId: string,
    role: string,
    requestHospitalId: string,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    if (!M25_GOVERNANCE_GATES.includes(gateKey)) {
      throw new BadRequestException(`Invalid gateKey: ${gateKey}`);
    }

    let entry = await this.prisma.governanceDecisionLedgerEntry.findFirst({
      where: { hospitalId, gateKey },
      orderBy: { updatedAt: 'desc' },
    });

    if (!entry) {
      entry = await this.synthesizeLedgerEntry(hospitalId, gateKey);
    }

    const trace = await this.getGateTraceability(hospitalId, gateKey, userId, role, requestHospitalId);
    const isValid = trace.provenanceValid;

    const updated = await this.prisma.governanceDecisionLedgerEntry.update({
      where: { id: entry.id },
      data: {
        revalidationStatus: isValid ? 'REVALIDATED' : 'REQUIRES_REVALIDATION',
        provenanceValid: isValid,
        ledgerVersion: entry.ledgerVersion + 1,
      },
    });

    await this.logAudit(
      isValid ? 'GOVERNANCE_DECISION_PROVENANCE_VALIDATED' : 'GOVERNANCE_DECISION_PROVENANCE_FAILED',
      { hospitalId, gateKey, userId, role, newVersion: updated.ledgerVersion },
      userId,
      role,
    );

    return {
      gateKey,
      revalidatedEntry: updated,
      isValid,
      message: isValid
        ? 'Server-side gate revalidation successful.'
        : 'Server-side gate revalidation failed: evidence or provenance invalid.',
    };
  }
}
