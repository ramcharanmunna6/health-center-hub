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

export type TaskStatus =
  | 'DETECTED'
  | 'TRIAGED'
  | 'REMEDIATION_ASSIGNED'
  | 'ACKNOWLEDGED'
  | 'IN_PROGRESS'
  | 'AWAITING_VERIFICATION'
  | 'VERIFIED'
  | 'RESOLVED'
  | 'CANCELLED';

export interface CreateRemediationTaskDto {
  patientId?: string;
  hospitalId: string;
  sourceType?: string;
  sourceId?: string;
  title: string;
  description: string;
  riskCategory?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  assignedRole?: string;
  assignedUserId?: string;
  dueDate?: string;
}

export interface CreateShiftHandoverDto {
  hospitalId: string;
  shiftType?: 'DAY_TO_NIGHT' | 'NIGHT_TO_DAY' | 'SHIFT_CHANGE';
  incomingUserId?: string;
  incomingRole?: string;
  handoverSummary: string;
  unresolvedTaskIds?: string[];
}

@Injectable()
export class SafetyRemediationService {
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
    if (actorRole === 'PATIENT' || actorRole === 'CAREGIVER') {
      throw new ForbiddenException(`Role "${actorRole}" is not authorized for internal hospital safety operations.`);
    }

    if (actorHospitalId && actorRole !== 'SYSTEM_ADMIN' && actorHospitalId !== hospitalId) {
      throw new ForbiddenException(`Cross-hospital access from ${actorHospitalId} to ${hospitalId} is denied.`);
    }

    if (!['HOSPITAL_ADMIN', 'HOSPITAL_STAFF', 'DOCTOR', 'SYSTEM_ADMIN'].includes(actorRole)) {
      throw new ForbiddenException(`Unauthorized role "${actorRole}" for safety remediation workflow.`);
    }
  }

  /**
   * Retrieve safety remediation tasks, shift handovers, and latest audit evidence package for a hospital
   */
  async getSafetyDashboard(
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    this.verifyTenantAccess(hospitalId, actorId, actorRole, actorHospitalId);

    const [tasks, handovers, latestEvidencePackage] = await Promise.all([
      this.prisma.safetyRemediationTask.findMany({
        where: { hospitalId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.clinicalShiftHandover.findMany({
        where: { hospitalId },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      this.prisma.auditEvidencePackage.findFirst({
        where: { hospitalId },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'SAFETY_REMEDIATION_DASHBOARD_VIEW',
      resource: `Hospital/${hospitalId}/SafetyRemediation`,
      details: JSON.stringify({
        hospitalId,
        taskCount: tasks.length,
        handoverCount: handovers.length,
      }),
    });

    return {
      hospitalId,
      tasks,
      handovers,
      latestEvidencePackage,
    };
  }

  /**
   * Create a structured safety remediation task
   */
  async createRemediationTask(
    dto: CreateRemediationTaskDto,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    this.verifyTenantAccess(dto.hospitalId, actorId, actorRole, actorHospitalId);

    const risk = dto.riskCategory || 'HIGH';
    let due: Date | null = null;
    if (dto.dueDate) {
      due = new Date(dto.dueDate);
    } else {
      // Default SLA due date based on risk category
      const hours = risk === 'CRITICAL' ? 2 : risk === 'HIGH' ? 6 : risk === 'MEDIUM' ? 12 : 24;
      due = new Date(Date.now() + hours * 60 * 60 * 1000);
    }

    const task = await this.prisma.safetyRemediationTask.create({
      data: {
        patientId: dto.patientId || null,
        hospitalId: dto.hospitalId,
        sourceType: dto.sourceType || 'CDS_ALERT',
        sourceId: dto.sourceId || null,
        title: dto.title,
        description: dto.description,
        riskCategory: risk,
        assignedRole: dto.assignedRole || 'DOCTOR',
        assignedUserId: dto.assignedUserId || null,
        status: 'DETECTED',
        dueDate: due,
      },
    });

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'SAFETY_REMEDIATION_TASK_CREATED',
      resource: `SafetyRemediationTask/${task.id}`,
      details: JSON.stringify({ taskId: task.id, hospitalId: dto.hospitalId, riskCategory: risk, status: 'DETECTED' }),
    });

    return task;
  }

  /**
   * Validate and execute incident lifecycle status transitions
   */
  async transitionTaskStatus(
    taskId: string,
    targetStatus: TaskStatus,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
    notes?: string,
  ) {
    const task = await this.prisma.safetyRemediationTask.findUnique({
      where: { id: taskId },
    });
    if (!task) {
      throw new NotFoundException(`Safety remediation task "${taskId}" not found.`);
    }

    this.verifyTenantAccess(task.hospitalId, actorId, actorRole, actorHospitalId);

    // Idempotency check: if task is already in target status, return current record safely
    if (task.status === targetStatus) {
      return task;
    }

    // Valid state transitions state machine validation
    const allowedTransitions: Record<string, string[]> = {
      DETECTED: ['TRIAGED', 'REMEDIATION_ASSIGNED', 'ACKNOWLEDGED', 'CANCELLED'],
      TRIAGED: ['REMEDIATION_ASSIGNED', 'ACKNOWLEDGED', 'CANCELLED'],
      REMEDIATION_ASSIGNED: ['ACKNOWLEDGED', 'IN_PROGRESS', 'CANCELLED'],
      ACKNOWLEDGED: ['IN_PROGRESS', 'AWAITING_VERIFICATION', 'CANCELLED'],
      IN_PROGRESS: ['AWAITING_VERIFICATION', 'VERIFIED', 'RESOLVED', 'CANCELLED'],
      AWAITING_VERIFICATION: ['VERIFIED', 'IN_PROGRESS', 'CANCELLED'],
      VERIFIED: ['RESOLVED', 'CANCELLED'],
      RESOLVED: [],
      CANCELLED: [],
    };

    const allowed = allowedTransitions[task.status] || [];
    if (!allowed.includes(targetStatus)) {
      throw new BadRequestException(`Invalid state transition from "${task.status}" to "${targetStatus}".`);
    }

    // Human Verification Guard: Verification requires human clinician actor
    if (targetStatus === 'VERIFIED') {
      if (!actorId || actorId.startsWith('ai-') || actorRole === 'AI_AGENT') {
        throw new ForbiddenException('AI agents cannot verify clinical safety remediation tasks. Human clinician verification required.');
      }
    }

    const updateData: any = {
      status: targetStatus,
      updatedAt: new Date(),
    };

    if (targetStatus === 'ACKNOWLEDGED') {
      updateData.acknowledgedBy = actorId;
      updateData.acknowledgedAt = new Date();
    } else if (targetStatus === 'AWAITING_VERIFICATION' || targetStatus === 'IN_PROGRESS') {
      updateData.completedBy = actorId;
      updateData.completedAt = new Date();
    } else if (targetStatus === 'VERIFIED') {
      updateData.verifiedBy = actorId;
      updateData.verifiedAt = new Date();
      updateData.verificationNotes = notes || 'Verified by clinical reviewer.';
    } else if (targetStatus === 'RESOLVED') {
      updateData.resolvedBy = actorId;
      updateData.resolvedAt = new Date();
    }

    const updatedTask = await this.prisma.safetyRemediationTask.update({
      where: { id: taskId },
      data: updateData,
    });

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'SAFETY_REMEDIATION_STATUS_TRANSITION',
      resource: `SafetyRemediationTask/${taskId}`,
      details: JSON.stringify({ taskId, fromStatus: task.status, toStatus: targetStatus, actorId, notes }),
    });

    return updatedTask;
  }

  /**
   * Evaluate overdue remediation tasks for a hospital
   */
  async evaluateOverdueTasks(
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    this.verifyTenantAccess(hospitalId, actorId, actorRole, actorHospitalId);

    const now = new Date();
    const openTasks = await this.prisma.safetyRemediationTask.findMany({
      where: {
        hospitalId,
        status: { notIn: ['RESOLVED', 'CANCELLED'] },
      },
    });

    const overdueTasks: any[] = [];
    for (const task of openTasks) {
      if (task.dueDate && task.dueDate < now && !task.isOverdue) {
        const updated = await this.prisma.safetyRemediationTask.update({
          where: { id: task.id },
          data: { isOverdue: true },
        });
        overdueTasks.push(updated);
      }
    }

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'OVERDUE_SAFETY_TASKS_EVALUATED',
      resource: `Hospital/${hospitalId}/OverdueSafetyTasks`,
      details: JSON.stringify({ hospitalId, evaluatedCount: openTasks.length, newlyOverdueCount: overdueTasks.length }),
    });

    return {
      hospitalId,
      evaluatedCount: openTasks.length,
      newlyOverdueCount: overdueTasks.length,
      overdueTasks,
    };
  }

  /**
   * Clinical Shift Handover — Create Outgoing Handover
   */
  async createShiftHandover(
    dto: CreateShiftHandoverDto,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    this.verifyTenantAccess(dto.hospitalId, actorId, actorRole, actorHospitalId);

    const unresolvedTasks = await this.prisma.safetyRemediationTask.findMany({
      where: {
        hospitalId: dto.hospitalId,
        status: { notIn: ['RESOLVED', 'CANCELLED'] },
      },
    });

    const taskIds = dto.unresolvedTaskIds || unresolvedTasks.map((t) => t.id);

    const handover = await this.prisma.clinicalShiftHandover.create({
      data: {
        hospitalId: dto.hospitalId,
        shiftType: dto.shiftType || 'DAY_TO_NIGHT',
        outgoingUserId: actorId,
        outgoingRole: actorRole,
        incomingUserId: dto.incomingUserId || null,
        incomingRole: dto.incomingRole || 'DOCTOR',
        handoverSummary: dto.handoverSummary,
        unresolvedTaskIds: JSON.stringify(taskIds),
        status: 'CREATED',
      },
    });

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'SHIFT_HANDOVER_CREATED',
      resource: `ClinicalShiftHandover/${handover.id}`,
      details: JSON.stringify({ handoverId: handover.id, hospitalId: dto.hospitalId, unresolvedCount: taskIds.length }),
    });

    return handover;
  }

  /**
   * Outgoing Shift Sign-Off
   */
  async signOutgoingHandover(
    handoverId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    const handover = await this.prisma.clinicalShiftHandover.findUnique({
      where: { id: handoverId },
    });
    if (!handover) {
      throw new NotFoundException(`Shift handover "${handoverId}" not found.`);
    }

    this.verifyTenantAccess(handover.hospitalId, actorId, actorRole, actorHospitalId);

    if (handover.status === 'SIGNED_OUTGOING' || handover.status === 'ACKNOWLEDGED_INCOMING') {
      return handover; // Idempotent
    }

    const updated = await this.prisma.clinicalShiftHandover.update({
      where: { id: handoverId },
      data: {
        status: 'SIGNED_OUTGOING',
        signedAt: new Date(),
      },
    });

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'SHIFT_HANDOVER_SIGNED',
      resource: `ClinicalShiftHandover/${handoverId}`,
      details: JSON.stringify({ handoverId, signedBy: actorId }),
    });

    return updated;
  }

  /**
   * Incoming Shift Acknowledgement
   */
  async acknowledgeIncomingHandover(
    handoverId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    const handover = await this.prisma.clinicalShiftHandover.findUnique({
      where: { id: handoverId },
    });
    if (!handover) {
      throw new NotFoundException(`Shift handover "${handoverId}" not found.`);
    }

    this.verifyTenantAccess(handover.hospitalId, actorId, actorRole, actorHospitalId);

    if (handover.status === 'ACKNOWLEDGED_INCOMING') {
      return handover; // Idempotent
    }

    const updated = await this.prisma.clinicalShiftHandover.update({
      where: { id: handoverId },
      data: {
        status: 'ACKNOWLEDGED_INCOMING',
        incomingUserId: actorId,
        acknowledgedAt: new Date(),
      },
    });

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'SHIFT_HANDOVER_ACKNOWLEDGED',
      resource: `ClinicalShiftHandover/${handoverId}`,
      details: JSON.stringify({ handoverId, acknowledgedBy: actorId }),
    });

    return updated;
  }

  /**
   * Generate Audit Evidence Package with SHA-256 Checksum
   */
  async generateAuditEvidencePackage(
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    this.verifyTenantAccess(hospitalId, actorId, actorRole, actorHospitalId);

    const tasks = await this.prisma.safetyRemediationTask.findMany({
      where: { hospitalId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    const handovers = await this.prisma.clinicalShiftHandover.findMany({
      where: { hospitalId },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    // Structure PHI-minimized metadata package
    const packagePayload = {
      hospitalId,
      packageVersion: '1.0.0',
      generatedAt: new Date().toISOString(),
      generatedBy: actorId,
      remediationSummary: {
        totalTasks: tasks.length,
        resolvedTasks: tasks.filter((t) => t.status === 'RESOLVED' || t.status === 'VERIFIED').length,
        overdueTasks: tasks.filter((t) => t.isOverdue).length,
        criticalTasks: tasks.filter((t) => t.riskCategory === 'CRITICAL').length,
      },
      handoverSummary: {
        totalHandovers: handovers.length,
        acknowledgedHandovers: handovers.filter((h) => h.status === 'ACKNOWLEDGED_INCOMING').length,
      },
      governanceStatus: {
        EXECUTIVE_SPONSOR: 'NOT_VERIFIED',
        LEGAL_DSA_DPA: 'NOT_VERIFIED',
        DPO_PRIVACY: 'NOT_VERIFIED',
        CLINICAL_GOVERNANCE: 'NOT_VERIFIED',
        DBA_BACKUP_RECOVERY: 'NOT_VERIFIED',
        pilotStatus: 'PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline',
      },
    };

    const packageJson = JSON.stringify(packagePayload);
    const checksumSha256 = crypto.createHash('sha256').update(packageJson).digest('hex');

    const pkg = await this.prisma.auditEvidencePackage.create({
      data: {
        hospitalId,
        packageVersion: '1.0.0',
        generatedBy: actorId,
        packageScope: 'SAFETY_REMEDIATION_SUMMARY',
        itemCount: tasks.length + handovers.length,
        packageDataJson: packageJson,
        checksumSha256,
        governanceReviewStatus: 'READY_FOR_REVIEW',
      },
    });

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'AUDIT_EVIDENCE_PACKAGE_GENERATED',
      resource: `AuditEvidencePackage/${pkg.id}`,
      details: JSON.stringify({ packageId: pkg.id, hospitalId, checksumSha256, itemCount: pkg.itemCount }),
    });

    return pkg;
  }

  /**
   * AI Handover Summary Narrative Generator (Advisory only)
   */
  async generateAiHandoverNarrative(
    handoverId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    const handover = await this.prisma.clinicalShiftHandover.findUnique({
      where: { id: handoverId },
    });
    if (!handover) {
      throw new NotFoundException(`Shift handover "${handoverId}" not found.`);
    }

    this.verifyTenantAccess(handover.hospitalId, actorId, actorRole, actorHospitalId);

    if (this.aiAuthService) {
      await this.aiAuthService.validateAiAccess(
        { id: actorId, role: actorRole },
        'SHIFT_HANDOVER_SUMMARY',
        ['DOCUMENTS'],
        'AI_HANDOVER_NARRATIVE',
      );
    }

    const narrative = `[AI-GENERATED — HUMAN REVIEW REQUIRED] Outgoing shift handover summary for Hospital ${handover.hospitalId}: ${handover.handoverSummary}. Status: ${handover.status}. Verification of underlying clinical safety tasks must be performed by human clinicians.`;

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'AI_HANDOVER_NARRATIVE_GENERATED',
      resource: `ClinicalShiftHandover/${handoverId}/AiNarrative`,
      details: JSON.stringify({ handoverId, hospitalId: handover.hospitalId }),
    });

    return {
      handoverId,
      hospitalId: handover.hospitalId,
      narrativeText: narrative,
      requiresHumanReview: true,
      minimizedPii: true,
    };
  }
}
