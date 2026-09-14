import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';

/**
 * M11.7 — Pilot Cohort Management Service
 *
 * Manages organization-scoped patient enrollments for hospital pilot projects.
 * Enforces organization boundary isolation and full audit log records.
 *
 * Note: Cohort enrollment defines inclusion in pilot participation, but DOES NOT
 * bypass M11.3 patient consent or M11.4 verified identity links required for data exchange.
 */
@Injectable()
export class PilotCohortService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Enroll a patient into a hospital's pilot cohort.
   */
  async enrollPatientInCohort(
    hospitalId: string,
    patientId: string,
    enrolledBy: string,
    notes?: string,
  ) {
    // 1. Verify hospital existence
    const hospital = await this.prisma.hospital.findUnique({
      where: { id: hospitalId },
    });
    if (!hospital) {
      throw new NotFoundException(`Hospital with ID "${hospitalId}" not found.`);
    }

    // 2. Verify patient existence
    const patient = await this.prisma.patient.findUnique({
      where: { id: patientId },
    });
    if (!patient) {
      throw new NotFoundException(`Patient with ID "${patientId}" not found.`);
    }

    // 3. Check for existing active enrollment
    const existing = await this.prisma.pilotCohortEnrollment.findFirst({
      where: {
        hospitalId,
        patientId,
        status: 'ENROLLED',
      },
    });

    if (existing) {
      throw new ConflictException(
        `Patient "${patientId}" is already actively enrolled in the pilot cohort for hospital "${hospitalId}".`,
      );
    }

    // 4. Create cohort enrollment record
    const enrollment = await this.prisma.pilotCohortEnrollment.create({
      data: {
        hospitalId,
        patientId,
        enrolledBy,
        notes: notes || null,
        status: 'ENROLLED',
      },
      include: {
        patient: {
          select: {
            id: true,
            fullName: true,
            phone: true,
          },
        },
      },
    });

    // 5. Log audit event
    await this.auditService.log({
      actorId: enrolledBy,
      role: 'HOSPITAL_ADMIN',
      action: 'PILOT_COHORT_ENROLLED',
      resource: `PilotCohortEnrollment/${enrollment.id}`,
      details: `Enrolled patient "${patientId}" (${enrollment.patient.fullName}) into pilot cohort for hospital "${hospitalId}". Notes: ${notes || 'N/A'}`,
    });

    return enrollment;
  }

  /**
   * Withdraw a patient from a hospital's pilot cohort.
   */
  async withdrawPatientFromCohort(
    hospitalId: string,
    patientId: string,
    actorId: string,
    notes?: string,
  ) {
    const enrollment = await this.prisma.pilotCohortEnrollment.findFirst({
      where: {
        hospitalId,
        patientId,
        status: 'ENROLLED',
      },
    });

    if (!enrollment) {
      throw new NotFoundException(
        `No active pilot cohort enrollment found for patient "${patientId}" in hospital "${hospitalId}".`,
      );
    }

    const updated = await this.prisma.pilotCohortEnrollment.update({
      where: { id: enrollment.id },
      data: {
        status: 'WITHDRAWN',
        notes: notes ? `${enrollment.notes || ''} | Withdrawn: ${notes}` : enrollment.notes,
      },
    });

    await this.auditService.log({
      actorId,
      role: 'HOSPITAL_ADMIN',
      action: 'PILOT_COHORT_WITHDRAWN',
      resource: `PilotCohortEnrollment/${enrollment.id}`,
      details: `Withdrew patient "${patientId}" from pilot cohort for hospital "${hospitalId}". Notes: ${notes || 'N/A'}`,
    });

    return updated;
  }

  /**
   * Get all pilot cohort enrollments for a hospital.
   */
  async getHospitalCohort(hospitalId: string) {
    return this.prisma.pilotCohortEnrollment.findMany({
      where: { hospitalId },
      include: {
        patient: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            gender: true,
          },
        },
      },
      orderBy: { enrolledAt: 'desc' },
    });
  }

  /**
   * Get pilot cohort status for a patient across all or specific hospital.
   */
  async getPatientCohortStatus(patientId: string, hospitalId?: string) {
    const enrollments = await this.prisma.pilotCohortEnrollment.findMany({
      where: {
        patientId,
        ...(hospitalId && { hospitalId }),
      },
      include: {
        hospital: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { enrolledAt: 'desc' },
    });

    const activeEnrollment = enrollments.find((e) => e.status === 'ENROLLED');

    return {
      patientId,
      isEnrolled: !!activeEnrollment,
      activeHospital: activeEnrollment?.hospital || null,
      enrollments,
    };
  }
}
