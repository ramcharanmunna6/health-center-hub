import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserRole } from '../common/enums/user-role.enum';
import { ConsentStatus } from '../common/enums/consent-status.enum';

@Injectable()
export class AiAuthorizationService {
  constructor(private prisma: PrismaService) {}

  /**
   * Central AI Security & Authorization Gatekeeper.
   * Ensures AI NEVER receives unauthorized patient data.
   */
  async validateAiAccess(
    user: any,
    targetPatientId: string,
    requiredScopes: string[],
    operation: string,
  ): Promise<{ patient: any; doctor?: any; grantedScopes?: string[] }> {
    if (!user || !user.role) {
      throw new ForbiddenException('AI Access Denied: Unauthenticated or missing user context.');
    }

    // 1. Patient Self-Access Guard
    if (user.role === UserRole.PATIENT) {
      const patient = await this.prisma.patient.findUnique({
        where: { userId: user.id },
      });

      if (!patient) {
        throw new NotFoundException('Patient record not found for active account');
      }

      if (patient.id !== targetPatientId) {
        throw new ForbiddenException(
          `AI Security Violation: Patient ${patient.id} cannot access data for Patient ${targetPatientId}.`,
        );
      }

      return { patient };
    }

    // 2. Hospital Administrative Staff Guard
    if (user.role === UserRole.HOSPITAL_STAFF || user.role === UserRole.HOSPITAL_ADMIN) {
      throw new ForbiddenException(
        `AI Security Violation: Administrative role ${user.role} is strictly forbidden from accessing patient clinical AI services.`,
      );
    }

    // 3. Doctor Consent & Scope Verification Guard
    if (user.role === UserRole.DOCTOR) {
      const doctor = await this.prisma.doctor.findUnique({
        where: { userId: user.id },
      });

      if (!doctor) {
        throw new ForbiddenException('Doctor profile not found for active user');
      }

      const patient = await this.prisma.patient.findUnique({
        where: { id: targetPatientId },
      });

      if (!patient) {
        throw new NotFoundException('Target patient record not found');
      }

      // Check Active Consent in Prisma (Real-time dynamic check)
      const now = new Date();
      const activeConsent = await this.prisma.consent.findFirst({
        where: {
          patientId: targetPatientId,
          requestingDoctorId: doctor.id,
          status: ConsentStatus.ACTIVE,
          expiresAt: { gt: now },
          revokedAt: null,
        },
      });

      if (!activeConsent) {
        throw new ForbiddenException(
          `AI Access Denied: Doctor ${doctor.licenseNumber} does not have active consent for Patient ${targetPatientId}.`,
        );
      }

      const grantedScopesList = activeConsent.grantedScopes ? activeConsent.grantedScopes.split(',') : [];

      // Scope Isolation Enforcement
      for (const scope of requiredScopes) {
        if (!grantedScopesList.includes(scope)) {
          throw new ForbiddenException(
            `AI Scope Isolation Violation: Patient granted scopes [${activeConsent.grantedScopes}], but AI operation '${operation}' requires unauthorized scope '${scope}'.`,
          );
        }
      }

      return { patient, doctor, grantedScopes: grantedScopesList };
    }

    // 4. Caregiver Delegated Consent Guard
    if (user.role === UserRole.CAREGIVER) {
      const patient = await this.prisma.patient.findUnique({
        where: { id: targetPatientId },
      });

      if (!patient) {
        throw new NotFoundException('Target patient record not found');
      }

      const now = new Date();
      const caregiverAccess = await this.prisma.caregiverAccess.findFirst({
        where: {
          patientId: targetPatientId,
          caregiverUserId: user.id,
          status: 'ACTIVE',
          revokedAt: null,
        },
      });

      if (!caregiverAccess) {
        throw new ForbiddenException(
          `AI Access Denied: Caregiver does not have active consent for Patient ${targetPatientId}.`,
        );
      }

      if (caregiverAccess.expiresAt && caregiverAccess.expiresAt <= now) {
        throw new ForbiddenException(
          `AI Access Denied: Caregiver authorization for Patient ${targetPatientId} has expired.`,
        );
      }

      const grantedScopesList = caregiverAccess.grantedScopes ? caregiverAccess.grantedScopes.split(',') : [];

      for (const scope of requiredScopes) {
        if (!grantedScopesList.includes(scope)) {
          throw new ForbiddenException(
            `AI Scope Isolation Violation: Caregiver granted scopes [${caregiverAccess.grantedScopes}], but AI operation '${operation}' requires unauthorized scope '${scope}'.`,
          );
        }
      }

      return { patient, grantedScopes: grantedScopesList };
    }

    throw new ForbiddenException('AI Security Violation: Unrecognized or unauthorized user role context.');
  }

  /**
   * Verified Referral AI Scope Validation
   */
  async validateReferralAiAccess(user: any, referralId: string, requiredScope: string): Promise<{ referral: any }> {
    if (user.role !== UserRole.DOCTOR) {
      throw new ForbiddenException('Only doctors can access referral-based AI records.');
    }

    const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
    if (!doctor) throw new ForbiddenException('Doctor profile not found');

    const referral = await this.prisma.referral.findUnique({
      where: { id: referralId },
      include: { patient: true },
    });

    if (!referral) throw new NotFoundException('Referral record not found');

    // Doctor must belong to receiving hospital
    if (referral.receivingHospitalId !== doctor.hospitalId) {
      throw new ForbiddenException('Referral AI Access Denied: Doctor does not belong to receiving hospital.');
    }

    if (referral.status !== 'APPROVED' && referral.status !== 'ACCEPTED_BY_HOSPITAL_B') {
      throw new ForbiddenException('Referral AI Access Denied: Patient has not authorized this referral transfer.');
    }

    const approvedScopes = referral.approvedScopes ? referral.approvedScopes.split(',') : [];
    if (!approvedScopes.includes(requiredScope)) {
      throw new ForbiddenException(
        `Referral Scope Isolation Violation: Approved scopes [${referral.approvedScopes}] do not contain scope '${requiredScope}'.`,
      );
    }

    return { referral };
  }

  /**
   * Data Minimization Engine
   * Strips database UUIDs, storage keys, tokens, PII, and infrastructure secrets before sending to AI Provider.
   */
  sanitizeAndMinimizeData(rawData: any, scope: string): any {
    if (!rawData) return null;

    if (Array.isArray(rawData)) {
      return rawData.map((item) => this.sanitizeAndMinimizeData(item, scope));
    }

    const sanitized: any = {};

    // 1. Prescriptions
    if (scope === 'PRESCRIPTIONS' || rawData.medications) {
      sanitized.prescriptionDate = rawData.prescriptionDate ? new Date(rawData.prescriptionDate).toISOString().split('T')[0] : 'N/A';
      if (rawData.followUpDate) {
        sanitized.followUpDate = new Date(rawData.followUpDate).toISOString().split('T')[0];
      }
      sanitized.notes = rawData.notes || undefined;
      sanitized.medications = (rawData.medications || []).map((m: any) => ({
        medicineName: m.medicineName,
        dosage: m.dosage,
        frequency: m.frequency,
        duration: m.duration,
        instructions: m.instructions || undefined,
      }));
      return sanitized;
    }

    // 2. Medical Records
    if (scope === 'MEDICAL_RECORD' || scope === 'MEDICAL_RECORDS' || rawData.type) {
      sanitized.title = rawData.title;
      sanitized.type = rawData.type;
      sanitized.summary = rawData.summary;
      sanitized.clinicalNotes = rawData.clinicalNotes || undefined;
      sanitized.recordDate = rawData.recordDate ? new Date(rawData.recordDate).toISOString().split('T')[0] : 'N/A';
      return sanitized;
    }

    // 3. Documents (Health Locker)
    if (scope === 'DOCUMENTS' || rawData.fileName) {
      sanitized.title = rawData.title;
      sanitized.category = rawData.category;
      sanitized.fileName = rawData.fileName;
      sanitized.mimeType = rawData.mimeType;
      sanitized.size = rawData.size;
      // Note: EXPLICITLY REMOVE storageKey, file path, AWS S3 keys
      sanitized.extractedText = rawData.extractedText || `Clinical text extract for document '${rawData.title}' (${rawData.category}).`;
      return sanitized;
    }

    // 4. Lab Reports
    if (scope === 'LAB_REPORTS' || rawData.testItems) {
      sanitized.title = rawData.title || 'Laboratory Report';
      sanitized.testItems = rawData.testItems || [];
      return sanitized;
    }

    // 5. Emergency Profile
    if (scope === 'EMERGENCY_PROFILE' || rawData.criticalAllergies) {
      sanitized.criticalAllergies = rawData.criticalAllergies || 'None recorded';
      sanitized.importantConditions = rawData.importantConditions || 'None recorded';
      sanitized.criticalMedications = rawData.criticalMedications || 'None recorded';
      sanitized.emergencyContactName = rawData.emergencyContactName || 'N/A';
      sanitized.emergencyContactPhone = rawData.emergencyContactPhone || 'N/A';
      return sanitized;
    }

    // 6. Default Sanitizer (General objects)
    const sensitiveKeys = [
      'id',
      'userId',
      'patientId',
      'doctorId',
      'hospitalId',
      'storageKey',
      'filePath',
      'awsKey',
      'passwordHash',
      'password',
      'token',
      'jwt',
      'apiKey',
      'session',
      'accessRequestId',
      'connectionString',
    ];

    for (const key of Object.keys(rawData)) {
      if (sensitiveKeys.includes(key)) {
        continue; // Strip internal IDs and credentials
      }
      sanitized[key] = rawData[key];
    }

    return sanitized;
  }
}
