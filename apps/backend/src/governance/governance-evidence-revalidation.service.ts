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

export type ChangeSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

@Injectable()
export class GovernanceEvidenceRevalidationService {
  private readonly logger = new Logger(GovernanceEvidenceRevalidationService.name);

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
        resource: 'GOVERNANCE_REVALIDATION',
        details: typeof details === 'string' ? details : JSON.stringify(details),
      });
    } catch (err) {
      this.logger.warn(`Audit logging error: ${err}`);
    }
  }

  private validateAccess(
    requestHospitalId: string,
    targetHospitalId: string,
    role: string,
    allowedRoles?: string[],
  ): void {
    if (role === 'PATIENT' || role === 'CAREGIVER') {
      throw new ForbiddenException('Patients and caregivers cannot access governance revalidation or safety freezes');
    }

    if (requestHospitalId !== targetHospitalId && role !== 'SYSTEM_ADMIN') {
      throw new ForbiddenException(
        `Cross-hospital governance revalidation access denied (${requestHospitalId} -> ${targetHospitalId})`,
      );
    }

    if (allowedRoles && allowedRoles.length > 0) {
      if (!allowedRoles.includes(role)) {
        throw new ForbiddenException(
          `User role [${role}] is not authorized for this revalidation operation`,
        );
      }
    }
  }

  /**
   * Scans evidence packages and governance records for material changes.
   */
  async detectEvidenceChanges(hospitalId: string) {
    const changeEvents = [];

    for (const gateKey of M25_GOVERNANCE_GATES) {
      const review = await this.prisma.governanceReview.findFirst({
        where: { hospitalId, gateKey },
        orderBy: { updatedAt: 'desc' },
        include: { findings: true, evidenceRequests: true, signoffs: true },
      });

      const packageId = review?.packageId;
      const verification = packageId
        ? await this.prisma.auditVerificationResult.findFirst({
            where: { hospitalId, packageId },
            orderBy: { verificationTimestamp: 'desc' },
          })
        : null;

      const ledgerEntry = await this.prisma.governanceDecisionLedgerEntry.findFirst({
        where: { hospitalId, gateKey },
      });

      // Check 1: Checksum Mismatch
      if (verification && verification.checksumStatus === 'TAMPERED') {
        const event = await this.recordChangeEvent({
          hospitalId,
          gateKey,
          packageId,
          changeType: 'CHECKSUM_CHANGED',
          severity: 'CRITICAL',
          previousStateJson: JSON.stringify({ checksumStatus: 'VERIFIED' }),
          currentStateJson: JSON.stringify({ checksumStatus: 'TAMPERED', stored: verification.storedChecksum, calculated: verification.calculatedChecksum }),
        });
        changeEvents.push(event);
      }

      // Check 2: Expired Evidence Package
      if (ledgerEntry && ledgerEntry.freshnessStatus === 'EXPIRED') {
        const event = await this.recordChangeEvent({
          hospitalId,
          gateKey,
          packageId,
          changeType: 'EVIDENCE_EXPIRED',
          severity: 'HIGH',
          previousStateJson: JSON.stringify({ freshnessStatus: 'FRESH' }),
          currentStateJson: JSON.stringify({ freshnessStatus: 'EXPIRED', expiryDate: ledgerEntry.expiryDate }),
        });
        changeEvents.push(event);
      }

      // Check 3: Blocking Finding Active
      const openBlocking = (review?.findings || []).filter(
        (f) => f.findingType === 'EVIDENCE_INSUFFICIENT' || f.findingType === 'REMEDIATION_REQUIRED',
      );
      if (openBlocking.length > 0) {
        const event = await this.recordChangeEvent({
          hospitalId,
          gateKey,
          packageId,
          changeType: 'BLOCKING_FINDING_ACTIVE',
          severity: 'HIGH',
          previousStateJson: JSON.stringify({ blockingCount: 0 }),
          currentStateJson: JSON.stringify({ blockingCount: openBlocking.length, findings: openBlocking.map((b) => b.summary) }),
        });
        changeEvents.push(event);
      }

      // Check 4: Unresolved Evidence Request
      const openRequests = (review?.evidenceRequests || []).filter(
        (req) => req.status === 'OPEN' || req.status === 'PENDING',
      );
      if (openRequests.length > 0) {
        const event = await this.recordChangeEvent({
          hospitalId,
          gateKey,
          packageId,
          changeType: 'REQUIRED_EVIDENCE_MISSING',
          severity: 'HIGH',
          previousStateJson: JSON.stringify({ openRequestCount: 0 }),
          currentStateJson: JSON.stringify({ openRequestCount: openRequests.length }),
        });
        changeEvents.push(event);
      }
    }

    // Evaluate safety freeze if critical events exist
    const hasCritical = changeEvents.some((e) => e.severity === 'CRITICAL');
    if (hasCritical) {
      await this.evaluateSafetyFreeze(hospitalId);
    }

    await this.logAudit('GOVERNANCE_EVIDENCE_CHANGE_DETECTED', { hospitalId, detectedCount: changeEvents.length, hasCritical }, 'SYSTEM');

    return {
      hospitalId,
      detectedEvents: changeEvents,
      hasCritical,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Idempotently records a change event.
   */
  private async recordChangeEvent(params: {
    hospitalId: string;
    gateKey: string;
    packageId?: string | null;
    changeType: string;
    severity: ChangeSeverity;
    previousStateJson?: string;
    currentStateJson?: string;
  }) {
    const deduplicationKey = `${params.hospitalId}_${params.gateKey}_${params.changeType}_${params.packageId || 'none'}`;

    const existing = await this.prisma.governanceEvidenceChangeEvent.findUnique({
      where: { deduplicationKey },
    });

    if (existing) {
      return existing;
    }

    const event = await this.prisma.governanceEvidenceChangeEvent.create({
      data: {
        hospitalId: params.hospitalId,
        gateKey: params.gateKey,
        packageId: params.packageId || null,
        changeType: params.changeType,
        severity: params.severity,
        previousStateJson: params.previousStateJson || null,
        currentStateJson: params.currentStateJson || null,
        deduplicationKey,
        status: 'ACTIVE',
        detectedBy: 'SYSTEM',
      },
    });

    // Mark affected ledger entry as REQUIRES_REVALIDATION
    const ledgerEntry = await this.prisma.governanceDecisionLedgerEntry.findFirst({
      where: { hospitalId: params.hospitalId, gateKey: params.gateKey },
    });
    if (ledgerEntry) {
      await this.prisma.governanceDecisionLedgerEntry.update({
        where: { id: ledgerEntry.id },
        data: { revalidationStatus: 'REQUIRES_REVALIDATION' },
      });
    }

    return event;
  }

  /**
   * Triggers a scoped safety freeze for critical evidence integrity failures.
   */
  async evaluateSafetyFreeze(hospitalId: string, affectedGateKey?: string, reason?: string) {
    const existingFreeze = await this.prisma.governanceSafetyFreeze.findFirst({
      where: { hospitalId, isFrozen: true, affectedGateKey: affectedGateKey || null },
    });

    if (existingFreeze) {
      return existingFreeze;
    }

    const freeze = await this.prisma.governanceSafetyFreeze.create({
      data: {
        hospitalId,
        freezeScope: affectedGateKey ? 'GATE' : 'PILOT_READINESS',
        affectedGateKey: affectedGateKey || null,
        reason: reason || 'Critical evidence checksum mismatch or integrity invalidation detected.',
        severity: 'CRITICAL',
        isFrozen: true,
        frozenBy: 'SYSTEM',
      },
    });

    await this.logAudit('GOVERNANCE_SAFETY_FREEZE_CREATED', { hospitalId, freezeId: freeze.id, scope: freeze.freezeScope, gateKey: affectedGateKey }, 'SYSTEM');

    return freeze;
  }

  /**
   * Releases a safety freeze following human revalidation.
   */
  async releaseSafetyFreeze(
    hospitalId: string,
    freezeId: string,
    releaseRationale: string,
    userId: string,
    role: string,
    requestHospitalId: string,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role, ['HOSPITAL_ADMIN', 'SYSTEM_ADMIN', 'CLINICAL_GOVERNANCE_OFFICER']);

    if (!releaseRationale || releaseRationale.trim().length === 0) {
      throw new BadRequestException('Explicit human release rationale is required to release a safety freeze.');
    }

    const freeze = await this.prisma.governanceSafetyFreeze.findUnique({
      where: { id: freezeId },
    });

    if (!freeze || freeze.hospitalId !== hospitalId) {
      throw new NotFoundException(`Safety freeze [${freezeId}] not found for hospital [${hospitalId}]`);
    }

    if (!freeze.isFrozen) {
      return freeze; // Idempotent release
    }

    const updated = await this.prisma.governanceSafetyFreeze.update({
      where: { id: freezeId },
      data: {
        isFrozen: false,
        releasedBy: userId,
        releasedAt: new Date(),
        releaseRationale: releaseRationale.trim(),
        auditReference: `REL-${Date.now()}`,
      },
    });

    await this.logAudit('GOVERNANCE_SAFETY_FREEZE_RELEASED', { hospitalId, freezeId, userId, role, releaseRationale }, userId, role);

    return updated;
  }

  /**
   * Revalidates a gate server-side after evidence remediation.
   */
  async revalidateGate(
    hospitalId: string,
    gateKey: M25GateKey,
    rationale: string,
    userId: string,
    role: string,
    requestHospitalId: string,
  ) {
    const requiredRoles = GATE_REQUIRED_ROLES[gateKey] || ['HOSPITAL_ADMIN', 'SYSTEM_ADMIN'];
    this.validateAccess(requestHospitalId, hospitalId, role, requiredRoles);

    if (!rationale || rationale.trim().length === 0) {
      throw new BadRequestException('Explicit human revalidation rationale is required.');
    }

    let ledgerEntry = await this.prisma.governanceDecisionLedgerEntry.findFirst({
      where: { hospitalId, gateKey },
      orderBy: { updatedAt: 'desc' },
    });

    if (!ledgerEntry) {
      throw new NotFoundException(`Governance ledger entry for gate [${gateKey}] not found.`);
    }

    // Perform server-side check of evidence
    const activeEvents = await this.prisma.governanceEvidenceChangeEvent.findMany({
      where: { hospitalId, gateKey, status: 'ACTIVE' },
    });

    const hasCritical = activeEvents.some((e) => e.severity === 'CRITICAL');
    if (hasCritical) {
      throw new BadRequestException(
        `Gate [${gateKey}] has critical unresolved evidence change events. Resolve checksum mismatch before revalidation.`,
      );
    }

    // Resolve active change events
    await this.prisma.governanceEvidenceChangeEvent.updateMany({
      where: { hospitalId, gateKey, status: 'ACTIVE' },
      data: { status: 'RESOLVED' },
    });

    // Update ledger entry to REVALIDATED
    const updatedLedger = await this.prisma.governanceDecisionLedgerEntry.update({
      where: { id: ledgerEntry.id },
      data: {
        revalidationStatus: 'REVALIDATED',
        provenanceValid: true,
        ledgerVersion: ledgerEntry.ledgerVersion + 1,
      },
    });

    // Record revalidation history
    const revalRecord = await this.prisma.governanceRevalidationRecord.create({
      data: {
        hospitalId,
        gateKey,
        reviewId: ledgerEntry.reviewId || null,
        status: 'REVALIDATED',
        requestedBy: userId,
        revalidatedBy: userId,
        revalidatedRole: role,
        outcome: 'SUCCESS',
        revalidationNotes: rationale.trim(),
        revalidatedAt: new Date(),
      },
    });

    await this.logAudit('GOVERNANCE_REVALIDATION_COMPLETED', { hospitalId, gateKey, userId, role, newVersion: updatedLedger.ledgerVersion }, userId, role);

    return {
      gateKey,
      ledgerEntry: updatedLedger,
      revalidationRecord: revalRecord,
      message: `Gate [${gateKey}] successfully revalidated by authorized human reviewer.`,
    };
  }

  /**
   * Retrieves active change events for a hospital.
   */
  async getChangeEvents(hospitalId: string, gateKey?: string) {
    const where: any = { hospitalId };
    if (gateKey) where.gateKey = gateKey;

    return this.prisma.governanceEvidenceChangeEvent.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Retrieves active safety freezes for a hospital.
   */
  async getActiveFreezes(hospitalId: string) {
    return this.prisma.governanceSafetyFreeze.findMany({
      where: { hospitalId, isFrozen: true },
      orderBy: { frozenAt: 'desc' },
    });
  }

  /**
   * Calculates overall readiness impact including change events & safety freezes.
   */
  async getReadinessImpact(
    hospitalId: string,
    userId: string,
    role: string,
    requestHospitalId: string,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const activeFreezes = await this.getActiveFreezes(hospitalId);
    const activeChanges = await this.prisma.governanceEvidenceChangeEvent.findMany({
      where: { hospitalId, status: 'ACTIVE' },
    });

    const ledgerEntries = await this.prisma.governanceDecisionLedgerEntry.findMany({
      where: { hospitalId },
    });

    const revalRequired = ledgerEntries.filter((g) => g.revalidationStatus === 'REQUIRES_REVALIDATION');

    let impactState = 'READY_FOR_HUMAN_ACTIVATION_REVIEW';
    const blockingReasons: string[] = [];

    if (activeFreezes.length > 0) {
      impactState = 'NOT_READY';
      blockingReasons.push(`${activeFreezes.length} active safety freezes in effect.`);
    }

    if (activeChanges.length > 0) {
      impactState = 'REQUIRES_REVALIDATION';
      blockingReasons.push(`${activeChanges.length} active governance evidence change events detected.`);
    }

    if (revalRequired.length > 0) {
      impactState = 'REQUIRES_REVALIDATION';
      blockingReasons.push(`${revalRequired.length} governance gates require server-side revalidation.`);
    }

    await this.logAudit('GOVERNANCE_READINESS_RECALCULATED', { hospitalId, impactState, freezeCount: activeFreezes.length, changeCount: activeChanges.length }, userId, role);

    return {
      hospitalId,
      readinessImpactState: impactState,
      isFrozen: activeFreezes.length > 0,
      activeFreezeCount: activeFreezes.length,
      activeChangeCount: activeChanges.length,
      revalidationRequiredCount: revalRequired.length,
      blockingReasons,
      disclaimer: 'Automated change detection and safety freeze do not constitute governance approval or rejection. Authorized human review remains mandatory.',
      pilotState: 'PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline',
      calculatedAt: new Date().toISOString(),
    };
  }
}
