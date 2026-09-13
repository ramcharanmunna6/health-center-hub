import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { FhirValidatorService } from './fhir-validator.service';
import { IdentityMatcherService } from '../identity/identity-matcher.service';

@Injectable()
export class FhirImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly fhirValidator: FhirValidatorService,
    private readonly identityMatcher: IdentityMatcherService,
  ) {}

  /**
   * Controlled FHIR Resource Import
   */
  async importFhirResource(
    sourceOrganizationId: string,
    integrationId: string | null,
    payload: any,
    targetPatientId: string,
    correlationId?: string,
    actorId?: string,
  ) {
    // 1. Validate payload structure and supported FHIR R4 resource type
    const validation = this.fhirValidator.assertValidResource(payload);
    const resourceType = validation.resourceType;
    const externalResourceId = validation.id || `EXT-RES-${Date.now()}`;

    // 2. Verify source organization and integration state
    const hospital = await this.prisma.hospital.findUnique({
      where: { id: sourceOrganizationId },
    });
    if (!hospital) {
      throw new NotFoundException(`Source organization "${sourceOrganizationId}" not found.`);
    }

    if (integrationId) {
      const integration = await this.prisma.hospitalIntegration.findUnique({
        where: { id: integrationId },
      });
      if (!integration || !['ACTIVE', 'TESTING'].includes(integration.status)) {
        throw new ForbiddenException(
          `Integration "${integrationId}" is not active or testing (Status: ${integration?.status || 'NOT_FOUND'}).`,
        );
      }
    }

    // 3. Verify target patient existence
    const patient = await this.prisma.patient.findUnique({
      where: { id: targetPatientId },
    });
    if (!patient) {
      throw new NotFoundException(`Target patient "${targetPatientId}" not found.`);
    }

    // 4. Verify external consent for data exchange
    const requiredScope = this.mapResourceTypeToScope(resourceType);
    const consent = await this.prisma.externalConsent.findFirst({
      where: {
        patientId: targetPatientId,
        externalOrganizationId: sourceOrganizationId,
        status: 'ACTIVE',
        expiresAt: { gt: new Date() },
      },
    });

    if (!consent) {
      await this.auditService.log({
        actorId: actorId || null,
        role: 'SYSTEM',
        action: 'FHIR_IMPORT_REJECTED',
        resource: `Patient/${targetPatientId}`,
        details: `Import of ${resourceType} rejected: No active external consent for org ${sourceOrganizationId}`,
      });
      throw new ForbiddenException(
        `Patient authorization is required: No active external consent found for organization "${sourceOrganizationId}".`,
      );
    }

    const grantedScopesList = consent.grantedScopes.split(',').map((s) => s.trim());
    if (!grantedScopesList.includes(requiredScope) && !grantedScopesList.includes('ALL')) {
      await this.auditService.log({
        actorId: actorId || null,
        role: 'SYSTEM',
        action: 'FHIR_IMPORT_REJECTED',
        resource: `Patient/${targetPatientId}`,
        details: `Import of ${resourceType} rejected: Insufficient scope "${requiredScope}"`,
      });
      throw new ForbiddenException(
        `Consent scope error: Scope "${requiredScope}" was not granted by patient.`,
      );
    }

    // 5. Check Idempotency via ImportedRecordProvenance
    const existingProvenance = await this.prisma.importedRecordProvenance.findFirst({
      where: {
        sourceOrganizationId,
        resourceType,
        externalResourceId,
      },
    });

    if (existingProvenance) {
      await this.auditService.log({
        actorId: actorId || null,
        role: 'SYSTEM',
        action: 'FHIR_IMPORT_COMPLETED',
        resource: `Patient/${targetPatientId}`,
        details: `Idempotent FHIR import skipped for duplicate ${resourceType} (External ID: ${externalResourceId})`,
      });

      return {
        status: 'DUPLICATE_SKIPPED',
        message: `Resource ${resourceType}/${externalResourceId} was previously imported safely.`,
        internalEntityId: existingProvenance.internalEntityId,
        provenanceId: existingProvenance.id,
      };
    }

    // 6. Map and Store Record Transactionally
    let internalEntityId = '';
    let internalEntityType = '';

    await this.prisma.$transaction(async (tx) => {
      if (resourceType === 'DiagnosticReport' || resourceType === 'Observation' || resourceType === 'Encounter') {
        const medicalRecord = await tx.medicalRecord.create({
          data: {
            patientId: targetPatientId,
            doctorId: (await this.getDummyDoctorId(tx, sourceOrganizationId)),
            hospitalId: sourceOrganizationId,
            type: resourceType === 'DiagnosticReport' ? 'LAB_RESULT' : 'CLINICAL_NOTE',
            title: payload.code?.text || `${resourceType} Import`,
            summary: payload.conclusion || payload.valueString || 'Imported FHIR clinical payload',
            clinicalNotes: `Imported via FHIR R4 from ${hospital.name} (External ID: ${externalResourceId})`,
            recordDate: new Date(payload.effectiveDateTime || Date.now()),
          },
        });
        internalEntityId = medicalRecord.id;
        internalEntityType = 'MedicalRecord';
      } else if (resourceType === 'MedicationRequest') {
        const prescription = await tx.prescription.create({
          data: {
            patientId: targetPatientId,
            doctorId: (await this.getDummyDoctorId(tx, sourceOrganizationId)),
            hospitalId: sourceOrganizationId,
            notes: `Imported FHIR MedicationRequest (External ID: ${externalResourceId})`,
            medications: {
              create: [
                {
                  medicineName: payload.medicationCodeableConcept?.text || 'Imported Medication',
                  dosage: 'As prescribed',
                  frequency: 'Daily',
                  duration: '30 days',
                  instructions: 'Imported external record',
                },
              ],
            },
          },
        });
        internalEntityId = prescription.id;
        internalEntityType = 'Prescription';
      } else if (resourceType === 'DocumentReference') {
        const doc = await tx.document.create({
          data: {
            patientId: targetPatientId,
            category: payload.type?.text || 'OTHER',
            title: payload.description || 'Imported Document',
            fileName: payload.content?.[0]?.attachment?.title || 'imported_document.pdf',
            mimeType: payload.content?.[0]?.attachment?.contentType || 'application/pdf',
            size: 1024,
            storageKey: `imported:${externalResourceId}:${Date.now()}`,
            uploadedBy: `SYSTEM:${hospital.name}`,
            hospitalId: sourceOrganizationId,
          },
        });
        internalEntityId = doc.id;
        internalEntityType = 'Document';
      } else if (resourceType === 'Appointment') {
        const appointment = await tx.appointment.create({
          data: {
            patientId: targetPatientId,
            doctorId: (await this.getDummyDoctorId(tx, sourceOrganizationId)),
            hospitalId: sourceOrganizationId,
            department: 'General',
            appointmentDate: new Date(payload.start || Date.now()),
            slotTime: '10:00',
            status: 'SCHEDULED',
            reason: payload.serviceCategory?.[0]?.text || 'Imported External Appointment',
            notes: `Imported from ${hospital.name} (External ID: ${externalResourceId})`,
          },
        });
        internalEntityId = appointment.id;
        internalEntityType = 'Appointment';
      } else {
        internalEntityId = `REF-${Date.now()}`;
        internalEntityType = resourceType;
      }

      // Record Data Provenance
      await tx.importedRecordProvenance.create({
        data: {
          patientId: targetPatientId,
          sourceOrganizationId,
          integrationId,
          resourceType,
          externalResourceId,
          internalEntityId,
          internalEntityType,
          importStatus: 'COMPLETED',
          correlationId: correlationId || null,
        },
      });
    });

    await this.auditService.log({
      actorId: actorId || null,
      role: 'SYSTEM',
      action: 'FHIR_IMPORT_COMPLETED',
      resource: `${internalEntityType}/${internalEntityId}`,
      details: `Successfully imported ${resourceType} from ${hospital.name} (External ID: ${externalResourceId})`,
    });

    return {
      status: 'SUCCESS',
      message: `Successfully imported FHIR resource ${resourceType}.`,
      internalEntityId,
      internalEntityType,
      externalResourceId,
      resourceType,
    };
  }

  private mapResourceTypeToScope(resourceType: string): string {
    switch (resourceType) {
      case 'DiagnosticReport':
      case 'Observation':
        return 'LAB_REPORTS';
      case 'MedicationRequest':
        return 'PRESCRIPTIONS';
      case 'DocumentReference':
        return 'DOCUMENTS';
      case 'Appointment':
        return 'APPOINTMENTS';
      case 'Encounter':
      case 'Patient':
      case 'Practitioner':
      case 'Organization':
      case 'Consent':
      default:
        return 'MEDICAL_RECORDS';
    }
  }

  private async getDummyDoctorId(tx: any, hospitalId: string): Promise<string> {
    const doc = await tx.doctor.findFirst({ where: { hospitalId } });
    if (doc) return doc.id;
    const anyDoc = await tx.doctor.findFirst();
    if (anyDoc) return anyDoc.id;
    throw new BadRequestException(`No active doctor available to associate with hospital "${hospitalId}".`);
  }
}
