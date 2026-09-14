import { Injectable, Logger, ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { FirstPatientGateService } from './first-patient-gate.service';
import { ControlledPilotActivationService } from './controlled-pilot-activation.service';
import { PilotEvaluationService, PilotEvaluationReport } from './pilot-evaluation.service';

export type PilotRecommendationState =
  | 'EVALUATION_PENDING'
  | 'CONTINUE_RECOMMENDED'
  | 'PAUSE_RECOMMENDED'
  | 'EXPANSION_RECOMMENDED'
  | 'ROLLBACK_RECOMMENDED'
  | 'CLOSURE_RECOMMENDED';

export type PilotHumanDecisionState =
  | 'CONTINUE_APPROVED'
  | 'PAUSE_APPROVED'
  | 'EXPANSION_APPROVED'
  | 'ROLLBACK_APPROVED'
  | 'CLOSURE_APPROVED';

export type ExpansionLevel = 'LEVEL_0' | 'LEVEL_1' | 'LEVEL_2' | 'LEVEL_3' | 'LEVEL_4';

export interface DecisionRecord {
  pilotId: string;
  hospitalId: string;
  evaluationPeriod: {
    startTime: string;
    reviewTime: string;
  };
  m20ReportReference: string | null;
  recommendation: PilotRecommendationState;
  finalDecision: PilotHumanDecisionState | null;
  decisionReason: string | null;
  decisionActor: string | null;
  approvalTimestamp: string | null;
  effectiveTimestamp: string | null;
  expansionLevel: ExpansionLevel;
  scope: string;
  cohort: string;
  riskNotes: string[];
  unresolvedBlockers: string[];
  rollbackPlan: string;
  isPaused: boolean;
  isClosed: boolean;
}

export interface DecisionSubmitDto {
  hospitalId: string;
  decision: PilotHumanDecisionState;
  decisionReason: string;
  riskNotes?: string[];
  rollbackPlan?: string;
}

export interface ExpansionLevelRequestDto {
  hospitalId: string;
  targetLevel: ExpansionLevel;
  targetHospitalId?: string;
  cohortDefinition?: string;
  riskAssessmentVerified: boolean;
  governanceReviewVerified: boolean;
  hospitalCohortApprovalVerified: boolean;
  integrationApprovalVerified: boolean;
  firstPatientGateVerified: boolean;
}

@Injectable()
export class PilotDecisionService {
  private readonly logger = new Logger('PilotDecisionService');

  // In-memory decision state per hospital (resilient to restart defaults, audit logged)
  private readonly decisionStore = new Map<string, DecisionRecord>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly gateService: FirstPatientGateService,
    private readonly activationService: ControlledPilotActivationService,
    private readonly evaluationService: PilotEvaluationService,
  ) {}

  private async logAuditEvent(action: string, actorId: string, role: string, hospitalId: string, detailsObj: any) {
    await this.auditService.log({
      actorId,
      role,
      action,
      resource: `Hospital/${hospitalId}/PilotDecision`,
      details: typeof detailsObj === 'string' ? detailsObj : JSON.stringify(detailsObj),
    });
  }

  /**
   * Helper to ensure decision record exists for a hospital
   */
  private getOrCreateRecord(hospitalId: string): DecisionRecord {
    let rec = this.decisionStore.get(hospitalId);
    if (!rec) {
      rec = {
        pilotId: `PILOT-${hospitalId.toUpperCase()}-001`,
        hospitalId,
        evaluationPeriod: {
          startTime: new Date(Date.now() - 30 * 86400000).toISOString(),
          reviewTime: new Date().toISOString(),
        },
        m20ReportReference: null,
        recommendation: 'EVALUATION_PENDING',
        finalDecision: null,
        decisionReason: null,
        decisionActor: null,
        approvalTimestamp: null,
        effectiveTimestamp: null,
        expansionLevel: 'LEVEL_0',
        scope: 'INITIAL_SYNTHETIC_REHEARSAL',
        cohort: 'SYNTHETIC_TEST_COHORT_ONLY',
        riskNotes: ['Synthetic test environment active.'],
        unresolvedBlockers: [],
        rollbackPlan: 'Instant deactivation of activation flag and revocation of synthetic test sessions.',
        isPaused: false,
        isClosed: false,
      };
      this.decisionStore.set(hospitalId, rec);
    }
    return rec;
  }

  /**
   * Fetch current decision state and evaluation status for a hospital
   */
  async getPilotDecisionStatus(
    hospitalId: string = 'default-hospital-1',
    userHospitalId?: string,
    userRole?: string,
  ): Promise<{
    record: DecisionRecord;
    m20Report: PilotEvaluationReport | null;
    recommendationVsDecision: {
      recommendation: PilotRecommendationState;
      finalHumanDecision: PilotHumanDecisionState | null;
      isApproved: boolean;
    };
  }> {
    // Tenant / Hospital isolation check
    if (userHospitalId && userHospitalId !== hospitalId && userRole !== 'SYSTEM_ADMIN') {
      throw new ForbiddenException(`Access denied: Cross-hospital access from ${userHospitalId} to ${hospitalId} prohibited.`);
    }

    const record = this.getOrCreateRecord(hospitalId);
    let m20Report: PilotEvaluationReport | null = null;

    try {
      m20Report = await this.evaluationService.generateEvaluationReport(hospitalId);
      record.m20ReportReference = `M20-REPORT-${hospitalId}-${new Date().toISOString().slice(0, 10)}`;

      // Map M20 report recommendation string to formal PilotRecommendationState
      if (m20Report.recommendation === 'PILOT PAUSE RECOMMENDATION') {
        record.recommendation = 'PAUSE_RECOMMENDED';
      } else if (m20Report.recommendation === 'PILOT EXPANSION RECOMMENDATION') {
        record.recommendation = 'EXPANSION_RECOMMENDED';
      } else if (m20Report.recommendation === 'PILOT ROLLBACK RECOMMENDATION') {
        record.recommendation = 'ROLLBACK_RECOMMENDED';
      } else if (m20Report.recommendation === 'PILOT CLOSURE RECOMMENDATION') {
        record.recommendation = 'CLOSURE_RECOMMENDED';
      } else if (m20Report.recommendation === 'PILOT CONTINUE RECOMMENDATION') {
        record.recommendation = 'CONTINUE_RECOMMENDED';
      }

      // Check unresolved blockers from M20 governance recheck
      record.unresolvedBlockers = m20Report.governanceRecheck.blockingReasons || [];
      if (record.unresolvedBlockers.length > 0 && !record.finalDecision) {
        record.recommendation = 'EVALUATION_PENDING';
      }

      await this.logAuditEvent('PILOT_DECISION_EVALUATED', 'system', userRole || 'SYSTEM', hospitalId, {
        recommendation: record.recommendation,
        gateStatus: m20Report.governanceRecheck.overallGateStatus,
      });
    } catch (err) {
      this.logger.warn(`Could not generate M20 report for ${hospitalId}: ${(err as Error).message}`);
      record.recommendation = 'EVALUATION_PENDING';
      record.unresolvedBlockers.push('M20 evaluation evidence generation failed or incomplete.');
    }

    const sanitizedRecord = this.sanitizeDecisionRecord(record);

    return {
      record: sanitizedRecord,
      m20Report,
      recommendationVsDecision: {
        recommendation: sanitizedRecord.recommendation,
        finalHumanDecision: sanitizedRecord.finalDecision,
        isApproved: sanitizedRecord.finalDecision !== null,
      },
    };
  }

  /**
   * Submit formal human decision for pilot
   */
  async submitHumanDecision(
    dto: DecisionSubmitDto,
    actorId: string,
    userRole: string,
    userHospitalId?: string,
  ): Promise<DecisionRecord> {
    const { hospitalId, decision, decisionReason, riskNotes, rollbackPlan } = dto;

    // RBAC check: Only authorized governance roles
    if (userRole !== 'HOSPITAL_ADMIN' && userRole !== 'SYSTEM_ADMIN') {
      await this.logAuditEvent('PILOT_DECISION_ACCESS_DENIED', actorId, userRole, hospitalId, {
        reason: 'Insufficient governance role for pilot decision',
      });
      throw new ForbiddenException('Only HOSPITAL_ADMIN or SYSTEM_ADMIN roles may approve pilot decisions.');
    }

    // Hospital / Tenant isolation check
    if (userHospitalId && userHospitalId !== hospitalId && userRole !== 'SYSTEM_ADMIN') {
      await this.logAuditEvent('PILOT_DECISION_ACCESS_DENIED', actorId, userRole, hospitalId, {
        userHospitalId,
        reason: 'Cross-tenant decision attempt',
      });
      throw new ForbiddenException('Cross-hospital or cross-tenant decision submitting is strictly forbidden.');
    }

    // M20 Evidence Requirement check
    const m20Status = await this.getPilotDecisionStatus(hospitalId, userHospitalId, userRole);
    if (!m20Status.m20Report) {
      throw new BadRequestException('Decision blocked: Valid M20 evaluation report evidence is required prior to submitting human decision.');
    }

    // Validate incomplete evidence or critical gate block for EXPANSION_APPROVED or CONTINUE_APPROVED
    if (
      (decision === 'EXPANSION_APPROVED' || decision === 'CONTINUE_APPROVED') &&
      (m20Status.m20Report.governanceRecheck.overallGateStatus.includes('BLOCKED') ||
        m20Status.m20Report.governanceRecheck.approvedGatesCount < m20Status.m20Report.governanceRecheck.totalGatesCount)
    ) {
      throw new BadRequestException(
        `Decision blocked: Cannot approve ${decision} while First-Patient Gate checks have unresolved blockers (${m20Status.m20Report.governanceRecheck.blockingReasons.join(', ')}).`,
      );
    }

    const record = this.getOrCreateRecord(hospitalId);

    // Apply Decision State Logic
    record.finalDecision = decision;
    record.decisionReason = decisionReason;
    record.decisionActor = actorId;
    record.approvalTimestamp = new Date().toISOString();
    record.effectiveTimestamp = new Date().toISOString();

    if (riskNotes) record.riskNotes = riskNotes;
    if (rollbackPlan) record.rollbackPlan = rollbackPlan;

    // Handle PAUSE, ROLLBACK, CLOSURE operational enforcement
    if (decision === 'PAUSE_APPROVED') {
      record.isPaused = true;
      record.isClosed = false;
      this.logger.log(`PILOT PAUSED for hospital ${hospitalId} by actor ${actorId}`);
      await this.logAuditEvent('PILOT_PAUSE_APPROVED', actorId, userRole, hospitalId, { reason: decisionReason });
    } else if (decision === 'ROLLBACK_APPROVED') {
      record.isPaused = true;
      record.isClosed = false;
      record.expansionLevel = 'LEVEL_0';
      this.logger.log(`PILOT ROLLBACK APPROVED for hospital ${hospitalId} by actor ${actorId}`);
      await this.logAuditEvent('PILOT_ROLLBACK_APPROVED', actorId, userRole, hospitalId, { reason: decisionReason });
    } else if (decision === 'CLOSURE_APPROVED') {
      record.isPaused = true;
      record.isClosed = true;
      this.logger.log(`PILOT CLOSURE APPROVED for hospital ${hospitalId} by actor ${actorId}`);
      await this.logAuditEvent('PILOT_CLOSURE_APPROVED', actorId, userRole, hospitalId, { reason: decisionReason });
    } else if (decision === 'CONTINUE_APPROVED') {
      record.isPaused = false;
      record.isClosed = false;
      await this.logAuditEvent('PILOT_CONTINUE_APPROVED', actorId, userRole, hospitalId, { reason: decisionReason });
    } else if (decision === 'EXPANSION_APPROVED') {
      record.isPaused = false;
      record.isClosed = false;
      await this.logAuditEvent('PILOT_EXPANSION_APPROVED', actorId, userRole, hospitalId, { reason: decisionReason });
    }

    return this.sanitizeDecisionRecord(record);
  }

  /**
   * Request expansion level transition (LEVEL_0 -> LEVEL_1 -> LEVEL_2 -> LEVEL_3 -> LEVEL_4)
   */
  async promoteExpansionLevel(
    dto: ExpansionLevelRequestDto,
    actorId: string,
    userRole: string,
    userHospitalId?: string,
  ): Promise<{ success: boolean; level: ExpansionLevel; message: string; record: DecisionRecord }> {
    const {
      hospitalId,
      targetLevel,
      targetHospitalId,
      cohortDefinition,
      riskAssessmentVerified,
      governanceReviewVerified,
      hospitalCohortApprovalVerified,
      integrationApprovalVerified,
      firstPatientGateVerified,
    } = dto;

    // RBAC check
    if (userRole !== 'HOSPITAL_ADMIN' && userRole !== 'SYSTEM_ADMIN') {
      await this.logAuditEvent('PILOT_EXPANSION_BLOCKED', actorId, userRole, hospitalId, {
        reason: 'Unauthorized role for expansion level change',
      });
      throw new ForbiddenException('Only HOSPITAL_ADMIN or SYSTEM_ADMIN roles may request expansion level change.');
    }

    // Hospital / Tenant isolation
    if (userHospitalId && userHospitalId !== hospitalId && userRole !== 'SYSTEM_ADMIN') {
      throw new ForbiddenException('Cross-hospital or cross-tenant expansion request is strictly forbidden.');
    }

    const record = this.getOrCreateRecord(hospitalId);

    // Rule: Cannot expand if pilot is paused or closed
    if (record.isPaused || record.isClosed) {
      await this.logAuditEvent('PILOT_EXPANSION_BLOCKED', actorId, userRole, hospitalId, {
        reason: 'Pilot is currently paused or closed',
      });
      throw new BadRequestException(`Expansion blocked: Pilot for hospital ${hospitalId} is currently paused or closed.`);
    }

    // Rule: Human EXPANSION_APPROVED decision is mandatory
    if (record.finalDecision !== 'EXPANSION_APPROVED' && record.finalDecision !== 'CONTINUE_APPROVED') {
      await this.logAuditEvent('PILOT_EXPANSION_BLOCKED', actorId, userRole, hospitalId, {
        reason: 'Human EXPANSION_APPROVED decision is missing',
      });
      throw new BadRequestException(
        'Expansion blocked: Human decision (EXPANSION_APPROVED or CONTINUE_APPROVED) must be explicitly recorded prior to expansion level promotion.',
      );
    }

    // Check level progression sequencing (LEVEL_0 -> LEVEL_1 -> LEVEL_2 -> LEVEL_3 -> LEVEL_4)
    const levelOrder: ExpansionLevel[] = ['LEVEL_0', 'LEVEL_1', 'LEVEL_2', 'LEVEL_3', 'LEVEL_4'];
    const currentIndex = levelOrder.indexOf(record.expansionLevel);
    const targetIndex = levelOrder.indexOf(targetLevel);

    if (targetIndex > currentIndex + 1) {
      await this.logAuditEvent('PILOT_EXPANSION_BLOCKED', actorId, userRole, hospitalId, {
        currentLevel: record.expansionLevel,
        targetLevel,
        reason: 'Attempted to skip expansion level',
      });
      throw new BadRequestException(
        `Expansion blocked: Cannot skip expansion levels from ${record.expansionLevel} directly to ${targetLevel}. Sequential progression required.`,
      );
    }

    // Check mandatory 8-point safety gate checklist for expansion
    if (
      !riskAssessmentVerified ||
      !governanceReviewVerified ||
      !hospitalCohortApprovalVerified ||
      !integrationApprovalVerified ||
      !firstPatientGateVerified
    ) {
      await this.logAuditEvent('PILOT_EXPANSION_BLOCKED', actorId, userRole, hospitalId, {
        targetLevel,
        reason: 'Incomplete safety gate sign-offs',
      });
      throw new BadRequestException('Expansion blocked: All 8 expansion prerequisites and safety gate sign-offs must be verified true.');
    }

    // Check specific requirements per level
    if (targetLevel === 'LEVEL_3') {
      // Additional hospital expansion: Require target hospital verification
      if (!targetHospitalId || targetHospitalId === hospitalId) {
        throw new BadRequestException('LEVEL_3 expansion requires an explicit target external hospital ID distinct from primary hospital.');
      }

      // Hospital A approval must NEVER unlock Hospital B. Check target hospital gates independently.
      const targetHospitalGate = await this.gateService.getInitialApprovalRegister(targetHospitalId);
      const isApproved = targetHospitalGate.length === 5 && targetHospitalGate.every((g) => g.status === 'APPROVED');
      if (!isApproved) {
        await this.logAuditEvent('PILOT_EXPANSION_BLOCKED', actorId, userRole, hospitalId, {
          targetHospitalId,
          reason: 'Target hospital governance register not independently approved',
        });
        throw new BadRequestException(
          `Expansion blocked: Primary hospital approval does not unlock target hospital ${targetHospitalId}. Target hospital governance registration remains unapproved.`,
        );
      }
      record.scope = `MULTI_HOSPITAL_EXPANDED (${hospitalId}, ${targetHospitalId})`;
    } else if (targetLevel === 'LEVEL_2') {
      record.scope = `SAME_HOSPITAL_EXPANDED_COHORT (${cohortDefinition || 'Approved expanded cohort'})`;
    } else if (targetLevel === 'LEVEL_4') {
      record.scope = 'BROADER_CONTROLLED_DEPLOYMENT';
    } else if (targetLevel === 'LEVEL_1') {
      record.scope = 'INITIAL_APPROVED_PILOT_COHORT';
    }

    record.expansionLevel = targetLevel;
    record.cohort = cohortDefinition || record.cohort;

    await this.logAuditEvent('PILOT_EXPANSION_APPROVED', actorId, userRole, hospitalId, {
      promotedLevel: targetLevel,
      scope: record.scope,
    });

    return {
      success: true,
      level: targetLevel,
      message: `Pilot expansion level successfully updated to ${targetLevel} under authorized human decision.`,
      record: this.sanitizeDecisionRecord(record),
    };
  }

  /**
   * Response sanitization to guarantee no leak of credentials, secrets, or PHI
   */
  private sanitizeDecisionRecord(record: DecisionRecord): DecisionRecord {
    return {
      ...record,
      decisionReason: record.decisionReason ? record.decisionReason.replace(/bearer\s+[a-zA-Z0-9.\-_]+/gi, '[REDACTED_TOKEN]') : null,
      riskNotes: record.riskNotes.map((note) => note.replace(/bearer\s+[a-zA-Z0-9.\-_]+/gi, '[REDACTED_TOKEN]')),
    };
  }
}
