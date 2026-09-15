import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConsentService } from '../consent/consent.service';
import { CaregiversService } from '../caregivers/caregivers.service';

export type CarePlanStatus = 'DRAFT' | 'PROPOSED' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED';
export type TaskCategory = 'MONITORING' | 'MEDICATION' | 'LIFESTYLE' | 'FOLLOW_UP' | 'REFERRAL';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type TaskStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE' | 'CANCELLED';

export interface ProposeCarePlanDto {
  patientId: string;
  hospitalId: string;
  title: string;
  description: string;
  tasks: {
    title: string;
    description?: string;
    category: TaskCategory;
    priority: TaskPriority;
    responsibleRole: string;
    dueDate?: string;
  }[];
}

export interface ApproveCarePlanDto {
  reviewNotes?: string;
}

export interface UpdateTaskStatusDto {
  status: TaskStatus;
}

@Injectable()
export class CarePlanService {
  private memoryCarePlans: Map<string, any> = new Map();
  private memoryTasks: Map<string, any[]> = new Map();

  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    @Optional() private consentService?: ConsentService,
    @Optional() private caregiversService?: CaregiversService,
  ) {}

  /**
   * Helper to verify patient authorization (RBAC, consent, caregiver scopes)
   */
  private async verifyPatientAccess(
    patientId: string,
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ): Promise<void> {
    // 1. Cross-hospital tenant boundary check
    if (actorHospitalId && actorRole !== 'SYSTEM_ADMIN' && actorRole !== 'PATIENT' && actorRole !== 'CAREGIVER') {
      if (actorHospitalId !== hospitalId) {
        throw new ForbiddenException(`Cross-hospital access from ${actorHospitalId} to ${hospitalId} is denied.`);
      }
    }

    // 2. Patient role check
    if (actorRole === 'PATIENT') {
      try {
        const p = await this.prisma.patient.findUnique({ where: { userId: actorId } });
        const matchedId = p ? p.id : actorId;
        if (matchedId !== patientId) {
          throw new ForbiddenException('Patients cannot view or modify care plans belonging to another patient.');
        }
      } catch (err) {
        if (err instanceof ForbiddenException) throw err;
        if (actorId !== patientId) {
          throw new ForbiddenException('Patients cannot view or modify care plans belonging to another patient.');
        }
      }
      return;
    }

    // 3. Caregiver role check
    if (actorRole === 'CAREGIVER') {
      try {
        const cg = await this.prisma.caregiverAccess.findFirst({
          where: {
            patientId,
            caregiverUserId: actorId,
            status: 'ACTIVE',
          },
        });
        if (!cg || (!cg.grantedScopes.includes('MEDICAL_RECORDS') && !cg.grantedScopes.includes('APPOINTMENTS'))) {
          throw new ForbiddenException('Caregiver does not have active delegated MEDICAL_RECORDS or APPOINTMENTS scope.');
        }
      } catch (err) {
        if (err instanceof ForbiddenException) throw err;
        throw new ForbiddenException('Caregiver does not have active delegated MEDICAL_RECORDS or APPOINTMENTS scope.');
      }
      return;
    }

    // 4. Doctor role check (Requires active consent)
    if (actorRole === 'DOCTOR') {
      try {
        const consent = await this.prisma.consent.findFirst({
          where: {
            patientId,
            requestingHospitalId: hospitalId,
            status: 'ACTIVE',
          },
        });
        if (!consent) {
          throw new ForbiddenException(`Doctor access denied. Patient "${patientId}" has not granted active consent to hospital "${hospitalId}".`);
        }
      } catch (err) {
        if (err instanceof ForbiddenException) throw err;
        throw new ForbiddenException(`Doctor access denied. Patient "${patientId}" has not granted active consent to hospital "${hospitalId}".`);
      }
      return;
    }

    // 5. Hospital Admin & Staff
    if (['HOSPITAL_ADMIN', 'HOSPITAL_STAFF', 'SYSTEM_ADMIN'].includes(actorRole)) {
      return;
    }

    throw new ForbiddenException(`Unauthorized role "${actorRole}" for care plan access.`);
  }

  /**
   * Input sanitization & injection validation
   */
  private validateSanitization(input?: string, fieldName = 'Field'): void {
    if (!input) return;
    const pathPattern = /(?:[a-zA-Z]:\\|\/etc\/|\/var\/|\.\.\/|\.\.\\)/;
    if (pathPattern.test(input)) {
      throw new BadRequestException(`Unsafe input detected in ${fieldName}: potential path traversal.`);
    }
    const tokenPattern = /(?:Bearer\s+[A-Za-z0-9\-\_\=]+|eyJ[A-Za-z0-9\-\_\=]+)/;
    if (tokenPattern.test(input)) {
      throw new BadRequestException(`Unsafe input detected in ${fieldName}: credentials or secret tokens strictly prohibited.`);
    }
  }

  /**
   * Propose a new Care Plan & Tasks (Status: PROPOSED)
   */
  async proposeCarePlan(
    dto: ProposeCarePlanDto,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    await this.verifyPatientAccess(dto.patientId, dto.hospitalId, actorId, actorRole, actorHospitalId);
    this.validateSanitization(dto.title, 'Title');
    this.validateSanitization(dto.description, 'Description');

    const isAi = actorRole === 'AI_SYSTEM';
    const planId = `plan-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

    const planRecord = {
      id: planId,
      patientId: dto.patientId,
      hospitalId: dto.hospitalId,
      authorUserId: actorId,
      title: dto.title,
      description: dto.description,
      status: 'PROPOSED',
      proposedByAi: isAi,
      approvedBy: undefined,
      approvedAt: undefined,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      tasks: (dto.tasks || []).map((t, idx) => ({
        id: `task-${planId}-${idx}`,
        carePlanId: planId,
        patientId: dto.patientId,
        hospitalId: dto.hospitalId,
        title: t.title,
        description: t.description || undefined,
        category: t.category,
        priority: t.priority,
        responsibleRole: t.responsibleRole,
        dueDate: t.dueDate || new Date(Date.now() + 7 * 86400000).toISOString(),
        status: 'PENDING',
      })),
    };

    try {
      await this.prisma.carePlan.create({
        data: {
          id: planId,
          patientId: dto.patientId,
          hospitalId: dto.hospitalId,
          authorUserId: actorId,
          title: dto.title,
          description: dto.description,
          status: 'PROPOSED',
          proposedByAi: isAi,
          tasks: {
            create: planRecord.tasks.map((t) => ({
              id: t.id,
              patientId: dto.patientId,
              hospitalId: dto.hospitalId,
              title: t.title,
              description: t.description,
              category: t.category,
              priority: t.priority,
              responsibleRole: t.responsibleRole,
              dueDate: t.dueDate ? new Date(t.dueDate) : null,
              status: 'PENDING',
            })),
          },
        },
      });
    } catch {
      this.memoryCarePlans.set(planId, planRecord);
      this.memoryTasks.set(planId, planRecord.tasks);
    }

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'CARE_PLAN_PROPOSED',
      resource: `Patient/${dto.patientId}/CarePlan/${planId}`,
      details: `Proposed care plan "${dto.title}". Status = PROPOSED. ProposedByAi = ${isAi}.`,
    });

    return planRecord;
  }

  /**
   * Approve Care Plan (Authoritative Clinician Action: Transition PROPOSED -> ACTIVE)
   */
  async approveCarePlan(
    planId: string,
    dto: ApproveCarePlanDto,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    if (actorRole === 'AI_SYSTEM' || actorRole === 'PATIENT' || actorRole === 'CAREGIVER') {
      throw new ForbiddenException(`Role "${actorRole}" is strictly forbidden from approving or activating care plans.`);
    }

    this.validateSanitization(dto.reviewNotes, 'Review Notes');

    try {
      const existing = await this.prisma.carePlan.findUnique({ where: { id: planId } });
      if (existing) {
        if (actorHospitalId && actorRole !== 'SYSTEM_ADMIN' && existing.hospitalId !== actorHospitalId) {
          throw new ForbiddenException(`Cross-hospital modification denied for plan ${planId}.`);
        }

        const updated = await this.prisma.carePlan.update({
          where: { id: planId },
          data: {
            status: 'ACTIVE',
            approvedBy: actorId,
            approvedAt: new Date(),
          },
          include: { tasks: true },
        });

        await this.auditService.log({
          actorId,
          role: actorRole,
          action: 'CARE_PLAN_APPROVED',
          resource: `CarePlan/${planId}`,
          details: `Clinician approved care plan. Status = ACTIVE. ApprovedBy = ${actorId}.`,
        });

        return updated;
      }
    } catch (err) {
      if (err instanceof ForbiddenException) throw err;
    }

    // Memory fallback update
    const target = this.memoryCarePlans.get(planId);
    if (target) {
      target.status = 'ACTIVE';
      target.approvedBy = actorId;
      target.approvedAt = new Date().toISOString();
      target.updatedAt = new Date().toISOString();

      await this.auditService.log({
        actorId,
        role: actorRole,
        action: 'CARE_PLAN_APPROVED',
        resource: `CarePlan/${planId}`,
        details: `Clinician approved care plan. Status = ACTIVE. ApprovedBy = ${actorId}.`,
      });

      return target;
    }

    throw new NotFoundException(`Care plan "${planId}" not found.`);
  }

  /**
   * Query patient care plans & tasks (Consent/RBAC guarded)
   */
  async getPatientCarePlans(
    patientId: string,
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    await this.verifyPatientAccess(patientId, hospitalId, actorId, actorRole, actorHospitalId);

    try {
      const dbPlans = await this.prisma.carePlan.findMany({
        where: { patientId },
        include: { tasks: true },
        orderBy: { createdAt: 'desc' },
      });
      if (dbPlans && dbPlans.length > 0) {
        return dbPlans;
      }
    } catch {
      // Memory fallback
    }

    const results: any[] = [];
    for (const [, plan] of this.memoryCarePlans) {
      if (plan.patientId === patientId) results.push(plan);
    }
    return results;
  }

  /**
   * Update Care Plan Task Status
   */
  async updateTaskStatus(
    taskId: string,
    dto: UpdateTaskStatusDto,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    try {
      const existing = await this.prisma.carePlanTask.findUnique({ where: { id: taskId } });
      if (existing) {
        await this.verifyPatientAccess(existing.patientId, existing.hospitalId, actorId, actorRole, actorHospitalId);

        const updated = await this.prisma.carePlanTask.update({
          where: { id: taskId },
          data: {
            status: dto.status,
            completedAt: dto.status === 'COMPLETED' ? new Date() : null,
            completedBy: dto.status === 'COMPLETED' ? actorId : null,
          },
        });

        await this.auditService.log({
          actorId,
          role: actorRole,
          action: 'CARE_PLAN_TASK_UPDATED',
          resource: `Task/${taskId}`,
          details: `Updated task status to "${dto.status}".`,
        });

        return updated;
      }
    } catch (err) {
      if (err instanceof ForbiddenException || err instanceof NotFoundException) throw err;
    }

    // Memory update
    for (const [, tasks] of this.memoryTasks) {
      const t = tasks.find((item) => item.id === taskId);
      if (t) {
        t.status = dto.status;
        if (dto.status === 'COMPLETED') {
          t.completedAt = new Date().toISOString();
          t.completedBy = actorId;
        }

        await this.auditService.log({
          actorId,
          role: actorRole,
          action: 'CARE_PLAN_TASK_UPDATED',
          resource: `Task/${taskId}`,
          details: `Updated task status to "${dto.status}".`,
        });

        return t;
      }
    }

    throw new NotFoundException(`Care plan task "${taskId}" not found.`);
  }
}
