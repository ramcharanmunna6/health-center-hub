import { Injectable, ForbiddenException, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';

export interface GovernanceAssuranceOverview {
  totalControls: number;
  healthyControls: number;
  attentionControls: number;
  degradedControls: number;
  failedControls: number;
  notAssessedControls: number;
  openAssuranceGaps: number;
  criticalGaps: number;
  overdueReviews: number;
  evidenceFreshness: {
    current: number;
    dueSoon: number;
    expired: number;
    missing: number;
  };
  maturityBreakdown: Record<string, number>;
  assuranceScore: {
    score: number;
    category: 'EXCELLENT' | 'SATISFACTORY' | 'NEEDS_ATTENTION' | 'CRITICAL_RISK';
    explanation: string;
    components: {
      freshnessWeight: number;
      healthWeight: number;
      validationWeight: number;
      recurrenceWeight: number;
    };
  };
  disclaimer: string;
}

export interface GateAssuranceSummary {
  gate: string;
  totalControls: number;
  healthy: number;
  attentionRequired: number;
  degraded: number;
  failed: number;
  evidenceGaps: number;
  openGaps: number;
  recentCapas: number;
  ineffectiveCapas: number;
  validatedControls: number;
  sustainedControls: number;
  trend: 'IMPROVING' | 'STABLE' | 'DEGRADING' | 'INSUFFICIENT_DATA';
  gateVerificationStatus: string;
}

const DEFAULT_CONTROLS = [
  {
    code: 'CTL-SAFE-01',
    name: 'Clinical Safety Incident Threshold Monitoring',
    description: 'Continuous monitoring of clinical safety telemetry and adverse event rate thresholds.',
    category: 'SAFETY',
    gate: 'CLINICAL_GOVERNANCE',
    criticality: 'CRITICAL',
    targetMaturity: 'LEVEL_4_VALIDATED',
    currentMaturity: 'LEVEL_3_MONITORED',
    reviewIntervalDays: 30,
  },
  {
    code: 'CTL-INT-01',
    name: 'FHIR Interoperability & Identity Link Verification',
    description: 'Deterministic verification of FHIR resource mapping and patient identity cross-referencing.',
    category: 'INTEROPERABILITY',
    gate: 'LEGAL_DSA_DPA',
    criticality: 'HIGH',
    targetMaturity: 'LEVEL_4_VALIDATED',
    currentMaturity: 'LEVEL_3_MONITORED',
    reviewIntervalDays: 30,
  },
  {
    code: 'CTL-COPILOT-01',
    name: 'Clinical Copilot & Care Plan Safety Bounding',
    description: 'Enforcement of consent-bound scopes and prompt injection defense on clinical AI outputs.',
    category: 'CLINICAL',
    gate: 'CLINICAL_GOVERNANCE',
    criticality: 'CRITICAL',
    targetMaturity: 'LEVEL_4_VALIDATED',
    currentMaturity: 'LEVEL_2_IMPLEMENTED',
    reviewIntervalDays: 14,
  },
  {
    code: 'CTL-OPS-01',
    name: 'Hospital Resource & Bed Occupancy Balance Verification',
    description: 'Real-time telemetry tracking bed availability invariants and queue token validation.',
    category: 'OPERATIONAL',
    gate: 'EXECUTIVE_SPONSOR',
    criticality: 'MEDIUM',
    targetMaturity: 'LEVEL_3_MONITORED',
    currentMaturity: 'LEVEL_2_IMPLEMENTED',
    reviewIntervalDays: 30,
  },
  {
    code: 'CTL-GOV-01',
    name: 'Multi-Gate Governance Sign-Off & Approval Ledger Integrity',
    description: 'Cryptographic hash chain verification and separation of duties for gate sign-offs.',
    category: 'GOVERNANCE',
    gate: 'EXECUTIVE_SPONSOR',
    criticality: 'CRITICAL',
    targetMaturity: 'LEVEL_5_SUSTAINED',
    currentMaturity: 'LEVEL_3_MONITORED',
    reviewIntervalDays: 14,
  },
  {
    code: 'CTL-PRIV-01',
    name: 'DPO Data Minimization & Consent Scope Enforcement',
    description: 'Mandatory stripping of direct identifiers and verification of active patient consent.',
    category: 'PRIVACY',
    gate: 'DPO_PRIVACY',
    criticality: 'CRITICAL',
    targetMaturity: 'LEVEL_5_SUSTAINED',
    currentMaturity: 'LEVEL_3_MONITORED',
    reviewIntervalDays: 14,
  },
  {
    code: 'CTL-SEC-01',
    name: 'JWT Authentication & Role-Based Access Boundary Guard',
    description: 'Server-side authorization guards preventing unauthorized privilege escalation.',
    category: 'SECURITY',
    gate: 'DPO_PRIVACY',
    criticality: 'CRITICAL',
    targetMaturity: 'LEVEL_5_SUSTAINED',
    currentMaturity: 'LEVEL_4_VALIDATED',
    reviewIntervalDays: 30,
  },
  {
    code: 'CTL-BACKUP-01',
    name: 'DBA Database Snapshot & Restore Verification',
    description: 'Periodic verification of database backup integrity and disaster recovery runbooks.',
    category: 'BACKUP_RECOVERY',
    gate: 'DBA_BACKUP_RECOVERY',
    criticality: 'HIGH',
    targetMaturity: 'LEVEL_4_VALIDATED',
    currentMaturity: 'LEVEL_3_MONITORED',
    reviewIntervalDays: 30,
  },
  {
    code: 'CTL-EVIDENCE-01',
    name: 'M36 Evidence Freshness & Checksum Integrity Revalidation',
    description: 'Automated 14-day revalidation cycle and safety freeze triggers for checksum mismatch.',
    category: 'EVIDENCE_MANAGEMENT',
    gate: 'ALL',
    criticality: 'CRITICAL',
    targetMaturity: 'LEVEL_4_VALIDATED',
    currentMaturity: 'LEVEL_3_MONITORED',
    reviewIntervalDays: 14,
  },
  {
    code: 'CTL-INC-01',
    name: 'M37 Incident Response & SLA Escalation Monitoring',
    description: 'Tracking incident resolution MTTR/MTTA and SLA breach escalation alerts.',
    category: 'INCIDENT_MANAGEMENT',
    gate: 'ALL',
    criticality: 'HIGH',
    targetMaturity: 'LEVEL_4_VALIDATED',
    currentMaturity: 'LEVEL_3_MONITORED',
    reviewIntervalDays: 14,
  },
  {
    code: 'CTL-CAPA-01',
    name: 'M40 Corrective Action SLA & Separation-of-Duties Verification',
    description: 'Enforcing verification by independent reviewer prior to CAPA closure.',
    category: 'CAPA',
    gate: 'ALL',
    criticality: 'HIGH',
    targetMaturity: 'LEVEL_4_VALIDATED',
    currentMaturity: 'LEVEL_3_MONITORED',
    reviewIntervalDays: 30,
  },
  {
    code: 'CTL-EFFECT-01',
    name: 'M41 CAPA Effectiveness & Recurrence Rate Assessment',
    description: 'Pre/post metric comparative evaluation over 30-day observation windows.',
    category: 'CAPA',
    gate: 'ALL',
    criticality: 'HIGH',
    targetMaturity: 'LEVEL_4_VALIDATED',
    currentMaturity: 'LEVEL_3_MONITORED',
    reviewIntervalDays: 30,
  },
  {
    code: 'CTL-PLAN-01',
    name: 'M42 Continuous Improvement Plan Authorization & Control Validation',
    description: 'Grouping opportunities into root cause themes and validating improvement plans.',
    category: 'GOVERNANCE',
    gate: 'ALL',
    criticality: 'MEDIUM',
    targetMaturity: 'LEVEL_3_MONITORED',
    currentMaturity: 'LEVEL_2_IMPLEMENTED',
    reviewIntervalDays: 30,
  },
  {
    code: 'CTL-AUDIT-01',
    name: 'PHI-Safe Audit Event Ledger Logging',
    description: 'Comprehensive audit logging of all sensitive data access without patient PII exposure.',
    category: 'AUDIT',
    gate: 'DPO_PRIVACY',
    criticality: 'HIGH',
    targetMaturity: 'LEVEL_4_VALIDATED',
    currentMaturity: 'LEVEL_4_VALIDATED',
    reviewIntervalDays: 30,
  },
  {
    code: 'CTL-TRAIN-01',
    name: 'Clinical Staff Protocol & Copilot Safety Training Verification',
    description: 'Tracking clinical staff certification and protocol orientation.',
    category: 'TRAINING',
    gate: 'CLINICAL_GOVERNANCE',
    criticality: 'MEDIUM',
    targetMaturity: 'LEVEL_3_MONITORED',
    currentMaturity: 'LEVEL_2_IMPLEMENTED',
    reviewIntervalDays: 60,
  },
  {
    code: 'CTL-CHG-01',
    name: 'Controlled Software Deployment & Migration Review',
    description: 'Zero-downtime database migration check and version tag verification.',
    category: 'CHANGE_MANAGEMENT',
    gate: 'EXECUTIVE_SPONSOR',
    criticality: 'HIGH',
    targetMaturity: 'LEVEL_4_VALIDATED',
    currentMaturity: 'LEVEL_3_MONITORED',
    reviewIntervalDays: 30,
  },
];

@Injectable()
export class GovernanceAssuranceService {
  private readonly logger = new Logger(GovernanceAssuranceService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private validateRole(role?: string) {
    const forbiddenRoles = ['PATIENT', 'CAREGIVER'];
    if (role && forbiddenRoles.includes(role.toUpperCase())) {
      throw new ForbiddenException(`Access forbidden for role: ${role}`);
    }
  }

  async ensureDefaultControls(hospitalId: string): Promise<void> {
    const existingCount = await this.prisma.governanceControl.count({
      where: { hospitalId },
    });

    if (existingCount === 0) {
      for (const ctrl of DEFAULT_CONTROLS) {
        const nextReview = new Date();
        nextReview.setDate(nextReview.getDate() + ctrl.reviewIntervalDays);

        await this.prisma.governanceControl.create({
          data: {
            hospitalId,
            code: ctrl.code,
            name: ctrl.name,
            description: ctrl.description,
            category: ctrl.category,
            gate: ctrl.gate,
            criticality: ctrl.criticality,
            targetMaturity: ctrl.targetMaturity,
            currentMaturity: ctrl.currentMaturity,
            currentHealth: 'HEALTHY',
            evidenceFreshness: 'CURRENT',
            reviewIntervalDays: ctrl.reviewIntervalDays,
            lastReviewedAt: new Date(),
            nextReviewAt: nextReview,
          },
        });
      }
    }
  }

  async getAssuranceOverview(hospitalId: string, role?: string): Promise<GovernanceAssuranceOverview> {
    this.validateRole(role);
    await this.ensureDefaultControls(hospitalId);

    const controls = await this.prisma.governanceControl.findMany({
      where: { hospitalId },
    });

    const openGaps = await this.prisma.governanceAssuranceGap.findMany({
      where: {
        hospitalId,
        status: { in: ['DETECTED', 'ACKNOWLEDGED', 'ASSIGNED', 'REMEDIATION_PLANNED', 'EVIDENCE_PENDING', 'UNDER_REVIEW'] },
      },
    });

    let healthyControls = 0;
    let attentionControls = 0;
    let degradedControls = 0;
    let failedControls = 0;
    let notAssessedControls = 0;

    let currentFreshness = 0;
    let dueSoonFreshness = 0;
    let expiredFreshness = 0;
    let missingFreshness = 0;

    const maturityBreakdown: Record<string, number> = {
      LEVEL_0_UNDEFINED: 0,
      LEVEL_1_DEFINED: 0,
      LEVEL_2_IMPLEMENTED: 0,
      LEVEL_3_MONITORED: 0,
      LEVEL_4_VALIDATED: 0,
      LEVEL_5_SUSTAINED: 0,
    };

    const now = new Date();
    let overdueCount = 0;

    for (const ctrl of controls) {
      if (ctrl.currentHealth === 'HEALTHY') healthyControls++;
      else if (ctrl.currentHealth === 'ATTENTION_REQUIRED') attentionControls++;
      else if (ctrl.currentHealth === 'DEGRADED') degradedControls++;
      else if (ctrl.currentHealth === 'FAILED') failedControls++;
      else notAssessedControls++;

      if (ctrl.evidenceFreshness === 'CURRENT') currentFreshness++;
      else if (ctrl.evidenceFreshness === 'DUE_SOON') dueSoonFreshness++;
      else if (ctrl.evidenceFreshness === 'EXPIRED') expiredFreshness++;
      else missingFreshness++;

      if (ctrl.currentMaturity && maturityBreakdown[ctrl.currentMaturity] !== undefined) {
        maturityBreakdown[ctrl.currentMaturity]++;
      }

      if (ctrl.nextReviewAt && ctrl.nextReviewAt < now) {
        overdueCount++;
      }
    }

    const totalControls = controls.length;
    const criticalGaps = openGaps.filter((g) => g.severity === 'CRITICAL' || g.severity === 'HIGH').length;

    // Explainable Assurance Score calculation
    const freshnessWeight = totalControls > 0 ? (currentFreshness / totalControls) * 25 : 25;
    const healthWeight = totalControls > 0 ? (healthyControls / totalControls) * 25 : 25;
    const validationWeight = totalControls > 0 ? ((maturityBreakdown['LEVEL_4_VALIDATED'] + maturityBreakdown['LEVEL_5_SUSTAINED']) / totalControls) * 25 : 25;
    const recurrenceWeight = openGaps.length === 0 ? 25 : Math.max(0, 25 - openGaps.length * 5);

    const numericScore = Math.round(freshnessWeight + healthWeight + validationWeight + recurrenceWeight);

    let scoreCategory: 'EXCELLENT' | 'SATISFACTORY' | 'NEEDS_ATTENTION' | 'CRITICAL_RISK' = 'SATISFACTORY';
    if (numericScore >= 85) scoreCategory = 'EXCELLENT';
    else if (numericScore >= 70) scoreCategory = 'SATISFACTORY';
    else if (numericScore >= 50) scoreCategory = 'NEEDS_ATTENTION';
    else scoreCategory = 'CRITICAL_RISK';

    const explanation = `Assurance Score is ${numericScore}/100 based on ${currentFreshness}/${totalControls} current evidence items, ${healthyControls}/${totalControls} healthy controls, and ${openGaps.length} open assurance gaps.`;

    await this.auditService.log({
      role: role || 'HOSPITAL_ADMIN',
      action: 'GOVERNANCE_ASSURANCE_VIEWED',
      resource: `hospital:${hospitalId}`,
      details: JSON.stringify({ hospitalId, totalControls, numericScore }),
    });

    return {
      totalControls,
      healthyControls,
      attentionControls,
      degradedControls,
      failedControls,
      notAssessedControls,
      openAssuranceGaps: openGaps.length,
      criticalGaps,
      overdueReviews: overdueCount,
      evidenceFreshness: {
        current: currentFreshness,
        dueSoon: dueSoonFreshness,
        expired: expiredFreshness,
        missing: missingFreshness,
      },
      maturityBreakdown,
      assuranceScore: {
        score: numericScore,
        category: scoreCategory,
        explanation,
        components: {
          freshnessWeight: Math.round(freshnessWeight),
          healthWeight: Math.round(healthWeight),
          validationWeight: Math.round(validationWeight),
          recurrenceWeight: Math.round(recurrenceWeight),
        },
      },
      disclaimer: 'Assurance monitoring is operational evidence and does not constitute governance approval, legal certification, or pilot activation.',
    };
  }

  async getControls(hospitalId: string, role?: string, category?: string, gate?: string) {
    this.validateRole(role);
    await this.ensureDefaultControls(hospitalId);

    const whereClause: any = { hospitalId };
    if (category) whereClause.category = category;
    if (gate && gate !== 'ALL') whereClause.gate = gate;

    return this.prisma.governanceControl.findMany({
      where: whereClause,
      include: {
        evidences: { take: 5, orderBy: { createdAt: 'desc' } },
        gaps: { where: { status: { not: 'CLOSED' } } },
        reviews: { take: 3, orderBy: { reviewedAt: 'desc' } },
      },
      orderBy: { code: 'asc' },
    });
  }

  async getControlById(hospitalId: string, id: string, role?: string) {
    this.validateRole(role);
    const control = await this.prisma.governanceControl.findFirst({
      where: { id, hospitalId },
      include: {
        evidences: { orderBy: { createdAt: 'desc' } },
        assessments: { orderBy: { assessedAt: 'desc' } },
        gaps: { orderBy: { detectedAt: 'desc' } },
        reviews: { orderBy: { reviewedAt: 'desc' } },
      },
    });

    if (!control) {
      throw new NotFoundException(`Control with ID ${id} not found.`);
    }

    return control;
  }

  async createControl(
    hospitalId: string,
    data: {
      code: string;
      name: string;
      description: string;
      category: string;
      owner?: string;
      gate?: string;
      criticality?: string;
      targetMaturity?: string;
      reviewIntervalDays?: number;
    },
    userId: string,
    role?: string,
  ) {
    this.validateRole(role);

    const existing = await this.prisma.governanceControl.findUnique({
      where: { hospitalId_code: { hospitalId, code: data.code } },
    });

    if (existing) {
      throw new BadRequestException(`Control with code ${data.code} already exists for this hospital.`);
    }

    const reviewIntervalDays = data.reviewIntervalDays || 30;
    const nextReview = new Date();
    nextReview.setDate(nextReview.getDate() + reviewIntervalDays);

    const control = await this.prisma.governanceControl.create({
      data: {
        hospitalId,
        code: data.code,
        name: data.name,
        description: data.description,
        category: data.category,
        owner: data.owner || userId,
        gate: data.gate || 'ALL',
        criticality: data.criticality || 'MEDIUM',
        targetMaturity: data.targetMaturity || 'LEVEL_3_MONITORED',
        currentMaturity: 'LEVEL_1_DEFINED',
        currentHealth: 'HEALTHY',
        evidenceFreshness: 'CURRENT',
        reviewIntervalDays,
        lastReviewedAt: new Date(),
        nextReviewAt: nextReview,
      },
    });

    await this.auditService.log({
      actorId: userId,
      role: role || 'HOSPITAL_ADMIN',
      action: 'GOVERNANCE_CONTROL_CREATED',
      resource: `control:${control.id}`,
      details: JSON.stringify({ hospitalId, controlId: control.id, code: control.code }),
    });

    return control;
  }

  async reviewControl(
    hospitalId: string,
    id: string,
    data: {
      reviewDecision: string;
      assignedMaturity?: string;
      notes: string;
    },
    userId: string,
    userRole: string,
  ) {
    this.validateRole(userRole);

    const control = await this.prisma.governanceControl.findFirst({
      where: { id, hospitalId },
    });

    if (!control) {
      throw new NotFoundException(`Control with ID ${id} not found.`);
    }

    // Separation of duties check
    if (control.owner && control.owner === userId) {
      throw new ForbiddenException(`SELF_REVIEW_FORBIDDEN: Control owner (${userId}) cannot review their own control.`);
    }

    let newHealth = control.currentHealth;
    if (data.reviewDecision === 'CONFIRM_HEALTHY') newHealth = 'HEALTHY';
    else if (data.reviewDecision === 'CONFIRM_ATTENTION_REQUIRED') newHealth = 'ATTENTION_REQUIRED';
    else if (data.reviewDecision === 'CONFIRM_DEGRADED') newHealth = 'DEGRADED';
    else if (data.reviewDecision === 'CONFIRM_FAILED') newHealth = 'FAILED';

    const newMaturity = data.assignedMaturity || control.currentMaturity;
    const nextReview = new Date();
    nextReview.setDate(nextReview.getDate() + control.reviewIntervalDays);

    const [review] = await this.prisma.$transaction([
      this.prisma.governanceControlReview.create({
        data: {
          controlId: id,
          hospitalId,
          reviewDecision: data.reviewDecision,
          assignedMaturity: newMaturity,
          notes: data.notes,
          reviewerId: userId,
          reviewerRole: userRole,
        },
      }),
      this.prisma.governanceControl.update({
        where: { id },
        data: {
          currentHealth: newHealth,
          currentMaturity: newMaturity,
          lastReviewedAt: new Date(),
          nextReviewAt: nextReview,
        },
      }),
      this.prisma.governanceControlAssessment.create({
        data: {
          controlId: id,
          hospitalId,
          assessedMaturity: newMaturity,
          assessedHealth: newHealth,
          rationale: `Human Review (${data.reviewDecision}): ${data.notes}`,
          assessedBy: userId,
        },
      }),
    ]);

    await this.auditService.log({
      actorId: userId,
      role: userRole,
      action: 'GOVERNANCE_CONTROL_REVIEWED',
      resource: `control:${id}`,
      details: JSON.stringify({ hospitalId, controlId: id, decision: data.reviewDecision, assignedMaturity: newMaturity }),
    });

    return review;
  }

  async detectAssuranceGaps(hospitalId: string, role?: string) {
    this.validateRole(role);
    await this.ensureDefaultControls(hospitalId);

    const controls = await this.prisma.governanceControl.findMany({
      where: { hospitalId },
    });

    const detectedGaps: any[] = [];
    const now = new Date();

    for (const ctrl of controls) {
      if (ctrl.nextReviewAt && ctrl.nextReviewAt < now) {
        const dedupKey = `GAP_OVERDUE_${ctrl.id}_${now.toISOString().substring(0, 10)}`;
        const existingGap = await this.prisma.governanceAssuranceGap.findUnique({
          where: { deduplicationKey: dedupKey },
        });

        if (!existingGap) {
          const gap = await this.prisma.governanceAssuranceGap.create({
            data: {
              controlId: ctrl.id,
              hospitalId,
              gate: ctrl.gate,
              category: 'OVERDUE_REVIEW',
              severity: ctrl.criticality === 'CRITICAL' ? 'HIGH' : 'MEDIUM',
              title: `Overdue Review for Control ${ctrl.code}`,
              reason: `Control ${ctrl.name} has not been reviewed within its target interval of ${ctrl.reviewIntervalDays} days.`,
              sourceType: 'SYSTEM_MONITORING',
              deduplicationKey: dedupKey,
              status: 'DETECTED',
            },
          });
          detectedGaps.push(gap);
        }
      }

      if (ctrl.currentHealth === 'FAILED' || ctrl.currentHealth === 'DEGRADED') {
        const dedupKey = `GAP_HEALTH_${ctrl.id}_${ctrl.currentHealth}`;
        const existingGap = await this.prisma.governanceAssuranceGap.findUnique({
          where: { deduplicationKey: dedupKey },
        });

        if (!existingGap) {
          const gap = await this.prisma.governanceAssuranceGap.create({
            data: {
              controlId: ctrl.id,
              hospitalId,
              gate: ctrl.gate,
              category: ctrl.currentHealth === 'FAILED' ? 'CONTROL_FAILURE' : 'STALE_EVIDENCE',
              severity: ctrl.criticality === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
              title: `Control ${ctrl.code} Health is ${ctrl.currentHealth}`,
              reason: `Control ${ctrl.name} health state degraded to ${ctrl.currentHealth}. Immediate assurance review required.`,
              sourceType: 'CONTROL_MONITORING',
              deduplicationKey: dedupKey,
              status: 'DETECTED',
            },
          });
          detectedGaps.push(gap);
        }
      }
    }

    await this.auditService.log({
      role: role || 'HOSPITAL_ADMIN',
      action: 'GOVERNANCE_EVIDENCE_FRESHNESS_CHECKED',
      resource: `hospital:${hospitalId}`,
      details: JSON.stringify({ hospitalId, detectedCount: detectedGaps.length }),
    });

    return {
      detectedCount: detectedGaps.length,
      gaps: detectedGaps,
    };
  }

  async getAssuranceGaps(hospitalId: string, role?: string, status?: string, category?: string) {
    this.validateRole(role);

    const whereClause: any = { hospitalId };
    if (status) whereClause.status = status;
    if (category) whereClause.category = category;

    return this.prisma.governanceAssuranceGap.findMany({
      where: whereClause,
      include: {
        control: true,
        reviews: { orderBy: { reviewedAt: 'desc' } },
      },
      orderBy: { detectedAt: 'desc' },
    });
  }

  async acknowledgeGap(hospitalId: string, id: string, userId: string, role: string) {
    this.validateRole(role);

    const gap = await this.prisma.governanceAssuranceGap.findFirst({
      where: { id, hospitalId },
    });

    if (!gap) throw new NotFoundException(`Assurance gap ${id} not found.`);

    const updated = await this.prisma.governanceAssuranceGap.update({
      where: { id },
      data: {
        status: 'ACKNOWLEDGED',
        acknowledgedAt: new Date(),
        acknowledgedBy: userId,
      },
    });

    await this.auditService.log({
      actorId: userId,
      role,
      action: 'GOVERNANCE_ASSURANCE_GAP_ACKNOWLEDGED',
      resource: `gap:${id}`,
      details: JSON.stringify({ hospitalId, gapId: id }),
    });

    return updated;
  }

  async assignGap(hospitalId: string, id: string, assignToId: string, assignRole: string, userId: string, role: string) {
    this.validateRole(role);

    const gap = await this.prisma.governanceAssuranceGap.findFirst({
      where: { id, hospitalId },
    });

    if (!gap) throw new NotFoundException(`Assurance gap ${id} not found.`);

    const updated = await this.prisma.governanceAssuranceGap.update({
      where: { id },
      data: {
        status: 'ASSIGNED',
        assignedTo: assignToId,
        assignedRole: assignRole,
      },
    });

    await this.auditService.log({
      actorId: userId,
      role,
      action: 'GOVERNANCE_ASSURANCE_GAP_ASSIGNED',
      resource: `gap:${id}`,
      details: JSON.stringify({ hospitalId, gapId: id, assignedTo: assignToId }),
    });

    return updated;
  }

  async reviewGap(
    hospitalId: string,
    id: string,
    data: {
      decision: string;
      rationale: string;
    },
    userId: string,
    userRole: string,
  ) {
    this.validateRole(userRole);

    const gap = await this.prisma.governanceAssuranceGap.findFirst({
      where: { id, hospitalId },
    });

    if (!gap) throw new NotFoundException(`Assurance gap ${id} not found.`);

    if (gap.assignedTo && gap.assignedTo === userId) {
      throw new ForbiddenException(`SELF_REVIEW_FORBIDDEN: Gap assignee (${userId}) cannot review their own assigned gap.`);
    }

    const review = await this.prisma.governanceAssuranceReview.create({
      data: {
        gapId: id,
        hospitalId,
        decision: data.decision,
        rationale: data.rationale,
        reviewerId: userId,
        reviewerRole: userRole,
      },
    });

    await this.prisma.governanceAssuranceGap.update({
      where: { id },
      data: { status: 'UNDER_REVIEW' },
    });

    await this.auditService.log({
      actorId: userId,
      role: userRole,
      action: 'GOVERNANCE_ASSURANCE_GAP_REVIEWED',
      resource: `gap:${id}`,
      details: JSON.stringify({ hospitalId, gapId: id, decision: data.decision }),
    });

    return review;
  }

  async resolveGap(hospitalId: string, id: string, notes: string, userId: string, userRole: string) {
    this.validateRole(userRole);

    const gap = await this.prisma.governanceAssuranceGap.findFirst({
      where: { id, hospitalId },
    });

    if (!gap) throw new NotFoundException(`Assurance gap ${id} not found.`);

    if (gap.assignedTo && gap.assignedTo === userId) {
      throw new ForbiddenException(`SELF_REVIEW_FORBIDDEN: Assigned party (${userId}) cannot self-resolve their assigned gap without independent verification.`);
    }

    const updated = await this.prisma.governanceAssuranceGap.update({
      where: { id },
      data: {
        status: 'RESOLVED',
        resolvedAt: new Date(),
        resolvedBy: userId,
        resolutionNotes: notes,
      },
    });

    await this.auditService.log({
      actorId: userId,
      role: userRole,
      action: 'GOVERNANCE_ASSURANCE_GAP_RESOLVED',
      resource: `gap:${id}`,
      details: JSON.stringify({ hospitalId, gapId: id, notes }),
    });

    return updated;
  }

  async getFiveGateMatrix(hospitalId: string, role?: string): Promise<GateAssuranceSummary[]> {
    this.validateRole(role);
    await this.ensureDefaultControls(hospitalId);

    const gates = ['EXECUTIVE_SPONSOR', 'LEGAL_DSA_DPA', 'DPO_PRIVACY', 'CLINICAL_GOVERNANCE', 'DBA_BACKUP_RECOVERY'];
    const summaries: GateAssuranceSummary[] = [];

    for (const gate of gates) {
      const controls = await this.prisma.governanceControl.findMany({
        where: {
          hospitalId,
          OR: [{ gate }, { gate: 'ALL' }],
        },
      });

      const openGaps = await this.prisma.governanceAssuranceGap.count({
        where: {
          hospitalId,
          gate,
          status: { not: 'CLOSED' },
        },
      });

      let healthy = 0;
      let attentionRequired = 0;
      let degraded = 0;
      let failed = 0;
      let validatedCount = 0;
      let sustainedCount = 0;

      for (const c of controls) {
        if (c.currentHealth === 'HEALTHY') healthy++;
        else if (c.currentHealth === 'ATTENTION_REQUIRED') attentionRequired++;
        else if (c.currentHealth === 'DEGRADED') degraded++;
        else if (c.currentHealth === 'FAILED') failed++;

        if (c.currentMaturity === 'LEVEL_4_VALIDATED') validatedCount++;
        if (c.currentMaturity === 'LEVEL_5_SUSTAINED') sustainedCount++;
      }

      let trend: 'IMPROVING' | 'STABLE' | 'DEGRADING' | 'INSUFFICIENT_DATA' = 'STABLE';
      if (failed > 0 || degraded > 1) trend = 'DEGRADING';
      else if (healthy === controls.length && controls.length > 0) trend = 'IMPROVING';

      summaries.push({
        gate,
        totalControls: controls.length,
        healthy,
        attentionRequired,
        degraded,
        failed,
        evidenceGaps: controls.filter((c) => c.evidenceFreshness === 'MISSING' || c.evidenceFreshness === 'EXPIRED').length,
        openGaps,
        recentCapas: 0,
        ineffectiveCapas: 0,
        validatedControls: validatedCount,
        sustainedControls: sustainedCount,
        trend,
        gateVerificationStatus: 'NOT_VERIFIED',
      });
    }

    return summaries;
  }

  async getAssuranceTrends(hospitalId: string, window: string = '30D', role?: string) {
    this.validateRole(role);
    await this.ensureDefaultControls(hospitalId);

    const gapCount = await this.prisma.governanceAssuranceGap.count({
      where: { hospitalId },
    });

    const failureCount = await this.prisma.governanceControl.count({
      where: { hospitalId, currentHealth: 'FAILED' },
    });

    const sustainedCount = await this.prisma.governanceControl.count({
      where: { hospitalId, currentMaturity: 'LEVEL_5_SUSTAINED' },
    });

    let trend: 'IMPROVING' | 'STABLE' | 'DEGRADING' | 'INSUFFICIENT_DATA' = 'STABLE';
    if (failureCount > 0 || gapCount > 5) trend = 'DEGRADING';
    else if (sustainedCount > 2 && failureCount === 0) trend = 'IMPROVING';

    return {
      window,
      totalGaps: gapCount,
      failedControls: failureCount,
      sustainedControls: sustainedCount,
      overallTrend: trend,
      explanation: `Assurance trajectory is ${trend} over the ${window} monitoring window.`,
    };
  }

  async getAiSummary(hospitalId: string, role?: string) {
    this.validateRole(role);
    const overview = await this.getAssuranceOverview(hospitalId, role);
    const gates = await this.getFiveGateMatrix(hospitalId, role);

    const summaryText = `[AI-GENERATED — HUMAN REVIEW REQUIRED]
Governance Assurance Summary for Hospital [${hospitalId}]:
- Total Controls Monitored: ${overview.totalControls}
- Healthy Controls: ${overview.healthyControls} (${overview.failedControls} failed, ${overview.degradedControls} degraded)
- Open Assurance Gaps: ${overview.openAssuranceGaps} (${overview.criticalGaps} critical/high)
- Overall Assurance Score: ${overview.assuranceScore.score}/100 (${overview.assuranceScore.category})
Key Advisory Recommendation: Maintain independent human control review and resolve open assurance gaps before gate revalidation.
Note: Continuous compliance monitoring provides operational assurance evidence and does not constitute legal certification or pilot activation.`;

    return {
      hospitalId,
      aiSummary: summaryText,
      tag: '[AI-GENERATED — HUMAN REVIEW REQUIRED]',
      score: overview.assuranceScore,
      gateMatrix: gates,
    };
  }
}
