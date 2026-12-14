import { Injectable, NotFoundException, BadRequestException, ForbiddenException, UnauthorizedException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MetricsService } from '../common/observability/metrics.service';
import { UserRole } from '../common/enums/user-role.enum';

export interface CreateIncidentParams {
  ruleId: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  title: string;
  safeSummary: string;
  hospitalId?: string;
  correlationId?: string;
  deduplicationKey: string;
}

@Injectable()
export class IncidentService {
  private readonly logger = new Logger('IncidentService');

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly metricsService: MetricsService,
  ) {}

  /**
   * Create a new incident or update lastDetectedAt for an existing open incident (Deduplication)
   */
  async createOrUpdateIncident(params: CreateIncidentParams) {
    const existing = await this.prisma.incident.findUnique({
      where: { deduplicationKey: params.deduplicationKey },
    });

    if (existing && existing.status !== 'RESOLVED') {
      // Deduplicate: Update lastDetectedAt on existing active incident
      const updated = await this.prisma.incident.update({
        where: { id: existing.id },
        data: { lastDetectedAt: new Date() },
      });

      this.metricsService.recordHttpRequest('SYSTEM', 'INCIDENT_DEDUPLICATED', 200, 0);
      return { incident: updated, isNew: false };
    }

    // Create new Incident record
    const incident = await this.prisma.incident.create({
      data: {
        ruleId: params.ruleId,
        severity: params.severity,
        title: params.title,
        safeSummary: params.safeSummary,
        hospitalId: params.hospitalId || null,
        correlationId: params.correlationId || null,
        deduplicationKey: params.deduplicationKey,
        status: 'OPEN',
      },
    });

    await this.auditService.log({
      role: 'SYSTEM',
      action: 'INCIDENT_CREATED',
      resource: `Incident:${incident.id}`,
      details: `Created ${incident.severity} incident for rule ${incident.ruleId} (Hospital: ${incident.hospitalId || 'GLOBAL'})`,
    });

    return { incident, isNew: true };
  }

  private assertAuthenticatedUser(user: { id?: string; role?: string; hospitalId?: string }) {
    if (!user || typeof user.id !== 'string' || !user.id.trim() || typeof user.role !== 'string' || !user.role.trim()) {
      throw new UnauthorizedException('Authenticated user identity is required.');
    }
  }

  private isHospitalScopedRole(role: string): boolean {
    return role === UserRole.HOSPITAL_STAFF || role === UserRole.HOSPITAL_ADMIN || role === UserRole.DOCTOR;
  }

  /**
   * Get list of incidents with tenant isolation and role checks
   */
  async getIncidents(user: { id: string; role: string; hospitalId?: string }, hospitalIdQuery?: string) {
    this.assertAuthenticatedUser(user);

    // Patients and Caregivers cannot access operational incidents
    if (user.role === UserRole.PATIENT || user.role === UserRole.CAREGIVER) {
      await this.auditService.log({
        actorId: user.id,
        role: user.role,
        action: 'INCIDENT_ACCESS_DENIED',
        resource: 'Incidents',
        details: 'Patient or Caregiver attempted unauthorized access to internal operational incidents.',
      });
      throw new ForbiddenException('Patients and Caregivers are denied access to internal operational incidents.');
    }

    this.verifyUserRole(user.role);

    // Enforce Tenant Isolation for Hospital Staff, Hospital Admin, and Doctor
    let targetHospitalId: string | undefined = undefined;

    if (this.isHospitalScopedRole(user.role)) {
      if (!user.hospitalId) {
        throw new ForbiddenException('Hospital ownership context missing for operational incident access.');
      }
      if (hospitalIdQuery && hospitalIdQuery !== user.hospitalId) {
        await this.auditService.log({
          actorId: user.id,
          role: user.role,
          action: 'INCIDENT_ACCESS_DENIED',
          resource: `Hospital:${hospitalIdQuery}`,
          details: `Cross-hospital incident access attempt denied for user ${user.id}`,
        });
        throw new ForbiddenException('Cross-hospital operational incident access is strictly forbidden.');
      }
      targetHospitalId = user.hospitalId;
    } else if (hospitalIdQuery) {
      targetHospitalId = hospitalIdQuery;
    }

    return this.prisma.incident.findMany({
      where: targetHospitalId ? { hospitalId: targetHospitalId } : {},
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  /**
   * Get single incident by ID with tenant isolation
   */
  async getIncidentById(id: string, user: { id: string; role: string; hospitalId?: string }) {
    this.assertAuthenticatedUser(user);
    this.verifyUserRole(user.role);

    const incident = await this.prisma.incident.findUnique({ where: { id } });
    if (!incident) throw new NotFoundException(`Incident ${id} not found.`);

    if (this.isHospitalScopedRole(user.role)) {
      if (!user.hospitalId || !incident.hospitalId || incident.hospitalId !== user.hospitalId) {
        await this.auditService.log({
          actorId: user.id,
          role: user.role,
          action: 'INCIDENT_ACCESS_DENIED',
          resource: `Incident:${id}`,
          details: `Cross-hospital incident access attempt denied for user ${user.id}`,
        });
        throw new ForbiddenException('Cross-hospital operational incident access is strictly forbidden.');
      }
    }

    return incident;
  }

  /**
   * Acknowledge an open incident (OPEN -> ACKNOWLEDGED)
   */
  async acknowledgeIncident(id: string, user: { id: string; role: string; hospitalId?: string }) {
    const incident = await this.getIncidentById(id, user);

    if (incident.status !== 'OPEN') {
      throw new BadRequestException(`Cannot acknowledge incident ${id} with status ${incident.status}. Must be OPEN.`);
    }

    const updated = await this.prisma.incident.update({
      where: { id },
      data: {
        status: 'ACKNOWLEDGED',
        acknowledgedAt: new Date(),
        acknowledgedBy: user.id,
      },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'INCIDENT_ACKNOWLEDGED',
      resource: `Incident:${id}`,
      details: `Incident ${id} acknowledged by user ${user.id}`,
    });

    return updated;
  }

  /**
   * Resolve an incident (OPEN/ACKNOWLEDGED -> RESOLVED)
   */
  async resolveIncident(id: string, user: { id: string; role: string; hospitalId?: string }) {
    const incident = await this.getIncidentById(id, user);

    if (incident.status === 'RESOLVED') {
      throw new BadRequestException(`Incident ${id} is already RESOLVED.`);
    }

    const updated = await this.prisma.incident.update({
      where: { id },
      data: {
        status: 'RESOLVED',
        resolvedAt: new Date(),
        resolvedBy: user.id,
      },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'INCIDENT_RESOLVED',
      resource: `Incident:${id}`,
      details: `Incident ${id} resolved by user ${user.id}`,
    });

    return updated;
  }

  private verifyUserRole(role: string) {
    const allowedRoles = [UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN, 'ADMIN'];
    if (!allowedRoles.includes(role as any)) {
      throw new ForbiddenException('Operational incident functionality is restricted to operational staff and administrators.');
    }
  }
}
