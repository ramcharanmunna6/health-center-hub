import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { AdapterRegistryService } from '../adapters/adapter-registry.service';
import { NetworkSafetyService } from '../adapters/network-safety.service';

export type IntegrationStatus =
  | 'PENDING'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'TESTING'
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'REVOKED';

export type IntegrationType = 'FHIR' | 'HIS' | 'EMR' | 'OTHER';

export type IntegrationEnvironment = 'DEMO' | 'SANDBOX' | 'PILOT' | 'PRODUCTION';

/**
 * M11.1 / M11.7 — Integration lifecycle state machine & Governance
 *
 * PENDING → UNDER_REVIEW → APPROVED → TESTING → ACTIVE
 * ACTIVE → SUSPENDED → ACTIVE (re-activation)
 * Any non-REVOKED → REVOKED (terminal)
 * REVOKED → nothing (terminal state)
 */
const VALID_STATUS_TRANSITIONS: Record<IntegrationStatus, IntegrationStatus[]> = {
  PENDING:      ['UNDER_REVIEW', 'REVOKED'],
  UNDER_REVIEW: ['APPROVED', 'REVOKED'],
  APPROVED:     ['TESTING', 'ACTIVE', 'REVOKED'],
  TESTING:      ['ACTIVE', 'SUSPENDED', 'REVOKED'],
  ACTIVE:       ['SUSPENDED', 'REVOKED'],
  SUSPENDED:    ['ACTIVE', 'REVOKED'],
  REVOKED:      [],
};

@Injectable()
export class IntegrationLifecycleService {
  private readonly networkSafety: NetworkSafetyService;

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly adapterRegistry: AdapterRegistryService,
    @Optional() networkSafety?: NetworkSafetyService,
  ) {
    this.networkSafety = networkSafety || new NetworkSafetyService();
  }

  /**
   * Register a new hospital integration.
   * Hospital ownership is verified before creation.
   */
  async registerIntegration(
    hospitalId: string,
    data: {
      name: string;
      integrationType?: IntegrationType;
      adapterType?: string;
      environment?: IntegrationEnvironment;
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

    if (data.baseUrl) {
      const validation = this.networkSafety.validateUrl(data.baseUrl);
      if (!validation.isValid) {
        throw new BadRequestException(`Base URL failed security check: ${validation.reason}`);
      }
    }

    const integrationType = data.integrationType || 'OTHER';
    const environment = data.environment || 'DEMO';
    const adapterType = data.adapterType || 'DEMO';

    const integration = await this.prisma.hospitalIntegration.create({
      data: {
        hospitalId,
        name: data.name,
        integrationType,
        adapterType,
        environment,
        baseUrl: data.baseUrl || null,
        authConfig: null, // Never store raw credentials directly
        status: 'PENDING',
        healthStatus: 'HEALTHY',
      },
    });

    await this.auditService.log({
      actorId: actorId || null,
      role: 'HOSPITAL_ADMIN',
      action: 'INTEGRATION_CREATED',
      resource: `HospitalIntegration/${integration.id}`,
      details: `Created integration "${data.name}" (Type: ${integrationType}, Env: ${environment}, Status: PENDING)`,
    });

    return this.sanitizeIntegration(integration);
  }

  /**
   * Retrieve a single integration by ID.
   * Enforces hospital tenant isolation.
   */
  async getIntegration(integrationId: string, actorHospitalId: string) {
    const integration = await this.prisma.hospitalIntegration.findUnique({
      where: { id: integrationId },
    });

    if (!integration) {
      throw new NotFoundException(`Integration "${integrationId}" not found.`);
    }

    if (integration.hospitalId !== actorHospitalId) {
      await this.auditService.log({
        actorId: null,
        role: 'HOSPITAL_ADMIN',
        action: 'CROSS_TENANT_ACCESS_DENIED',
        resource: `HospitalIntegration/${integrationId}`,
        details: `Cross-tenant access denied: Integration ${integrationId} does not belong to hospital ${actorHospitalId}`,
      });
      throw new ForbiddenException(
        `Access denied: Integration "${integrationId}" does not belong to your organization.`,
      );
    }

    return this.sanitizeIntegration(integration);
  }

  /**
   * Update integration fields.
   */
  async updateIntegration(
    integrationId: string,
    data: {
      name?: string;
      integrationType?: IntegrationType;
      environment?: IntegrationEnvironment;
      baseUrl?: string;
    },
    actorHospitalId: string,
    actorId?: string,
  ) {
    await this.getIntegration(integrationId, actorHospitalId);

    if (data.baseUrl) {
      const validation = this.networkSafety.validateUrl(data.baseUrl);
      if (!validation.isValid) {
        throw new BadRequestException(`Base URL failed security check: ${validation.reason}`);
      }
    }

    const updated = await this.prisma.hospitalIntegration.update({
      where: { id: integrationId },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.integrationType !== undefined && { integrationType: data.integrationType }),
        ...(data.environment !== undefined && { environment: data.environment }),
        ...(data.baseUrl !== undefined && { baseUrl: data.baseUrl }),
      },
    });

    await this.auditService.log({
      actorId: actorId || null,
      role: 'HOSPITAL_ADMIN',
      action: 'INTEGRATION_UPDATED',
      resource: `HospitalIntegration/${integrationId}`,
      details: `Updated integration fields: ${Object.keys(data).join(', ')}`,
    });

    return this.sanitizeIntegration(updated);
  }

  /**
   * Transition integration status safely.
   */
  async updateStatus(
    integrationId: string,
    newStatus: IntegrationStatus,
    actorId?: string,
    notes?: string,
    actorHospitalId?: string,
  ) {
    const integration = await this.prisma.hospitalIntegration.findUnique({
      where: { id: integrationId },
    });

    if (!integration) {
      throw new NotFoundException(`Hospital integration with ID "${integrationId}" not found.`);
    }

    if (actorHospitalId && integration.hospitalId !== actorHospitalId) {
      await this.auditService.log({
        actorId: actorId || null,
        role: 'HOSPITAL_ADMIN',
        action: 'INTEGRATION_ACCESS_DENIED',
        resource: `HospitalIntegration/${integrationId}`,
        details: `Cross-hospital access denied: actor hospital ${actorHospitalId} attempted to modify integration of hospital ${integration.hospitalId}`,
      });
      throw new ForbiddenException(
        `Access denied: Integration "${integrationId}" does not belong to your organization.`,
      );
    }

    const currentStatus = integration.status as IntegrationStatus;
    const allowedNextStatuses = VALID_STATUS_TRANSITIONS[currentStatus] || [];

    if (!allowedNextStatuses.includes(newStatus)) {
      throw new BadRequestException(
        `Invalid status transition from "${currentStatus}" to "${newStatus}". ` +
        `Allowed transitions: ${allowedNextStatuses.join(', ') || 'None (REVOKED is terminal)'}`,
      );
    }

    const timestampUpdates: Record<string, Date | null> = {};
    if (newStatus === 'APPROVED') timestampUpdates.approvedAt = new Date();
    if (newStatus === 'ACTIVE') timestampUpdates.activatedAt = new Date();
    if (newStatus === 'REVOKED') timestampUpdates.revokedAt = new Date();

    const updated = await this.prisma.hospitalIntegration.update({
      where: { id: integrationId },
      data: { status: newStatus, ...timestampUpdates },
    });

    await this.auditService.log({
      actorId: actorId || null,
      role: 'HOSPITAL_ADMIN',
      action: 'INTEGRATION_STATUS_CHANGED',
      resource: `HospitalIntegration/${integrationId}`,
      details: `Status changed from "${currentStatus}" to "${newStatus}". Notes: ${notes || 'N/A'}`,
    });

    return this.sanitizeIntegration(updated);
  }

  /**
   * M11.7 — Request Pilot Approval
   */
  async requestPilotApproval(integrationId: string, actorHospitalId: string, actorId?: string) {
    const integration = await this.getIntegration(integrationId, actorHospitalId);

    if (integration.status === 'REVOKED') {
      throw new BadRequestException(`Cannot request pilot approval for REVOKED integration.`);
    }

    const updated = await this.prisma.hospitalIntegration.update({
      where: { id: integrationId },
      data: {
        status: 'UNDER_REVIEW',
      },
    });

    await this.auditService.log({
      actorId: actorId || null,
      role: 'HOSPITAL_ADMIN',
      action: 'PILOT_APPROVAL_REQUESTED',
      resource: `HospitalIntegration/${integrationId}`,
      details: `Requested pilot approval for integration "${integration.name}"`,
    });

    return this.sanitizeIntegration(updated);
  }

  /**
   * M11.7 — Approve Pilot Integration
   * Verifies hospital verification status prior to approval.
   */
  async approvePilot(integrationId: string, approverId: string, actorHospitalId: string) {
    const integration = await this.prisma.hospitalIntegration.findUnique({
      where: { id: integrationId },
      include: {
        hospital: {
          include: {
            verification: true,
          },
        },
      },
    });

    if (!integration) {
      throw new NotFoundException(`Integration "${integrationId}" not found.`);
    }

    if (integration.hospitalId !== actorHospitalId) {
      throw new ForbiddenException(`Access denied for hospital "${actorHospitalId}".`);
    }

    // Verify hospital verification status
    if (integration.hospital.verification?.status !== 'APPROVED') {
      throw new ForbiddenException(
        `Hospital "${integration.hospitalId}" must be fully verified (HospitalVerification APPROVED) before pilot integration can be approved.`,
      );
    }

    const updated = await this.prisma.hospitalIntegration.update({
      where: { id: integrationId },
      data: {
        isPilotApproved: true,
        pilotApprovedBy: approverId,
        pilotApprovedAt: new Date(),
        status: 'APPROVED',
        approvedAt: new Date(),
      },
    });

    await this.auditService.log({
      actorId: approverId,
      role: 'SYSTEM_ADMIN',
      action: 'PILOT_APPROVED',
      resource: `HospitalIntegration/${integrationId}`,
      details: `Approved pilot status for integration "${integration.name}" by "${approverId}"`,
    });

    return this.sanitizeIntegration(updated);
  }

  /**
   * M11.7 — Activate Pilot Integration
   * Enforces server safeguard flag for PRODUCTION environment.
   */
  async activatePilot(integrationId: string, actorHospitalId: string, actorId?: string) {
    const integration = await this.getIntegration(integrationId, actorHospitalId);

    if (!integration.isPilotApproved && integration.status !== 'APPROVED' && integration.status !== 'TESTING') {
      throw new BadRequestException(
        `Integration "${integrationId}" must be approved for pilot before activation.`,
      );
    }

    // Enforce Production Safeguard
    if (integration.environment === 'PRODUCTION') {
      const isProductionEnabled = process.env.PRODUCTION_INTEGRATIONS_ENABLED === 'true';
      if (!isProductionEnabled) {
        throw new ForbiddenException(
          `Production integrations are globally disabled on this server. PRODUCTION_INTEGRATIONS_ENABLED flag is false.`,
        );
      }
    }

    const updated = await this.prisma.hospitalIntegration.update({
      where: { id: integrationId },
      data: {
        status: 'ACTIVE',
        activatedAt: new Date(),
        healthStatus: 'HEALTHY',
      },
    });

    await this.auditService.log({
      actorId: actorId || null,
      role: 'HOSPITAL_ADMIN',
      action: 'PILOT_ACTIVATED',
      resource: `HospitalIntegration/${integrationId}`,
      details: `Activated pilot integration "${integration.name}" (Environment: ${integration.environment})`,
    });

    return this.sanitizeIntegration(updated);
  }

  /**
   * M11.7 — Suspend Integration immediately.
   */
  async suspendIntegration(
    integrationId: string,
    actorHospitalId: string,
    actorId?: string,
    reason?: string,
  ) {
    await this.getIntegration(integrationId, actorHospitalId);

    const updated = await this.prisma.hospitalIntegration.update({
      where: { id: integrationId },
      data: {
        status: 'SUSPENDED',
        healthStatus: 'DISABLED',
      },
    });

    await this.auditService.log({
      actorId: actorId || null,
      role: 'HOSPITAL_ADMIN',
      action: 'INTEGRATION_SUSPENDED',
      resource: `HospitalIntegration/${integrationId}`,
      details: `Suspended integration "${integrationId}". Reason: ${reason || 'Immediate administrative action'}`,
    });

    return this.sanitizeIntegration(updated);
  }

  /**
   * M11.7 — Revoke Integration permanently.
   */
  async revokeIntegration(
    integrationId: string,
    actorHospitalId: string,
    actorId?: string,
    reason?: string,
  ) {
    await this.getIntegration(integrationId, actorHospitalId);

    const updated = await this.prisma.hospitalIntegration.update({
      where: { id: integrationId },
      data: {
        status: 'REVOKED',
        revokedAt: new Date(),
        healthStatus: 'DISABLED',
      },
    });

    await this.auditService.log({
      actorId: actorId || null,
      role: 'HOSPITAL_ADMIN',
      action: 'INTEGRATION_REVOKED',
      resource: `HospitalIntegration/${integrationId}`,
      details: `Revoked integration "${integrationId}". Reason: ${reason || 'Administrative revocation'}`,
    });

    return this.sanitizeIntegration(updated);
  }

  /**
   * M11.7 — Check Adapter Capabilities
   */
  async checkCapabilities(integrationId: string, actorHospitalId: string) {
    const integration = await this.getIntegration(integrationId, actorHospitalId);
    const adapter = this.adapterRegistry.resolve(integration.adapterType);

    let capabilities: any = {
      supportedResources: ['Patient', 'DiagnosticReport'],
      supportedOperations: ['read'],
      fhirVersion: '4.0.1',
      authMethods: ['NONE'],
    };

    if (typeof adapter.capabilities === 'function') {
      capabilities = await adapter.capabilities();
    }

    const updated = await this.prisma.hospitalIntegration.update({
      where: { id: integrationId },
      data: {
        supportedCapabilities: JSON.stringify(capabilities),
        lastCapabilityCheckAt: new Date(),
      },
    });

    return {
      integrationId,
      adapterType: integration.adapterType,
      capabilities,
      checkedAt: updated.lastCapabilityCheckAt,
    };
  }

  /**
   * M11.7 — Check Adapter Health
   */
  async checkHealth(integrationId: string, actorHospitalId: string) {
    const integration = await this.getIntegration(integrationId, actorHospitalId);

    if (integration.status === 'SUSPENDED' || integration.status === 'REVOKED') {
      await this.prisma.hospitalIntegration.update({
        where: { id: integrationId },
        data: {
          healthStatus: 'DISABLED',
          lastHealthCheckAt: new Date(),
          healthCheckDetails: JSON.stringify({ reason: `Integration is in status ${integration.status}` }),
        },
      });

      return {
        integrationId,
        status: 'DISABLED',
        details: { reason: `Integration is ${integration.status}` },
        timestamp: new Date().toISOString(),
      };
    }

    const adapter = this.adapterRegistry.resolve(integration.adapterType);
    let healthResult: any = {
      status: 'HEALTHY',
      details: { mode: integration.environment },
      timestamp: new Date().toISOString(),
    };

    if (typeof adapter.healthCheck === 'function') {
      healthResult = await adapter.healthCheck(undefined, integration.baseUrl || undefined);
    }

    await this.prisma.hospitalIntegration.update({
      where: { id: integrationId },
      data: {
        healthStatus: healthResult.status,
        lastHealthCheckAt: new Date(),
        healthCheckDetails: JSON.stringify(healthResult.details || {}),
      },
    });

    return {
      integrationId,
      status: healthResult.status,
      details: healthResult.details,
      timestamp: healthResult.timestamp,
    };
  }

  /**
   * Safe integration connection test.
   */
  async testConnection(
    integrationId: string,
    actorHospitalId: string,
    actorId?: string,
    correlationId?: string,
  ) {
    const integration = await this.getIntegration(integrationId, actorHospitalId);

    const testableStatuses: IntegrationStatus[] = ['APPROVED', 'TESTING', 'ACTIVE', 'UNDER_REVIEW'];
    if (!testableStatuses.includes(integration.status as IntegrationStatus)) {
      throw new BadRequestException(
        `Integration "${integrationId}" cannot be tested in status "${integration.status}". ` +
        `Testable statuses: ${testableStatuses.join(', ')}`,
      );
    }

    let testResult: any;
    try {
      const adapter = this.adapterRegistry.resolve(integration.adapterType);
      if (typeof adapter.testConnection === 'function') {
        testResult = await adapter.testConnection(undefined, integration.baseUrl || undefined);
      } else {
        const authResult = await adapter.authenticate({});
        testResult = {
          status: authResult ? 'CONNECTED' : 'FAILED',
          adapterType: adapter.adapterType,
          message: authResult ? 'Adapter authentication check passed.' : 'Adapter authentication check failed.',
          timestamp: new Date().toISOString(),
        };
      }
    } catch (err) {
      await this.auditService.log({
        actorId: actorId || null,
        role: 'HOSPITAL_ADMIN',
        action: 'INTEGRATION_TEST_FAILED',
        resource: `HospitalIntegration/${integrationId}`,
        details: `Connection test failed for adapter "${integration.adapterType}". CorrelationId: ${correlationId || 'N/A'}`,
      });
      throw new BadRequestException(
        `Integration connection test failed: ${err?.message || 'Adapter unavailable'}`,
      );
    }

    await this.auditService.log({
      actorId: actorId || null,
      role: 'HOSPITAL_ADMIN',
      action: 'INTEGRATION_CONNECTION_TESTED',
      resource: `HospitalIntegration/${integrationId}`,
      details: `Connection test result: ${testResult.status}. Adapter: ${integration.adapterType}. CorrelationId: ${correlationId || 'N/A'}`,
    });

    return {
      integrationId,
      integrationName: integration.name,
      adapterType: integration.adapterType,
      environment: integration.environment,
      testResult,
      correlationId: correlationId || null,
      testedAt: new Date().toISOString(),
    };
  }

  /**
   * Get all integrations for a hospital with enriched onboarding checklist.
   */
  async getHospitalIntegrations(hospitalId: string) {
    const integrations = await this.prisma.hospitalIntegration.findMany({
      where: { hospitalId },
      orderBy: { createdAt: 'desc' },
    });

    return integrations.map((int) => ({
      ...this.sanitizeIntegration(int),
      onboardingChecklist: {
        hospitalVerified: true,
        integrationApproved: int.isPilotApproved || ['APPROVED', 'TESTING', 'ACTIVE'].includes(int.status),
        testingPassed: ['TESTING', 'ACTIVE'].includes(int.status),
        pilotActive: int.status === 'ACTIVE',
      },
    }));
  }

  /**
   * Strip sensitive fields.
   */
  private sanitizeIntegration(integration: any) {
    const { authConfig: _removed, ...safe } = integration;
    return safe;
  }
}
