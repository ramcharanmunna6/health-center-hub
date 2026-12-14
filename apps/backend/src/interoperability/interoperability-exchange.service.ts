import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { UserRole } from '../common/enums/user-role.enum';
import { CaregiverScope } from '../common/enums/caregiver-scope.enum';
import { ConsentService } from '../consent/consent.service';
import { CaregiversService } from '../caregivers/caregivers.service';
import { FhirValidatorService } from './fhir/fhir-validator.service';
import { FhirImportService } from './fhir/fhir-import.service';
import { FhirExportService } from './fhir/fhir-export.service';
import { IdentityMatcherService } from './identity/identity-matcher.service';
import { CreateExchangeRequestDto, ExchangeDirection, ExchangeTimeWindow } from './dto/interoperability-exchange.dto';
import * as crypto from 'crypto';

export enum FailureCode {
  INTEGRATION_INACTIVE = 'INTEGRATION_INACTIVE',
  IDENTITY_NOT_VERIFIED = 'IDENTITY_NOT_VERIFIED',
  CONSENT_MISSING = 'CONSENT_MISSING',
  CONSENT_EXPIRED = 'CONSENT_EXPIRED',
  CONSENT_REVOKED = 'CONSENT_REVOKED',
  SCOPE_DENIED = 'SCOPE_DENIED',
  UNSUPPORTED_RESOURCE = 'UNSUPPORTED_RESOURCE',
  FHIR_VALIDATION_FAILED = 'FHIR_VALIDATION_FAILED',
  DUPLICATE_CONFLICT = 'DUPLICATE_CONFLICT',
  EXTERNAL_SERVICE_UNAVAILABLE = 'EXTERNAL_SERVICE_UNAVAILABLE',
  EXCHANGE_TIMEOUT = 'EXCHANGE_TIMEOUT',
  TENANT_SCOPE_DENIED = 'TENANT_SCOPE_DENIED',
}

export interface ResourceScopeMapping {
  resourceType: string;
  requiredScope: string;
}

export const FHIR_RESOURCE_SCOPE_MAP: Record<string, string> = {
  Patient: 'PROFILE',
  Observation: 'LAB_REPORTS',
  DiagnosticReport: 'LAB_REPORTS',
  MedicationRequest: 'PRESCRIPTIONS',
  DocumentReference: 'DOCUMENTS',
  Appointment: 'APPOINTMENTS',
  Encounter: 'MEDICAL_RECORDS',
  Consent: 'CONSENT',
};

@Injectable()
export class InteroperabilityExchangeService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private consentService: ConsentService,
    private caregiversService: CaregiversService,
    private fhirValidator: FhirValidatorService,
    private fhirImportService: FhirImportService,
    private fhirExportService: FhirExportService,
    private identityMatcher: IdentityMatcherService,
  ) {}

  /**
   * Helper: Calculates SHA-256 checksum of payload
   */
  public calculateChecksum(payload: any): string {
    const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload || {});
    return crypto.createHash('sha256').update(serialized).digest('hex');
  }

  /**
   * Helper: Resolves hospitalId for caller and verifies tenant access
   */
  private async getHospitalIdForUser(user: any): Promise<string> {
    if (!user || !user.role) {
      throw new ForbiddenException('Access Denied: Unauthenticated user context');
    }

    if (user.role === UserRole.HOSPITAL_STAFF || user.role === UserRole.HOSPITAL_ADMIN) {
      const staff = await this.prisma.hospitalStaff.findUnique({ where: { userId: user.id } });
      if (staff) return staff.hospitalId;
    }

    if (user.role === UserRole.DOCTOR) {
      const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
      if (doctor) return doctor.hospitalId;
    }

    if (user.role === 'SYSTEM_ADMIN') {
      return user.hospitalId || 'hosp-001';
    }

    if (user.role === UserRole.PATIENT || user.role === UserRole.CAREGIVER) {
      return user.hospitalId || 'hosp-001';
    }

    throw new ForbiddenException('Access Denied: Restricted user context');
  }

  /**
   * FEATURE 1 — Create Unified Exchange Request (Import or Export)
   */
  async createExchangeRequest(user: any, dto: CreateExchangeRequestDto) {
    const correlationId = `exch-corr-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const actorId = user?.id || user?.userId;
    if (!actorId || !user?.role) {
      throw new ForbiddenException('Access Denied: Unauthenticated user context');
    }

    // Tenant Check
    if (user.role === UserRole.HOSPITAL_STAFF || user.role === UserRole.HOSPITAL_ADMIN) {
      const callerHospitalId = await this.getHospitalIdForUser({ ...user, id: actorId });
      if (dto.hospitalId && dto.hospitalId !== callerHospitalId) {
        throw new ForbiddenException(`Tenant Isolation: Cannot create exchange request for foreign hospital ${dto.hospitalId}`);
      }
    } else if (user.role === UserRole.PATIENT) {
      const callerPatient = await this.prisma.patient.findUnique({ where: { userId: actorId } });
      if (!callerPatient || callerPatient.id !== dto.patientId) {
        throw new ForbiddenException('Patients can only create interoperability exchange requests for their own record.');
      }
    } else if (user.role === UserRole.CAREGIVER) {
      throw new ForbiddenException('Caregivers are not permitted to initiate clinical data exchanges.');
    }

    // Verify Patient Existence
    const patient = await this.prisma.patient.findUnique({ where: { id: dto.patientId } });
    if (!patient) {
      throw new NotFoundException(`Patient record '${dto.patientId}' not found.`);
    }

    if (dto.direction === ExchangeDirection.IMPORT) {
      const importReq = await this.fhirImportService.createImportRequest(
        {
          hospitalId: dto.hospitalId,
          integrationId: dto.integrationId,
          targetPatientId: dto.patientId,
          externalPatientId: dto.externalPatientId || `EXT-${dto.patientId.substring(0, 8)}`,
          purpose: dto.purpose || 'Clinical Exchange Import',
          requestedResources: dto.requestedResources || ['Observation', 'DiagnosticReport', 'MedicationRequest'],
          requestedScopes: dto.requestedScopes || ['LAB_REPORTS', 'PRESCRIPTIONS', 'MEDICAL_RECORDS'],
        },
        user.id,
      );

      await this.auditService.log({
        actorId: user.id,
        role: user.role,
        action: 'UNIFIED_EXCHANGE_REQUEST_CREATED',
        resource: `FhirImportRequest/${importReq.id}`,
        details: `Created IMPORT exchange request. Direction: IMPORT, Patient: ${dto.patientId}, Correlation: ${correlationId}`,
      });

      return {
        exchangeId: importReq.id,
        direction: ExchangeDirection.IMPORT,
        status: importReq.status,
        patientId: dto.patientId,
        hospitalId: dto.hospitalId,
        integrationId: dto.integrationId || null,
        requestedResources: dto.requestedResources || ['Observation', 'DiagnosticReport', 'MedicationRequest'],
        requestedScopes: dto.requestedScopes || ['LAB_REPORTS', 'PRESCRIPTIONS', 'MEDICAL_RECORDS'],
        correlationId,
        createdAt: importReq.createdAt.toISOString(),
      };
    } else {
      const exportReq = await this.fhirExportService.createExportRequest(
        {
          patientId: dto.patientId,
          targetOrganizationId: dto.targetOrganizationId || dto.hospitalId,
          integrationId: dto.integrationId,
          purpose: dto.purpose || 'Clinical Exchange Export',
          requestedScopes: dto.requestedScopes || ['PROFILE', 'MEDICAL_RECORDS'],
          resourceTypes: dto.requestedResources || ['Patient', 'Observation', 'MedicationRequest'],
        },
        user.id,
        user.role,
      );

      await this.auditService.log({
        actorId: user.id,
        role: user.role,
        action: 'UNIFIED_EXCHANGE_REQUEST_CREATED',
        resource: `FhirExportRequest/${exportReq.id}`,
        details: `Created EXPORT exchange request. Direction: EXPORT, Patient: ${dto.patientId}, Correlation: ${correlationId}`,
      });

      return {
        exchangeId: exportReq.id,
        direction: ExchangeDirection.EXPORT,
        status: exportReq.status,
        patientId: dto.patientId,
        hospitalId: dto.targetOrganizationId || dto.hospitalId,
        integrationId: dto.integrationId || null,
        requestedResources: dto.requestedResources || ['Patient', 'Observation', 'MedicationRequest'],
        requestedScopes: dto.requestedScopes || ['PROFILE', 'MEDICAL_RECORDS'],
        correlationId,
        createdAt: exportReq.createdAt.toISOString(),
      };
    }
  }

  /**
   * FEATURE 2 — Patient-Controlled Exchange Requests Listing
   */
  async getExchangeRequestsForUser(user: any, targetPatientId?: string, hospitalId?: string) {
    const actorId = user?.id || user?.userId;
    if (!actorId || !user?.role) {
      throw new ForbiddenException('Access Denied: Unauthenticated user context');
    }
    const normalizedUser = { ...user, id: actorId };
    let patientId = targetPatientId;
    let scopedHospitalId = hospitalId;

    if (user.role === UserRole.PATIENT) {
      const patient = await this.prisma.patient.findUnique({ where: { userId: actorId } });
      if (!patient) throw new NotFoundException('Patient profile not found.');
      if (targetPatientId && targetPatientId !== patient.id) {
        await this.caregiversService.authorizeCaregiverAccess(
          normalizedUser,
          targetPatientId,
          CaregiverScope.MEDICAL_RECORDS,
        );
        patientId = targetPatientId;
      } else {
        patientId = patient.id;
      }
    } else if (user.role === UserRole.CAREGIVER) {
      if (!targetPatientId) {
        throw new ForbiddenException(
          'Caregiver Access Denied: patientId is required when querying exchange requests.',
        );
      }
      await this.caregiversService.authorizeCaregiverAccess(
        normalizedUser,
        targetPatientId,
        CaregiverScope.MEDICAL_RECORDS,
      );
      patientId = targetPatientId;
    } else if (user.role === UserRole.DOCTOR) {
      const doctorHospitalId = await this.getHospitalIdForUser(normalizedUser);
      if (scopedHospitalId && scopedHospitalId !== doctorHospitalId) {
        throw new ForbiddenException('Cross-hospital interoperability request enumeration is denied.');
      }
      scopedHospitalId = doctorHospitalId;
      if (targetPatientId) {
        const consented = await this.consentService.authorize(
          normalizedUser,
          targetPatientId,
          'MEDICAL_RECORDS',
        );
        if (!consented) {
          throw new ForbiddenException(
            `Doctor Access Denied: Active patient consent is required for Patient ${targetPatientId}.`,
          );
        }
      }
    } else if (user.role === UserRole.HOSPITAL_STAFF || user.role === UserRole.HOSPITAL_ADMIN) {
      const staffHospitalId = await this.getHospitalIdForUser(normalizedUser);
      if (scopedHospitalId && scopedHospitalId !== staffHospitalId) {
        throw new ForbiddenException('Cross-hospital interoperability request enumeration is denied.');
      }
      scopedHospitalId = staffHospitalId;
    } else if (user.role !== 'SYSTEM_ADMIN') {
      throw new ForbiddenException('Access Denied: Role is not permitted to list interoperability exchange requests.');
    }

    const whereImport: any = {};
    const whereExport: any = {};

    if (patientId) {
      whereImport.targetPatientId = patientId;
      whereExport.patientId = patientId;
    }

    if (scopedHospitalId) {
      whereImport.hospitalId = scopedHospitalId;
      whereExport.targetOrganizationId = scopedHospitalId;
    }

    const [imports, exports] = await Promise.all([
      this.prisma.fhirImportRequest.findMany({
        where: whereImport,
        take: 20,
        orderBy: { createdAt: 'desc' },
        include: {
          hospital: { select: { id: true, name: true, code: true } },
          integration: { select: { id: true, name: true, environment: true } },
        },
      }),
      this.prisma.fhirExportRequest.findMany({
        where: whereExport,
        take: 20,
        orderBy: { createdAt: 'desc' },
        include: {
          targetOrganization: { select: { id: true, name: true, code: true } },
          integration: { select: { id: true, name: true, environment: true } },
        },
      }),
    ]);

    const unifiedList = [
      ...imports.map((imp) => ({
        exchangeId: imp.id,
        direction: 'IMPORT',
        requestingOrganization: imp.hospital.name,
        destinationOrganization: 'Internal EHR',
        patientId: imp.targetPatientId,
        status: imp.status,
        purpose: imp.purpose,
        requestedResources: imp.requestedResources ? imp.requestedResources.split(',') : [],
        requestedScopes: imp.requestedScopes ? imp.requestedScopes.split(',') : [],
        failureReason: imp.failureReason,
        createdAt: imp.createdAt.toISOString(),
      })),
      ...exports.map((exp) => ({
        exchangeId: exp.id,
        direction: 'EXPORT',
        requestingOrganization: 'Internal EHR',
        destinationOrganization: exp.targetOrganization.name,
        patientId: exp.patientId,
        status: exp.status,
        purpose: exp.purpose,
        requestedResources: exp.resourceTypes ? exp.resourceTypes.split(',') : [],
        requestedScopes: exp.requestedScopes ? exp.requestedScopes.split(',') : [],
        failureReason: exp.failureReason,
        createdAt: exp.createdAt.toISOString(),
      })),
    ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'EXCHANGE_REQUESTS_ACCESSED',
      resource: `Patient/${patientId || 'ALL'}`,
      details: `Retrieved ${unifiedList.length} unified exchange requests.`,
    });

    return {
      totalRequests: unifiedList.length,
      requests: unifiedList,
    };
  }

  /**
   * FEATURE 3 — Resource-Level Scope Enforcement & Bundle Filtering
   */
  validateResourceScope(resourceType: string, grantedScopes: string[]): { permitted: boolean; requiredScope: string } {
    const requiredScope = FHIR_RESOURCE_SCOPE_MAP[resourceType] || 'MEDICAL_RECORDS';
    const permitted = grantedScopes.includes(requiredScope) || grantedScopes.includes('ALL');
    return { permitted, requiredScope };
  }

  validateBundleResourceScopes(bundlePayload: any, grantedScopes: string[]): {
    valid: boolean;
    permittedCount: number;
    rejectedResources: { resourceType: string; requiredScope: string }[];
  } {
    if (!bundlePayload || bundlePayload.resourceType !== 'Bundle' || !Array.isArray(bundlePayload.entry)) {
      return { valid: true, permittedCount: 0, rejectedResources: [] };
    }

    const rejectedResources: { resourceType: string; requiredScope: string }[] = [];
    let permittedCount = 0;

    for (const entry of bundlePayload.entry) {
      if (entry?.resource?.resourceType) {
        const check = this.validateResourceScope(entry.resource.resourceType, grantedScopes);
        if (check.permitted) {
          permittedCount++;
        } else {
          rejectedResources.push({ resourceType: entry.resource.resourceType, requiredScope: check.requiredScope });
        }
      }
    }

    return {
      valid: rejectedResources.length === 0,
      permittedCount,
      rejectedResources,
    };
  }

  /**
   * FEATURE 4 — Advanced FHIR R4 Validation Extension
   */
  validateAdvancedFhir(payload: any): { valid: boolean; errors: string[]; warnings: string[] } {
    const basicValidation = this.fhirValidator.validateResource(payload);
    const errors: string[] = (basicValidation.errors || []).map((e: any) => typeof e === 'string' ? e : `[${e.path}] ${e.message}`);
    const warnings: string[] = [...(basicValidation.warnings || [])];

    if (!payload || typeof payload !== 'object') {
      return { valid: false, errors: ['Payload must be a non-null JSON object'], warnings: [] };
    }

    // Check payload size
    const str = JSON.stringify(payload);
    if (str.length > 5 * 1024 * 1024) {
      errors.push('Payload exceeds maximum allowed size of 5MB.');
    }

    // Check Bundle entries
    if (payload.resourceType === 'Bundle') {
      if (!payload.type) errors.push('FHIR Bundle missing required property "type".');
      if (!Array.isArray(payload.entry)) errors.push('FHIR Bundle property "entry" must be an array.');
      else {
        payload.entry.forEach((entry: any, index: number) => {
          if (!entry.resource) {
            errors.push(`Bundle entry[${index}] missing required property "resource".`);
          } else if (!entry.resource.resourceType) {
            errors.push(`Bundle entry[${index}].resource missing required property "resourceType".`);
          }
        });
      }
    }

    // Coding systems check
    if (payload.code && payload.code.coding && Array.isArray(payload.code.coding)) {
      payload.code.coding.forEach((c: any, idx: number) => {
        if (!c.system) warnings.push(`Coding[${idx}] lacks coding system URI (e.g. LOINC/RxNorm).`);
      });
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * FEATURE 5 — Execute Secure Import Pipeline with Duplicate/Conflict Detection
   */
  async executeImportPipeline(user: any, exchangeId: string, payload: any): Promise<any> {
    const correlationId = `import-exec-${Date.now()}`;

    // 1. Fetch import request
    const importReq = await this.prisma.fhirImportRequest.findUnique({
      where: { id: exchangeId },
      include: { hospital: true, patient: true },
    });

    if (!importReq) throw new NotFoundException(`Import request '${exchangeId}' not found.`);

    // 2. Validate FHIR payload
    const valResult = this.validateAdvancedFhir(payload);
    if (!valResult.valid) {
      await this.prisma.fhirImportRequest.update({
        where: { id: exchangeId },
        data: { status: 'FAILED', failureReason: `FHIR Validation Failed: ${valResult.errors.join('; ')}`, failedAt: new Date() },
      });
      throw new BadRequestException(`FHIR Validation Failed: ${valResult.errors.join('; ')}`);
    }

    // 3. Duplicate & Conflict Detection
    const checksum = this.calculateChecksum(payload);
    const existingProvenance = await this.prisma.importedRecordProvenance.findFirst({
      where: { patientId: importReq.targetPatientId, dataHash: checksum },
    });

    if (existingProvenance) {
      await this.auditService.log({
        actorId: user.id,
        role: user.role,
        action: 'IMPORT_EXACT_DUPLICATE_DETECTED',
        resource: `FhirImportRequest/${exchangeId}`,
        details: `Identical checksum ${checksum} detected. Reusing existing provenance record without duplicate creation.`,
      });

      return {
        exchangeId,
        status: 'COMPLETED',
        duplicateDetected: true,
        duplicateType: 'EXACT_DUPLICATE',
        message: 'Import completed cleanly. Duplicate payload detected and existing provenance reused.',
      };
    }

    // 4. Delegate execution to fhirImportService
    const result = await this.fhirImportService.executeImportPipeline(exchangeId, payload, user.id);

    // 5. Record SHA-256 Provenance
    await this.prisma.importedRecordProvenance.create({
      data: {
        patientId: importReq.targetPatientId,
        sourceOrganizationId: importReq.hospitalId,
        integrationId: importReq.integrationId,
        resourceType: payload.resourceType || 'Bundle',
        externalResourceId: payload.id || `EXT-${Date.now()}`,
        internalEntityId: exchangeId,
        internalEntityType: 'MedicalRecord',
        importStatus: 'COMPLETED',
        correlationId,
        dataHash: checksum,
      },
    });

    return result;
  }

  /**
   * FEATURE 6 — Execute Secure Export Pipeline with Dynamic Re-authorization
   */
  async executeExportPipeline(user: any, exchangeId: string) {
    // Dynamic Re-authorization check immediately prior to data release
    const exportReq = await this.prisma.fhirExportRequest.findUnique({
      where: { id: exchangeId },
    });

    if (!exportReq) throw new NotFoundException(`Export request '${exchangeId}' not found.`);

    // Check active consent NOW at execution time
    const activeConsents = await this.prisma.externalConsent.findMany({
      where: {
        patientId: exportReq.patientId,
        externalOrganizationId: exportReq.targetOrganizationId,
        status: 'ACTIVE',
        expiresAt: { gt: new Date() },
      },
    });

    if (activeConsents.length === 0) {
      await this.prisma.fhirExportRequest.update({
        where: { id: exchangeId },
        data: { status: 'REJECTED', failureReason: FailureCode.CONSENT_REVOKED, failedAt: new Date() },
      });

      await this.auditService.log({
        actorId: user.id,
        role: user.role,
        action: 'DYNAMIC_EXPORT_REAUTHORIZATION_FAILED',
        resource: `FhirExportRequest/${exchangeId}`,
        details: 'Dynamic consent check failed at release execution time. Access terminated server-side.',
      });

      throw new ForbiddenException(`Export Blocked: Consent for patient '${exportReq.patientId}' has been revoked or expired.`);
    }

    // Execute export pipeline
    return this.fhirExportService.executeExportPipeline(exchangeId, {}, user.id, user.role);
  }

  /**
   * FEATURE 7 — Identity Matching Safety & State Classification
   */
  async getIdentityMatchSafetyStatus(hospitalId: string, internalPatientId: string) {
    const links = await this.prisma.externalIdentifier.findMany({
      where: { hospitalId, internalEntityId: internalPatientId, entityType: 'PATIENT' },
    });

    const categories = links.map((link) => {
      let matchCategory = 'PENDING_VERIFICATION';
      if (link.verificationStatus === 'VERIFIED') matchCategory = 'VERIFIED';
      else if (link.verificationStatus === 'REJECTED') matchCategory = 'REJECTED';
      else if (link.confidenceScore === 'LOW') matchCategory = 'AMBIGUOUS';

      return {
        linkId: link.id,
        externalSystem: link.externalSystem,
        externalId: link.externalId,
        verificationStatus: link.verificationStatus,
        confidenceScore: link.confidenceScore,
        matchCategory,
        requiresHumanReview: ['PENDING_VERIFICATION', 'AMBIGUOUS'].includes(matchCategory),
      };
    });

    return {
      internalPatientId,
      totalLinks: links.length,
      links: categories,
    };
  }

  /**
   * FEATURE 8 — Duplicate & Conflict Detection Engine
   */
  async detectDuplicatesAndConflicts(resourceType: string, payload: any, externalResourceId?: string) {
    const dataHash = this.calculateChecksum(payload);

    let matchType = 'NEW_RESOURCE';
    let explanation = 'No duplicate or conflict detected.';

    const existingProvenance = await this.prisma.importedRecordProvenance.findFirst({
      where: { dataHash },
    });

    if (existingProvenance) {
      matchType = 'EXACT_DUPLICATE';
      explanation = 'Identical payload checksum previously imported.';
    } else if (externalResourceId) {
      const extMatch = await this.prisma.importedRecordProvenance.findFirst({
        where: { resourceType, externalResourceId },
      });

      if (extMatch) {
        matchType = 'POSSIBLE_DUPLICATE';
        explanation = 'External resource ID exists with different payload hash. Flagged for review.';
      }
    }

    return {
      resourceType,
      dataHash,
      matchType,
      explanation,
      requiresHumanReview: matchType === 'POSSIBLE_DUPLICATE' || matchType === 'CONFLICT',
    };
  }

  /**
   * FEATURE 9 — Exchange Provenance Audit Trail
   */
  async getExchangeProvenance(user: any, patientId?: string, limit: number = 20) {
    const actorId = user?.id || user?.userId;
    if (!actorId || !user?.role) {
      throw new ForbiddenException('Access Denied: Unauthenticated user context');
    }
    const normalizedUser = { ...user, id: actorId };
    let scopedPatientId = patientId;

    if (user.role === UserRole.PATIENT) {
      const ownPatient = await this.prisma.patient.findUnique({ where: { userId: actorId } });
      if (!ownPatient) throw new NotFoundException('Patient profile not found.');
      if (patientId && patientId !== ownPatient.id) {
        await this.caregiversService.authorizeCaregiverAccess(
          normalizedUser,
          patientId,
          CaregiverScope.MEDICAL_RECORDS,
        );
      } else {
        scopedPatientId = ownPatient.id;
      }
      const records = await this.prisma.importedRecordProvenance.findMany({
        where: { patientId: scopedPatientId },
        take: Math.min(limit, 50),
        orderBy: { importedAt: 'desc' },
        include: {
          sourceOrganization: { select: { id: true, name: true, code: true } },
        },
      });
      return {
        hospitalId: null,
        provenanceRecordsCount: records.length,
        records: records.map((r) => ({
          id: r.id,
          patientId: r.patientId,
          sourceOrganization: r.sourceOrganization.name,
          resourceType: r.resourceType,
          externalResourceId: r.externalResourceId,
          importStatus: r.importStatus,
          dataHash: r.dataHash,
          importedAt: r.importedAt.toISOString(),
        })),
      };
    }

    if (user.role === UserRole.CAREGIVER) {
      throw new ForbiddenException('Caregivers are not permitted to query interoperability provenance records directly.');
    }

    const hospitalId = await this.getHospitalIdForUser(normalizedUser);

    const where: any = { sourceOrganizationId: hospitalId };
    if (scopedPatientId) where.patientId = scopedPatientId;

    const records = await this.prisma.importedRecordProvenance.findMany({
      where,
      take: Math.min(limit, 50),
      orderBy: { importedAt: 'desc' },
      include: {
        sourceOrganization: { select: { id: true, name: true, code: true } },
      },
    });

    return {
      hospitalId,
      provenanceRecordsCount: records.length,
      records: records.map((r) => ({
        id: r.id,
        patientId: r.patientId,
        sourceOrganization: r.sourceOrganization.name,
        resourceType: r.resourceType,
        externalResourceId: r.externalResourceId,
        importStatus: r.importStatus,
        dataHash: r.dataHash,
        importedAt: r.importedAt.toISOString(),
      })),
    };
  }

  /**
   * FEATURE 10 — Exchange Status & Monitoring Overview (24H, 7D, 30D, 90D)
   */
  async getExchangeOverview(user: any, timeWindow: ExchangeTimeWindow = ExchangeTimeWindow.D7) {
    const hospitalId = await this.getHospitalIdForUser(user);

    const now = new Date();
    const windowHours = timeWindow === ExchangeTimeWindow.D90 ? 2160 : timeWindow === ExchangeTimeWindow.D30 ? 720 : timeWindow === ExchangeTimeWindow.D7 ? 168 : 24;
    const startTime = new Date(now.getTime() - windowHours * 60 * 60 * 1000);

    const [importReqs, exportReqs] = await Promise.all([
      this.prisma.fhirImportRequest.findMany({
        where: { hospitalId, createdAt: { gte: startTime } },
        select: { status: true },
      }),
      this.prisma.fhirExportRequest.findMany({
        where: { targetOrganizationId: hospitalId, createdAt: { gte: startTime } },
        select: { status: true },
      }),
    ]);

    const totalImports = importReqs.length;
    const completedImports = importReqs.filter((r) => r.status === 'COMPLETED').length;
    const failedImports = importReqs.filter((r) => ['FAILED', 'REJECTED'].includes(r.status)).length;
    const pendingImports = importReqs.filter((r) => ['PENDING', 'VALIDATING', 'AUTHORIZED', 'IMPORTING'].includes(r.status)).length;

    const totalExports = exportReqs.length;
    const completedExports = exportReqs.filter((r) => r.status === 'COMPLETED').length;
    const failedExports = exportReqs.filter((r) => ['FAILED', 'REJECTED'].includes(r.status)).length;
    const pendingExports = exportReqs.filter((r) => ['PENDING', 'VALIDATING', 'AUTHORIZED', 'PREPARING', 'READY', 'EXPORTING'].includes(r.status)).length;

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'EXCHANGE_OVERVIEW_ACCESSED',
      resource: `Hospital/${hospitalId}`,
      details: `Retrieved exchange monitoring overview for window ${timeWindow}.`,
    });

    return {
      hospitalId,
      timeWindow,
      totalExchanges: totalImports + totalExports,
      completedExchanges: completedImports + completedExports,
      failedExchanges: failedImports + failedExports,
      pendingExchanges: pendingImports + pendingExports,
      imports: { total: totalImports, completed: completedImports, failed: failedImports, pending: pendingImports },
      exports: { total: totalExports, completed: completedExports, failed: failedExports, pending: pendingExports },
      evaluatedAt: now.toISOString(),
    };
  }

  /**
   * FEATURE 11 — Failure Handling & Safe Bounded Retry
   */
  async retryExchangeRequest(user: any, exchangeId: string, direction: ExchangeDirection) {
    if (direction === ExchangeDirection.IMPORT) {
      const imp = await this.prisma.fhirImportRequest.findUnique({ where: { id: exchangeId } });
      if (!imp) throw new NotFoundException(`Import request '${exchangeId}' not found.`);

      // Verify active consent before retrying
      const consents = await this.prisma.externalConsent.findMany({
        where: { patientId: imp.targetPatientId, externalOrganizationId: imp.hospitalId, status: 'ACTIVE', expiresAt: { gt: new Date() } },
      });

      if (consents.length === 0) {
        throw new ForbiddenException('Cannot retry exchange: Consent is missing, expired, or revoked.');
      }

      await this.prisma.fhirImportRequest.update({
        where: { id: exchangeId },
        data: { status: 'PENDING', failureReason: null },
      });

      return { exchangeId, status: 'PENDING', message: 'Exchange import request reset to PENDING for retry.' };
    } else {
      const exp = await this.prisma.fhirExportRequest.findUnique({ where: { id: exchangeId } });
      if (!exp) throw new NotFoundException(`Export request '${exchangeId}' not found.`);

      const consents = await this.prisma.externalConsent.findMany({
        where: { patientId: exp.patientId, externalOrganizationId: exp.targetOrganizationId, status: 'ACTIVE', expiresAt: { gt: new Date() } },
      });

      if (consents.length === 0) {
        throw new ForbiddenException('Cannot retry exchange: Consent is missing, expired, or revoked.');
      }

      await this.prisma.fhirExportRequest.update({
        where: { id: exchangeId },
        data: { status: 'PENDING', failureReason: null },
      });

      return { exchangeId, status: 'PENDING', message: 'Exchange export request reset to PENDING for retry.' };
    }
  }

  /**
   * FEATURE 12 — Deterministic Exchange Readiness Check
   */
  async evaluateExchangeReadiness(user: any, hospitalId: string, integrationId?: string, patientId?: string) {
    const integration = integrationId
      ? await this.prisma.hospitalIntegration.findUnique({ where: { id: integrationId } })
      : await this.prisma.hospitalIntegration.findFirst({ where: { hospitalId, status: 'ACTIVE' } });

    const integrationReady = integration && ['ACTIVE', 'APPROVED', 'TESTING'].includes(integration.status);

    let identityReady = false;
    let consentReady = false;

    if (patientId) {
      const identityLink = await this.prisma.externalIdentifier.findFirst({
        where: { hospitalId, internalEntityId: patientId, verificationStatus: 'VERIFIED' },
      });
      identityReady = !!identityLink;

      const consent = await this.prisma.externalConsent.findFirst({
        where: { patientId, externalOrganizationId: hospitalId, status: 'ACTIVE', expiresAt: { gt: new Date() } },
      });
      consentReady = !!consent;
    }

    const overallReadiness = integrationReady && (patientId ? identityReady && consentReady : true)
      ? 'READY'
      : !integrationReady
      ? 'BLOCKED'
      : 'REVIEW_REQUIRED';

    return {
      hospitalId,
      integrationId: integration?.id || null,
      patientId: patientId || null,
      checks: {
        integrationEnabled: integrationReady,
        identityVerified: identityReady,
        consentActive: consentReady,
      },
      overallReadiness,
      disclaimer: 'Exchange readiness check is specific to interoperability transactions. M25 governance gates remain authoritative.',
    };
  }

  /**
   * FEATURE 14 — Advisory AI Exchange Explanation
   */
  async generateAiExplanation(user: any, requestId: string, question?: string) {
    const actorId = user?.id || user?.userId;
    if (!actorId || !user?.role) {
      throw new ForbiddenException('Access Denied: Unauthenticated user context');
    }
    const normalizedUser = { ...user, id: actorId };

    const [imp, exp] = await Promise.all([
      this.prisma.fhirImportRequest.findUnique({ where: { id: requestId }, include: { hospital: true } }),
      this.prisma.fhirExportRequest.findUnique({ where: { id: requestId }, include: { targetOrganization: true } }),
    ]);

    const req = imp || exp;
    if (!req) throw new NotFoundException(`Exchange request '${requestId}' not found.`);

    const reqHospitalId = imp ? imp.hospitalId : (exp as any).targetOrganizationId;
    const reqPatientId = imp ? imp.targetPatientId : (exp as any).patientId;

    if (user.role === UserRole.PATIENT) {
      const ownPatient = await this.prisma.patient.findUnique({ where: { userId: actorId } });
      if (!ownPatient) throw new NotFoundException('Patient profile not found.');
      if (ownPatient.id !== reqPatientId) {
        await this.caregiversService.authorizeCaregiverAccess(
          normalizedUser,
          reqPatientId,
          CaregiverScope.MEDICAL_RECORDS,
        );
      }
    } else if (user.role === UserRole.CAREGIVER) {
      await this.caregiversService.authorizeCaregiverAccess(
        normalizedUser,
        reqPatientId,
        CaregiverScope.MEDICAL_RECORDS,
      );
    } else if (
      user.role === UserRole.DOCTOR ||
      user.role === UserRole.HOSPITAL_STAFF ||
      user.role === UserRole.HOSPITAL_ADMIN
    ) {
      const callerHospitalId = await this.getHospitalIdForUser(normalizedUser);
      if (reqHospitalId && reqHospitalId !== callerHospitalId) {
        throw new ForbiddenException('Tenant Isolation: Cannot explain an exchange request from another hospital.');
      }
      if (user.role === UserRole.DOCTOR) {
        const consented = await this.consentService.authorize(normalizedUser, reqPatientId, 'MEDICAL_RECORDS');
        if (!consented) {
          throw new ForbiddenException('Doctor does not have active patient consent for this exchange request.');
        }
      }
    } else if (user.role !== 'SYSTEM_ADMIN') {
      throw new ForbiddenException('Access Denied: Role is not permitted to explain exchange requests.');
    }

    const direction = imp ? 'IMPORT' : 'EXPORT';
    const orgName = imp ? imp.hospital.name : (exp as any).targetOrganization.name;
    const failureReason = req.failureReason || 'None recorded';

    const summaryText =
      `[AI-GENERATED — HUMAN REVIEW REQUIRED]\n` +
      `Exchange Overview (${direction}):\n` +
      `- Request ID: ${requestId}\n` +
      `- Organization: ${orgName}\n` +
      `- Current Status: ${req.status}\n` +
      `- Purpose: ${req.purpose}\n` +
      `- Failure Reason: ${failureReason}\n` +
      `Explanation: This ${direction.toLowerCase()} transaction is currently in state '${req.status}'. ` +
      `Human staff and administrators remain responsible for reviewing consent scopes and identity links before finalizing exchanges.`;

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'AI_EXCHANGE_EXPLANATION_GENERATED',
      resource: `ExchangeRequest/${requestId}`,
      details: 'Generated advisory AI exchange explanation with minimized context.',
    });

    return {
      requestId,
      mandatoryTag: '[AI-GENERATED — HUMAN REVIEW REQUIRED]',
      explanationText: summaryText,
      generatedAt: new Date().toISOString(),
    };
  }
}
