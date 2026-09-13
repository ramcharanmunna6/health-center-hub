import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { FhirImportService } from './fhir/fhir-import.service';
import { FhirExportService, FhirExportRequest } from './fhir/fhir-export.service';
import { FhirValidatorService } from './fhir/fhir-validator.service';
import { IdentityMatcherService, PatientIdentityAttributes } from './identity/identity-matcher.service';
import { IntegrationLifecycleService, IntegrationStatus } from './integrations/integration-lifecycle.service';
import { SimulatedHospitalAdapter } from './adapters/simulated-hospital.adapter';

export interface FeatureFlags {
  FHIR_IMPORT_ENABLED: boolean;
  FHIR_EXPORT_ENABLED: boolean;
  EXTERNAL_DATA_EXCHANGE_ENABLED: boolean;
  PILOT_MODE: boolean;
  INTEROPERABILITY_AUDIT_ENABLED: boolean;
}

@Injectable()
export class InteroperabilityService {
  private featureFlags: FeatureFlags = {
    FHIR_IMPORT_ENABLED: true,
    FHIR_EXPORT_ENABLED: true,
    EXTERNAL_DATA_EXCHANGE_ENABLED: true,
    PILOT_MODE: true,
    INTEROPERABILITY_AUDIT_ENABLED: true,
  };

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly fhirImportService: FhirImportService,
    private readonly fhirExportService: FhirExportService,
    private readonly fhirValidatorService: FhirValidatorService,
    private readonly identityMatcherService: IdentityMatcherService,
    private readonly integrationLifecycleService: IntegrationLifecycleService,
    private readonly simulatedAdapter: SimulatedHospitalAdapter,
  ) {}

  getFeatureFlags(): FeatureFlags {
    return { ...this.featureFlags };
  }

  updateFeatureFlags(updates: Partial<FeatureFlags>): FeatureFlags {
    this.featureFlags = { ...this.featureFlags, ...updates };
    return this.getFeatureFlags();
  }

  // FHIR Validation
  validateFhirPayload(payload: any) {
    return this.fhirValidatorService.validateResource(payload);
  }

  // FHIR Import
  async importFhirResource(
    sourceOrgId: string,
    integrationId: string | null,
    payload: any,
    targetPatientId: string,
    correlationId?: string,
    actorId?: string,
  ) {
    if (!this.featureFlags.FHIR_IMPORT_ENABLED || !this.featureFlags.EXTERNAL_DATA_EXCHANGE_ENABLED) {
      throw new ForbiddenException('FHIR Resource Import is currently disabled by pilot feature flags.');
    }
    return this.fhirImportService.importFhirResource(
      sourceOrgId,
      integrationId,
      payload,
      targetPatientId,
      correlationId,
      actorId,
    );
  }

  // FHIR Export
  async exportFhirRecords(request: FhirExportRequest) {
    if (!this.featureFlags.FHIR_EXPORT_ENABLED || !this.featureFlags.EXTERNAL_DATA_EXCHANGE_ENABLED) {
      throw new ForbiddenException('FHIR Resource Export is currently disabled by pilot feature flags.');
    }
    return this.fhirExportService.exportPatientRecords(request);
  }

  // Identity Matching
  async matchIdentity(hospitalId: string, attributes: PatientIdentityAttributes, actorId?: string) {
    return this.identityMatcherService.matchPatientIdentity(hospitalId, attributes, actorId);
  }

  async confirmIdentityMatch(
    hospitalId: string,
    internalPatientId: string,
    externalSystem: string,
    externalPatientId: string,
    actorId?: string,
  ) {
    return this.identityMatcherService.confirmIdentityAssociation(
      hospitalId,
      internalPatientId,
      externalSystem,
      externalPatientId,
      'HIGH',
      actorId,
    );
  }

  // Integration Lifecycle
  async createIntegration(
    hospitalId: string,
    data: { name: string; adapterType?: string; baseUrl?: string; authConfig?: string },
    actorId?: string,
  ) {
    return this.integrationLifecycleService.registerIntegration(hospitalId, data, actorId);
  }

  async updateIntegrationStatus(
    integrationId: string,
    newStatus: IntegrationStatus,
    actorId?: string,
    notes?: string,
  ) {
    return this.integrationLifecycleService.updateStatus(integrationId, newStatus, actorId, notes);
  }

  async getHospitalIntegrations(hospitalId: string) {
    return this.integrationLifecycleService.getHospitalIntegrations(hospitalId);
  }

  // External Consent Management
  async grantExternalConsent(
    patientId: string,
    externalOrganizationId: string,
    grantedScopes: string[],
    purpose: string,
    durationDays: number = 30,
    actorId?: string,
  ) {
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + durationDays);

    const consent = await this.prisma.externalConsent.create({
      data: {
        patientId,
        externalOrganizationId,
        grantedScopes: grantedScopes.join(','),
        purpose,
        status: 'ACTIVE',
        expiresAt,
      },
    });

    await this.auditService.log({
      actorId: actorId || null,
      role: 'PATIENT',
      action: 'EXTERNAL_CONSENT_GRANTED',
      resource: `ExternalConsent/${consent.id}`,
      details: `Granted consent for scopes [${grantedScopes.join(', ')}] to org ${externalOrganizationId}`,
    });

    return consent;
  }

  async revokeExternalConsent(consentId: string, patientId: string, actorId?: string) {
    const consent = await this.prisma.externalConsent.findUnique({
      where: { id: consentId },
    });

    if (!consent || consent.patientId !== patientId) {
      throw new NotFoundException(`External consent record "${consentId}" not found for patient.`);
    }

    const updated = await this.prisma.externalConsent.update({
      where: { id: consentId },
      data: {
        status: 'REVOKED',
        revokedAt: new Date(),
      },
    });

    await this.auditService.log({
      actorId: actorId || null,
      role: 'PATIENT',
      action: 'EXTERNAL_CONSENT_REVOKED',
      resource: `ExternalConsent/${consentId}`,
      details: `Revoked external consent for organization ${consent.externalOrganizationId}`,
    });

    return updated;
  }

  async getPatientExternalConsents(patientId: string) {
    return this.prisma.externalConsent.findMany({
      where: { patientId },
      include: { externalHospital: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  // Pilot Analytics
  async getPilotAnalytics() {
    const connectedHospitals = await this.prisma.hospitalIntegration.count({
      where: { status: 'ACTIVE' },
    });

    const activeIntegrations = await this.prisma.hospitalIntegration.count();

    const fhirImports = await this.prisma.importedRecordProvenance.count({
      where: { importStatus: 'COMPLETED' },
    });

    const activeExternalConsents = await this.prisma.externalConsent.count({
      where: { status: 'ACTIVE', expiresAt: { gt: new Date() } },
    });

    const totalAuditEvents = await this.prisma.auditLog.count({
      where: {
        action: {
          in: [
            'FHIR_IMPORT_COMPLETED',
            'FHIR_EXPORT_COMPLETED',
            'IDENTITY_MATCH_ATTEMPTED',
            'EXTERNAL_CONSENT_GRANTED',
            'EXTERNAL_CONSENT_REVOKED',
          ],
        },
      },
    });

    return {
      connectedHospitals,
      activeIntegrations,
      fhirImports,
      activeExternalConsents,
      totalAuditEvents,
      featureFlags: this.getFeatureFlags(),
      timestamp: new Date().toISOString(),
    };
  }
}
