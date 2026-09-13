import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { InviteCaregiverDto } from './dto/invite-caregiver.dto';
import { UpdateCaregiverScopesDto } from './dto/update-caregiver-scopes.dto';
import { UserRole } from '../common/enums/user-role.enum';
import { CaregiverScope } from '../common/enums/caregiver-scope.enum';
import { CaregiverStatus } from '../common/enums/caregiver-status.enum';
import { NotificationType } from '../common/enums/notification-type.enum';
import * as crypto from 'crypto';

@Injectable()
export class CaregiversService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private notificationsService: NotificationsService,
  ) {}

  /**
   * Patient invites a caregiver.
   * Patient identity is derived strictly from authenticated user token.
   */
  async inviteCaregiver(user: any, dto: InviteCaregiverDto) {
    if (user.role !== UserRole.PATIENT) {
      throw new ForbiddenException('Only patients can invite caregivers.');
    }

    const patient = await this.prisma.patient.findUnique({
      where: { userId: user.id },
    });

    if (!patient) {
      throw new NotFoundException('Patient record not found for active user');
    }

    // Find target caregiver user by email or phone
    let caregiverUser = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: dto.emailOrPhone.toLowerCase() },
          { patient: { phone: dto.emailOrPhone } },
        ],
      },
      include: { patient: true },
    });

    // If caregiver account does not exist, create a pending caregiver user account
    if (!caregiverUser) {
      const isEmail = dto.emailOrPhone.includes('@');
      const email = isEmail ? dto.emailOrPhone.toLowerCase() : `caregiver_${Date.now()}@placeholder.local`;
      
      const randomPassword = crypto.randomBytes(16).toString('hex');
      caregiverUser = await this.prisma.user.create({
        data: {
          email,
          passwordHash: randomPassword,
          role: UserRole.CAREGIVER,
        },
        include: { patient: true },
      });
    }

    // Prevent self-invitation
    if (caregiverUser.id === user.id) {
      throw new BadRequestException('Patients cannot invite themselves as caregivers.');
    }

    // Prevent duplicate active/pending invitations for the same patient-caregiver pair
    const existingAccess = await this.prisma.caregiverAccess.findFirst({
      where: {
        patientId: patient.id,
        caregiverUserId: caregiverUser.id,
        status: { in: [CaregiverStatus.PENDING, CaregiverStatus.ACTIVE] },
      },
    });

    if (existingAccess) {
      throw new ConflictException('An active or pending caregiver access relationship already exists for this user.');
    }

    // Calculate expiration date based on duration
    const now = new Date();
    let expiresAt: Date | null = null;
    const duration = dto.duration || '7_DAYS';

    if (duration === '1_DAY') {
      expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    } else if (duration === '7_DAYS') {
      expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    } else if (duration === '30_DAYS') {
      expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    } else if (duration === 'CUSTOM' && dto.customExpiresAt) {
      expiresAt = new Date(dto.customExpiresAt);
    } else if (duration === 'UNTIL_REVOKED') {
      expiresAt = null;
    } else {
      expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); // 7 days default
    }

    const invitationToken = crypto.randomBytes(24).toString('hex');

    const caregiverAccess = await this.prisma.caregiverAccess.create({
      data: {
        patientId: patient.id,
        caregiverUserId: caregiverUser.id,
        invitedByUserId: user.id,
        relationshipType: dto.relationshipType,
        status: CaregiverStatus.PENDING,
        grantedScopes: dto.grantedScopes.join(','),
        duration,
        invitationEmail: dto.emailOrPhone,
        invitationToken,
        expiresAt,
      },
      include: {
        patient: true,
        caregiverUser: true,
      },
    });

    // Notify caregiver user
    await this.notificationsService.createNotification({
      userId: caregiverUser.id,
      title: `Caregiver Invitation from ${patient.fullName}`,
      message: `${patient.fullName} has invited you as a caregiver (${dto.relationshipType}) with access to [${dto.grantedScopes.join(', ')}].`,
      type: NotificationType.CAREGIVER_INVITATION,
    });

    // Audit log
    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'CAREGIVER_INVITED',
      resource: `CAREGIVER_ACCESS:${caregiverAccess.id}`,
      details: `Patient ${patient.id} invited caregiver ${caregiverUser.id} (${dto.relationshipType}) with scopes [${dto.grantedScopes.join(', ')}]`,
    });

    return caregiverAccess;
  }

  /**
   * Caregiver accepts a pending invitation.
   */
  async acceptInvitation(caregiverUser: any, invitationTokenOrId: string) {
    const access = await this.prisma.caregiverAccess.findFirst({
      where: {
        OR: [
          { invitationToken: invitationTokenOrId },
          { id: invitationTokenOrId },
        ],
        caregiverUserId: caregiverUser.id,
      },
      include: { patient: true },
    });

    if (!access) {
      throw new NotFoundException('Caregiver invitation not found for active account.');
    }

    if (access.status !== CaregiverStatus.PENDING) {
      throw new BadRequestException(`Cannot accept invitation with status '${access.status}'.`);
    }

    const runInTx = this.prisma.$transaction ? (cb: any) => this.prisma.$transaction(cb) : (cb: any) => cb(this.prisma);

    const updated = await runInTx(async (tx: any) => {
      const acc = await tx.caregiverAccess.update({
        where: { id: access.id },
        data: {
          status: CaregiverStatus.ACTIVE,
          grantedAt: new Date(),
        },
      });

      // Update user role to CAREGIVER if unassigned or default PATIENT with no medical profile
      if (caregiverUser.role === UserRole.PATIENT) {
        const hasPatientProfile = await tx.patient.findUnique({ where: { userId: caregiverUser.id } });
        if (!hasPatientProfile) {
          await tx.user.update({
            where: { id: caregiverUser.id },
            data: { role: UserRole.CAREGIVER },
          });
        }
      }

      return acc;
    });

    // Notify patient
    await this.notificationsService.createNotification({
      userId: access.patient.userId,
      title: `Caregiver Access Accepted`,
      message: `Your caregiver invitation was accepted. Access is now active.`,
      type: NotificationType.CAREGIVER_INVITATION_ACCEPTED,
    });

    // Audit log
    await this.auditService.log({
      actorId: caregiverUser.id,
      role: caregiverUser.role,
      action: 'CAREGIVER_INVITATION_ACCEPTED',
      resource: `CAREGIVER_ACCESS:${access.id}`,
      details: `Caregiver ${caregiverUser.id} accepted invitation from Patient ${access.patientId}`,
    });

    await this.auditService.log({
      actorId: caregiverUser.id,
      role: caregiverUser.role,
      action: 'CAREGIVER_ACCESS_GRANTED',
      resource: `CAREGIVER_ACCESS:${access.id}`,
      details: `Delegated access active for scopes [${access.grantedScopes}]`,
    });

    return updated;
  }

  /**
   * Caregiver declines a pending invitation.
   */
  async declineInvitation(caregiverUser: any, invitationTokenOrId: string) {
    const access = await this.prisma.caregiverAccess.findFirst({
      where: {
        OR: [
          { invitationToken: invitationTokenOrId },
          { id: invitationTokenOrId },
        ],
        caregiverUserId: caregiverUser.id,
      },
      include: { patient: true },
    });

    if (!access) {
      throw new NotFoundException('Caregiver invitation not found.');
    }

    if (access.status !== CaregiverStatus.PENDING) {
      throw new BadRequestException(`Cannot decline invitation with status '${access.status}'.`);
    }

    return this.prisma.caregiverAccess.update({
      where: { id: access.id },
      data: { status: CaregiverStatus.DECLINED },
    });
  }

  /**
   * Get pending invitations for caregiver.
   */
  async getPendingInvitationsForCaregiver(caregiverUser: any) {
    return this.prisma.caregiverAccess.findMany({
      where: {
        caregiverUserId: caregiverUser.id,
        status: CaregiverStatus.PENDING,
      },
      include: { patient: true },
    });
  }

  /**
   * Get list of caregivers for patient ("My Caregivers").
   */
  async getCaregiversForPatient(patientUser: any) {
    const patient = await this.prisma.patient.findUnique({
      where: { userId: patientUser.id },
    });

    if (!patient) {
      throw new NotFoundException('Patient profile not found.');
    }

    const caregiverAccesses = await this.prisma.caregiverAccess.findMany({
      where: { patientId: patient.id },
      include: {
        caregiverUser: {
          select: { id: true, email: true, role: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Dynamically flag expired items
    const now = new Date();
    return caregiverAccesses.map((item) => {
      const isExpired = item.expiresAt ? item.expiresAt <= now : false;
      const effectiveStatus = isExpired && item.status === CaregiverStatus.ACTIVE ? CaregiverStatus.EXPIRED : item.status;
      return {
        ...item,
        status: effectiveStatus,
      };
    });
  }

  /**
   * Patient revokes caregiver access immediately.
   */
  async revokeAccess(patientUser: any, caregiverAccessId: string) {
    const patient = await this.prisma.patient.findUnique({
      where: { userId: patientUser.id },
    });

    if (!patient) {
      throw new ForbiddenException('Only patients can revoke caregiver access.');
    }

    const access = await this.prisma.caregiverAccess.findUnique({
      where: { id: caregiverAccessId },
    });

    if (!access || access.patientId !== patient.id) {
      throw new NotFoundException('Caregiver access record not found for this patient.');
    }

    const revoked = await this.prisma.caregiverAccess.update({
      where: { id: caregiverAccessId },
      data: {
        status: CaregiverStatus.REVOKED,
        revokedAt: new Date(),
      },
    });

    // Notify caregiver
    await this.notificationsService.createNotification({
      userId: access.caregiverUserId,
      title: `Caregiver Access Revoked`,
      message: `${patient.fullName} has revoked your delegated caregiver access.`,
      type: NotificationType.CAREGIVER_ACCESS_REVOKED,
    });

    // Audit log
    await this.auditService.log({
      actorId: patientUser.id,
      role: patientUser.role,
      action: 'CAREGIVER_ACCESS_REVOKED',
      resource: `CAREGIVER_ACCESS:${access.id}`,
      details: `Patient ${patient.id} revoked access for caregiver ${access.caregiverUserId}`,
    });

    return revoked;
  }

  /**
   * Patient updates caregiver scopes or duration.
   */
  async updateCaregiverScopes(patientUser: any, caregiverAccessId: string, dto: UpdateCaregiverScopesDto) {
    const patient = await this.prisma.patient.findUnique({
      where: { userId: patientUser.id },
    });

    if (!patient) {
      throw new ForbiddenException('Only patients can modify caregiver permissions.');
    }

    const access = await this.prisma.caregiverAccess.findUnique({
      where: { id: caregiverAccessId },
    });

    if (!access || access.patientId !== patient.id) {
      throw new NotFoundException('Caregiver access record not found.');
    }

    if (access.status === CaregiverStatus.REVOKED) {
      throw new BadRequestException('Cannot modify scopes on a revoked caregiver access relationship. Invite a new caregiver.');
    }

    const now = new Date();
    let expiresAt: Date | null = access.expiresAt;
    if (dto.duration) {
      if (dto.duration === '1_DAY') expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      else if (dto.duration === '7_DAYS') expiresAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      else if (dto.duration === '30_DAYS') expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      else if (dto.duration === 'CUSTOM' && dto.customExpiresAt) expiresAt = new Date(dto.customExpiresAt);
      else if (dto.duration === 'UNTIL_REVOKED') expiresAt = null;
    }

    const updated = await this.prisma.caregiverAccess.update({
      where: { id: caregiverAccessId },
      data: {
        grantedScopes: dto.grantedScopes.join(','),
        duration: dto.duration || access.duration,
        expiresAt,
      },
    });

    await this.auditService.log({
      actorId: patientUser.id,
      role: patientUser.role,
      action: 'CAREGIVER_SCOPES_UPDATED',
      resource: `CAREGIVER_ACCESS:${access.id}`,
      details: `Patient updated caregiver scopes to [${dto.grantedScopes.join(', ')}]`,
    });

    return updated;
  }

  /**
   * Caregiver views list of patients who granted active access ("People I Help").
   */
  async getCaregiverPatients(caregiverUser: any) {
    const now = new Date();
    const activeAccesses = await this.prisma.caregiverAccess.findMany({
      where: {
        caregiverUserId: caregiverUser.id,
        status: CaregiverStatus.ACTIVE,
        revokedAt: null,
      },
      include: {
        patient: true,
      },
    });

    // Dynamic filtering for expiration
    return activeAccesses
      .filter((access) => !access.expiresAt || access.expiresAt > now)
      .map((access) => ({
        caregiverAccessId: access.id,
        patientId: access.patient.id,
        patientName: access.patient.fullName,
        relationship: access.relationshipType,
        grantedScopes: access.grantedScopes.split(','),
        expiresAt: access.expiresAt,
        grantedAt: access.grantedAt,
      }));
  }

  /**
   * Central Caregiver Access Authorization Check.
   * Evaluates active status, dynamic non-expiration, non-revocation, and required scope.
   */
  async authorizeCaregiverAccess(caregiverUser: any, targetPatientId: string, requiredScope: string) {
    if (!caregiverUser || !caregiverUser.id) {
      throw new ForbiddenException('Caregiver Access Denied: Unauthenticated user context.');
    }

    // Guard against caregiver inheriting doctor or staff role privileges
    if (caregiverUser.role === UserRole.DOCTOR || caregiverUser.role === UserRole.HOSPITAL_STAFF || caregiverUser.role === UserRole.HOSPITAL_ADMIN) {
      throw new ForbiddenException('Caregiver Access Denied: Medical staff roles cannot act as delegated caregivers.');
    }

    const now = new Date();
    const access = await this.prisma.caregiverAccess.findFirst({
      where: {
        patientId: targetPatientId,
        caregiverUserId: caregiverUser.id,
        status: CaregiverStatus.ACTIVE,
        revokedAt: null,
      },
    });

    if (!access) {
      throw new ForbiddenException(`Caregiver Access Denied: No active caregiver relationship found for Patient ${targetPatientId}.`);
    }

    // Dynamic expiration check
    if (access.expiresAt && access.expiresAt <= now) {
      throw new ForbiddenException(`Caregiver Access Expired: Authorization expired at ${access.expiresAt.toISOString()}.`);
    }

    // Scope check
    const grantedScopesList = access.grantedScopes ? access.grantedScopes.split(',') : [];
    if (!grantedScopesList.includes(requiredScope)) {
      throw new ForbiddenException(`Caregiver Scope Isolation Violation: Operation requires scope '${requiredScope}', but caregiver was only granted [${access.grantedScopes}].`);
    }

    return access;
  }

  // --- Delegated Resource Fetching Endpoints ---

  async getPatientAppointments(caregiverUser: any, patientId: string) {
    await this.authorizeCaregiverAccess(caregiverUser, patientId, CaregiverScope.APPOINTMENTS);

    const appointments = await this.prisma.appointment.findMany({
      where: { patientId },
      include: { doctor: true, hospital: true },
      orderBy: { appointmentDate: 'desc' },
    });

    await this.auditService.log({
      actorId: caregiverUser.id,
      role: caregiverUser.role || UserRole.CAREGIVER,
      action: 'CAREGIVER_APPOINTMENT_ACCESSED',
      resource: `PATIENT:${patientId}:APPOINTMENTS`,
      details: `Caregiver accessed appointments for patient ${patientId}`,
    });

    return appointments;
  }

  async getPatientPrescriptions(caregiverUser: any, patientId: string) {
    await this.authorizeCaregiverAccess(caregiverUser, patientId, CaregiverScope.PRESCRIPTIONS);

    const prescriptions = await this.prisma.prescription.findMany({
      where: { patientId },
      include: { doctor: true, hospital: true, medications: true },
      orderBy: { prescriptionDate: 'desc' },
    });

    await this.auditService.log({
      actorId: caregiverUser.id,
      role: caregiverUser.role || UserRole.CAREGIVER,
      action: 'CAREGIVER_PRESCRIPTION_ACCESSED',
      resource: `PATIENT:${patientId}:PRESCRIPTIONS`,
      details: `Caregiver accessed prescriptions for patient ${patientId}`,
    });

    return prescriptions;
  }

  async getPatientRecords(caregiverUser: any, patientId: string) {
    await this.authorizeCaregiverAccess(caregiverUser, patientId, CaregiverScope.MEDICAL_RECORDS);

    const records = await this.prisma.medicalRecord.findMany({
      where: { patientId },
      include: { doctor: true, hospital: true },
      orderBy: { recordDate: 'desc' },
    });

    await this.auditService.log({
      actorId: caregiverUser.id,
      role: caregiverUser.role || UserRole.CAREGIVER,
      action: 'CAREGIVER_MEDICAL_RECORD_ACCESSED',
      resource: `PATIENT:${patientId}:MEDICAL_RECORDS`,
      details: `Caregiver accessed medical records for patient ${patientId}`,
    });

    return records;
  }

  async getPatientDocuments(caregiverUser: any, patientId: string) {
    await this.authorizeCaregiverAccess(caregiverUser, patientId, CaregiverScope.DOCUMENTS);

    const documents = await this.prisma.document.findMany({
      where: { patientId },
      include: { hospital: true },
      orderBy: { createdAt: 'desc' },
    });

    await this.auditService.log({
      actorId: caregiverUser.id,
      role: caregiverUser.role || UserRole.CAREGIVER,
      action: 'CAREGIVER_DOCUMENT_ACCESSED',
      resource: `PATIENT:${patientId}:DOCUMENTS`,
      details: `Caregiver accessed documents for patient ${patientId}`,
    });

    return documents;
  }

  async getPatientReferrals(caregiverUser: any, patientId: string) {
    await this.authorizeCaregiverAccess(caregiverUser, patientId, CaregiverScope.REFERRALS);

    const referrals = await this.prisma.referral.findMany({
      where: { patientId },
      include: { referringDoctor: true, sendingHospital: true, receivingHospital: true },
      orderBy: { createdAt: 'desc' },
    });

    await this.auditService.log({
      actorId: caregiverUser.id,
      role: caregiverUser.role || UserRole.CAREGIVER,
      action: 'CAREGIVER_REFERRAL_ACCESSED',
      resource: `PATIENT:${patientId}:REFERRALS`,
      details: `Caregiver accessed referrals for patient ${patientId}`,
    });

    return referrals;
  }

  async getPatientInsurance(caregiverUser: any, patientId: string) {
    await this.authorizeCaregiverAccess(caregiverUser, patientId, CaregiverScope.INSURANCE);

    const documents = await this.prisma.document.findMany({
      where: { patientId, category: 'INSURANCE' },
      include: { hospital: true },
    });

    await this.auditService.log({
      actorId: caregiverUser.id,
      role: caregiverUser.role || UserRole.CAREGIVER,
      action: 'CAREGIVER_INSURANCE_ACCESSED',
      resource: `PATIENT:${patientId}:INSURANCE`,
      details: `Caregiver accessed insurance details for patient ${patientId}`,
    });

    return documents;
  }

  async getPatientEmergencyInfo(caregiverUser: any, patientId: string) {
    await this.authorizeCaregiverAccess(caregiverUser, patientId, CaregiverScope.EMERGENCY_INFORMATION);

    const profile = await this.prisma.emergencyProfile.findUnique({
      where: { patientId },
    });

    await this.auditService.log({
      actorId: caregiverUser.id,
      role: caregiverUser.role || UserRole.CAREGIVER,
      action: 'CAREGIVER_EMERGENCY_INFO_ACCESSED',
      resource: `PATIENT:${patientId}:EMERGENCY_INFO`,
      details: `Caregiver accessed emergency profile for patient ${patientId}`,
    });

    return profile;
  }

  async getPatientAccessHistory(patientUser: any, caregiverAccessId: string) {
    const patient = await this.prisma.patient.findUnique({
      where: { userId: patientUser.id },
    });

    if (!patient) {
      throw new ForbiddenException('Only patients can view caregiver access history.');
    }

    const access = await this.prisma.caregiverAccess.findUnique({
      where: { id: caregiverAccessId },
    });

    if (!access || access.patientId !== patient.id) {
      throw new NotFoundException('Caregiver access record not found.');
    }

    return this.prisma.auditLog.findMany({
      where: {
        resource: { contains: access.id },
      },
      orderBy: { timestamp: 'desc' },
    });
  }
}
