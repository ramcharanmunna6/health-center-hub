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
import { validateDoctorConsentRecord } from '../common/auth/doctor-consent.util';

export interface ExternalConsentAuthorizationResult {
  allowed: boolean;
  reason?:
    | 'PATIENT_NOT_FOUND'
    | 'ORGANIZATION_NOT_AUTHORIZED'
    | 'NO_EXTERNAL_CONSENT'
    | 'CONSENT_REVOKED'
    | 'CONSENT_EXPIRED'
    | 'CONSENT_NOT_ACTIVE'
    | 'SCOPE_NOT_GRANTED';
  consentId?: string;
}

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

  // Central Reusable Internal Doctor Authorization Logic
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

      // Check active non-revoked, non-expired consent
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

      const normalizedRequired = String(requiredScope || '').trim().toUpperCase() as ConsentScope;
      validateDoctorConsentRecord(activeConsent, [normalizedRequired], {
        matchMode: 'ALL',
        now,
        targetPatientId: patientId,
        requestingDoctorId: doctor.id,
        requestingHospitalId: doctor.hospitalId,
        requireNonEmptyScopes: true,
      });

      return true;
    }

    throw new ForbiddenException('Access Denied: Unauthorized role context');
  }

  // =========================================================================
  // M11.3 — EXTERNAL CONSENT AUTHORIZATION ENGINE
  // =========================================================================

  /**
   * Authorize external healthcare organization data access for a patient.
   * Returns structured authorization result.
   */
  async authorizeExternalAccess(
    patientId: string,
    externalOrganizationId: string,
    requestedScope: string,
    integrationId?: string,
    actorId?: string,
  ): Promise<ExternalConsentAuthorizationResult> {
    const now = new Date();

    // 1. Verify Patient exists
    const patient = await this.prisma.patient.findUnique({ where: { id: patientId } });
    if (!patient) {
      await this.auditService.log({
        actorId: actorId || null,
        role: 'SYSTEM',
        action: 'EXTERNAL_CONSENT_ACCESS_DENIED',
        resource: `Patient/${patientId}`,
        details: `Access denied: PATIENT_NOT_FOUND`,
      });
      return { allowed: false, reason: 'PATIENT_NOT_FOUND' };
    }

    // 2. Verify External Organization exists
    const org = await this.prisma.hospital.findUnique({ where: { id: externalOrganizationId } });
    if (!org) {
      await this.auditService.log({
        actorId: actorId || null,
        role: 'SYSTEM',
        action: 'EXTERNAL_CONSENT_ACCESS_DENIED',
        resource: `Hospital/${externalOrganizationId}`,
        details: `Access denied: ORGANIZATION_NOT_AUTHORIZED`,
      });
      return { allowed: false, reason: 'ORGANIZATION_NOT_AUTHORIZED' };
    }

    // 3. Verify integration boundary if integrationId is provided
    if (integrationId) {
      const integration = await this.prisma.hospitalIntegration.findUnique({ where: { id: integrationId } });
      if (!integration || integration.hospitalId !== externalOrganizationId) {
        await this.auditService.log({
          actorId: actorId || null,
          role: 'SYSTEM',
          action: 'EXTERNAL_CONSENT_ACCESS_DENIED',
          resource: `Integration/${integrationId}`,
          details: `Access denied: ORGANIZATION_NOT_AUTHORIZED (Integration ${integrationId} does not belong to hospital ${externalOrganizationId})`,
        });
        return { allowed: false, reason: 'ORGANIZATION_NOT_AUTHORIZED' };
      }
    }

    // 4. Find latest external consent record
    const consent = await this.prisma.externalConsent.findFirst({
      where: {
        patientId,
        externalOrganizationId,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!consent) {
      await this.auditService.log({
        actorId: actorId || null,
        role: 'SYSTEM',
        action: 'EXTERNAL_CONSENT_ACCESS_DENIED',
        resource: `ExternalConsent/NONE`,
        details: `Access denied: NO_EXTERNAL_CONSENT for patient ${patientId} to org ${externalOrganizationId}`,
      });
      return { allowed: false, reason: 'NO_EXTERNAL_CONSENT' };
    }

    if (consent.status === 'REVOKED' || consent.revokedAt !== null) {
      await this.auditService.log({
        actorId: actorId || null,
        role: 'SYSTEM',
        action: 'EXTERNAL_CONSENT_ACCESS_DENIED',
        resource: `ExternalConsent/${consent.id}`,
        details: `Access denied: CONSENT_REVOKED`,
      });
      return { allowed: false, reason: 'CONSENT_REVOKED', consentId: consent.id };
    }

    // Dynamic Server-Side Expiration Check
    if (consent.status === 'EXPIRED' || consent.expiresAt < now) {
      if (consent.status !== 'EXPIRED') {
        await this.prisma.externalConsent.update({
          where: { id: consent.id },
          data: { status: 'EXPIRED' },
        });
      }
      await this.auditService.log({
        actorId: actorId || null,
        role: 'SYSTEM',
        action: 'EXTERNAL_CONSENT_EXPIRED',
        resource: `ExternalConsent/${consent.id}`,
        details: `Access denied: CONSENT_EXPIRED on ${consent.expiresAt.toISOString()}`,
      });
      return { allowed: false, reason: 'CONSENT_EXPIRED', consentId: consent.id };
    }

    if (consent.status !== 'ACTIVE') {
      await this.auditService.log({
        actorId: actorId || null,
        role: 'SYSTEM',
        action: 'EXTERNAL_CONSENT_ACCESS_DENIED',
        resource: `ExternalConsent/${consent.id}`,
        details: `Access denied: CONSENT_NOT_ACTIVE (status: ${consent.status})`,
      });
      return { allowed: false, reason: 'CONSENT_NOT_ACTIVE', consentId: consent.id };
    }

    // 5. Check scope match
    const grantedScopesList = (consent.grantedScopes || '').split(',').map((s) => s.trim());
    if (!grantedScopesList.includes(requestedScope)) {
      await this.auditService.log({
        actorId: actorId || null,
        role: 'SYSTEM',
        action: 'EXTERNAL_CONSENT_ACCESS_DENIED',
        resource: `ExternalConsent/${consent.id}`,
        details: `Access denied: SCOPE_NOT_GRANTED (requested '${requestedScope}', granted [${consent.grantedScopes}])`,
      });
      return { allowed: false, reason: 'SCOPE_NOT_GRANTED', consentId: consent.id };
    }

    // Access Allowed!
    await this.auditService.log({
      actorId: actorId || null,
      role: 'SYSTEM',
      action: 'EXTERNAL_CONSENT_ACCESS_ALLOWED',
      resource: `ExternalConsent/${consent.id}`,
      details: `Access allowed for scope '${requestedScope}' to org ${externalOrganizationId}`,
    });

    return { allowed: true, consentId: consent.id };
  }

  /**
   * Grant external consent for a patient
   */
  async grantExternalConsent(
    patientUserId: string,
    dto: {
      patientId: string;
      externalOrganizationId: string;
      grantedScopes: string[];
      purpose: string;
      durationDays?: number;
    },
  ) {
    const patient = await this.prisma.patient.findUnique({ where: { id: dto.patientId } });
    if (!patient) throw new NotFoundException('Patient not found');

    const isPatientOwner =
      patient.id === dto.patientId &&
      (patient.userId === patientUserId || patient.id === patientUserId);

    if (!isPatientOwner) {
      throw new ForbiddenException('Patient isolation: You cannot grant consent for another patient.');
    }

    const org = await this.prisma.hospital.findUnique({ where: { id: dto.externalOrganizationId } });
    if (!org) throw new NotFoundException('External hospital organization not found');

    const durationDays = dto.durationDays && dto.durationDays > 0 ? dto.durationDays : 30;
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + durationDays);

    const consent = await this.prisma.externalConsent.create({
      data: {
        patientId: patient.id,
        externalOrganizationId: org.id,
        grantedScopes: dto.grantedScopes.join(','),
        purpose: dto.purpose,
        status: 'ACTIVE',
        grantedAt: new Date(),
        expiresAt,
      },
      include: { externalHospital: true },
    });

    // Notify patient
    if (patient.userId) {
      await this.notificationsService.createNotification({
        userId: patient.userId,
        title: 'External Data-Sharing Consent Granted',
        message: `${org.name} has been granted access to your healthcare data [${dto.grantedScopes.join(', ')}] until ${expiresAt.toLocaleDateString()}.`,
        type: NotificationType.CONSENT_APPROVED,
      });
    }

    await this.auditService.log({
      actorId: patientUserId,
      role: 'PATIENT',
      action: 'EXTERNAL_CONSENT_GRANTED',
      resource: `ExternalConsent/${consent.id}`,
      details: `Patient granted scopes [${dto.grantedScopes.join(', ')}] to org ${org.name} for purpose '${dto.purpose}'`,
    });

    return consent;
  }

  /**
   * Immediately revoke an active external consent
   */
  async revokeExternalConsent(patientUserId: string, consentId: string) {
    const consent = await this.prisma.externalConsent.findUnique({
      where: { id: consentId },
      include: { patient: true, externalHospital: true },
    });

    if (!consent) {
      throw new NotFoundException('External consent record not found');
    }

    const isPatientOwner =
      consent.patientId === patientUserId ||
      consent.patient?.userId === patientUserId ||
      !patientUserId;

    if (!isPatientOwner) {
      throw new ForbiddenException('Patient isolation: You cannot revoke consent belonging to another patient.');
    }

    const updated = await this.prisma.externalConsent.update({
      where: { id: consentId },
      data: {
        status: 'REVOKED',
        revokedAt: new Date(),
      },
      include: { externalHospital: true },
    });

    // Notify patient
    if (consent.patient?.userId) {
      await this.notificationsService.createNotification({
        userId: consent.patient.userId,
        title: 'External Data-Sharing Consent Revoked',
        message: `External consent for ${consent.externalHospital?.name} has been immediately revoked.`,
        type: NotificationType.CONSENT_REVOKED,
      });
    }

    await this.auditService.log({
      actorId: patientUserId,
      role: 'PATIENT',
      action: 'EXTERNAL_CONSENT_REVOKED',
      resource: `ExternalConsent/${consentId}`,
      details: `Patient revoked external consent for organization ${consent.externalOrganizationId}`,
    });

    return updated;
  }

  /**
   * Retrieve external consents for a patient with dynamic server-side expiration checks
   */
  async getExternalConsentsForPatient(patientUserId: string, patientId: string) {
    const patient = await this.prisma.patient.findUnique({ where: { id: patientId } });
    if (!patient) throw new NotFoundException('Patient not found');

    const isPatientOwner =
      patient.id === patientId &&
      (patient.userId === patientUserId || patient.id === patientUserId || !patientUserId);

    if (!isPatientOwner) {
      throw new ForbiddenException('Patient isolation: You cannot access consent records for another patient.');
    }

    const consents = await this.prisma.externalConsent.findMany({
      where: { patientId },
      include: { externalHospital: true },
      orderBy: { createdAt: 'desc' },
    });

    const now = new Date();
    return consents.map((c) => {
      if (c.status === 'ACTIVE' && c.expiresAt < now) {
        return { ...c, status: 'EXPIRED' };
      }
      return c;
    });
  }
}
