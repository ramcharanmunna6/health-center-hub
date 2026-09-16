import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { M25_GOVERNANCE_GATES, M25GateKey } from './governance-incident-response.service';

export type M41AssessmentState =
  | 'NOT_ASSESSED'
  | 'INSUFFICIENT_DATA'
  | 'EFFECTIVE'
  | 'PARTIALLY_EFFECTIVE'
  | 'INEFFECTIVE'
  | 'RECURRENCE_DETECTED'
  | 'SUSTAINED_EFFECTIVENESS';

export type RecurrenceSeverity = 'NONE' | 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';

export type AssessmentTrajectory = 'IMPROVING' | 'STABLE' | 'WORSENING' | 'INSUFFICIENT_DATA';

export type HumanReviewDecision =
  | 'CONFIRM_EFFECTIVE'
  | 'CONFIRM_PARTIALLY_EFFECTIVE'
  | 'CONFIRM_INEFFECTIVE'
  | 'REQUEST_MORE_OBSERVATION'
  | 'REQUEST_NEW_CAPA';

export interface AssessCapaDto {
  baselineWindow?: '7D' | '30D' | '90D';
  observationWindow?: '7D' | '30D' | '60D' | '90D';
}

export interface HumanReviewDto {
  decision: HumanReviewDecision;
  notes?: string;
}

@Injectable()
export class GovernanceCapaEffectivenessService {
  private readonly logger = new Logger(GovernanceCapaEffectivenessService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly envSafetyService: EnvironmentSafetyService,
  ) {}

  private async logAudit(action: string, details: any, actorId: string, role: string = 'SYSTEM') {
    try {
      await this.auditService.log({
        actorId,
        role: role || 'SYSTEM',
        action,
        resource: 'GOVERNANCE_CAPA_EFFECTIVENESS',
        details: typeof details === 'string' ? details : JSON.stringify(details),
      });
    } catch (err) {
      this.logger.warn(`Audit logging warning: ${err}`);
    }
  }

  public validateAccess(
    requestHospitalId: string,
    targetHospitalId: string,
    role: string,
  ): void {
    if (role === 'PATIENT' || role === 'CAREGIVER') {
      throw new ForbiddenException('Patients and caregivers cannot access governance CAPA effectiveness analytics');
    }

    if (requestHospitalId !== targetHospitalId && role !== 'SYSTEM_ADMIN') {
      throw new ForbiddenException(
        `Cross-hospital governance CAPA effectiveness access denied (${requestHospitalId} -> ${targetHospitalId})`,
      );
    }
  }

  private parseDaysFromWindow(winStr: string): number {
    switch (winStr) {
      case '7D':
        return 7;
      case '60D':
        return 60;
      case '90D':
        return 90;
      case '30D':
      default:
        return 30;
    }
  }

  /**
   * Assess CAPA effectiveness deterministically by comparing pre-CAPA vs post-CAPA observable metrics.
   */
  async assessCapaEffectiveness(
    capaId: string,
    hospitalId: string,
    dto: AssessCapaDto = {},
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const capa = await this.prisma.governanceCapa.findFirst({
      where: { id: capaId, hospitalId },
    });

    if (!capa) {
      throw new NotFoundException(`CAPA [${capaId}] not found for hospital [${hospitalId}]`);
    }

    const baselineWin = dto.baselineWindow || '30D';
    const obsWin = dto.observationWindow || '30D';
    const baseDays = this.parseDaysFromWindow(baselineWin);
    const obsDays = this.parseDaysFromWindow(obsWin);

    const completionOrCreationDate = capa.completedAt || capa.createdAt;

    const preStart = new Date(completionOrCreationDate.getTime() - baseDays * 86400 * 1000);
    const preEnd = completionOrCreationDate;

    const postStart = completionOrCreationDate;
    const postEnd = new Date(completionOrCreationDate.getTime() + obsDays * 86400 * 1000);

    let baselineCount = 0;
    let postCount = 0;

    if (capa.sourceType === 'M37_GOVERNANCE_INCIDENT') {
      const preIncidents = await this.prisma.governanceIncident.count({
        where: {
          hospitalId,
          gateKey: capa.governanceGate !== 'ALL' ? capa.governanceGate : undefined,
          createdAt: { gte: preStart, lt: preEnd },
        },
      });
      const postIncidents = await this.prisma.governanceIncident.count({
        where: {
          hospitalId,
          gateKey: capa.governanceGate !== 'ALL' ? capa.governanceGate : undefined,
          createdAt: { gte: postStart, lte: postEnd },
        },
      });
      baselineCount = preIncidents;
      postCount = postIncidents;
    } else if (
      capa.sourceType === 'M36_SAFETY_FREEZE' ||
      capa.sourceType === 'M36_EVIDENCE_CHANGE'
    ) {
      const preEvents = await this.prisma.governanceEvidenceChangeEvent.count({
        where: {
          hospitalId,
          createdAt: { gte: preStart, lt: preEnd },
        },
      });
      const postEvents = await this.prisma.governanceEvidenceChangeEvent.count({
        where: {
          hospitalId,
          createdAt: { gte: postStart, lte: postEnd },
        },
      });
      baselineCount = preEvents;
      postCount = postEvents;
    } else if (capa.sourceType === 'M39_EARLY_WARNING') {
      const preWarnings = await this.prisma.governanceEarlyWarning.count({
        where: {
          hospitalId,
          governanceGate: capa.governanceGate !== 'ALL' ? capa.governanceGate : undefined,
          firstDetectedAt: { gte: preStart, lt: preEnd },
        },
      });
      const postWarnings = await this.prisma.governanceEarlyWarning.count({
        where: {
          hospitalId,
          governanceGate: capa.governanceGate !== 'ALL' ? capa.governanceGate : undefined,
          firstDetectedAt: { gte: postStart, lte: postEnd },
        },
      });
      baselineCount = preWarnings;
      postCount = postWarnings;
    } else {
      const preInc = await this.prisma.governanceIncident.count({
        where: {
          hospitalId,
          gateKey: capa.governanceGate !== 'ALL' ? capa.governanceGate : undefined,
          createdAt: { gte: preStart, lt: preEnd },
        },
      });
      const postInc = await this.prisma.governanceIncident.count({
        where: {
          hospitalId,
          gateKey: capa.governanceGate !== 'ALL' ? capa.governanceGate : undefined,
          createdAt: { gte: postStart, lte: postEnd },
        },
      });
      baselineCount = preInc;
      postCount = postInc;
    }

    let assessmentState: M41AssessmentState = 'NOT_ASSESSED';
    let trajectory: AssessmentTrajectory = 'STABLE';
    let changePercentage: number | null = null;
    let recurrenceCount = postCount;
    let recurrenceSeverity: RecurrenceSeverity = 'NONE';
    let reopenRecommended = false;
    let recommendation = '';

    if (baselineCount === 0 && postCount === 0) {
      assessmentState = 'INSUFFICIENT_DATA';
      trajectory = 'INSUFFICIENT_DATA';
      recommendation = 'Insufficient historical data to establish baseline comparison. Continue monitoring.';
    } else {
      if (baselineCount > 0) {
        changePercentage = Number((((postCount - baselineCount) / baselineCount) * 100).toFixed(1));
      } else {
        changePercentage = postCount > 0 ? 100.0 : 0.0;
      }

      if (postCount > 0) {
        recurrenceCount = postCount;
        if (recurrenceCount === 1) recurrenceSeverity = 'LOW';
        else if (recurrenceCount === 2) recurrenceSeverity = 'MODERATE';
        else if (recurrenceCount <= 4) recurrenceSeverity = 'HIGH';
        else recurrenceSeverity = 'CRITICAL';
      } else {
        recurrenceCount = 0;
        recurrenceSeverity = 'NONE';
      }

      if (changePercentage < 0) {
        trajectory = 'IMPROVING';
      } else if (changePercentage > 0) {
        trajectory = 'WORSENING';
      } else {
        trajectory = 'STABLE';
      }

      const now = new Date();
      const obsDaysPassed = (now.getTime() - completionOrCreationDate.getTime()) / (86400 * 1000);

      if (postCount === 0 && baselineCount > 0) {
        if (obsDaysPassed >= 30) {
          assessmentState = 'SUSTAINED_EFFECTIVENESS';
          recommendation = `Sustained effectiveness confirmed with zero recurrences across ${obsWin} observation window.`;
        } else {
          assessmentState = 'EFFECTIVE';
          recommendation = `Corrective action effective to date with zero recurrences. Continue monitoring to establish sustained status.`;
        }
      } else if (postCount < baselineCount && postCount > 0) {
        assessmentState = 'PARTIALLY_EFFECTIVE';
        reopenRecommended = true;
        recommendation = `Partially effective (${changePercentage}% change). Recurrence detected (${recurrenceCount} occurrences). Review contributing factors under M40.`;
      } else if (postCount >= baselineCount && baselineCount > 0) {
        assessmentState = postCount > baselineCount ? 'INEFFECTIVE' : 'RECURRENCE_DETECTED';
        reopenRecommended = true;
        recommendation = `Ineffective action (${changePercentage}% change). High recurrence detected (${recurrenceCount} occurrences). Human review required and CAPA re-evaluation recommended.`;
      } else if (baselineCount === 0 && postCount > 0) {
        assessmentState = 'RECURRENCE_DETECTED';
        reopenRecommended = true;
        recommendation = `Recurrence detected during observation window (${postCount} occurrences). Re-evaluation recommended.`;
      }
    }

    const assessment = await this.prisma.governanceCapaEffectivenessAssessment.create({
      data: {
        capaId,
        hospitalId,
        baselineWindow: baselineWin,
        observationWindow: obsWin,
        baselineMetricValue: String(baselineCount),
        postMetricValue: String(postCount),
        changePercentage,
        recurrenceCount,
        recurrenceSeverity,
        assessmentState,
        trajectory,
        recommendation,
        reopenRecommended,
        humanDecision: 'PENDING',
      },
    });

    await this.logAudit(
      'GOVERNANCE_CAPA_EFFECTIVENESS_CALCULATED',
      { capaId, assessmentId: assessment.id, state: assessmentState, recurrenceCount, changePercentage },
      userId,
      role,
    );

    if (reopenRecommended || assessmentState === 'INEFFECTIVE' || assessmentState === 'RECURRENCE_DETECTED') {
      try {
        await this.notificationsService.createNotification({
          userId,
          title: `CAPA Effectiveness Alert: ${capa.title}`,
          message: `CAPA [${capa.id}] effectiveness assessment: ${assessmentState}. Recurrence count: ${recurrenceCount}. Human review required.`,
          type: 'GOVERNANCE_ALERT',
        });
      } catch (err) {
        this.logger.warn(`Notification emission warning: ${err}`);
      }
    }

    return assessment;
  }

  /**
   * Submit human review decision for a CAPA effectiveness assessment.
   * Enforces Separation of Duties: CAPA assigned owner CANNOT perform human review on their own CAPA.
   */
  async submitHumanReview(
    capaId: string,
    hospitalId: string,
    dto: HumanReviewDto,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const capa = await this.prisma.governanceCapa.findFirst({
      where: { id: capaId, hospitalId },
    });

    if (!capa) {
      throw new NotFoundException(`CAPA [${capaId}] not found for hospital [${hospitalId}]`);
    }

    if (capa.ownerId && capa.ownerId === userId) {
      throw new ForbiddenException(
        `Separation of duties violation: CAPA owner [${userId}] cannot perform human effectiveness review on their own assigned CAPA`,
      );
    }

    const latestAssessment = await this.prisma.governanceCapaEffectivenessAssessment.findFirst({
      where: { capaId, hospitalId },
      orderBy: { createdAt: 'desc' },
    });

    if (!latestAssessment) {
      throw new BadRequestException(`No effectiveness assessment found for CAPA [${capaId}]. Run assessment first.`);
    }

    const updated = await this.prisma.governanceCapaEffectivenessAssessment.update({
      where: { id: latestAssessment.id },
      data: {
        humanDecision: dto.decision,
        humanNotes: dto.notes || null,
        reviewedBy: userId,
        reviewedRole: role,
        reviewedAt: new Date(),
      },
    });

    const isConfirmed = dto.decision.startsWith('CONFIRM');
    await this.logAudit(
      isConfirmed ? 'GOVERNANCE_CAPA_EFFECTIVENESS_CONFIRMED' : 'GOVERNANCE_CAPA_EFFECTIVENESS_REJECTED',
      { capaId, assessmentId: updated.id, decision: dto.decision, reviewedBy: userId },
      userId,
      role,
    );

    return updated;
  }

  /**
   * Executive overview metrics for continuous improvement.
   */
  async getOverview(
    hospitalId: string,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    await this.logAudit('GOVERNANCE_CAPA_EFFECTIVENESS_VIEWED', { view: 'overview' }, 'SYSTEM', role);

    const assessments = await this.prisma.governanceCapaEffectivenessAssessment.findMany({
      where: { hospitalId },
    });

    const totalEvaluated = assessments.length;
    const effective = assessments.filter((a) => a.assessmentState === 'EFFECTIVE').length;
    const partiallyEffective = assessments.filter((a) => a.assessmentState === 'PARTIALLY_EFFECTIVE').length;
    const ineffective = assessments.filter((a) => a.assessmentState === 'INEFFECTIVE').length;
    const recurrenceDetected = assessments.filter((a) => a.assessmentState === 'RECURRENCE_DETECTED').length;
    const sustainedEffectiveness = assessments.filter((a) => a.assessmentState === 'SUSTAINED_EFFECTIVENESS').length;
    const insufficientData = assessments.filter((a) => a.assessmentState === 'INSUFFICIENT_DATA').length;
    const reviewsRequired = assessments.filter((a) => a.reopenRecommended || a.humanDecision === 'PENDING').length;

    const totalCalculated = effective + partiallyEffective + ineffective + recurrenceDetected + sustainedEffectiveness;
    const effectiveRatePercentage =
      totalCalculated > 0 ? Number((((effective + sustainedEffectiveness) / totalCalculated) * 100).toFixed(1)) : 0;

    return {
      hospitalId,
      totalEvaluated,
      effective,
      partiallyEffective,
      ineffective,
      recurrenceDetected,
      sustainedEffectiveness,
      insufficientData,
      reviewsRequired,
      effectiveRatePercentage,
      disclaimer: 'Effectiveness analytics are operational evidence and do not constitute governance approval.',
    };
  }

  /**
   * 5-Gate Improvement Matrix breakdown.
   */
  async getFiveGateMatrix(
    hospitalId: string,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const capas = await this.prisma.governanceCapa.findMany({
      where: { hospitalId },
      include: {
        effectivenessAssessments: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });

    const matrix: Record<string, { gate: string; totalCapas: number; effective: number; ineffective: number; recurrence: number; reviewRequired: number; trend: string }> = {};

    for (const gateKey of M25_GOVERNANCE_GATES) {
      matrix[gateKey] = {
        gate: gateKey,
        totalCapas: 0,
        effective: 0,
        ineffective: 0,
        recurrence: 0,
        reviewRequired: 0,
        trend: 'STABLE',
      };
    }

    for (const capa of capas) {
      const gateKey = capa.governanceGate !== 'ALL' && M25_GOVERNANCE_GATES.includes(capa.governanceGate as M25GateKey)
        ? capa.governanceGate
        : 'EXECUTIVE_SPONSOR';

      if (matrix[gateKey]) {
        matrix[gateKey].totalCapas += 1;
        const latestAssessment = capa.effectivenessAssessments[0];
        if (latestAssessment) {
          if (latestAssessment.assessmentState === 'EFFECTIVE' || latestAssessment.assessmentState === 'SUSTAINED_EFFECTIVENESS') {
            matrix[gateKey].effective += 1;
          } else if (latestAssessment.assessmentState === 'INEFFECTIVE' || latestAssessment.assessmentState === 'PARTIALLY_EFFECTIVE') {
            matrix[gateKey].ineffective += 1;
          }
          if (latestAssessment.recurrenceCount > 0) {
            matrix[gateKey].recurrence += 1;
          }
          if (latestAssessment.reopenRecommended || latestAssessment.humanDecision === 'PENDING') {
            matrix[gateKey].reviewRequired += 1;
          }
          matrix[gateKey].trend = latestAssessment.trajectory;
        }
      }
    }

    return Object.values(matrix);
  }

  /**
   * Before / After metrics comparison.
   */
  async getBeforeAfterMetrics(
    hospitalId: string,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const assessments = await this.prisma.governanceCapaEffectivenessAssessment.findMany({
      where: { hospitalId },
      include: { capa: true },
      orderBy: { createdAt: 'desc' },
    });

    return assessments.map((a) => ({
      assessmentId: a.id,
      capaId: a.capaId,
      title: a.capa.title,
      governanceGate: a.capa.governanceGate,
      sourceType: a.capa.sourceType,
      baselineWindow: a.baselineWindow,
      observationWindow: a.observationWindow,
      baselineMetricValue: a.baselineMetricValue,
      postMetricValue: a.postMetricValue,
      changePercentage: a.changePercentage,
      recurrenceCount: a.recurrenceCount,
      recurrenceSeverity: a.recurrenceSeverity,
      assessmentState: a.assessmentState,
      trajectory: a.trajectory,
      recommendation: a.recommendation,
      reopenRecommended: a.reopenRecommended,
      humanDecision: a.humanDecision,
      reviewedBy: a.reviewedBy,
      reviewedAt: a.reviewedAt,
    }));
  }

  /**
   * Recurrence monitor listing recurring CAPA root causes.
   */
  async getRecurrenceMonitor(
    hospitalId: string,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const recurringAssessments = await this.prisma.governanceCapaEffectivenessAssessment.findMany({
      where: {
        hospitalId,
        recurrenceCount: { gt: 0 },
      },
      include: { capa: true },
      orderBy: { recurrenceCount: 'desc' },
    });

    return recurringAssessments.map((a) => ({
      id: a.id,
      capaId: a.capaId,
      capaTitle: a.capa.title,
      governanceGate: a.capa.governanceGate,
      sourceType: a.capa.sourceType,
      occurrences: a.recurrenceCount,
      severity: a.recurrenceSeverity,
      lastSeen: a.createdAt,
      reviewRequired: a.reopenRecommended || a.humanDecision === 'PENDING',
      recommendation: a.recommendation,
    }));
  }

  /**
   * Human review queue listing CAPAs requiring continuous improvement review.
   */
  async getReviewQueue(
    hospitalId: string,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const queue = await this.prisma.governanceCapaEffectivenessAssessment.findMany({
      where: {
        hospitalId,
        OR: [
          { reopenRecommended: true },
          { humanDecision: 'PENDING' },
          { assessmentState: 'RECURRENCE_DETECTED' },
          { assessmentState: 'INEFFECTIVE' },
        ],
      },
      include: { capa: true },
      orderBy: { createdAt: 'desc' },
    });

    return queue.map((a) => ({
      assessmentId: a.id,
      capaId: a.capaId,
      capaTitle: a.capa.title,
      capaOwnerId: a.capa.ownerId,
      governanceGate: a.capa.governanceGate,
      assessmentState: a.assessmentState,
      recurrenceCount: a.recurrenceCount,
      recurrenceSeverity: a.recurrenceSeverity,
      trajectory: a.trajectory,
      reopenRecommended: a.reopenRecommended,
      humanDecision: a.humanDecision,
      recommendation: a.recommendation,
      createdAt: a.createdAt,
    }));
  }

  /**
   * Generate AI continuous improvement executive summary.
   */
  async getAiSummary(
    hospitalId: string,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const overview = await this.getOverview(hospitalId, role, requestHospitalId);
    const recurrences = await this.getRecurrenceMonitor(hospitalId, role, requestHospitalId);

    const summaryText = `[AI-GENERATED — HUMAN REVIEW REQUIRED]
Governance CAPA Effectiveness Summary for Hospital [${hospitalId}]:
- Total CAPAs Assessed: ${overview.totalEvaluated}
- Effective / Sustained Rate: ${overview.effectiveRatePercentage}% (${overview.effective + overview.sustainedEffectiveness} CAPAs)
- Recurrence Detected: ${overview.recurrenceDetected} CAPAs
- Ineffective / Partially Effective: ${overview.ineffective + overview.partiallyEffective} CAPAs
- Action Required: ${overview.reviewsRequired} CAPAs require human review.
Key Finding: ${recurrences.length > 0 ? `${recurrences.length} recurring root cause pattern(s) monitored.` : 'No critical recurring risk patterns detected.'}
Note: Effectiveness analytics are operational evidence and do not constitute governance gate approval or pilot activation.`;

    return {
      hospitalId,
      aiSummary: summaryText,
      tag: '[AI-GENERATED — HUMAN REVIEW REQUIRED]',
      generatedAt: new Date(),
    };
  }

  /**
   * Fetch single assessment by CAPA ID.
   */
  async getAssessmentByCapaId(
    capaId: string,
    hospitalId: string,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const assessment = await this.prisma.governanceCapaEffectivenessAssessment.findFirst({
      where: { capaId, hospitalId },
      include: { capa: true },
      orderBy: { createdAt: 'desc' },
    });

    if (!assessment) {
      throw new NotFoundException(`No effectiveness assessment found for CAPA [${capaId}]`);
    }

    return assessment;
  }
}
