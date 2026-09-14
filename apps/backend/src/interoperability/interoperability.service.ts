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
import { FhirImportService } from './fhir/fhir-import.service';
import { FhirExportService, FhirExportRequest } from './fhir/fhir-export.service';
import { FhirValidatorService } from './fhir/fhir-validator.service';
import { IdentityMatcherService, PatientIdentityAttributes } from './identity/identity-matcher.service';
import { IntegrationLifecycleService, IntegrationStatus } from './integrations/integration-lifecycle.service';
import { SimulatedHospitalAdapter } from './adapters/simulated-hospital.adapter';

import { PilotCohortService } from './integrations/pilot-cohort.service';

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
    private readonly consentService: ConsentService,
    private readonly fhirImportService: FhirImportService,
    private readonly fhirExportService: FhirExportService,
    private readonly fhirValidatorService: FhirValidatorService,
    private readonly identityMatcherService: IdentityMatcherService,
    private readonly integrationLifecycleService: IntegrationLifecycleService,
    private readonly simulatedAdapter: SimulatedHospitalAdapter,
    @Optional() private readonly pilotCohortService?: PilotCohortService,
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
  async createImportRequest(dto: any, actorId?: string) {
    if (!this.featureFlags.FHIR_IMPORT_ENABLED || !this.featureFlags.EXTERNAL_DATA_EXCHANGE_ENABLED) {
      throw new ForbiddenException('FHIR Resource Import is currently disabled by pilot feature flags.');
    }
    return this.fhirImportService.createImportRequest(dto, actorId);
  }

  async executeImportPipeline(importRequestId: string, payload?: any, actorId?: string) {
    if (!this.featureFlags.FHIR_IMPORT_ENABLED || !this.featureFlags.EXTERNAL_DATA_EXCHANGE_ENABLED) {
      throw new ForbiddenException('FHIR Resource Import is currently disabled by pilot feature flags.');
    }
    return this.fhirImportService.executeImportPipeline(importRequestId, payload, actorId);
  }

  async getImportRequests(hospitalIdOrPatientUserId: string, isPatient: boolean = false) {
    return this.fhirImportService.getImportRequests(hospitalIdOrPatientUserId, isPatient);
  }

  async getImportRequestById(id: string, actorHospitalId?: string) {
    return this.fhirImportService.getImportRequestById(id, actorHospitalId);
  }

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

  async createExportRequest(dto: any, actorId?: string, actorRole?: string) {
    if (!this.featureFlags.FHIR_EXPORT_ENABLED || !this.featureFlags.EXTERNAL_DATA_EXCHANGE_ENABLED) {
      throw new ForbiddenException('FHIR Resource Export is currently disabled by pilot feature flags.');
    }
    return this.fhirExportService.createExportRequest(dto, actorId, actorRole);
  }

  async validateExportRequest(exportRequestId: string, actorId?: string, actorRole?: string) {
    if (!this.featureFlags.FHIR_EXPORT_ENABLED || !this.featureFlags.EXTERNAL_DATA_EXCHANGE_ENABLED) {
      throw new ForbiddenException('FHIR Resource Export is currently disabled by pilot feature flags.');
    }
    return this.fhirExportService.validateExportRequest(exportRequestId, actorId, actorRole);
  }

  async prepareExportBundle(exportRequestId: string, actorId?: string, actorRole?: string) {
    if (!this.featureFlags.FHIR_EXPORT_ENABLED || !this.featureFlags.EXTERNAL_DATA_EXCHANGE_ENABLED) {
      throw new ForbiddenException('FHIR Resource Export is currently disabled by pilot feature flags.');
    }
    return this.fhirExportService.prepareExportBundle(exportRequestId, actorId, actorRole);
  }

  async executeExportPipeline(exportRequestId: string, dto?: any, actorId?: string, actorRole?: string) {
    if (!this.featureFlags.FHIR_EXPORT_ENABLED || !this.featureFlags.EXTERNAL_DATA_EXCHANGE_ENABLED) {
      throw new ForbiddenException('FHIR Resource Export is currently disabled by pilot feature flags.');
    }
    return this.fhirExportService.executeExportPipeline(exportRequestId, dto, actorId, actorRole);
  }

  async getExportRequests(hospitalIdOrPatientUserId: string, isPatient: boolean = false) {
    return this.fhirExportService.getExportRequests(hospitalIdOrPatientUserId, isPatient);
  }

  async getExportRequestById(id: string, actorHospitalId?: string) {
    return this.fhirExportService.getExportRequestById(id, actorHospitalId);
  }

  async previewExport(exportRequestId: string, actorId?: string, actorRole?: string) {
    if (!this.featureFlags.FHIR_EXPORT_ENABLED || !this.featureFlags.EXTERNAL_DATA_EXCHANGE_ENABLED) {
      throw new ForbiddenException('FHIR Resource Export is currently disabled by pilot feature flags.');
    }
    return this.fhirExportService.previewExport(exportRequestId, actorId, actorRole);
  }

  // Identity Matching (M11.4+)
  async matchIdentity(hospitalId: string, attributes: PatientIdentityAttributes, actorId?: string) {
    return this.identityMatcherService.evaluateIdentityMatch(hospitalId, attributes, actorId);
  }

  async searchIdentityCandidates(hospitalId: string, attributes: PatientIdentityAttributes, actorId?: string) {
    return this.identityMatcherService.searchCandidates(hospitalId, attributes, actorId);
  }

  async createIdentityLinkCandidate(
    hospitalId: string,
    internalPatientId: string,
    externalSystem: string,
    externalId: string,
    confidence: any = 'HIGH',
    signals: string[] = [],
    actorId?: string,
  ) {
    return this.identityMatcherService.createIdentityLinkCandidate(
      hospitalId,
      internalPatientId,
      externalSystem,
      externalId,
      confidence,
      signals,
      actorId,
    );
  }

  async verifyIdentityLink(
    hospitalId: string,
    linkId: string,
    verifierUserId: string,
    verifierRole: string = 'HOSPITAL_ADMIN',
  ) {
    return this.identityMatcherService.verifyIdentityLink(hospitalId, linkId, verifierUserId, verifierRole);
  }

  async confirmIdentityLinkByPatient(patientUserId: string, linkId: string) {
    return this.identityMatcherService.confirmIdentityLinkByPatient(patientUserId, linkId);
  }

  async rejectIdentityLink(
    hospitalIdOrPatientUserId: string,
    linkId: string,
    reason: string,
    actorId?: string,
  ) {
    return this.identityMatcherService.rejectIdentityLink(hospitalIdOrPatientUserId, linkId, reason, actorId);
  }

  async getHospitalIdentityLinks(hospitalId: string) {
    return this.identityMatcherService.getHospitalIdentityLinks(hospitalId);
  }

  async getPatientIdentityLinks(patientUserId: string) {
    return this.identityMatcherService.getPatientIdentityLinks(patientUserId);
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

  // Integration Lifecycle (M11.1)
  async createIntegration(
    hospitalId: string,
    data: {
      name: string;
      integrationType?: string;
      adapterType?: string;
      environment?: string;
      baseUrl?: string;
      authConfig?: string;
    },
    actorId?: string,
  ) {
    return this.integrationLifecycleService.registerIntegration(hospitalId, data as any, actorId);
  }

  async getIntegration(integrationId: string, actorHospitalId: string, actorId?: string) {
    return this.integrationLifecycleService.getIntegration(integrationId, actorHospitalId);
  }

  async updateIntegration(
    integrationId: string,
    data: { name?: string; integrationType?: string; environment?: string; baseUrl?: string },
    actorHospitalId: string,
    actorId?: string,
  ) {
    return this.integrationLifecycleService.updateIntegration(integrationId, data as any, actorHospitalId, actorId);
  }

  async updateIntegrationStatus(
    integrationId: string,
    newStatus: IntegrationStatus,
    actorId?: string,
    notes?: string,
    actorHospitalId?: string,
  ) {
    return this.integrationLifecycleService.updateStatus(integrationId, newStatus, actorId, notes, actorHospitalId);
  }

  async testIntegrationConnection(
    integrationId: string,
    actorHospitalId: string,
    actorId?: string,
    correlationId?: string,
  ) {
    return this.integrationLifecycleService.testConnection(integrationId, actorHospitalId, actorId, correlationId);
  }

  async getHospitalIntegrations(hospitalId: string) {
    return this.integrationLifecycleService.getHospitalIntegrations(hospitalId);
  }

  // =========================================================================
  // M11.3 External Consent Management (Delegates to ConsentService)
  // =========================================================================

  async grantExternalConsent(
    arg1: string,
    arg2: any,
    arg3?: string[],
    arg4?: string,
    arg5: number = 30,
    arg6?: string,
  ) {
    if (typeof arg2 === 'object' && arg2 !== null && Array.isArray(arg2.grantedScopes)) {
      return this.consentService.grantExternalConsent(arg1, arg2);
    }

    const patient = await this.prisma.patient.findUnique({ where: { id: arg1 } });
    const patientUserId = patient?.userId || arg6 || arg1;

    return this.consentService.grantExternalConsent(patientUserId, {
      patientId: arg1,
      externalOrganizationId: arg2,
      grantedScopes: arg3 || [],
      purpose: arg4 || 'Continuing treatment',
      durationDays: arg5 || 30,
    });
  }

  async revokeExternalConsent(arg1: string, arg2?: string, arg3?: string) {
    const consent = await this.prisma.externalConsent.findUnique({
      where: { id: arg1 },
      include: { patient: true },
    });

    if (consent) {
      return this.consentService.revokeExternalConsent(consent.patient?.userId || arg2 || arg3 || '', arg1);
    }

    return this.consentService.revokeExternalConsent(arg1, arg2!);
  }

  async getPatientExternalConsents(arg1: string, arg2?: string) {
    if (arg2) {
      return this.consentService.getExternalConsentsForPatient(arg1, arg2);
    }
    const patient = await this.prisma.patient.findUnique({ where: { id: arg1 } });
    if (!patient) return [];
    return this.consentService.getExternalConsentsForPatient(patient.userId, arg1);
  }

  async authorizeExternalAccess(
    patientId: string,
    externalOrganizationId: string,
    requestedScope: string,
    integrationId?: string,
    actorId?: string,
  ) {
    return this.consentService.authorizeExternalAccess(
      patientId,
      externalOrganizationId,
      requestedScope,
      integrationId,
      actorId,
    );
  }

  // M11.7 Pilot Governance Workflows
  async requestPilotApproval(integrationId: string, actorHospitalId: string, actorId?: string) {
    return this.integrationLifecycleService.requestPilotApproval(integrationId, actorHospitalId, actorId);
  }

  async approvePilot(integrationId: string, approverId: string, actorHospitalId: string) {
    return this.integrationLifecycleService.approvePilot(integrationId, approverId, actorHospitalId);
  }

  async activatePilot(integrationId: string, actorHospitalId: string, actorId?: string) {
    return this.integrationLifecycleService.activatePilot(integrationId, actorHospitalId, actorId);
  }

  async suspendIntegration(integrationId: string, actorHospitalId: string, actorId?: string, reason?: string) {
    return this.integrationLifecycleService.suspendIntegration(integrationId, actorHospitalId, actorId, reason);
  }

  async revokeIntegration(integrationId: string, actorHospitalId: string, actorId?: string, reason?: string) {
    return this.integrationLifecycleService.revokeIntegration(integrationId, actorHospitalId, actorId, reason);
  }

  async checkCapabilities(integrationId: string, actorHospitalId: string) {
    return this.integrationLifecycleService.checkCapabilities(integrationId, actorHospitalId);
  }

  async checkHealth(integrationId: string, actorHospitalId: string) {
    return this.integrationLifecycleService.checkHealth(integrationId, actorHospitalId);
  }

  // M11.7 Pilot Cohort Management
  async enrollPatientInCohort(hospitalId: string, patientId: string, enrolledBy: string, notes?: string) {
    if (!this.pilotCohortService) throw new BadRequestException('PilotCohortService is not configured');
    return this.pilotCohortService.enrollPatientInCohort(hospitalId, patientId, enrolledBy, notes);
  }

  async withdrawPatientFromCohort(hospitalId: string, patientId: string, actorId: string, notes?: string) {
    if (!this.pilotCohortService) throw new BadRequestException('PilotCohortService is not configured');
    return this.pilotCohortService.withdrawPatientFromCohort(hospitalId, patientId, actorId, notes);
  }

  async getHospitalCohort(hospitalId: string) {
    if (!this.pilotCohortService) return [];
    return this.pilotCohortService.getHospitalCohort(hospitalId);
  }

  async getPatientCohortStatus(patientId: string, hospitalId?: string) {
    if (!this.pilotCohortService) return { patientId, isEnrolled: false, activeHospital: null, enrollments: [] };
    return this.pilotCohortService.getPatientCohortStatus(patientId, hospitalId);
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
