import {
  Injectable,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { FhirResourceMapper } from './fhir-resource.mapper';
import { FhirValidatorService } from './fhir-validator.service';
import { AnyFhirResource } from './fhir-r4.types';

export interface FhirExportRequest {
  patientId: string;
  requestingHospitalId?: string;
  requestingUserId: string;
  userRole: string;
  requestedScopes: string[]; // e.g. ['PROFILE', 'MEDICAL_RECORDS', 'LAB_REPORTS', 'PRESCRIPTIONS', 'DOCUMENTS', 'APPOINTMENTS']
}

@Injectable()
export class FhirExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly mapper: FhirResourceMapper,
    private readonly fhirValidator: FhirValidatorService,
  ) {}

  /**
   * Export authorized patient health records as FHIR R4 resources
   */
  async exportPatientRecords(request: FhirExportRequest): Promise<{
    patientId: string;
    exportedAt: string;
    resourceCount: number;
    resources: AnyFhirResource[];
  }> {
    const { patientId, requestingHospitalId, requestingUserId, userRole, requestedScopes } = request;

    // 1. Verify target patient existence
    const patient = await this.prisma.patient.findUnique({
      where: { id: patientId },
      include: { user: true },
    });

    if (!patient) {
      throw new NotFoundException(`Patient with ID "${patientId}" not found.`);
    }

    // 2. Patient Ownership & Tenant Authorization Check
    let isPatientSelf = patient.userId === requestingUserId;
    if (!isPatientSelf && requestingHospitalId) {
      // Check active consent if requesting hospital is specified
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
    }

    const resources: AnyFhirResource[] = [];

    // 3. Export Profile (if requested)
    if (requestedScopes.includes('PROFILE') || requestedScopes.includes('ALL')) {
      const fhirPatient = this.mapper.toFhirPatient(patient);
      if (this.fhirValidator.validateResource(fhirPatient).isValid) {
        resources.push(fhirPatient);
      }
    }

    // 4. Export Medical Records & Lab Reports (if requested)
    if (
      requestedScopes.includes('MEDICAL_RECORDS') ||
      requestedScopes.includes('LAB_REPORTS') ||
      requestedScopes.includes('ALL')
    ) {
      const medicalRecords = await this.prisma.medicalRecord.findMany({
        where: { patientId },
      });

      for (const rec of medicalRecords) {
        if (rec.type === 'LAB_RESULT' && (requestedScopes.includes('LAB_REPORTS') || requestedScopes.includes('ALL'))) {
          const report = this.mapper.toFhirDiagnosticReport(rec);
          if (this.fhirValidator.validateResource(report).isValid) {
            resources.push(report);
          }
        } else if (requestedScopes.includes('MEDICAL_RECORDS') || requestedScopes.includes('ALL')) {
          const encounter = this.mapper.toFhirEncounter(rec);
          const obs = this.mapper.toFhirObservation(rec);
          if (this.fhirValidator.validateResource(encounter).isValid) resources.push(encounter);
          if (this.fhirValidator.validateResource(obs).isValid) resources.push(obs);
        }
      }
    }

    // 5. Export Prescriptions (if requested)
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

    // 6. Export Documents (if requested)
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

    // 7. Export Appointments (if requested)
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

    // 8. Log Audit Event
    await this.auditService.log({
      actorId: requestingUserId,
      role: userRole,
      action: 'FHIR_EXPORT_COMPLETED',
      resource: `Patient/${patientId}`,
      details: `Exported ${resources.length} FHIR resources for scopes [${requestedScopes.join(', ')}]`,
    });

    return {
      patientId,
      exportedAt: new Date().toISOString(),
      resourceCount: resources.length,
      resources,
    };
  }
}
