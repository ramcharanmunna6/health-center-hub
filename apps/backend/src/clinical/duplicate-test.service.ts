import { Injectable, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { DuplicateTestAlert } from './clinical.types';
import { UserRole } from '../common/enums/user-role.enum';
import { ConsentScope } from '../common/enums/consent-scope.enum';
import { CaregiverScope } from '../common/enums/caregiver-scope.enum';
import { authorizeDelegatedCaregiverAccess } from '../common/auth/caregiver-authorization.util';

@Injectable()
export class DuplicateTestService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
  ) {}

  /**
   * Identifies potential duplicate lab tests or diagnostic reports conducted within timeframe (default: 7 days).
   */
  async checkDuplicateTests(user: any, targetPatientId: string, timeframeDays = 7): Promise<DuplicateTestAlert[]> {
    // 1. Verify Scope Authorization (LAB_REPORTS or MEDICAL_RECORDS or DOCUMENTS)
    const grantedCaregiverScopes = await this.verifyLabAccess(user, targetPatientId);

    const now = new Date();
    const cutoffDate = new Date();
    cutoffDate.setDate(now.getDate() - timeframeDays);

    const canSeeLabRecords =
      !grantedCaregiverScopes || grantedCaregiverScopes.has(CaregiverScope.MEDICAL_RECORDS);
    const canSeeLabDocs =
      !grantedCaregiverScopes ||
      grantedCaregiverScopes.has(CaregiverScope.DOCUMENTS) ||
      grantedCaregiverScopes.has(CaregiverScope.LAB_REPORTS);

    // 2. Fetch authorized lab medical records & document reports
    const labRecords = canSeeLabRecords
      ? await this.prisma.medicalRecord.findMany({
          where: {
            patientId: targetPatientId,
            type: 'LAB_RESULT',
            recordDate: { gte: cutoffDate },
          },
          include: { doctor: true, hospital: true },
          orderBy: { recordDate: 'desc' },
        })
      : [];

    const labDocuments = canSeeLabDocs
      ? await this.prisma.document.findMany({
          where: {
            patientId: targetPatientId,
            category: 'LAB_REPORT',
            createdAt: { gte: cutoffDate },
          },
          include: { hospital: true },
          orderBy: { createdAt: 'desc' },
        })
      : [];

    const alerts: DuplicateTestAlert[] = [];

    // Check duplicate medical record lab results
    const titleMap: Map<string, { id: string; date: Date; title: string; hospital: string }> = new Map();

    labRecords.forEach((rec) => {
      const normalizedTitle = rec.title.trim().toLowerCase();
      if (titleMap.has(normalizedTitle)) {
        const prev = titleMap.get(normalizedTitle)!;
        const diffHours = Math.abs(rec.recordDate.getTime() - prev.date.getTime()) / (1000 * 3600);
        if (diffHours <= timeframeDays * 24) {
          alerts.push({
            id: `alert-dup-lab-${rec.id}`,
            severity: diffHours <= 48 ? 'HIGH' : 'MEDIUM',
            title: `Duplicate Lab Test Detected: ${rec.title}`,
            category: 'LAB_RESULT',
            firstTestDate: prev.date,
            secondTestDate: rec.recordDate,
            details: `A similar lab report '${rec.title}' was recorded within ${Math.round(diffHours / 24)} day(s) at ${rec.hospital.name}.`,
            recommendation: 'Review previous lab findings prior to ordering new repeated blood work or diagnostic panels.',
          });
        }
      } else {
        titleMap.set(normalizedTitle, {
          id: rec.id,
          date: rec.recordDate,
          title: rec.title,
          hospital: rec.hospital.name,
        });
      }
    });

    // Check duplicate document uploads
    const docMap: Map<string, { id: string; date: Date; title: string }> = new Map();
    labDocuments.forEach((doc) => {
      const normalizedTitle = doc.title.trim().toLowerCase();
      if (docMap.has(normalizedTitle)) {
        const prev = docMap.get(normalizedTitle)!;
        const diffHours = Math.abs(doc.createdAt.getTime() - prev.date.getTime()) / (1000 * 3600);
        if (diffHours <= timeframeDays * 24) {
          alerts.push({
            id: `alert-dup-doc-${doc.id}`,
            severity: 'MEDIUM',
            title: `Duplicate Lab Document Uploaded: ${doc.title}`,
            category: 'LAB_REPORT',
            firstTestDate: prev.date,
            secondTestDate: doc.createdAt,
            details: `Lab report document '${doc.title}' was uploaded twice within ${Math.round(diffHours / 24)} day(s).`,
            recommendation: 'Cross-reference uploaded lab files to eliminate duplicate diagnostic records.',
          });
        }
      } else {
        docMap.set(normalizedTitle, {
          id: doc.id,
          date: doc.createdAt,
          title: doc.title,
        });
      }
    });

    // Audit check
    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'DUPLICATE_TEST_CHECK_PERFORMED',
      resource: `PATIENT:${targetPatientId}:LABS`,
      details: `Scanned timeframe ${timeframeDays} days, generated ${alerts.length} duplicate test alerts`,
    });

    return alerts;
  }

  private async verifyLabAccess(user: any, targetPatientId: string): Promise<Set<CaregiverScope> | null> {
    if (user.role === UserRole.PATIENT) {
      const p = await this.prisma.patient.findUnique({ where: { userId: user.id } });
      if (p && p.id === targetPatientId) {
        return null;
      }
      return authorizeDelegatedCaregiverAccess(
        this.prisma,
        user.id,
        user.role,
        targetPatientId,
        [CaregiverScope.MEDICAL_RECORDS, CaregiverScope.DOCUMENTS, CaregiverScope.LAB_REPORTS],
        { matchMode: 'ANY' },
      );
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
        if (scopes.includes(ConsentScope.MEDICAL_RECORDS) || scopes.includes(ConsentScope.LAB_REPORTS) || scopes.includes(ConsentScope.DOCUMENTS)) {
          return;
        }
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
        if (scopes.includes(ConsentScope.MEDICAL_RECORDS) || scopes.includes(ConsentScope.LAB_REPORTS) || scopes.includes(ConsentScope.DOCUMENTS)) {
          return;
        }
      }

      throw new ForbiddenException(`Doctor does not have authorized lab scopes for Patient ${targetPatientId}`);
    }

    if (user.role === UserRole.CAREGIVER) {
      return authorizeDelegatedCaregiverAccess(
        this.prisma,
        user.id,
        user.role,
        targetPatientId,
        [CaregiverScope.MEDICAL_RECORDS, CaregiverScope.DOCUMENTS, CaregiverScope.LAB_REPORTS],
        { matchMode: 'ANY' },
      );
    }

    throw new ForbiddenException('Access Denied: Role context not authorized for duplicate test evaluation');
  }
}
