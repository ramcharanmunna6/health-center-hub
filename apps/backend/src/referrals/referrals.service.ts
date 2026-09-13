import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ConsentService } from '../consent/consent.service';
import { CreateReferralDto } from './dto/create-referral.dto';
import { ApproveReferralDto } from './dto/approve-referral.dto';
import { UpdateReferralStatusDto } from './dto/update-referral-status.dto';
import { UserRole } from '../common/enums/user-role.enum';
import { ReferralStatus } from '../common/enums/referral-status.enum';
import { ConsentStatus } from '../common/enums/consent-status.enum';
import { NotificationType } from '../common/enums/notification-type.enum';

@Injectable()
export class ReferralsService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private notificationsService: NotificationsService,
    private consentService: ConsentService,
  ) {}

  async createReferral(user: any, dto: CreateReferralDto) {
    if (user.role !== UserRole.DOCTOR) {
      throw new ForbiddenException('Only doctors can initiate inter-hospital patient referrals');
    }

    const doctor = await this.prisma.doctor.findUnique({
      where: { userId: user.id },
      include: { hospital: true },
    });
    if (!doctor) throw new NotFoundException('Referring doctor profile not found');

    const patient = await this.prisma.patient.findUnique({
      where: { id: dto.patientId },
      include: { user: true },
    });
    if (!patient) throw new NotFoundException('Patient record not found');

    const receivingHospital = await this.prisma.hospital.findUnique({
      where: { id: dto.receivingHospitalId },
    });
    if (!receivingHospital) throw new NotFoundException('Receiving hospital record not found');

    const referral = await this.prisma.referral.create({
      data: {
        patientId: patient.id,
        referringDoctorId: doctor.id,
        sendingHospitalId: doctor.hospitalId,
        receivingHospitalId: receivingHospital.id,
        receivingDoctorId: dto.receivingDoctorId || null,
        receivingDepartment: dto.receivingDepartment,
        priority: dto.priority || 'ROUTINE',
        clinicalReason: dto.clinicalReason,
        requestedScopes: dto.requestedScopes.join(','),
        status: ReferralStatus.PENDING_PATIENT_APPROVAL,
      },
      include: {
        sendingHospital: true,
        receivingHospital: true,
        referringDoctor: true,
        receivingDoctor: true,
      },
    });

    // Send in-app notification to patient
    await this.notificationsService.createNotification({
      userId: patient.userId,
      title: 'Inter-Hospital Referral Request',
      message: `Dr. ${doctor.licenseNumber} (${doctor.hospital.name}) referred you to ${receivingHospital.name} (${dto.receivingDepartment}). Please review and authorize record sharing.`,
      type: NotificationType.REFERRAL_REQUEST,
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'REFERRAL_CREATED',
      resource: `REFERRAL:${referral.id}`,
      details: `Inter-hospital referral initiated from ${doctor.hospital.name} to ${receivingHospital.name} for patient ${patient.id}`,
    });

    return referral;
  }

  async getPatientReferrals(user: any) {
    const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
    if (!patient) return [];

    return this.prisma.referral.findMany({
      where: { patientId: patient.id },
      include: {
        sendingHospital: true,
        receivingHospital: true,
        referringDoctor: true,
        receivingDoctor: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async approveReferral(user: any, referralId: string, dto: ApproveReferralDto) {
    const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
    if (!patient) throw new ForbiddenException('Only patients can approve inter-hospital referral record sharing');

    const referral = await this.prisma.referral.findUnique({
      where: { id: referralId },
      include: {
        referringDoctor: { include: { user: true } },
        receivingDoctor: { include: { user: true } },
        receivingHospital: true,
      },
    });

    if (!referral || referral.patientId !== patient.id) {
      throw new NotFoundException('Referral request not found for this patient');
    }

    if (referral.status !== ReferralStatus.PENDING_PATIENT_APPROVAL) {
      throw new BadRequestException(`Referral cannot be approved in status ${referral.status}`);
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); // 7 days valid inter-hospital window

    const runInTx = this.prisma.$transaction ? (cb: any) => this.prisma.$transaction(cb) : (cb: any) => cb(this.prisma);
    const updatedReferral = await runInTx(async (tx: any) => {
      const ref = await tx.referral.update({
        where: { id: referralId },
        data: {
          status: ReferralStatus.APPROVED,
          approvedScopes: dto.approvedScopes.join(','),
          patientApprovedAt: now,
          expiresAt,
        },
        include: {
          sendingHospital: true,
          receivingHospital: true,
          referringDoctor: true,
          receivingDoctor: true,
        },
      });

      if (referral.receivingDoctorId) {
        await tx.consent.create({
          data: {
            patientId: patient.id,
            requestingHospitalId: referral.receivingHospitalId,
            requestingDoctorId: referral.receivingDoctorId,
            grantedScopes: dto.approvedScopes.join(','),
            purpose: `Inter-Hospital Referral from ${referral.sendingHospitalId}: ${referral.clinicalReason}`,
            status: ConsentStatus.ACTIVE,
            grantedAt: now,
            expiresAt,
          },
        });
      }

      return ref;
    });

    // Send notifications to referring & receiving clinicians
    if (referral.referringDoctor?.userId) {
      await this.notificationsService.createNotification({
        userId: referral.referringDoctor.userId,
        title: 'Referral Approved by Patient',
        message: `${patient.fullName} approved record sharing for referral to ${referral.receivingHospital.name}.`,
        type: NotificationType.CONSENT_APPROVED,
      });
    }

    if (referral.receivingDoctor?.userId) {
      await this.notificationsService.createNotification({
        userId: referral.receivingDoctor.userId,
        title: 'Incoming Patient Referral Authorized',
        message: `${patient.fullName} approved referral data access for department ${referral.receivingDepartment}.`,
        type: NotificationType.CONSENT_APPROVED,
      });
    }

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'REFERRAL_APPROVED_BY_PATIENT',
      resource: `REFERRAL:${referral.id}`,
      details: `Patient approved inter-hospital record sharing [${dto.approvedScopes.join(',')}] for receiving hospital ${referral.receivingHospitalId}`,
    });

    return updatedReferral;
  }

  async denyReferral(user: any, referralId: string) {
    const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
    if (!patient) throw new ForbiddenException('Only patients can deny inter-hospital referral record sharing');

    const referral = await this.prisma.referral.findUnique({ where: { id: referralId } });
    if (!referral || referral.patientId !== patient.id) {
      throw new NotFoundException('Referral request not found');
    }

    const updatedReferral = await this.prisma.referral.update({
      where: { id: referralId },
      data: { status: ReferralStatus.REJECTED_BY_PATIENT },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'REFERRAL_DENIED_BY_PATIENT',
      resource: `REFERRAL:${referralId}`,
      details: `Patient denied inter-hospital referral data access to receiving hospital ${referral.receivingHospitalId}`,
    });

    return updatedReferral;
  }

  async getIncomingReferrals(user: any) {
    let hospitalId: string | null = null;
    let doctorId: string | null = null;

    if (user.role === UserRole.DOCTOR) {
      const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
      if (!doctor) return [];
      hospitalId = doctor.hospitalId;
      doctorId = doctor.id;
    } else if (user.role === UserRole.HOSPITAL_STAFF || user.role === UserRole.HOSPITAL_ADMIN) {
      const staff = await this.prisma.hospitalStaff.findUnique({ where: { userId: user.id } });
      if (!staff) return [];
      hospitalId = staff.hospitalId;
    }

    if (!hospitalId) return [];

    return this.prisma.referral.findMany({
      where: {
        receivingHospitalId: hospitalId,
        OR: doctorId ? [{ receivingDoctorId: doctorId }, { receivingDoctorId: null }] : undefined,
      },
      include: {
        patient: { select: { id: true, fullName: true, dateOfBirth: true, bloodGroup: true, phone: true } },
        sendingHospital: true,
        referringDoctor: true,
        receivingDoctor: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getOutgoingReferrals(user: any) {
    let hospitalId: string | null = null;

    if (user.role === UserRole.DOCTOR) {
      const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
      if (!doctor) return [];
      hospitalId = doctor.hospitalId;
    } else if (user.role === UserRole.HOSPITAL_STAFF || user.role === UserRole.HOSPITAL_ADMIN) {
      const staff = await this.prisma.hospitalStaff.findUnique({ where: { userId: user.id } });
      if (!staff) return [];
      hospitalId = staff.hospitalId;
    }

    if (!hospitalId) return [];

    return this.prisma.referral.findMany({
      where: { sendingHospitalId: hospitalId },
      include: {
        patient: { select: { id: true, fullName: true, phone: true } },
        receivingHospital: true,
        referringDoctor: true,
        receivingDoctor: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async updateReferralStatus(user: any, referralId: string, dto: UpdateReferralStatusDto) {
    const referral = await this.prisma.referral.findUnique({ where: { id: referralId } });
    if (!referral) throw new NotFoundException('Referral record not found');

    const updated = await this.prisma.referral.update({
      where: { id: referralId },
      data: {
        status: dto.status,
        notes: dto.notes || referral.notes,
      },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'REFERRAL_STATUS_UPDATED',
      resource: `REFERRAL:${referralId}`,
      details: `Referral status updated to ${dto.status}`,
    });

    return updated;
  }

  async getReferralSharedRecords(user: any, referralId: string) {
    if (user.role !== UserRole.DOCTOR && user.role !== UserRole.HOSPITAL_STAFF) {
      throw new ForbiddenException('Access Denied: Only clinical & staff roles can inspect referral shared records');
    }

    const referral = await this.prisma.referral.findUnique({
      where: { id: referralId },
      include: {
        patient: {
          select: {
            id: true,
            fullName: true,
            dateOfBirth: true,
            gender: true,
            bloodGroup: true,
            emergencyContact: true,
          },
        },
        sendingHospital: true,
        referringDoctor: true,
      },
    });

    if (!referral) throw new NotFoundException('Referral not found');

    // Strict Security Check: Referral must be approved by patient
    if (referral.status !== ReferralStatus.APPROVED && referral.status !== ReferralStatus.ACCEPTED_BY_HOSPITAL_B) {
      throw new ForbiddenException(`Access Denied: Patient has NOT authorized record access for this referral (Status: ${referral.status})`);
    }

    const approvedScopesList = referral.approvedScopes ? referral.approvedScopes.split(',') : [];

    // Filter shared records based strictly on patient-approved scopes
    const sharedData: any = {
      referralId: referral.id,
      status: referral.status,
      patientInfo: referral.patient,
      clinicalReason: referral.clinicalReason,
      sendingHospital: referral.sendingHospital,
      referringDoctor: referral.referringDoctor,
      approvedScopes: approvedScopesList,
      medicalRecords: [],
      prescriptions: [],
      documents: [],
    };

    if (approvedScopesList.includes('MEDICAL_RECORDS')) {
      sharedData.medicalRecords = await this.prisma.medicalRecord.findMany({
        where: { patientId: referral.patientId },
        orderBy: { recordDate: 'desc' },
      });
    }

    if (approvedScopesList.includes('PRESCRIPTIONS')) {
      sharedData.prescriptions = await this.prisma.prescription.findMany({
        where: { patientId: referral.patientId },
        include: { medications: true },
        orderBy: { prescriptionDate: 'desc' },
      });
    }

    if (approvedScopesList.includes('DOCUMENTS')) {
      sharedData.documents = await this.prisma.document.findMany({
        where: { patientId: referral.patientId },
        orderBy: { createdAt: 'desc' },
      });
    }

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'REFERRAL_RECORDS_VIEWED',
      resource: `REFERRAL:${referral.id}`,
      details: `Receiving clinician viewed shared patient records under approved scopes [${approvedScopesList.join(',')}]`,
    });

    return sharedData;
  }
}
