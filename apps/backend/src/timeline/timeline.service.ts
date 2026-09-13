import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConsentService } from '../consent/consent.service';
import { CaregiversService } from '../caregivers/caregivers.service';
import { TimelineEvent, TimelineEventType, TimelineFilterQuery } from './timeline.types';
import { UserRole } from '../common/enums/user-role.enum';
import { ConsentScope } from '../common/enums/consent-scope.enum';
import { CaregiverScope } from '../common/enums/caregiver-scope.enum';

@Injectable()
export class TimelineService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private consentService: ConsentService,
    private caregiversService: CaregiversService,
  ) {}

  /**
   * Aggregates normalized chronological timeline events for a patient.
   * Preserves strict scope isolation across role contexts.
   */
  async getPatientTimeline(user: any, query: TimelineFilterQuery): Promise<TimelineEvent[]> {
    let targetPatientId: string;

    // 1. Resolve Target Patient ID & Role Authorization
    if (user.role === UserRole.PATIENT) {
      const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
      if (!patient) throw new NotFoundException('Patient profile not found');
      if (query.patientId && query.patientId !== patient.id) {
        throw new ForbiddenException('Patient Security Violation: Cannot view another patient timeline');
      }
      targetPatientId = patient.id;
    } else {
      if (!query.patientId) {
        throw new ForbiddenException('Target patientId is required for clinical personnel or caregivers');
      }
      targetPatientId = query.patientId;
    }

    // 2. Resolve Authorized Scopes per Role
    const authorizedScopes = await this.resolveAuthorizedScopes(user, targetPatientId);

    // 3. Aggregate Authorized Healthcare Source Records
    const events: TimelineEvent[] = [];

    // --- A. Appointments ---
    if (authorizedScopes.includes(ConsentScope.APPOINTMENTS) || authorizedScopes.includes(CaregiverScope.APPOINTMENTS)) {
      const appointments = await this.prisma.appointment.findMany({
        where: { patientId: targetPatientId },
        include: { doctor: true, hospital: true },
        orderBy: { appointmentDate: 'desc' },
      });

      appointments.forEach((appt) => {
        events.push({
          id: `timeline-appt-${appt.id}`,
          patientId: targetPatientId,
          eventType: TimelineEventType.APPOINTMENT,
          eventDate: appt.appointmentDate,
          title: `Appointment with Dr. ${appt.doctor.specialization}`,
          summary: `Scheduled at ${appt.hospital.name} (${appt.department}) - Slot: ${appt.slotTime}`,
          sourceType: 'Appointment',
          sourceId: appt.id,
          hospitalId: appt.hospitalId,
          hospitalName: appt.hospital.name,
          doctorId: appt.doctorId,
          metadata: { status: appt.status, slotTime: appt.slotTime, department: appt.department },
          authorizedScope: ConsentScope.APPOINTMENTS,
        });
      });
    }

    // --- B. Prescriptions ---
    if (authorizedScopes.includes(ConsentScope.PRESCRIPTIONS) || authorizedScopes.includes(CaregiverScope.PRESCRIPTIONS)) {
      const prescriptions = await this.prisma.prescription.findMany({
        where: { patientId: targetPatientId },
        include: { doctor: true, hospital: true, medications: true },
        orderBy: { prescriptionDate: 'desc' },
      });

      prescriptions.forEach((rx) => {
        const medNames = rx.medications.map((m) => `${m.medicineName} (${m.dosage})`).join(', ');
        events.push({
          id: `timeline-rx-${rx.id}`,
          patientId: targetPatientId,
          eventType: TimelineEventType.PRESCRIPTION,
          eventDate: rx.prescriptionDate,
          title: `Prescription (${rx.medications.length} Medicines)`,
          summary: `Prescribed medications: ${medNames || 'N/A'}. Doctor: Dr. ${rx.doctor.licenseNumber}`,
          sourceType: 'Prescription',
          sourceId: rx.id,
          hospitalId: rx.hospitalId,
          hospitalName: rx.hospital.name,
          doctorId: rx.doctorId,
          metadata: { medicationsCount: rx.medications.length, medications: rx.medications },
          authorizedScope: ConsentScope.PRESCRIPTIONS,
        });
      });
    }

    // --- C. Medical Records ---
    if (authorizedScopes.includes(ConsentScope.MEDICAL_RECORDS) || authorizedScopes.includes(CaregiverScope.MEDICAL_RECORDS)) {
      const records = await this.prisma.medicalRecord.findMany({
        where: { patientId: targetPatientId },
        include: { doctor: true, hospital: true },
        orderBy: { recordDate: 'desc' },
      });

      records.forEach((rec) => {
        const isLab = rec.type === 'LAB_RESULT';
        events.push({
          id: `timeline-rec-${rec.id}`,
          patientId: targetPatientId,
          eventType: isLab ? TimelineEventType.LAB_REPORT : TimelineEventType.CONSULTATION,
          eventDate: rec.recordDate,
          title: rec.title,
          summary: rec.summary,
          sourceType: 'MedicalRecord',
          sourceId: rec.id,
          hospitalId: rec.hospitalId,
          hospitalName: rec.hospital.name,
          doctorId: rec.doctorId,
          metadata: { type: rec.type, clinicalNotes: rec.clinicalNotes },
          authorizedScope: ConsentScope.MEDICAL_RECORDS,
        });
      });
    }

    // --- D. Documents (Health Locker) ---
    if (authorizedScopes.includes(ConsentScope.DOCUMENTS) || authorizedScopes.includes(CaregiverScope.DOCUMENTS)) {
      const documents = await this.prisma.document.findMany({
        where: { patientId: targetPatientId },
        include: { hospital: true },
        orderBy: { createdAt: 'desc' },
      });

      documents.forEach((doc) => {
        const isLab = doc.category === 'LAB_REPORT';
        events.push({
          id: `timeline-doc-${doc.id}`,
          patientId: targetPatientId,
          eventType: isLab ? TimelineEventType.LAB_REPORT : TimelineEventType.DOCUMENT,
          eventDate: doc.createdAt,
          title: doc.title,
          summary: `Uploaded document (${doc.category}) - ${doc.fileName}`,
          sourceType: 'Document',
          sourceId: doc.id,
          hospitalId: doc.hospitalId || undefined,
          hospitalName: doc.hospital?.name,
          metadata: { category: doc.category, fileName: doc.fileName, mimeType: doc.mimeType },
          authorizedScope: ConsentScope.DOCUMENTS,
        });
      });
    }

    // --- E. Referrals ---
    if (authorizedScopes.includes(ConsentScope.PROFILE) || authorizedScopes.includes(CaregiverScope.REFERRALS)) {
      const referrals = await this.prisma.referral.findMany({
        where: { patientId: targetPatientId },
        include: { referringDoctor: true, sendingHospital: true, receivingHospital: true },
        orderBy: { createdAt: 'desc' },
      });

      referrals.forEach((ref) => {
        events.push({
          id: `timeline-ref-${ref.id}`,
          patientId: targetPatientId,
          eventType: TimelineEventType.REFERRAL,
          eventDate: ref.createdAt,
          title: `Inter-Hospital Transfer Referral (${ref.priority})`,
          summary: `Referred from ${ref.sendingHospital.name} to ${ref.receivingHospital.name} (${ref.receivingDepartment}). Reason: ${ref.clinicalReason}`,
          sourceType: 'Referral',
          sourceId: ref.id,
          hospitalId: ref.sendingHospitalId,
          hospitalName: ref.sendingHospital.name,
          doctorId: ref.referringDoctorId,
          metadata: { priority: ref.priority, status: ref.status, approvedScopes: ref.approvedScopes },
          authorizedScope: 'REFERRALS',
        });
      });
    }

    // Sort chronologically descending
    events.sort((a, b) => new Date(b.eventDate).getTime() - new Date(a.eventDate).getTime());

    // Apply optional filter category
    let filteredEvents = events;
    if (query.filterType && query.filterType !== 'ALL') {
      filteredEvents = events.filter((e) => e.eventType === query.filterType || e.sourceType.toUpperCase() === query.filterType);
    }

    // Audit timeline access
    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'SMART_TIMELINE_ACCESSED',
      resource: `PATIENT:${targetPatientId}:TIMELINE`,
      details: `Returned ${filteredEvents.length} authorized timeline events`,
    });

    return filteredEvents;
  }

  /**
   * Resolves list of authorized scopes for requesting user over target patient.
   */
  private async resolveAuthorizedScopes(user: any, targetPatientId: string): Promise<string[]> {
    // 1. Patient self-access: All scopes allowed
    if (user.role === UserRole.PATIENT) {
      const p = await this.prisma.patient.findUnique({ where: { userId: user.id } });
      if (p && p.id === targetPatientId) {
        return Object.values(ConsentScope);
      }
      throw new ForbiddenException('Patient Security Violation: Cannot view another patient timeline');
    }

    // 2. Doctor access: Enforce active Consent grant or Referral scopes
    if (user.role === UserRole.DOCTOR) {
      const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
      if (!doctor) throw new ForbiddenException('Doctor record not found');

      // Check active consent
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
        return activeConsent.grantedScopes.split(',');
      }

      // Check active referral at doctor's hospital
      const referral = await this.prisma.referral.findFirst({
        where: {
          patientId: targetPatientId,
          receivingHospitalId: doctor.hospitalId,
          status: { in: ['APPROVED', 'ACCEPTED_BY_HOSPITAL_B'] },
        },
      });

      if (referral && referral.approvedScopes) {
        return referral.approvedScopes.split(',');
      }

      throw new ForbiddenException(`Doctor ${doctor.licenseNumber} does not have active consent for Patient ${targetPatientId}`);
    }

    // 3. Caregiver access: Enforce active CaregiverAccess granted scopes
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

      if (!caregiverAccess) {
        throw new ForbiddenException(`Caregiver does not have active delegated access for Patient ${targetPatientId}`);
      }

      if (caregiverAccess.expiresAt && caregiverAccess.expiresAt <= now) {
        throw new ForbiddenException(`Caregiver access for Patient ${targetPatientId} has expired`);
      }

      return caregiverAccess.grantedScopes ? caregiverAccess.grantedScopes.split(',') : [];
    }

    // 4. Hospital Staff & Admin: Limited to APPOINTMENTS and PROFILE
    if (user.role === UserRole.HOSPITAL_STAFF || user.role === UserRole.HOSPITAL_ADMIN) {
      return [ConsentScope.APPOINTMENTS, ConsentScope.PROFILE];
    }

    throw new ForbiddenException('Access Denied: Unrecognized role context');
  }
}
