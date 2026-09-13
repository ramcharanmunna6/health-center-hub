import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConsentService } from '../consent/consent.service';
import { CaregiversService } from '../caregivers/caregivers.service';
import { MedicationSafetyAlert } from './clinical.types';
import { UserRole } from '../common/enums/user-role.enum';
import { ConsentScope } from '../common/enums/consent-scope.enum';
import { CaregiverScope } from '../common/enums/caregiver-scope.enum';

@Injectable()
export class MedicationSafetyService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private consentService: ConsentService,
    private caregiversService: CaregiversService,
  ) {}

  /**
   * Evaluates deterministic medication safety rules over active prescriptions.
   */
  async checkMedicationSafety(user: any, targetPatientId: string): Promise<MedicationSafetyAlert[]> {
    // 1. Authorize scope access for PRESCRIPTIONS
    await this.verifyPrescriptionAccess(user, targetPatientId);

    // 2. Fetch prescriptions for target patient
    const prescriptions = await this.prisma.prescription.findMany({
      where: { patientId: targetPatientId },
      include: { doctor: true, hospital: true, medications: true },
      orderBy: { prescriptionDate: 'desc' },
    });

    const alerts: MedicationSafetyAlert[] = [];
    const seenMedications: Map<string, { prescriptionId: string; date: Date; doctor: string; dosage: string }> = new Map();

    for (const rx of prescriptions) {
      for (const med of rx.medications) {
        const normalizedName = med.medicineName.trim().toLowerCase();

        // Rule 1: Duplicate Active Prescriptions Check
        if (seenMedications.has(normalizedName)) {
          const prev = seenMedications.get(normalizedName)!;
          alerts.push({
            id: `alert-dup-med-${med.id}`,
            severity: 'HIGH',
            title: `Duplicate Active Medication: ${med.medicineName}`,
            description: `Medication '${med.medicineName}' was prescribed multiple times (on ${new Date(prev.date).toLocaleDateString()} and ${new Date(rx.prescriptionDate).toLocaleDateString()}).`,
            recommendation: 'Review active prescription list with attending clinician to avoid accidental double dosing.',
            affectedMedication: med.medicineName,
            metadata: { prescriptionId: rx.id, previousPrescriptionId: prev.prescriptionId },
          });
        } else {
          seenMedications.set(normalizedName, {
            prescriptionId: rx.id,
            date: rx.prescriptionDate,
            doctor: rx.doctor.licenseNumber,
            dosage: med.dosage,
          });
        }

        // Rule 2: Missing Dosage or Duration Instructions
        const missingFields: string[] = [];
        if (!med.dosage || med.dosage.trim() === '' || med.dosage.toLowerCase() === 'n/a') missingFields.push('dosage');
        if (!med.duration || med.duration.trim() === '' || med.duration.toLowerCase() === 'n/a') missingFields.push('duration');

        if (missingFields.length > 0) {
          alerts.push({
            id: `alert-incomplete-med-${med.id}`,
            severity: 'MEDIUM',
            title: `Incomplete Medication Order: ${med.medicineName}`,
            description: `Medication '${med.medicineName}' is missing required fields: ${missingFields.join(', ')}.`,
            recommendation: 'Verify exact dosage and duration instructions with prescribing doctor before administration.',
            affectedMedication: med.medicineName,
            metadata: { missingFields },
          });
        }

        // Rule 3: Conflicting Drug Pair Check (Deterministic Rules Engine)
        const allMeds = Array.from(seenMedications.keys());
        const isAspirin = normalizedName.includes('aspirin');
        const isAnticoagulant = normalizedName.includes('warfarin') || normalizedName.includes('heparin');

        if (
          (isAspirin && allMeds.some((m) => m.includes('warfarin') || m.includes('heparin'))) ||
          (isAnticoagulant && allMeds.some((m) => m.includes('aspirin')))
        ) {
          alerts.push({
            id: `alert-interaction-${med.id}`,
            severity: 'HIGH',
            title: `Potential Interaction Warning: ${med.medicineName}`,
            description: `Concomitant use of Aspirin and Anticoagulants increases severe bleeding risk.`,
            recommendation: 'Consult prescribing physician immediately for antiplatelet/anticoagulant risk management.',
            affectedMedication: med.medicineName,
          });
        }
      }
    }

    // Audit clinical check
    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'MEDICATION_SAFETY_CHECK_PERFORMED',
      resource: `PATIENT:${targetPatientId}:MEDICATIONS`,
      details: `Evaluated ${prescriptions.length} prescriptions, generated ${alerts.length} safety alerts`,
    });

    return alerts;
  }

  private async verifyPrescriptionAccess(user: any, targetPatientId: string): Promise<void> {
    if (user.role === UserRole.PATIENT) {
      const p = await this.prisma.patient.findUnique({ where: { userId: user.id } });
      if (!p || p.id !== targetPatientId) {
        throw new ForbiddenException('Patient Security Violation: Cannot check safety for another patient');
      }
      return;
    }

    if (user.role === UserRole.DOCTOR) {
      const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
      if (!doctor) throw new ForbiddenException('Doctor record not found');

      const now = new Date();
      const activeConsent = await this.prisma.consent.findFirst({
        where: {
          patientId: targetPatientId,
          requestingDoctorId: doctor.id,
          status: 'ACTIVE',
          expiresAt: { gt: now },
          revokedAt: null,
        },
      });

      if (activeConsent) {
        const scopes = activeConsent.grantedScopes.split(',');
        if (scopes.includes(ConsentScope.PRESCRIPTIONS)) return;
      }

      const referral = await this.prisma.referral.findFirst({
        where: {
          patientId: targetPatientId,
          receivingHospitalId: doctor.hospitalId,
          status: { in: ['APPROVED', 'ACCEPTED_BY_HOSPITAL_B'] },
        },
      });

      if (referral && referral.approvedScopes) {
        const scopes = referral.approvedScopes.split(',');
        if (scopes.includes(ConsentScope.PRESCRIPTIONS)) return;
      }

      throw new ForbiddenException(`Doctor does not have PRESCRIPTIONS consent scope for Patient ${targetPatientId}`);
    }

    if (user.role === UserRole.CAREGIVER) {
      const now = new Date();
      const caregiverAccess = await this.prisma.caregiverAccess.findFirst({
        where: {
          patientId: targetPatientId,
          caregiverUserId: user.id,
          status: 'ACTIVE',
          revokedAt: null,
        },
      });

      if (!caregiverAccess || (caregiverAccess.expiresAt && caregiverAccess.expiresAt <= now)) {
        throw new ForbiddenException(`Caregiver does not have active access for Patient ${targetPatientId}`);
      }

      const scopes = caregiverAccess.grantedScopes ? caregiverAccess.grantedScopes.split(',') : [];
      if (!scopes.includes(CaregiverScope.PRESCRIPTIONS)) {
        throw new ForbiddenException(`Caregiver lacks PRESCRIPTIONS delegated scope for Patient ${targetPatientId}`);
      }
      return;
    }

    throw new ForbiddenException('Access Denied: Role context not authorized for medication safety evaluation');
  }
}
