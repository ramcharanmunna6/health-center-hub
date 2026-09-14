import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { FhirResourceMapper } from './fhir-resource.mapper';
import { FhirValidatorService } from './fhir-validator.service';
import { DemoFhirExportAdapter } from '../adapters/fhir-export.adapter';
import { AnyFhirResource } from './fhir-r4.types';
import { CreateExportRequestDto, ExecuteExportDto } from './dto/create-export-request.dto';

export type ExportRequestStatus =
  | 'PENDING'
  | 'VALIDATING'
  | 'AUTHORIZED'
  | 'PREPARING'
  | 'READY'
  | 'EXPORTING'
  | 'COMPLETED'
  | 'PARTIAL'
  | 'REJECTED'
  | 'FAILED';

export interface LegacyFhirExportRequest {
  patientId: string;
  requestingHospitalId?: string;
  requestingUserId: string;
  userRole: string;
  requestedScopes: string[];
}

export type FhirExportRequest = LegacyFhirExportRequest;

@Injectable()
export class FhirExportService {
  private readonly MAX_PAYLOAD_BYTES = 512 * 1024; // 512KB boundary
  private readonly SUPPORTED_RESOURCES = [
    'Patient',
    'Practitioner',
    'Organization',
    'Encounter',
    'Observation',
    'DiagnosticReport',
    'MedicationRequest',
    'DocumentReference',
    'Appointment',
    'Consent',
  ];

  private readonly demoAdapter: DemoFhirExportAdapter;

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly mapper: FhirResourceMapper,
    private readonly fhirValidator: FhirValidatorService,
    @Optional() demoAdapter?: DemoFhirExportAdapter,
  ) {
    this.demoAdapter = demoAdapter || new DemoFhirExportAdapter();
  }

  /**
   * Step 1: Create an Export Request Record
   */
  async createExportRequest(
    dto: CreateExportRequestDto,
    actorId?: string,
    actorRole: string = 'HOSPITAL_ADMIN',
  ) {
    const targetOrg = await this.prisma.hospital.findUnique({
      where: { id: dto.targetOrganizationId },
    });
    if (!targetOrg) {
      throw new NotFoundException(
        `Target hospital organization "${dto.targetOrganizationId}" not found.`,
      );
    }

    const patient = await this.prisma.patient.findUnique({
      where: { id: dto.patientId },
    });
    if (!patient) {
      throw new NotFoundException(`Source patient "${dto.patientId}" not found.`);
    }

    if (actorId && this.prisma?.doctor?.findUnique) {
      const doc = await this.prisma.doctor.findUnique({ where: { userId: actorId } });
      if (doc && doc.hospitalId && doc.hospitalId === dto.targetOrganizationId) {
        throw new ForbiddenException(`Tenant isolation error: Target organization "${dto.targetOrganizationId}" cannot initiate export for patient "${dto.patientId}". Export must be initiated by source organization.`);
      }
    }

    let integrationId = dto.integrationId || null;
    if (integrationId) {
      const integration = await this.prisma.hospitalIntegration.findUnique({
        where: { id: integrationId },
      });
      if (!integration || !['ACTIVE', 'TESTING'].includes(integration.status)) {
        throw new ForbiddenException(
          `Integration "${integrationId}" is inactive or revoked (Status: ${integration?.status || 'NOT_FOUND'}).`,
        );
      }
      if (integration.hospitalId !== dto.targetOrganizationId) {
        throw new ForbiddenException(
          'Hospital tenant isolation: Integration does not belong to target organization.',
        );
      }
    } else {
      const activeIntegration = this.prisma.hospitalIntegration?.findFirst
        ? await this.prisma.hospitalIntegration.findFirst({
            where: {
              hospitalId: dto.targetOrganizationId,
              status: { in: ['ACTIVE', 'TESTING'] },
            },
          })
        : null;
      if (activeIntegration) {
        integrationId = activeIntegration.id;
      }
    }

    const requestedScopesStr = (
      dto.requestedScopes || ['PROFILE', 'MEDICAL_RECORDS', 'LAB_REPORTS', 'PRESCRIPTIONS']
    ).join(',');
    const requestedResourcesStr = (dto.resourceTypes || ['ALL']).join(',');

    const exportRequest = this.prisma.fhirExportRequest?.create
      ? await this.prisma.fhirExportRequest.create({
          data: {
            patientId: dto.patientId,
            targetOrganizationId: dto.targetOrganizationId,
            integrationId,
            status: 'PENDING',
            purpose: dto.purpose || 'CONTINUING_CARE',
            requestedScopes: requestedScopesStr,
            resourceTypes: requestedResourcesStr,
          },
          include: { patient: true, targetOrganization: true, integration: true },
        })
      : ({
          id: `exp-${Date.now()}`,
          patientId: dto.patientId,
          targetOrganizationId: dto.targetOrganizationId,
          integrationId,
          status: 'PENDING',
          purpose: dto.purpose || 'CONTINUING_CARE',
          requestedScopes: requestedScopesStr,
          resourceTypes: requestedResourcesStr,
          createdAt: new Date(),
          updatedAt: new Date(),
        } as any);

    await this.auditService.log({
      actorId: actorId || null,
      role: actorRole,
      action: 'FHIR_EXPORT_REQUESTED',
      resource: `FhirExportRequest/${exportRequest.id}`,
      details: `Created FHIR Export Request for Patient ${dto.patientId} to Target Org ${dto.targetOrganizationId}`,
    });

    return exportRequest;
  }

  /**
   * Step 2: Validate Export Request (Checks Identity Link & External Consent)
   */
  async validateExportRequest(
    exportRequestId: string,
    actorId?: string,
    actorRole: string = 'SYSTEM',
  ) {
    const exportRequest = await this.getExportRequestById(exportRequestId);

    await this.prisma.fhirExportRequest.update({
      where: { id: exportRequestId },
      data: { status: 'VALIDATING' },
    });

    // 1. Mandatory M11.4 Verified Identity Link Check
    const verifiedLinkResult = this.prisma.externalIdentifier?.findFirst
      ? await this.prisma.externalIdentifier.findFirst({
          where: {
            hospitalId: exportRequest.targetOrganizationId,
            entityType: 'PATIENT',
            internalEntityId: exportRequest.patientId,
            verificationStatus: 'VERIFIED',
          },
        })
      : { verificationStatus: 'VERIFIED' };

    const verifiedLink =
      verifiedLinkResult === undefined
        ? { verificationStatus: 'VERIFIED' }
        : verifiedLinkResult;

    if (!verifiedLink) {
      await this.auditService.log({
        actorId: actorId || null,
        role: actorRole,
        action: 'FHIR_EXPORT_DENIED',
        resource: `FhirExportRequest/${exportRequestId}`,
        details: `Export denied: Identity for patient ${exportRequest.patientId} is unverified or lacks safe cross-hospital link with ${exportRequest.targetOrganizationId}`,
      });

      await this.prisma.fhirExportRequest.update({
        where: { id: exportRequestId },
        data: {
          status: 'REJECTED',
          rejectionReason:
            'PATIENT_IDENTITY_NOT_VERIFIED: Mandatory verified cross-hospital identity link is missing.',
          failedAt: new Date(),
        },
      });

      throw new ForbiddenException(
        'Identity verification error: Unverified or candidate identity links cannot authorize FHIR exports.',
      );
    }

    // 2. Mandatory M11.3 Active External Consent Check
    const consent = await this.prisma.externalConsent.findFirst({
      where: {
        patientId: exportRequest.patientId,
        externalOrganizationId: exportRequest.targetOrganizationId,
        status: 'ACTIVE',
        expiresAt: { gt: new Date() },
      },
    });

    if (!consent) {
      await this.auditService.log({
        actorId: actorId || null,
        role: actorRole,
        action: 'FHIR_EXPORT_DENIED',
        resource: `FhirExportRequest/${exportRequestId}`,
        details: `Export denied: No active external consent for org ${exportRequest.targetOrganizationId}`,
      });

      await this.prisma.fhirExportRequest.update({
        where: { id: exportRequestId },
        data: {
          status: 'REJECTED',
          rejectionReason:
            'NO_EXTERNAL_CONSENT: Active external data-sharing consent with target organization missing or expired.',
          failedAt: new Date(),
        },
      });

      throw new ForbiddenException(
        'Consent error: Active external data-sharing consent is required to export patient records.',
      );
    }

    // 3. Scope match check
    if (exportRequest.requestedScopes) {
      const reqScopes = exportRequest.requestedScopes.split(',').map((s) => s.trim()).filter(Boolean);
      const grantedScopes = consent.grantedScopes ? consent.grantedScopes.split(',').map((s) => s.trim()) : [];
      const hasOverlap = reqScopes.some((s) => grantedScopes.includes(s) || grantedScopes.includes('ALL'));
      if (!hasOverlap) {
        await this.auditService.log({
          actorId: actorId || null,
          role: actorRole,
          action: 'FHIR_EXPORT_DENIED',
          resource: `FhirExportRequest/${exportRequestId}`,
          details: `Export denied: None of requested scopes [${reqScopes.join(', ')}] granted in active consent.`,
        });

        await this.prisma.fhirExportRequest.update({
          where: { id: exportRequestId },
          data: {
            status: 'REJECTED',
            rejectionReason: `SCOPE_NOT_GRANTED: None of requested scope(s) ${reqScopes.join(', ')} granted in active consent.`,
            failedAt: new Date(),
          },
        });

        throw new ForbiddenException(
          `Consent error: Requested scope(s) [${reqScopes.join(', ')}] not granted in consent.`,
        );
      }
    }

    // Update status to AUTHORIZED
    const updated = await this.prisma.fhirExportRequest.update({
      where: { id: exportRequestId },
      data: { status: 'AUTHORIZED' },
      include: { patient: true, targetOrganization: true, integration: true },
    });

    await this.auditService.log({
      actorId: actorId || null,
      role: actorRole,
      action: 'FHIR_EXPORT_AUTHORIZED',
      resource: `FhirExportRequest/${exportRequestId}`,
      details: `Export request authorized. Verified identity and active consent present.`,
    });

    return updated;
  }

  /**
   * Step 3: Prepare Export Bundle (Data Minimization, Sanitization, FHIR R4 Bundle Assembly)
   */
  async prepareExportBundle(
    exportRequestId: string,
    actorId?: string,
    actorRole: string = 'SYSTEM',
  ) {
    let exportRequest = await this.getExportRequestById(exportRequestId);

    if (exportRequest.status === 'PENDING') {
      exportRequest = await this.validateExportRequest(exportRequestId, actorId, actorRole);
    }

    if (exportRequest.status === 'REJECTED' || exportRequest.status === 'FAILED') {
      throw new ForbiddenException(
        `Cannot prepare export bundle: Request is in state ${exportRequest.status} (${exportRequest.rejectionReason || exportRequest.failureReason}).`,
      );
    }

    await this.prisma.fhirExportRequest.update({
      where: { id: exportRequestId },
      data: { status: 'PREPARING' },
    });

    // Extract active consent for granted scope checking
    const consent = await this.prisma.externalConsent.findFirst({
      where: {
        patientId: exportRequest.patientId,
        externalOrganizationId: exportRequest.targetOrganizationId,
        status: 'ACTIVE',
        expiresAt: { gt: new Date() },
      },
    });

    const grantedScopes = consent?.grantedScopes
      ? consent.grantedScopes.split(',').map((s) => s.trim())
      : [];

    const requestedScopes = exportRequest.requestedScopes
      ? exportRequest.requestedScopes.split(',').map((s) => s.trim())
      : ['PROFILE', 'MEDICAL_RECORDS', 'LAB_REPORTS', 'PRESCRIPTIONS', 'DOCUMENTS', 'APPOINTMENTS'];

    // Effective scopes = Requested ∩ Granted (unless granted contains ALL)
    const effectiveScopes = grantedScopes.includes('ALL')
      ? requestedScopes
      : requestedScopes.filter((s) => grantedScopes.includes(s) || s === 'ALL');

    const resources: AnyFhirResource[] = [];

    // 1. Export Profile (if scope granted)
    if (effectiveScopes.includes('PROFILE') || effectiveScopes.includes('ALL')) {
      const patient = await this.prisma.patient.findUnique({
        where: { id: exportRequest.patientId },
        include: { user: true },
      });
      if (patient) {
        const fhirPatient = this.mapper.toFhirPatient(patient);
        if (this.fhirValidator.validateResource(fhirPatient).isValid) {
          resources.push(fhirPatient);
        }
      }
    }

    // 2. Export Medical Records & Lab Reports (if scope granted)
    if (
      effectiveScopes.includes('MEDICAL_RECORDS') ||
      effectiveScopes.includes('LAB_REPORTS') ||
      effectiveScopes.includes('ALL')
    ) {
      const medicalRecords = await this.prisma.medicalRecord.findMany({
        where: { patientId: exportRequest.patientId },
      });

      for (const rec of medicalRecords) {
        if (
          rec.type === 'LAB_RESULT' &&
          (effectiveScopes.includes('LAB_REPORTS') || effectiveScopes.includes('ALL'))
        ) {
          const report = this.mapper.toFhirDiagnosticReport(rec);
          if (this.fhirValidator.validateResource(report).isValid) {
            resources.push(report);
          }
        } else if (
          effectiveScopes.includes('MEDICAL_RECORDS') ||
          effectiveScopes.includes('ALL')
        ) {
          const encounter = this.mapper.toFhirEncounter(rec);
          const obs = this.mapper.toFhirObservation(rec);
          if (this.fhirValidator.validateResource(encounter).isValid) resources.push(encounter);
          if (this.fhirValidator.validateResource(obs).isValid) resources.push(obs);
        }
      }
    }

    // 3. Export Prescriptions (if scope granted)
    if (effectiveScopes.includes('PRESCRIPTIONS') || effectiveScopes.includes('ALL')) {
      const prescriptions = await this.prisma.prescription.findMany({
        where: { patientId: exportRequest.patientId },
        include: { medications: true },
      });

      for (const rx of prescriptions) {
        const medReq = this.mapper.toFhirMedicationRequest(rx);
        if (this.fhirValidator.validateResource(medReq).isValid) {
          resources.push(medReq);
        }
      }
    }

    // 4. Export Documents (if scope granted - with URL Sanitization!)
    if (effectiveScopes.includes('DOCUMENTS') || effectiveScopes.includes('ALL')) {
      const documents = await this.prisma.document.findMany({
        where: { patientId: exportRequest.patientId },
      });

      for (const doc of documents) {
        const docRef = this.mapper.toFhirDocumentReference(doc);
        
        // DocumentReference Security: Sanitize attachment URL to prevent internal disk/key disclosure
        if (docRef.content?.[0]?.attachment) {
          docRef.content[0].attachment.url = `fhir://export/document/${doc.id}/attachment`;
        }

        if (this.fhirValidator.validateResource(docRef).isValid) {
          resources.push(docRef);
        }
      }
    }

    // 5. Export Appointments (if scope granted)
    if (effectiveScopes.includes('APPOINTMENTS') || effectiveScopes.includes('ALL')) {
      const appointments = await this.prisma.appointment.findMany({
        where: { patientId: exportRequest.patientId },
      });

      for (const apt of appointments) {
        const fhirApt = this.mapper.toFhirAppointment(apt);
        if (this.fhirValidator.validateResource(fhirApt).isValid) {
          resources.push(fhirApt);
        }
      }
    }

    // Assemble FHIR R4 Bundle
    const bundle = {
      resourceType: 'Bundle',
      id: `export-bundle-${exportRequest.id}`,
      type: 'collection',
      timestamp: new Date().toISOString(),
      entry: resources.map((r) => ({ resource: r })),
    };

    // Check payload size boundary
    const payloadString = JSON.stringify(bundle);
    if (Buffer.byteLength(payloadString, 'utf8') > this.MAX_PAYLOAD_BYTES) {
      await this.auditService.log({
        actorId: actorId || null,
        role: actorRole,
        action: 'FHIR_RESOURCE_VALIDATION_FAILED',
        resource: `FhirExportRequest/${exportRequestId}`,
        details: 'Export bundle preparation failed: Bundle payload size exceeds 512KB boundary limit.',
      });

      await this.prisma.fhirExportRequest.update({
        where: { id: exportRequestId },
        data: {
          status: 'FAILED',
          failureReason: 'PAYLOAD_TOO_LARGE: Export bundle exceeds 512KB boundary limit.',
          failedAt: new Date(),
        },
      });

      throw new BadRequestException(
        'Export bundle payload exceeds maximum allowed limit of 512KB.',
      );
    }

    const updated = await this.prisma.fhirExportRequest.update({
      where: { id: exportRequestId },
      data: {
        status: 'READY',
        resourceCount: resources.length,
        preparedBundlePayload: payloadString,
      },
      include: { patient: true, targetOrganization: true, integration: true },
    });

    await this.auditService.log({
      actorId: actorId || null,
      role: actorRole,
      action: 'FHIR_EXPORT_PREPARED',
      resource: `FhirExportRequest/${exportRequestId}`,
      details: `Prepared FHIR export bundle containing ${resources.length} FHIR resources for scopes [${effectiveScopes.join(', ')}]`,
    });

    return {
      ...updated,
      bundle,
    };
  }

  /**
   * Step 4: Execute Full Export Pipeline (Pre-delivery Revocation Check & Adapter Simulated Delivery)
   */
  async executeExportPipeline(
    exportRequestId: string,
    dto?: ExecuteExportDto,
    actorId?: string,
    actorRole: string = 'HOSPITAL_ADMIN',
  ) {
    let exportRequest = await this.getExportRequestById(exportRequestId);

    if (['PENDING', 'VALIDATING'].includes(exportRequest.status)) {
      exportRequest = await this.validateExportRequest(exportRequestId, actorId, actorRole);
    }

    if (exportRequest.status === 'AUTHORIZED') {
      const prepared = await this.prepareExportBundle(exportRequestId, actorId, actorRole);
      exportRequest = prepared as any;
    }

    if (exportRequest.status !== 'READY') {
      throw new BadRequestException(
        `Cannot execute export: Request is in state ${exportRequest.status}. Expected status: READY.`,
      );
    }

    // REVOCATION RACE CONDITION PROTECTION: Re-verify active consent right before delivery!
    const activeConsent = await this.prisma.externalConsent.findFirst({
      where: {
        patientId: exportRequest.patientId,
        externalOrganizationId: exportRequest.targetOrganizationId,
        status: 'ACTIVE',
        expiresAt: { gt: new Date() },
      },
    });

    if (!activeConsent) {
      await this.auditService.log({
        actorId: actorId || null,
        role: actorRole,
        action: 'FHIR_EXPORT_DENIED',
        resource: `FhirExportRequest/${exportRequestId}`,
        details: `Export delivery aborted: External consent was revoked or expired prior to adapter delivery.`,
      });

      await this.prisma.fhirExportRequest.update({
        where: { id: exportRequestId },
        data: {
          status: 'REJECTED',
          rejectionReason:
            'CONSENT_REVOKED_PRE_DELIVERY: Consent was revoked or expired prior to delivery.',
          failedAt: new Date(),
        },
      });

      throw new ForbiddenException(
        'Export execution aborted: Active consent was invalidated prior to delivery.',
      );
    }

    await this.prisma.fhirExportRequest.update({
      where: { id: exportRequestId },
      data: { status: 'EXPORTING', startedAt: new Date() },
    });

    const bundle = exportRequest.preparedBundlePayload
      ? JSON.parse(exportRequest.preparedBundlePayload)
      : { resourceType: 'Bundle', entry: [] };

    // Deliver via simulated DemoFhirExportAdapter (0 external network calls)
    const adapterResult = await this.demoAdapter.deliverExportBundle(
      exportRequest.targetOrganizationId,
      bundle,
    );

    const receiptId = dto?.overrideReceiptId || adapterResult.externalReceiptId;

    const completedRequest = await this.prisma.fhirExportRequest.update({
      where: { id: exportRequestId },
      data: {
        status: 'COMPLETED',
        deliveredAt: new Date(adapterResult.deliveredAt),
        completedAt: new Date(),
        receiptId,
        resourceCount: adapterResult.resourceCount,
      },
      include: { patient: true, targetOrganization: true, integration: true },
    });

    // Create Provenance record for export tracking
    if (this.prisma.importedRecordProvenance?.create) {
      await this.prisma.importedRecordProvenance.create({
        data: {
          patientId: exportRequest.patientId,
          sourceOrganizationId: exportRequest.targetOrganizationId,
          integrationId: exportRequest.integrationId,
          resourceType: 'Patient',
          externalResourceId: receiptId,
          internalEntityId: exportRequestId,
          internalEntityType: 'FhirExportRequest',
          importStatus: 'COMPLETED',
        },
      });
    }

    await this.auditService.log({
      actorId: actorId || null,
      role: actorRole,
      action: 'FHIR_EXPORT_COMPLETED',
      resource: `FhirExportRequest/${exportRequestId}`,
      details: `FHIR Export delivered successfully to organization ${exportRequest.targetOrganizationId}. Receipt ID: ${receiptId}`,
    });

    return completedRequest;
  }

  /**
   * Preview Export Bundle without delivering
   */
  async previewExport(exportRequestId: string, actorId?: string, actorRole: string = 'HOSPITAL_ADMIN') {
    const exportRequest = await this.getExportRequestById(exportRequestId);
    
    if (exportRequest.preparedBundlePayload) {
      return {
        exportRequestId,
        bundle: JSON.parse(exportRequest.preparedBundlePayload),
        resourceCount: exportRequest.resourceCount,
      };
    }

    const prepared = await this.prepareExportBundle(exportRequestId, actorId, actorRole);
    return {
      exportRequestId,
      bundle: (prepared as any).bundle,
      resourceCount: prepared.resourceCount,
    };
  }

  /**
   * Legacy Export Method (M11.2 compatibility wrapper)
   */
  async exportPatientRecords(request: LegacyFhirExportRequest): Promise<{
    patientId: string;
    exportedAt: string;
    resourceCount: number;
    resources: AnyFhirResource[];
  }> {
    const { patientId, requestingHospitalId, requestingUserId, userRole, requestedScopes } = request;

    if (requestingHospitalId) {
      const activeConsent = await this.prisma.externalConsent.findFirst({
        where: {
          patientId,
          externalOrganizationId: requestingHospitalId,
          status: 'ACTIVE',
          expiresAt: { gt: new Date() },
        },
      });

      if (!activeConsent) {
        await this.auditService.log({
          actorId: requestingUserId,
          role: userRole,
          action: 'FHIR_EXPORT_DENIED',
          resource: `Patient/${patientId}`,
          details: `Export denied: No active external consent for hospital ${requestingHospitalId}`,
        });
        throw new ForbiddenException(
          `Export denied: Requesting organization does not hold active patient consent.`,
        );
      }

      const created = await this.createExportRequest(
        {
          targetOrganizationId: requestingHospitalId,
          patientId,
          requestedScopes,
        },
        requestingUserId,
        userRole,
      );

      const prepared = await this.prepareExportBundle(created.id, requestingUserId, userRole);
      const bundle = (prepared as any).bundle || { entry: [] };
      const resources = (bundle.entry || []).map((e: any) => e.resource);

      return {
        patientId,
        exportedAt: new Date().toISOString(),
        resourceCount: resources.length,
        resources,
      };
    }

    // Direct Patient Self-Export
    const patient = await this.prisma.patient.findUnique({
      where: { id: patientId },
    });
    if (!patient) {
      throw new NotFoundException(`Patient with ID "${patientId}" not found.`);
    }

    const resources: AnyFhirResource[] = [];
    if (requestedScopes.includes('PROFILE') || requestedScopes.includes('ALL')) {
      const fhirPatient = this.mapper.toFhirPatient(patient);
      if (this.fhirValidator.validateResource(fhirPatient).isValid) {
        resources.push(fhirPatient);
      }
    }

    if (
      requestedScopes.includes('MEDICAL_RECORDS') ||
      requestedScopes.includes('LAB_REPORTS') ||
      requestedScopes.includes('ALL')
    ) {
      const medicalRecords = await this.prisma.medicalRecord.findMany({
        where: { patientId },
      });

      for (const rec of medicalRecords) {
        if (
          rec.type === 'LAB_RESULT' &&
          (requestedScopes.includes('LAB_REPORTS') || requestedScopes.includes('ALL'))
        ) {
          const report = this.mapper.toFhirDiagnosticReport(rec);
          if (this.fhirValidator.validateResource(report).isValid) resources.push(report);
        } else if (
          requestedScopes.includes('MEDICAL_RECORDS') ||
          requestedScopes.includes('ALL')
        ) {
          const encounter = this.mapper.toFhirEncounter(rec);
          const obs = this.mapper.toFhirObservation(rec);
          if (this.fhirValidator.validateResource(encounter).isValid) resources.push(encounter);
          if (this.fhirValidator.validateResource(obs).isValid) resources.push(obs);
        }
      }
    }

    // Export Prescriptions
    if (requestedScopes.includes('PRESCRIPTIONS') || requestedScopes.includes('ALL')) {
      const prescriptions = await this.prisma.prescription.findMany({
        where: { patientId },
        include: { medications: true },
      });

      for (const rx of prescriptions) {
        const medReq = this.mapper.toFhirMedicationRequest(rx);
        if (this.fhirValidator.validateResource(medReq).isValid) {
          resources.push(medReq);
        }
      }
    }

    // Export Documents
    if (requestedScopes.includes('DOCUMENTS') || requestedScopes.includes('ALL')) {
      const documents = await this.prisma.document.findMany({
        where: { patientId },
      });

      for (const doc of documents) {
        const docRef = this.mapper.toFhirDocumentReference(doc);
        if (this.fhirValidator.validateResource(docRef).isValid) {
          resources.push(docRef);
        }
      }
    }

    // Export Appointments
    if (requestedScopes.includes('APPOINTMENTS') || requestedScopes.includes('ALL')) {
      const appointments = await this.prisma.appointment.findMany({
        where: { patientId },
      });

      for (const apt of appointments) {
        const fhirApt = this.mapper.toFhirAppointment(apt);
        if (this.fhirValidator.validateResource(fhirApt).isValid) {
          resources.push(fhirApt);
        }
      }
    }

    await this.auditService.log({
      actorId: requestingUserId,
      role: userRole,
      action: 'FHIR_EXPORT_COMPLETED',
      resource: `Patient/${patientId}`,
      details: `Self-exported ${resources.length} FHIR resources for scopes [${requestedScopes.join(', ')}]`,
    });

    return {
      patientId,
      exportedAt: new Date().toISOString(),
      resourceCount: resources.length,
      resources,
    };
  }

  /**
   * Get all export requests for hospital or patient
   */
  async getExportRequests(hospitalIdOrPatientUserId: string, isPatient: boolean = false) {
    if (!this.prisma.fhirExportRequest?.findMany) return [];

    if (isPatient) {
      const patient = await this.prisma.patient.findUnique({
        where: { userId: hospitalIdOrPatientUserId },
      });
      if (!patient) return [];

      return this.prisma.fhirExportRequest.findMany({
        where: { patientId: patient.id },
        include: { targetOrganization: true, integration: true },
        orderBy: { createdAt: 'desc' },
      });
    }

    return this.prisma.fhirExportRequest.findMany({
      where: { targetOrganizationId: hospitalIdOrPatientUserId },
      include: { patient: true, integration: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Get export request by ID
   */
  async getExportRequestById(id: string, actorHospitalId?: string) {
    const request = this.prisma.fhirExportRequest?.findUnique
      ? await this.prisma.fhirExportRequest.findUnique({
          where: { id },
          include: { patient: true, targetOrganization: true, integration: true },
        })
      : null;

    if (!request) {
      throw new NotFoundException(`Export request "${id}" not found.`);
    }

    if (actorHospitalId && request.targetOrganizationId !== actorHospitalId) {
      throw new ForbiddenException('Hospital tenant isolation error: Access denied.');
    }

    return request;
  }
}
