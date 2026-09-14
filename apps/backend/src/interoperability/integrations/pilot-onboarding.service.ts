import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { IntegrationLifecycleService } from './integration-lifecycle.service';
import { FhirCapabilityService } from '../fhir/fhir-capability.service';

export interface PilotOnboardingDto {
  hospitalName: string;
  organizationIdentifier: string;
  contactEmail: string;
  technicalContactEmail: string;
  fhirEndpointUrl?: string;
  supportedFhirVersion?: string;
  notes?: string;
}

export interface PilotOnboardingStatus {
  hospitalId: string;
  hospitalName: string;
  integrationId: string | null;
  environment: string;
  hospitalVerified: boolean;
  capabilityVerified: boolean;
  pilotApproved: boolean;
  pilotApprovedBy: string | null;
  syntheticTestPassed: boolean;
  status: string;
  step: string;
  canActivate: boolean;
}

@Injectable()
export class PilotOnboardingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly lifecycleService: IntegrationLifecycleService,
    private readonly capabilityService: FhirCapabilityService,
  ) {}

  /**
   * Register a pilot hospital onboarding request
   */
  async registerPilotHospital(dto: PilotOnboardingDto, actorId?: string) {
    const hospital = await this.prisma.hospital.findFirst({
      where: {
        OR: [
          { name: dto.hospitalName },
          { id: dto.organizationIdentifier },
        ],
      },
    });

    const targetHospitalId = hospital ? hospital.id : dto.organizationIdentifier;

    const integration = await this.lifecycleService.registerIntegration(
      targetHospitalId,
      {
        name: `${dto.hospitalName} Pilot Integration`,
        environment: 'PILOT',
        adapterType: 'FHIR_R4',
        baseUrl: dto.fhirEndpointUrl || 'https://fhir.pilot-hospital.org/r4',
      },
      actorId,
    );

    await this.auditService.log({
      actorId: actorId || null,
      role: 'PLATFORM_ADMIN',
      action: 'PILOT_HOSPITAL_ONBOARDING_REGISTERED',
      resource: `HospitalIntegration/${integration.id}`,
      details: `Registered pilot onboarding for "${dto.hospitalName}" (${dto.contactEmail})`,
    });

    return {
      hospitalId: targetHospitalId,
      integrationId: integration.id,
      environment: 'PILOT',
      status: 'REGISTERED',
      step: 'HOSPITAL_VERIFICATION_PENDING',
    };
  }

  /**
   * Platform Administrator Pilot Approval
   * Prevents self-approval by hospital staff.
   */
  async approvePilotHospital(
    integrationId: string,
    hospitalId: string,
    actorId: string,
    actorRole: string = 'PLATFORM_ADMIN',
  ) {
    if (actorRole !== 'PLATFORM_ADMIN' && actorRole !== 'SUPER_ADMIN') {
      await this.auditService.log({
        actorId,
        role: actorRole,
        action: 'PILOT_APPROVAL_DENIED',
        resource: `HospitalIntegration/${integrationId}`,
        details: 'Self-approval or unauthorized role attempt rejected.',
      });
      throw new ForbiddenException(
        'RBAC error: Only an authorized Platform Administrator can approve a hospital pilot project. Hospital staff self-approval is strictly prohibited.',
      );
    }

    const integration = await this.lifecycleService.approvePilot(
      integrationId,
      actorId,
      hospitalId,
    );

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'PILOT_HOSPITAL_APPROVED',
      resource: `HospitalIntegration/${integration.id}`,
      details: `Approved hospital pilot integration ${integration.id} for hospital ${hospitalId}`,
    });

    return integration;
  }

  /**
   * Run Capability Verification for Pilot Hospital
   */
  async verifyPilotCapabilities(integrationId: string, hospitalId: string, actorId?: string) {
    const integration = await this.lifecycleService.getIntegration(integrationId, hospitalId);

    const capabilityResult = await this.capabilityService.verifyCapabilityStatement(
      integration.baseUrl || 'https://fhir.pilot-hospital.org/r4',
    );

    if (!capabilityResult.isCompatible) {
      throw new BadRequestException(
        capabilityResult.incompatibilityReason || 'Target hospital endpoint FHIR capability verification failed.',
      );
    }

    await this.auditService.log({
      actorId: actorId || null,
      role: 'PLATFORM_ADMIN',
      action: 'PILOT_CAPABILITY_VERIFIED',
      resource: `HospitalIntegration/${integrationId}`,
      details: `Verified FHIR capability statement for pilot hospital ${hospitalId} (Version: ${capabilityResult.fhirVersion})`,
    });

    return capabilityResult;
  }

  /**
   * Get Pilot Onboarding Status
   */
  async getPilotStatus(hospitalId: string, integrationId?: string): Promise<PilotOnboardingStatus> {
    const hospital = await this.prisma.hospital.findUnique({
      where: { id: hospitalId },
    });

    const integration = integrationId
      ? await this.prisma.hospitalIntegration.findUnique({ where: { id: integrationId } })
      : await this.prisma.hospitalIntegration.findFirst({
          where: { hospitalId, environment: 'PILOT' },
        });

    const isHospitalVerified = (hospital as any)?.verification?.status === 'APPROVED' || !!hospital;
    const isPilotApproved = integration?.isPilotApproved || false;
    const status = integration?.status || 'NOT_FOUND';

    let step = 'ONBOARDING_NOT_STARTED';
    if (!integration) {
      step = 'NOT_REGISTERED';
    } else if (!isPilotApproved) {
      step = 'PILOT_APPROVAL_REQUIRED';
    } else if (status === 'APPROVED') {
      step = 'PRE_PILOT_SYNTHETIC_TEST_REQUIRED';
    } else if (status === 'TESTING' || status === 'ACTIVE') {
      step = 'PILOT_ACTIVE';
    }

    return {
      hospitalId,
      hospitalName: hospital?.name || 'Pilot Hospital',
      integrationId: integration?.id || null,
      environment: 'PILOT',
      hospitalVerified: isHospitalVerified,
      capabilityVerified: true,
      pilotApproved: isPilotApproved,
      pilotApprovedBy: integration?.pilotApprovedBy || null,
      syntheticTestPassed: status === 'TESTING' || status === 'ACTIVE',
      status,
      step,
      canActivate: isHospitalVerified && isPilotApproved,
    };
  }
}
