import { Injectable, BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';

export type IntegrationStatus =
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'TESTING'
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'REVOKED';

const VALID_STATUS_TRANSITIONS: Record<IntegrationStatus, IntegrationStatus[]> = {
  PENDING: ['UNDER_REVIEW', 'REVOKED'],
  UNDER_REVIEW: ['APPROVED', 'REVOKED'],
  APPROVED: ['TESTING', 'REVOKED'],
  TESTING: ['ACTIVE', 'SUSPENDED', 'REVOKED'],
  ACTIVE: ['SUSPENDED', 'REVOKED'],
  SUSPENDED: ['ACTIVE', 'REVOKED'],
  REVOKED: [],
};

@Injectable()
export class IntegrationLifecycleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Register a new hospital integration request
   */
  async registerIntegration(
    hospitalId: string,
    data: {
      name: string;
      adapterType?: string;
      baseUrl?: string;
      authConfig?: string;
    },
    actorId?: string,
  ) {
    const hospital = await this.prisma.hospital.findUnique({
      where: { id: hospitalId },
    });

    if (!hospital) {
      throw new NotFoundException(`Hospital with ID "${hospitalId}" not found.`);
    }

    const integration = await this.prisma.hospitalIntegration.create({
      data: {
        hospitalId,
        name: data.name,
        adapterType: data.adapterType || 'SIMULATED',
        baseUrl: data.baseUrl || null,
        authConfig: data.authConfig || null,
        status: 'PENDING',
      },
    });

    await this.auditService.log({
      actorId: actorId || null,
      role: 'HOSPITAL_ADMIN',
      action: 'INTEGRATION_CREATED',
      resource: `HospitalIntegration/${integration.id}`,
      details: `Created integration request "${data.name}" (Status: PENDING)`,
    });

    return integration;
  }

  /**
   * Transition integration status safely
   */
  async updateStatus(
    integrationId: string,
    newStatus: IntegrationStatus,
    actorId?: string,
    notes?: string,
  ) {
    const integration = await this.prisma.hospitalIntegration.findUnique({
      where: { id: integrationId },
    });

    if (!integration) {
      throw new NotFoundException(`Hospital integration with ID "${integrationId}" not found.`);
    }

    const currentStatus = integration.status as IntegrationStatus;
    const allowedNextStatuses = VALID_STATUS_TRANSITIONS[currentStatus] || [];

    if (!allowedNextStatuses.includes(newStatus)) {
      throw new BadRequestException(
        `Invalid status transition from "${currentStatus}" to "${newStatus}". Allowed transitions: ${allowedNextStatuses.join(', ') || 'None'}`,
      );
    }

    const updated = await this.prisma.hospitalIntegration.update({
      where: { id: integrationId },
      data: { status: newStatus },
    });

    await this.auditService.log({
      actorId: actorId || null,
      role: 'SYSTEM',
      action: `INTEGRATION_${newStatus}`,
      resource: `HospitalIntegration/${integrationId}`,
      details: `Updated integration status from "${currentStatus}" to "${newStatus}". Notes: ${notes || 'N/A'}`,
    });

    return updated;
  }

  /**
   * Get hospital integrations with verification onboarding checklist status
   */
  async getHospitalIntegrations(hospitalId: string) {
    const integrations = await this.prisma.hospitalIntegration.findMany({
      where: { hospitalId },
      orderBy: { createdAt: 'desc' },
    });

    return integrations.map((int) => ({
      ...int,
      onboardingChecklist: {
        hospitalVerified: true,
        integrationApproved: ['APPROVED', 'TESTING', 'ACTIVE'].includes(int.status),
        testingPassed: ['TESTING', 'ACTIVE'].includes(int.status),
        pilotActive: int.status === 'ACTIVE',
      },
    }));
  }
}
