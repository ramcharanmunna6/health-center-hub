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

export type ImprovementCategory =
  | 'RECURRING_INCIDENT'
  | 'RECURRING_WARNING'
  | 'CAPA_INEFFECTIVENESS'
  | 'CAPA_RECURRENCE'
  | 'SLA_DEGRADATION'
  | 'EVIDENCE_QUALITY'
  | 'EVIDENCE_EXPIRY'
  | 'REVALIDATION_FAILURE'
  | 'CONTROL_FAILURE'
  | 'PROCESS_FRICTION'
  | 'PREVENTIVE_CONTROL_GAP'
  | 'DOCUMENTATION_GAP'
  | 'TRAINING_GAP'
  | 'MONITORING_GAP';

export type PlanStatus =
  | 'PLAN_PROPOSED'
  | 'PLAN_APPROVED'
  | 'IN_PROGRESS'
  | 'AWAITING_REVIEW'
  | 'VALIDATED'
  | 'COMPLETED'
  | 'REJECTED'
  | 'ARCHIVED';

export type ValidationState =
  | 'NOT_VALIDATED'
  | 'VALIDATION_IN_PROGRESS'
  | 'VALIDATED'
  | 'PARTIALLY_VALIDATED'
  | 'FAILED'
  | 'INSUFFICIENT_DATA';

export interface ProposePlanDto {
  hospitalId: string;
  opportunityId?: string;
  governanceGate?: M25GateKey | 'ALL';
  title: string;
  objective: string;
  problemStatement: string;
  category: ImprovementCategory;
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  ownerId?: string;
  ownerRole?: string;
  targetDate: string;
}

export interface RootCauseReviewDto {
  theme: string;
  contributingFactors: string;
  suspectedFactors?: string;
  rejectedHypotheses?: string;
  reviewNotes: string;
}

export interface CreateTaskDto {
  description: string;
  ownerId?: string;
  dueAt: string;
  evidenceRequirement?: string;
}

export interface ValidateControlDto {
  controlName: string;
  baselineMetricValue?: string;
  currentMetricValue?: string;
  observationPeriodDays?: number;
  notes?: string;
}

export interface CreateLessonDto {
  hospitalId: string;
  governanceGate?: M25GateKey | 'ALL';
  title: string;
  lesson: string;
  sourceType: string;
  sourceReference?: string;
  contributingFactors?: string;
  preventiveRecommendation: string;
  applicability?: string;
}

@Injectable()
export class GovernanceImprovementService {
  private readonly logger = new Logger(GovernanceImprovementService.name);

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
        resource: 'GOVERNANCE_CONTINUOUS_IMPROVEMENT',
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
      throw new ForbiddenException('Patients and caregivers cannot access governance continuous improvement planning');
    }

    if (requestHospitalId !== targetHospitalId && role !== 'SYSTEM_ADMIN') {
      throw new ForbiddenException(
        `Cross-hospital governance continuous improvement access denied (${requestHospitalId} -> ${targetHospitalId})`,
      );
    }
  }

  /**
   * Deterministically detect continuous improvement opportunities from historical milestone evidence.
   */
  async detectOpportunities(
    hospitalId: string,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const createdOpportunities: any[] = [];

    // 1. Scan M41 effectiveness assessments for INEFFECTIVE or RECURRENCE_DETECTED
    const ineffectiveAssessments = await this.prisma.governanceCapaEffectivenessAssessment.findMany({
      where: {
        hospitalId,
        OR: [{ assessmentState: 'INEFFECTIVE' }, { assessmentState: 'RECURRENCE_DETECTED' }],
      },
      include: { capa: true },
    });

    for (const ass of ineffectiveAssessments) {
      const dedupKey = `opp:m41:${ass.id}`;
      const existing = await this.prisma.governanceImprovementOpportunity.findUnique({
        where: { deduplicationKey: dedupKey },
      });

      if (!existing) {
        const opp = await this.prisma.governanceImprovementOpportunity.create({
          data: {
            hospitalId,
            governanceGate: ass.capa.governanceGate || 'ALL',
            category: ass.assessmentState === 'INEFFECTIVE' ? 'CAPA_INEFFECTIVENESS' : 'CAPA_RECURRENCE',
            title: `Improvement Opportunity: CAPA Recurrence [${ass.capa.title}]`,
            description: `M41 assessment identified ${ass.assessmentState} for CAPA [${ass.capaId}]. Recurrence count: ${ass.recurrenceCount}.`,
            sourceType: 'M41_EFFECTIVENESS',
            sourceReference: ass.id,
            severity: ass.recurrenceSeverity === 'CRITICAL' || ass.recurrenceSeverity === 'HIGH' ? 'HIGH' : 'MEDIUM',
            deduplicationKey: dedupKey,
            systemicReviewRecommended: ass.recurrenceCount >= 3,
          },
        });
        createdOpportunities.push(opp);
      }
    }

    // 2. Scan M39 active early warnings with CRITICAL or HIGH severity
    const warnings = await this.prisma.governanceEarlyWarning.findMany({
      where: {
        hospitalId,
        severity: { in: ['CRITICAL', 'HIGH'] },
        status: 'ACTIVE',
      },
    });

    for (const w of warnings) {
      const dedupKey = `opp:m39:${w.id}`;
      const existing = await this.prisma.governanceImprovementOpportunity.findUnique({
        where: { deduplicationKey: dedupKey },
      });

      if (!existing) {
        const opp = await this.prisma.governanceImprovementOpportunity.create({
          data: {
            hospitalId,
            governanceGate: w.governanceGate || 'ALL',
            category: w.warningType.includes('EXPIRY') ? 'EVIDENCE_EXPIRY' : 'RECURRING_WARNING',
            title: `Preventive Opportunity: ${w.warningType}`,
            description: `M39 early warning active on gate [${w.governanceGate}]. ${w.recommendedAction}`,
            sourceType: 'M39_EARLY_WARNING',
            sourceReference: w.id,
            severity: w.severity === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
            deduplicationKey: dedupKey,
            systemicReviewRecommended: w.warningType.includes('REPETITION'),
          },
        });
        createdOpportunities.push(opp);
      }
    }

    // 3. Scan M37 incidents for recurring categories
    const incidents = await this.prisma.governanceIncident.findMany({
      where: { hospitalId },
    });

    const categoryCounts: Record<string, number> = {};
    for (const inc of incidents) {
      categoryCounts[inc.category] = (categoryCounts[inc.category] || 0) + 1;
    }

    for (const [cat, count] of Object.entries(categoryCounts)) {
      if (count >= 2) {
        const dedupKey = `opp:m37:cat:${cat}`;
        const existing = await this.prisma.governanceImprovementOpportunity.findUnique({
          where: { deduplicationKey: dedupKey },
        });

        if (!existing) {
          const opp = await this.prisma.governanceImprovementOpportunity.create({
            data: {
              hospitalId,
              governanceGate: 'ALL',
              category: 'RECURRING_INCIDENT',
              title: `Systemic Incident Pattern: ${cat}`,
              description: `Observed ${count} recurring incidents in category [${cat}]. Systematic improvement plan recommended.`,
              sourceType: 'M37_INCIDENT',
              sourceReference: cat,
              severity: count >= 4 ? 'HIGH' : 'MEDIUM',
              deduplicationKey: dedupKey,
              systemicReviewRecommended: count >= 4,
            },
          });
          createdOpportunities.push(opp);
        }
      }
    }

    await this.logAudit(
      'GOVERNANCE_IMPROVEMENT_OPPORTUNITY_CREATED',
      { newOpportunitiesCount: createdOpportunities.length },
      userId,
      role,
    );

    return createdOpportunities;
  }

  /**
   * Submit human root-cause theme review for an improvement opportunity.
   * System does NOT infer blame; human entry is required and audited.
   */
  async recordRootCauseReview(
    opportunityId: string,
    hospitalId: string,
    dto: RootCauseReviewDto,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const opportunity = await this.prisma.governanceImprovementOpportunity.findFirst({
      where: { id: opportunityId, hospitalId },
    });

    if (!opportunity) {
      throw new NotFoundException(`Improvement opportunity [${opportunityId}] not found for hospital [${hospitalId}]`);
    }

    const review = await this.prisma.governanceRootCauseReview.create({
      data: {
        opportunityId,
        hospitalId,
        theme: dto.theme,
        contributingFactors: dto.contributingFactors,
        suspectedFactors: dto.suspectedFactors || null,
        rejectedHypotheses: dto.rejectedHypotheses || null,
        reviewNotes: dto.reviewNotes,
        reviewedBy: userId,
        reviewedRole: role,
      },
    });

    await this.prisma.governanceImprovementOpportunity.update({
      where: { id: opportunityId },
      data: { status: 'ANALYSIS_REQUIRED' },
    });

    await this.logAudit(
      'GOVERNANCE_ROOT_CAUSE_REVIEWED',
      { opportunityId, reviewId: review.id, theme: dto.theme, reviewedBy: userId },
      userId,
      role,
    );

    return review;
  }

  /**
   * Propose a new continuous improvement plan.
   */
  async proposeImprovementPlan(
    dto: ProposePlanDto,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = dto.hospitalId,
  ) {
    this.validateAccess(requestHospitalId, dto.hospitalId, role);

    const targetDateObj = new Date(dto.targetDate);
    if (isNaN(targetDateObj.getTime())) {
      throw new BadRequestException(`Invalid target date format: [${dto.targetDate}]`);
    }

    const plan = await this.prisma.governanceImprovementPlan.create({
      data: {
        hospitalId: dto.hospitalId,
        opportunityId: dto.opportunityId || null,
        governanceGate: dto.governanceGate || 'ALL',
        title: dto.title,
        objective: dto.objective,
        problemStatement: dto.problemStatement,
        category: dto.category,
        priority: dto.priority || 'MEDIUM',
        status: 'PLAN_PROPOSED',
        ownerId: dto.ownerId || null,
        ownerRole: dto.ownerRole || null,
        proposedById: userId,
        proposedByRole: role,
        targetDate: targetDateObj,
      },
    });

    if (dto.opportunityId) {
      await this.prisma.governanceImprovementOpportunity.update({
        where: { id: dto.opportunityId },
        data: { status: 'PLAN_PROPOSED' },
      });
    }

    await this.logAudit(
      'GOVERNANCE_IMPROVEMENT_PLAN_CREATED',
      { planId: plan.id, title: dto.title, category: dto.category },
      userId,
      role,
    );

    return plan;
  }

  /**
   * Human approval of improvement plan (`PLAN_APPROVED`).
   * Enforces Separation of Duties: Plan proposer CANNOT approve their own plan.
   */
  async approveImprovementPlan(
    planId: string,
    hospitalId: string,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const plan = await this.prisma.governanceImprovementPlan.findFirst({
      where: { id: planId, hospitalId },
    });

    if (!plan) {
      throw new NotFoundException(`Improvement plan [${planId}] not found for hospital [${hospitalId}]`);
    }

    // Separation of duties guard
    if (plan.proposedById === userId) {
      throw new ForbiddenException(
        `Separation of duties violation: Improvement plan proposer [${userId}] cannot approve their own proposed plan`,
      );
    }

    const updatedPlan = await this.prisma.governanceImprovementPlan.update({
      where: { id: planId },
      data: {
        status: 'PLAN_APPROVED',
        approvedById: userId,
        approvedByRole: role,
        approvedAt: new Date(),
        version: { increment: 1 },
      },
    });

    if (plan.opportunityId) {
      await this.prisma.governanceImprovementOpportunity.update({
        where: { id: plan.opportunityId },
        data: { status: 'PLAN_APPROVED' },
      });
    }

    await this.logAudit(
      'GOVERNANCE_IMPROVEMENT_PLAN_APPROVED',
      { planId, approvedBy: userId, title: plan.title },
      userId,
      role,
    );

    return updatedPlan;
  }

  /**
   * Reject an improvement plan.
   */
  async rejectImprovementPlan(
    planId: string,
    hospitalId: string,
    rejectionReason: string,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const plan = await this.prisma.governanceImprovementPlan.findFirst({
      where: { id: planId, hospitalId },
    });

    if (!plan) {
      throw new NotFoundException(`Improvement plan [${planId}] not found`);
    }

    const updated = await this.prisma.governanceImprovementPlan.update({
      where: { id: planId },
      data: {
        status: 'REJECTED',
        rejectionReason,
        version: { increment: 1 },
      },
    });

    await this.logAudit('GOVERNANCE_IMPROVEMENT_PLAN_REJECTED', { planId, rejectionReason }, userId, role);

    return updated;
  }

  /**
   * Add a task to an improvement plan.
   */
  async addTaskToPlan(
    planId: string,
    dto: CreateTaskDto,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
  ) {
    const plan = await this.prisma.governanceImprovementPlan.findUnique({
      where: { id: planId },
    });

    if (!plan) {
      throw new NotFoundException(`Improvement plan [${planId}] not found`);
    }

    const dueAtDate = new Date(dto.dueAt);
    if (isNaN(dueAtDate.getTime())) {
      throw new BadRequestException(`Invalid due date: ${dto.dueAt}`);
    }

    const task = await this.prisma.governanceImprovementTask.create({
      data: {
        planId,
        description: dto.description,
        ownerId: dto.ownerId || null,
        dueAt: dueAtDate,
        evidenceRequirement: dto.evidenceRequirement || null,
        status: 'PENDING',
      },
    });

    return task;
  }

  /**
   * Validate a continuous improvement control using empirical pre/post metric evidence.
   */
  async validateControl(
    planId: string,
    hospitalId: string,
    dto: ValidateControlDto,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const plan = await this.prisma.governanceImprovementPlan.findFirst({
      where: { id: planId, hospitalId },
    });

    if (!plan) {
      throw new NotFoundException(`Improvement plan [${planId}] not found for hospital [${hospitalId}]`);
    }

    const baseVal = dto.baselineMetricValue !== undefined ? parseFloat(dto.baselineMetricValue) : null;
    const curVal = dto.currentMetricValue !== undefined ? parseFloat(dto.currentMetricValue) : null;

    let changePercentage: number | null = null;
    let validationState: ValidationState = 'NOT_VALIDATED';

    if (baseVal === null || curVal === null || isNaN(baseVal) || isNaN(curVal)) {
      validationState = 'INSUFFICIENT_DATA';
    } else {
      if (baseVal > 0) {
        changePercentage = Number((((curVal - baseVal) / baseVal) * 100).toFixed(1));
      } else {
        changePercentage = curVal > 0 ? 100.0 : 0.0;
      }

      if (curVal === 0 && baseVal > 0) {
        validationState = 'VALIDATED';
      } else if (curVal < baseVal && curVal > 0) {
        validationState = 'PARTIALLY_VALIDATED';
      } else if (curVal >= baseVal) {
        validationState = 'FAILED';
      }
    }

    const validation = await this.prisma.governanceControlValidation.create({
      data: {
        planId,
        hospitalId,
        controlName: dto.controlName,
        baselineMetricValue: dto.baselineMetricValue || null,
        currentMetricValue: dto.currentMetricValue || null,
        changePercentage,
        observationPeriodDays: dto.observationPeriodDays || 30,
        validationState,
        validatedBy: userId,
        validatedAt: new Date(),
        notes: dto.notes || null,
      },
    });

    const isSuccess = validationState === 'VALIDATED' || validationState === 'PARTIALLY_VALIDATED';
    await this.logAudit(
      isSuccess ? 'GOVERNANCE_CONTROL_VALIDATED' : 'GOVERNANCE_CONTROL_VALIDATION_FAILED',
      { planId, validationId: validation.id, state: validationState, changePercentage },
      userId,
      role,
    );

    if (validationState === 'FAILED') {
      try {
        await this.notificationsService.createNotification({
          userId,
          title: `Control Validation Failed: ${dto.controlName}`,
          message: `Control validation failed for plan [${plan.title}]. Baseline: ${dto.baselineMetricValue}, Current: ${dto.currentMetricValue}.`,
          type: 'GOVERNANCE_ALERT',
        });
      } catch (err) {
        this.logger.warn(`Notification error: ${err}`);
      }
    }

    return validation;
  }

  /**
   * Create a draft institutional lesson learned.
   */
  async createInstitutionalLesson(
    dto: CreateLessonDto,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = dto.hospitalId,
  ) {
    this.validateAccess(requestHospitalId, dto.hospitalId, role);

    const lesson = await this.prisma.governanceInstitutionalLesson.create({
      data: {
        hospitalId: dto.hospitalId,
        governanceGate: dto.governanceGate || 'ALL',
        title: dto.title,
        lesson: dto.lesson,
        sourceType: dto.sourceType,
        sourceReference: dto.sourceReference || null,
        contributingFactors: dto.contributingFactors || null,
        preventiveRecommendation: dto.preventiveRecommendation,
        applicability: dto.applicability || 'GENERAL',
        createdBy: userId,
        status: 'DRAFT',
      },
    });

    await this.logAudit('GOVERNANCE_LESSON_CREATED', { lessonId: lesson.id, title: dto.title }, userId, role);

    return lesson;
  }

  /**
   * Human review of institutional lesson (confirm or reject).
   */
  async reviewInstitutionalLesson(
    lessonId: string,
    hospitalId: string,
    confirm: boolean,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const lesson = await this.prisma.governanceInstitutionalLesson.findFirst({
      where: { id: lessonId, hospitalId },
    });

    if (!lesson) {
      throw new NotFoundException(`Institutional lesson [${lessonId}] not found for hospital [${hospitalId}]`);
    }

    const updatedStatus = confirm ? 'CONFIRMED' : 'REJECTED';

    const updated = await this.prisma.governanceInstitutionalLesson.update({
      where: { id: lessonId },
      data: {
        status: updatedStatus,
        reviewedBy: userId,
      },
    });

    await this.logAudit(
      confirm ? 'GOVERNANCE_LESSON_CONFIRMED' : 'GOVERNANCE_LESSON_REJECTED',
      { lessonId, status: updatedStatus, reviewedBy: userId },
      userId,
      role,
    );

    return updated;
  }

  /**
   * Executive overview metrics for continuous improvement planning.
   */
  async getOverview(
    hospitalId: string,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const [opportunities, plans, validations, lessons] = await Promise.all([
      this.prisma.governanceImprovementOpportunity.findMany({ where: { hospitalId } }),
      this.prisma.governanceImprovementPlan.findMany({ where: { hospitalId } }),
      this.prisma.governanceControlValidation.findMany({ where: { hospitalId } }),
      this.prisma.governanceInstitutionalLesson.findMany({ where: { hospitalId } }),
    ]);

    const totalOpportunities = opportunities.length;
    const activePlans = plans.filter((p) => p.status === 'PLAN_APPROVED' || p.status === 'IN_PROGRESS').length;
    const awaitingApproval = plans.filter((p) => p.status === 'PLAN_PROPOSED').length;
    const inProgressPlans = plans.filter((p) => p.status === 'IN_PROGRESS').length;
    const awaitingValidation = validations.filter((v) => v.validationState === 'NOT_VALIDATED' || v.validationState === 'VALIDATION_IN_PROGRESS').length;
    const validatedControls = validations.filter((v) => v.validationState === 'VALIDATED').length;
    const failedControls = validations.filter((v) => v.validationState === 'FAILED').length;
    const confirmedLessons = lessons.filter((l) => l.status === 'CONFIRMED').length;

    return {
      hospitalId,
      totalOpportunities,
      activePlans,
      awaitingApproval,
      inProgressPlans,
      awaitingValidation,
      validatedControls,
      failedControls,
      confirmedLessons,
      disclaimer: 'Continuous improvement evidence is advisory and does not constitute governance approval or pilot activation.',
    };
  }

  /**
   * Top recurring root-cause themes.
   */
  async getRecurringThemes(
    hospitalId: string,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const reviews = await this.prisma.governanceRootCauseReview.findMany({
      where: { hospitalId },
      include: { opportunity: true },
      orderBy: { createdAt: 'desc' },
    });

    const themeMap: Record<string, { theme: string; occurrences: number; lastSeen: Date; severity: string; activePlanStatus?: string }> = {};

    for (const rev of reviews) {
      if (!themeMap[rev.theme]) {
        themeMap[rev.theme] = {
          theme: rev.theme,
          occurrences: 0,
          lastSeen: rev.createdAt,
          severity: rev.opportunity.severity,
          activePlanStatus: rev.opportunity.status,
        };
      }
      themeMap[rev.theme].occurrences += 1;
    }

    return Object.values(themeMap);
  }

  /**
   * 5-Gate Improvement Matrix view.
   */
  async getFiveGateMatrix(
    hospitalId: string,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const [opps, plans, lessons] = await Promise.all([
      this.prisma.governanceImprovementOpportunity.findMany({ where: { hospitalId } }),
      this.prisma.governanceImprovementPlan.findMany({ where: { hospitalId }, include: { validations: true } }),
      this.prisma.governanceInstitutionalLesson.findMany({ where: { hospitalId } }),
    ]);

    const matrix: Record<string, { gate: string; opportunities: number; activePlans: number; completedPlans: number; validatedControls: number; confirmedLessons: number }> = {};

    for (const gateKey of M25_GOVERNANCE_GATES) {
      matrix[gateKey] = {
        gate: gateKey,
        opportunities: 0,
        activePlans: 0,
        completedPlans: 0,
        validatedControls: 0,
        confirmedLessons: 0,
      };
    }

    for (const opp of opps) {
      const gateKey = opp.governanceGate !== 'ALL' && M25_GOVERNANCE_GATES.includes(opp.governanceGate as M25GateKey)
        ? opp.governanceGate
        : 'EXECUTIVE_SPONSOR';
      if (matrix[gateKey]) matrix[gateKey].opportunities += 1;
    }

    for (const plan of plans) {
      const gateKey = plan.governanceGate !== 'ALL' && M25_GOVERNANCE_GATES.includes(plan.governanceGate as M25GateKey)
        ? plan.governanceGate
        : 'EXECUTIVE_SPONSOR';
      if (matrix[gateKey]) {
        if (plan.status === 'PLAN_APPROVED' || plan.status === 'IN_PROGRESS') matrix[gateKey].activePlans += 1;
        if (plan.status === 'COMPLETED' || plan.status === 'VALIDATED') matrix[gateKey].completedPlans += 1;
        const validCount = plan.validations.filter((v) => v.validationState === 'VALIDATED').length;
        matrix[gateKey].validatedControls += validCount;
      }
    }

    for (const lesson of lessons) {
      const gateKey = lesson.governanceGate !== 'ALL' && M25_GOVERNANCE_GATES.includes(lesson.governanceGate as M25GateKey)
        ? lesson.governanceGate
        : 'EXECUTIVE_SPONSOR';
      if (matrix[gateKey] && lesson.status === 'CONFIRMED') {
        matrix[gateKey].confirmedLessons += 1;
      }
    }

    return Object.values(matrix);
  }

  /**
   * Generate AI continuous improvement planning executive summary.
   */
  async getAiSummary(
    hospitalId: string,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const overview = await this.getOverview(hospitalId, role, requestHospitalId);

    const summaryText = `[AI-GENERATED — HUMAN REVIEW REQUIRED]
Governance Continuous Improvement & Institutional Learning Summary for Hospital [${hospitalId}]:
- Total Opportunities Identified: ${overview.totalOpportunities}
- Active Improvement Plans: ${overview.activePlans} (${overview.awaitingApproval} awaiting human approval)
- Validated Controls: ${overview.validatedControls} (${overview.failedControls} failed validations)
- Confirmed Institutional Lessons: ${overview.confirmedLessons}
Key Advisory Recommendation: Maintain human review on all proposed improvement plans and control validations.
Note: Continuous improvement evidence is advisory and does not constitute governance gate approval or pilot activation.`;

    return {
      hospitalId,
      aiSummary: summaryText,
      tag: '[AI-GENERATED — HUMAN REVIEW REQUIRED]',
      generatedAt: new Date(),
    };
  }

  async getOpportunities(hospitalId: string, role: string = 'SYSTEM_ADMIN', requestHospitalId: string = hospitalId) {
    this.validateAccess(requestHospitalId, hospitalId, role);
    return this.prisma.governanceImprovementOpportunity.findMany({ where: { hospitalId }, orderBy: { createdAt: 'desc' } });
  }

  async getPlans(hospitalId: string, role: string = 'SYSTEM_ADMIN', requestHospitalId: string = hospitalId) {
    this.validateAccess(requestHospitalId, hospitalId, role);
    return this.prisma.governanceImprovementPlan.findMany({ where: { hospitalId }, include: { tasks: true, validations: true }, orderBy: { createdAt: 'desc' } });
  }

  async getPlanById(planId: string, hospitalId: string, role: string = 'SYSTEM_ADMIN', requestHospitalId: string = hospitalId) {
    this.validateAccess(requestHospitalId, hospitalId, role);
    const plan = await this.prisma.governanceImprovementPlan.findFirst({ where: { id: planId, hospitalId }, include: { tasks: true, validations: true, opportunity: true } });
    if (!plan) throw new NotFoundException(`Plan [${planId}] not found`);
    return plan;
  }

  async getControls(hospitalId: string, role: string = 'SYSTEM_ADMIN', requestHospitalId: string = hospitalId) {
    this.validateAccess(requestHospitalId, hospitalId, role);
    return this.prisma.governanceControlValidation.findMany({ where: { hospitalId }, include: { plan: true }, orderBy: { createdAt: 'desc' } });
  }

  async getLessons(hospitalId: string, role: string = 'SYSTEM_ADMIN', requestHospitalId: string = hospitalId) {
    this.validateAccess(requestHospitalId, hospitalId, role);
    return this.prisma.governanceInstitutionalLesson.findMany({ where: { hospitalId }, orderBy: { createdAt: 'desc' } });
  }
}
