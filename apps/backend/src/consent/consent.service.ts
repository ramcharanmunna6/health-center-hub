import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateAccessRequestDto } from './dto/create-access-request.dto';
import { ApproveConsentDto } from './dto/approve-consent.dto';
import { UserRole } from '../common/enums/user-role.enum';
import { ConsentStatus } from '../common/enums/consent-status.enum';
import { ConsentScope } from '../common/enums/consent-scope.enum';
import { NotificationType } from '../common/enums/notification-type.enum';

@Injectable()
export class ConsentService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private notificationsService: NotificationsService,
  ) {}

  async createAccessRequest(user: any, dto: CreateAccessRequestDto) {
    if (user.role !== UserRole.DOCTOR) {
      throw new ForbiddenException('Only doctors can create patient access requests');
    }

    const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
    if (!doctor) throw new NotFoundException('Doctor record not found');

    const patient = await this.prisma.patient.findUnique({
      where: { id: dto.patientId },
      include: { user: true },
    });
    if (!patient) throw new NotFoundException('Patient record not found');

    const accessRequest = await this.prisma.accessRequest.create({
      data: {
        doctorId: doctor.id,
        hospitalId: doctor.hospitalId,
        patientId: patient.id,
        purpose: dto.purpose,
        requestedScopes: dto.requestedScopes.join(','),
        duration: dto.duration,
        customExpiresAt: dto.customExpiresAt ? new Date(dto.customExpiresAt) : null,
        status: 'PENDING',
      },
      include: {
        doctor: { include: { hospital: true } },
      },
    });

    // Send in-app notification to patient
    await this.notificationsService.createNotification({
      userId: patient.userId,
      title: `Access Request from Dr. ${doctor.licenseNumber}`,
      message: `Dr. Smith requested access to your health records for '${dto.purpose}'.`,
      type: NotificationType.ACCESS_REQUEST,
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'ACCESS_REQUEST_CREATED',
      resource: `ACCESS_REQUEST:${accessRequest.id}`,
      details: `Doctor requested scopes [${dto.requestedScopes.join(',')}] for patient ${patient.id}`,
    });

    return accessRequest;
  }

  async approveAccessRequest(user: any, requestId: string, dto: ApproveConsentDto) {
    const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
    if (!patient) throw new ForbiddenException('Only patients can approve access requests');

    const accessRequest = await this.prisma.accessRequest.findUnique({
      where: { id: requestId },
      include: { doctor: { include: { user: true } } },
    });

    if (!accessRequest || accessRequest.patientId !== patient.id) {
      throw new NotFoundException('Access request not found for this patient');
    }

    // Calculate expiry date based on duration
    const now = new Date();
    let expiresAt: Date;

    if (dto.duration === '1_HOUR') {
      expiresAt = new Date(now.getTime() + 60 * 60 * 1000);
    } else if (dto.duration === '24_HOURS') {
      expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    } else if (dto.duration === 'CUSTOM' && dto.customExpiresAt) {
      expiresAt = new Date(dto.customExpiresAt);
    } else {
      // CURRENT_VISIT default (12 hours)
      expiresAt = new Date(now.getTime() + 12 * 60 * 60 * 1000);
    }

    // Transactional Update AccessRequest & Create Consent
    const runInTx = this.prisma.$transaction ? (cb: any) => this.prisma.$transaction(cb) : (cb: any) => cb(this.prisma);
    const consent = await runInTx(async (tx: any) => {
      await tx.accessRequest.update({
        where: { id: requestId },
        data: { status: 'APPROVED' },
      });

      return tx.consent.create({
        data: {
          accessRequestId: accessRequest.id,
          patientId: patient.id,
          requestingHospitalId: accessRequest.hospitalId,
          requestingDoctorId: accessRequest.doctorId,
          grantedScopes: dto.approvedScopes.join(','),
          purpose: accessRequest.purpose,
          status: ConsentStatus.ACTIVE,
          grantedAt: now,
          expiresAt,
        },
        include: { doctor: true, hospital: true },
      });
    });

    // Send notification to Doctor user
    if (accessRequest.doctor?.userId) {
      await this.notificationsService.createNotification({
        userId: accessRequest.doctor.userId,
        title: 'Consent Approved by Patient',
        message: `${patient.fullName} approved your access request for [${dto.approvedScopes.join(',')}].`,
        type: NotificationType.CONSENT_APPROVED,
      });
    }

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'CONSENT_GRANTED',
      resource: `CONSENT:${consent.id}`,
      details: `Patient granted scopes [${dto.approvedScopes.join(',')}] to Dr. ${consent.requestingDoctorId}`,
    });

    return consent;
  }

  async denyAccessRequest(user: any, requestId: string) {
    const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
    if (!patient) throw new ForbiddenException('Only patients can deny access requests');

    const accessRequest = await this.prisma.accessRequest.findUnique({ where: { id: requestId } });
    if (!accessRequest || accessRequest.patientId !== patient.id) {
      throw new NotFoundException('Access request not found');
    }

    const updated = await this.prisma.accessRequest.update({
      where: { id: requestId },
      data: { status: 'DENIED' },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'ACCESS_REQUEST_DENIED',
      resource: `ACCESS_REQUEST:${requestId}`,
      details: `Patient denied access request from Doctor ${accessRequest.doctorId}`,
    });

    return updated;
  }

  async revokeConsent(user: any, consentId: string) {
    const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
    if (!patient) throw new ForbiddenException('Only patients can revoke consent');

    const consent = await this.prisma.consent.findUnique({ where: { id: consentId } });
    if (!consent || consent.patientId !== patient.id) {
      throw new NotFoundException('Consent record not found for this patient');
    }

    const revoked = await this.prisma.consent.update({
      where: { id: consentId },
      data: {
        status: ConsentStatus.REVOKED,
        revokedAt: new Date(),
      },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'CONSENT_REVOKED',
      resource: `CONSENT:${consentId}`,
      details: `Patient revoked active consent grant for Doctor ${consent.requestingDoctorId}`,
    });

    return revoked;
  }

  async findRequestsForUser(user: any) {
    if (user.role === UserRole.PATIENT) {
      const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
      if (!patient) return [];
      return this.prisma.accessRequest.findMany({
        where: { patientId: patient.id, status: 'PENDING' },
        include: { doctor: { include: { hospital: true } } },
        orderBy: { createdAt: 'desc' },
      });
    }

    if (user.role === UserRole.DOCTOR) {
      const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
      if (!doctor) return [];
      return this.prisma.accessRequest.findMany({
        where: { doctorId: doctor.id },
        include: { patient: { select: { id: true, fullName: true, phone: true } } },
        orderBy: { createdAt: 'desc' },
      });
    }

    return [];
  }

  async findConsentsForUser(user: any) {
    if (user.role === UserRole.PATIENT) {
      const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
      if (!patient) return [];
      const consents = await this.prisma.consent.findMany({
        where: { patientId: patient.id },
        include: { doctor: true, hospital: true },
        orderBy: { createdAt: 'desc' },
      });

      // Update status dynamically if expired
      const now = new Date();
      return consents.map((c) => {
        if (c.status === 'ACTIVE' && c.expiresAt < now) {
          return { ...c, status: ConsentStatus.EXPIRED };
        }
        return c;
      });
    }

    return [];
  }

  // Central Reusable Authorization Logic
  async authorize(user: any, patientId: string, requiredScope: string): Promise<boolean> {
    // 1. Patient self-access is always allowed
    if (user.role === UserRole.PATIENT) {
      const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
      if (patient && patient.id === patientId) {
        return true;
      }
      throw new ForbiddenException('Security Violation: You cannot access data belonging to another patient');
    }

    // 2. Hospital Staff / Admin are blocked from clinical data categories
    if (user.role === UserRole.HOSPITAL_STAFF || user.role === UserRole.HOSPITAL_ADMIN) {
      if (requiredScope !== ConsentScope.APPOINTMENTS && requiredScope !== ConsentScope.PROFILE) {
        throw new ForbiddenException(`Security Violation: Role ${user.role} is prohibited from accessing clinical scope ${requiredScope}`);
      }
    }

    // 3. Doctor Consent & Scope Verification
    if (user.role === UserRole.DOCTOR) {
      const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
      if (!doctor) throw new ForbiddenException('Doctor account not found');

      // Check active consent
      const now = new Date();
      const activeConsent = await this.prisma.consent.findFirst({
        where: {
          patientId,
          requestingDoctorId: doctor.id,
          status: ConsentStatus.ACTIVE,
          expiresAt: { gt: now },
          revokedAt: null,
        },
      });

      if (!activeConsent) {
        throw new ForbiddenException(`Access Denied: No active patient consent found for Doctor ${doctor.licenseNumber}`);
      }

      const grantedScopesList = activeConsent.grantedScopes.split(',');
      if (!grantedScopesList.includes(requiredScope)) {
        throw new ForbiddenException(`Scope Isolation Violation: Patient granted access to [${activeConsent.grantedScopes}], but requested scope '${requiredScope}' was NOT approved.`);
      }

      return true;
    }

    throw new ForbiddenException('Access Denied: Unauthorized role context');
  }
}
