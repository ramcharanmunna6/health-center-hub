import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  UnauthorizedException,
  Optional,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EmailService } from '../notifications/email.service';
import { InviteCaregiverDto } from './dto/invite-caregiver.dto';
import { ActivateCaregiverDto } from './dto/activate-caregiver.dto';
import { UpdateCaregiverScopesDto } from './dto/update-caregiver-scopes.dto';
import { UserRole } from '../common/enums/user-role.enum';
import { CaregiverScope } from '../common/enums/caregiver-scope.enum';
import { CaregiverStatus } from '../common/enums/caregiver-status.enum';
import { NotificationType } from '../common/enums/notification-type.enum';
import {
  isEligibleCaregiverRole,
  validateCaregiverAccessRecord,
} from '../common/auth/caregiver-authorization.util';
import * as crypto from 'crypto';

const INVITATION_TOKEN_HEX_REGEX = /^[a-f0-9]{64}$/;

@Injectable()
export class CaregiversService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private notificationsService: NotificationsService,
    @Optional() private emailService?: EmailService,
  ) {}

  private hashInvitationToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }

  private maskEmail(email: string | null | undefined): string {
    if (!email || !email.includes('@')) return '***';
    const [local, domain] = email.split('@');
    return `${local.slice(0, 2)}***@${domain}`;
  }

  private validatePasswordStrength(password: string) {
    if (!password || password.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters long.');
    }
    if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
      throw new BadRequestException('Password must contain both letters and numbers.');
    }
  }

  private computeAccessExpiry(duration: string | undefined, customExpiresAt?: string): Date | null {
    const now = new Date();
    const effective = duration || '7_DAYS';
    if (effective === '1_DAY') return new Date(now.getTime() + 24 * 60 * 60 * 1000);
    if (effective === '7_DAYS') return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    if (effective === '30_DAYS') return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    if (effective === 'CUSTOM' && customExpiresAt) return new Date(customExpiresAt);
    if (effective === 'UNTIL_REVOKED') return null;
    return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  }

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

    const rawContact = (dto.email || dto.emailOrPhone || '').trim();
    if (!rawContact) {
      throw new BadRequestException('Caregiver email address is required.');
    }

    const isPhoneOnly = /^\+?[0-9\s()-]{7,20}$/.test(rawContact) && !rawContact.includes('@');
    if (!isPhoneOnly && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawContact)) {
      throw new BadRequestException('Please provide a valid caregiver email address.');
    }

    const normalizedEmail = isPhoneOnly ? null : rawContact.toLowerCase();
    const normalizedPhone = isPhoneOnly ? rawContact.replace(/[\s()-]/g, '') : null;

    if (normalizedEmail && user.email && normalizedEmail === user.email.toLowerCase()) {
      throw new BadRequestException('Patients cannot invite themselves as caregivers.');
    }

    // Check if an existing user matches this email or phone
    const existingUser = await this.prisma.user.findFirst({
      where: normalizedEmail
        ? { email: normalizedEmail }
        : {
            OR: [
              { email: rawContact.toLowerCase() },
              {
                patient: {
                  phone: {
                    in: Array.from(new Set([rawContact, normalizedPhone].filter(Boolean) as string[])),
                  },
                },
              },
            ],
          },
      include: { patient: true },
    });

    if (existingUser && existingUser.id === user.id) {
      throw new BadRequestException('Patients cannot invite themselves as caregivers.');
    }

    if (existingUser && !isEligibleCaregiverRole(existingUser.role)) {
      throw new BadRequestException(
        'Medical staff and hospital administrator accounts cannot be invited as delegated caregivers. Please use a personal email address.',
      );
    }

    // Auto-expire elapsed pending invitations and elapsed time-bounded active relationships before duplicate checks
    const now = new Date();
    const orClauses: any[] = [];
    if (normalizedEmail) {
      orClauses.push({ invitationEmail: normalizedEmail });
    }
    if (normalizedPhone) {
      orClauses.push({ invitationPhone: normalizedPhone });
      if (rawContact !== normalizedPhone) {
        orClauses.push({ invitationPhone: rawContact });
      }
    }
    if (existingUser) {
      orClauses.push({ caregiverUserId: existingUser.id });
      if (existingUser.email) {
        orClauses.push({ invitationEmail: existingUser.email.toLowerCase() });
      }
    }

    const duplicateWhere: any = {
      patientId: patient.id,
      status: { in: [CaregiverStatus.PENDING, CaregiverStatus.ACTIVE] },
      ...(orClauses.length > 0 ? { OR: orClauses } : {}),
    };

    const rawCandidates =
      typeof this.prisma.caregiverAccess.findMany === 'function'
        ? await this.prisma.caregiverAccess.findMany({ where: duplicateWhere })
        : null;
    const existingCandidates = Array.isArray(rawCandidates)
      ? rawCandidates
      : [await this.prisma.caregiverAccess.findFirst({ where: duplicateWhere })].filter(Boolean);

    for (const existingAccess of existingCandidates) {
      const isExpiredPending =
        existingAccess.status === CaregiverStatus.PENDING &&
        existingAccess.invitationExpiresAt &&
        existingAccess.invitationExpiresAt <= now;
      const isExpiredActive =
        existingAccess.status === CaregiverStatus.ACTIVE &&
        existingAccess.expiresAt &&
        existingAccess.expiresAt <= now;

      if (isExpiredPending || isExpiredActive) {
        await this.prisma.caregiverAccess.update({
          where: { id: existingAccess.id },
          data: { status: CaregiverStatus.EXPIRED, invitationToken: null },
        });
      } else {
        throw new ConflictException(
          'An active or pending caregiver access relationship already exists for this user.',
        );
      }
    }

    const duration = dto.duration || '7_DAYS';
    const expiresAt = this.computeAccessExpiry(duration, dto.customExpiresAt);
    const invitationExpiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24-hour token expiry

    const rawToken = crypto.randomBytes(32).toString('hex'); // 256-bit entropy
    const tokenHash = this.hashInvitationToken(rawToken);

    let caregiverAccess: any;
    try {
      caregiverAccess = await this.prisma.caregiverAccess.create({
        data: {
          patientId: patient.id,
          caregiverUserId: existingUser ? existingUser.id : null,
          invitedByUserId: user.id,
          relationshipType: dto.relationshipType,
          status: CaregiverStatus.PENDING,
          grantedScopes: dto.grantedScopes.join(','),
          duration,
          invitationEmail: normalizedEmail,
          invitationPhone: normalizedPhone,
          invitationToken: tokenHash,
          invitationExpiresAt,
          expiresAt,
        },
        include: {
          patient: true,
          caregiverUser: {
            select: { id: true, email: true, role: true },
          },
        },
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        throw new ConflictException(
          'An active or pending caregiver access relationship already exists for this user.',
        );
      }
      throw err;
    }

    if (existingUser) {
      await this.notificationsService.createNotification({
        userId: existingUser.id,
        title: `Caregiver Invitation from ${patient.fullName}`,
        message: `${patient.fullName} has invited you as a caregiver (${dto.relationshipType}) with access to [${dto.grantedScopes.join(', ')}].`,
        type: NotificationType.CAREGIVER_INVITATION,
      });
    }

    const emailDelivery =
      normalizedEmail && this.emailService
        ? await this.emailService.sendCaregiverInvitationEmail({
            toEmail: normalizedEmail,
            patientName: patient.fullName,
            relationshipType: dto.relationshipType,
            grantedScopes: dto.grantedScopes,
            expiresAt: invitationExpiresAt,
            rawToken,
          })
        : { delivered: false, provider: 'disabled' as const, reason: 'No email address or email service configured.' };

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'CAREGIVER_INVITED',
      resource: `CAREGIVER_ACCESS:${caregiverAccess.id}`,
      details: `Patient ${patient.id} invited caregiver (${dto.relationshipType}) for ${this.maskEmail(normalizedEmail)} with scopes [${dto.grantedScopes.join(', ')}]`,
    });

    const { invitationToken: _omittedTokenHash, ...safeAccess } = caregiverAccess as any;
    return {
      ...safeAccess,
      emailDelivery,
    };
  }

  /**
   * Validate an invitation token from the caregiver activation link without mutating state.
   */
  async validateInvitationToken(rawToken: string) {
    const trimmed = typeof rawToken === 'string' ? rawToken.trim() : '';
    if (!INVITATION_TOKEN_HEX_REGEX.test(trimmed)) {
      throw new BadRequestException('Invalid invitation token format.');
    }

    const tokenHash = this.hashInvitationToken(trimmed);
    const access = await this.prisma.caregiverAccess.findFirst({
      where: { invitationToken: tokenHash },
      include: { patient: { select: { fullName: true } } },
    });

    if (!access) {
      throw new NotFoundException('This caregiver invitation link is invalid or has already been used.');
    }

    if (access.status === CaregiverStatus.REVOKED) {
      throw new BadRequestException('This caregiver invitation has been revoked by the patient.');
    }
    if (access.status === CaregiverStatus.DECLINED) {
      throw new BadRequestException('This caregiver invitation was declined.');
    }
    if (access.status === CaregiverStatus.ACTIVE) {
      throw new BadRequestException('This caregiver invitation has already been accepted.');
    }
    if (
      access.status === CaregiverStatus.EXPIRED ||
      (access.invitationExpiresAt && access.invitationExpiresAt <= new Date())
    ) {
      if (access.status === CaregiverStatus.PENDING) {
        await this.prisma.caregiverAccess.update({
          where: { id: access.id },
          data: { status: CaregiverStatus.EXPIRED, invitationToken: null },
        });
      }
      throw new BadRequestException('This caregiver invitation has expired. Please ask the patient to send a new one.');
    }

    const existingUser = access.invitationEmail
      ? await this.prisma.user.findFirst({ where: { email: access.invitationEmail.toLowerCase() } })
      : null;

    return {
      valid: true,
      patientName: access.patient?.fullName || 'Patient',
      relationshipType: access.relationshipType,
      grantedScopes: access.grantedScopes.split(',').filter(Boolean),
      duration: access.duration,
      invitationExpiresAt: access.invitationExpiresAt,
      maskedEmail: this.maskEmail(access.invitationEmail),
      requiresExistingLogin: Boolean(existingUser),
    };
  }

  /**
   * Atomically activate a caregiver invitation: creates a new CAREGIVER user (with bcrypt password)
   * or links an authenticated existing user matching the invited email.
   */
  async activateInvitation(dto: ActivateCaregiverDto, authenticatedUser?: any) {
    const trimmedToken = typeof dto?.token === 'string' ? dto.token.trim() : '';
    if (!INVITATION_TOKEN_HEX_REGEX.test(trimmedToken)) {
      throw new BadRequestException('Invalid invitation token format.');
    }

    const tokenHash = this.hashInvitationToken(trimmedToken);
    const access = await this.prisma.caregiverAccess.findFirst({
      where: { invitationToken: tokenHash },
      include: { patient: true },
    });

    if (!access) {
      throw new NotFoundException('This caregiver invitation link is invalid or has already been used.');
    }

    if (access.status === CaregiverStatus.REVOKED) {
      throw new BadRequestException('This caregiver invitation has been revoked by the patient.');
    }
    if (access.status !== CaregiverStatus.PENDING) {
      throw new BadRequestException('This caregiver invitation is no longer pending.');
    }
    const now = new Date();
    if (access.invitationExpiresAt && access.invitationExpiresAt <= now) {
      await this.prisma.caregiverAccess.update({
        where: { id: access.id },
        data: { status: CaregiverStatus.EXPIRED, invitationToken: null },
      });
      throw new BadRequestException('This caregiver invitation has expired.');
    }

    if (!access.invitationEmail) {
      throw new BadRequestException('This invitation does not have an associated email address.');
    }

    const targetEmail = access.invitationEmail.toLowerCase();
    const existingUser = await this.prisma.user.findFirst({
      where: { email: targetEmail },
    });

    let passwordHash: string | null = null;
    if (existingUser) {
      if (!isEligibleCaregiverRole(existingUser.role)) {
        throw new ForbiddenException(
          'Medical staff and hospital administrator accounts cannot act as delegated caregivers.',
        );
      }
      if (!authenticatedUser) {
        throw new UnauthorizedException({
          statusCode: 401,
          errorCode: 'EXISTING_ACCOUNT_LOGIN_REQUIRED',
          message:
            'An account with this email already exists. Please sign in with your existing account to accept this caregiver invitation.',
        });
      }
      if (authenticatedUser.email?.toLowerCase() !== targetEmail) {
        throw new ForbiddenException({
          statusCode: 403,
          errorCode: 'INVITATION_EMAIL_MISMATCH',
          message: 'The currently signed-in account does not match the invited caregiver email address.',
        });
      }
    } else {
      if (!dto.fullName || !dto.fullName.trim()) {
        throw new BadRequestException('Full name is required to activate your caregiver account.');
      }
      this.validatePasswordStrength(dto.password || '');
      passwordHash = await bcrypt.hash(dto.password!, 10);
    }

    const runInTx = this.prisma.$transaction
      ? (cb: any) => this.prisma.$transaction(cb)
      : (cb: any) => cb(this.prisma);

    let result: { targetUser: any; accessExpiresAt: Date | null };
    try {
      result = await runInTx(async (tx: any) => {
        let targetUser = existingUser;
        if (!targetUser) {
          targetUser = await tx.user.create({
            data: {
              email: targetEmail,
              passwordHash: passwordHash!,
              role: UserRole.CAREGIVER,
            },
          });
        }

        const accessExpiresAt = this.computeAccessExpiry(access.duration || undefined);

        // Atomic single-use claim: only succeeds if status is still PENDING and tokenHash still matches
        const claimed = tx.caregiverAccess.updateMany
          ? await tx.caregiverAccess.updateMany({
              where: {
                id: access.id,
                status: CaregiverStatus.PENDING,
                invitationToken: tokenHash,
              },
              data: {
                status: CaregiverStatus.ACTIVE,
                caregiverUserId: targetUser.id,
                caregiverName: dto.fullName?.trim() || targetUser.email,
                grantedAt: now,
                expiresAt: accessExpiresAt,
                invitationToken: null,
              },
            })
          : { count: 1 };

        if (claimed.count === 0) {
          throw new ConflictException('This invitation has already been accepted or revoked.');
        }

        if (!tx.caregiverAccess.updateMany) {
          await tx.caregiverAccess.update({
            where: { id: access.id },
            data: {
              status: CaregiverStatus.ACTIVE,
              caregiverUserId: targetUser.id,
              caregiverName: dto.fullName?.trim() || targetUser.email,
              grantedAt: now,
              expiresAt: accessExpiresAt,
              invitationToken: null,
            },
          });
        }

        return { targetUser, accessExpiresAt };
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        throw new ConflictException(
          'An active or pending caregiver access relationship already exists for this patient and caregiver.',
        );
      }
      throw err;
    }

    await this.notificationsService.createNotification({
      userId: access.patient.userId,
      title: 'Caregiver Access Activated',
      message: `${dto.fullName?.trim() || this.maskEmail(targetEmail)} accepted your caregiver invitation. Delegated access is now active.`,
      type: NotificationType.CAREGIVER_INVITATION_ACCEPTED,
    });

    await this.auditService.log({
      actorId: result.targetUser.id,
      role: result.targetUser.role,
      action: 'CAREGIVER_INVITATION_ACCEPTED',
      resource: `CAREGIVER_ACCESS:${access.id}`,
      details: `Caregiver ${result.targetUser.id} activated invitation from Patient ${access.patientId}`,
    });

    await this.auditService.log({
      actorId: result.targetUser.id,
      role: result.targetUser.role,
      action: 'CAREGIVER_ACCESS_GRANTED',
      resource: `CAREGIVER_ACCESS:${access.id}`,
      details: `Delegated access active for scopes [${access.grantedScopes}]`,
    });

    return {
      message: 'Caregiver invitation accepted and account activated.',
      user: {
        id: result.targetUser.id,
        email: result.targetUser.email,
        role: result.targetUser.role,
      },
      accessId: access.id,
    };
  }

  /**
   * Caregiver accepts a pending invitation using a valid 64-char hex invitation token.
   * Database ID fallback is strictly prohibited. Preserves existing roles and passwords.
   */
  async acceptInvitation(caregiverUser: any, rawToken: string) {
    if (!isEligibleCaregiverRole(caregiverUser?.role)) {
      throw new ForbiddenException('Medical staff and hospital administrator accounts cannot act as delegated caregivers.');
    }
    const trimmedToken = typeof rawToken === 'string' ? rawToken.trim() : '';
    if (!INVITATION_TOKEN_HEX_REGEX.test(trimmedToken)) {
      throw new BadRequestException('Invalid invitation token format.');
    }
    const tokenHash = this.hashInvitationToken(trimmedToken);

    const access = await this.prisma.caregiverAccess.findFirst({
      where: {
        invitationToken: tokenHash,
      },
      include: { patient: true },
    });

    if (!access) {
      throw new NotFoundException('Caregiver invitation not found for active account.');
    }

    const userEmail = caregiverUser.email?.toLowerCase();
    const matchesUser =
      (access.caregiverUserId && access.caregiverUserId === caregiverUser.id) ||
      (access.invitationEmail && userEmail && access.invitationEmail.toLowerCase() === userEmail);

    if (!matchesUser) {
      throw new ForbiddenException('This caregiver invitation does not belong to the authenticated account.');
    }

    if (access.status === CaregiverStatus.REVOKED) {
      throw new BadRequestException('Cannot accept a revoked caregiver invitation.');
    }
    if (access.status !== CaregiverStatus.PENDING) {
      throw new BadRequestException(`Cannot accept invitation with status '${access.status}'.`);
    }

    const now = new Date();
    if (access.invitationExpiresAt && access.invitationExpiresAt <= now) {
      await this.prisma.caregiverAccess.update({
        where: { id: access.id },
        data: { status: CaregiverStatus.EXPIRED, invitationToken: null },
      });
      throw new BadRequestException('This caregiver invitation has expired.');
    }

    const runInTx = this.prisma.$transaction ? (cb: any) => this.prisma.$transaction(cb) : (cb: any) => cb(this.prisma);
    const accessExpiresAt = this.computeAccessExpiry(access.duration || undefined);

    let updated: any;
    try {
      updated = await runInTx(async (tx: any) => {
        if (tx.caregiverAccess.updateMany) {
          const claimed = await tx.caregiverAccess.updateMany({
            where: {
              id: access.id,
              status: CaregiverStatus.PENDING,
              invitationToken: tokenHash,
            },
            data: {
              status: CaregiverStatus.ACTIVE,
              caregiverUserId: caregiverUser.id,
              grantedAt: now,
              expiresAt: accessExpiresAt,
              invitationToken: null,
            },
          });
          if (claimed.count === 0) {
            throw new ConflictException('This invitation has already been accepted or revoked.');
          }
          return { ...access, status: CaregiverStatus.ACTIVE, grantedAt: now, expiresAt: accessExpiresAt, invitationToken: null };
        }
        return tx.caregiverAccess.update({
          where: { id: access.id },
          data: {
            status: CaregiverStatus.ACTIVE,
            caregiverUserId: caregiverUser.id,
            grantedAt: now,
            expiresAt: accessExpiresAt,
            invitationToken: null,
          },
        });
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        throw new ConflictException(
          'An active or pending caregiver access relationship already exists for this patient and caregiver.',
        );
      }
      throw err;
    }

    await this.notificationsService.createNotification({
      userId: access.patient.userId,
      title: `Caregiver Access Accepted`,
      message: `Your caregiver invitation was accepted. Access is now active.`,
      type: NotificationType.CAREGIVER_INVITATION_ACCEPTED,
    });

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
   * Caregiver declines a pending invitation by ID (for authenticated matching user).
   */
  async declineInvitation(caregiverUser: any, invitationId: string) {
    if (!isEligibleCaregiverRole(caregiverUser?.role)) {
      throw new ForbiddenException('Medical staff and hospital administrator accounts cannot act as delegated caregivers.');
    }
    const email = caregiverUser.email?.toLowerCase();
    const access = await this.prisma.caregiverAccess.findFirst({
      where: {
        id: invitationId,
        OR: [
          { caregiverUserId: caregiverUser.id },
          ...(email ? [{ invitationEmail: email }] : []),
        ],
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
      data: { status: CaregiverStatus.DECLINED, invitationToken: null },
    });
  }

  /**
   * Get pending invitations for eligible caregiver account.
   */
  async getPendingInvitationsForCaregiver(caregiverUser: any) {
    if (!isEligibleCaregiverRole(caregiverUser?.role)) {
      throw new ForbiddenException('Medical staff and hospital administrator accounts cannot act as delegated caregivers.');
    }
    const now = new Date();
    const email = caregiverUser.email?.toLowerCase();
    const items = await this.prisma.caregiverAccess.findMany({
      where: {
        status: CaregiverStatus.PENDING,
        OR: [
          { caregiverUserId: caregiverUser.id },
          ...(email ? [{ invitationEmail: email }] : []),
        ],
      },
      include: { patient: { select: { id: true, fullName: true } } },
    });
    return items
      .filter((item) => !item.invitationExpiresAt || item.invitationExpiresAt > now)
      .map(({ invitationToken: _omitted, ...safe }) => safe);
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

    const now = new Date();
    const expiredIds: string[] = [];
    const mapped = caregiverAccesses.map((item) => {
      const isAccessExpired = item.expiresAt ? item.expiresAt <= now : false;
      const isInviteExpired = item.invitationExpiresAt ? item.invitationExpiresAt <= now : false;
      const hasElapsed =
        (isAccessExpired && item.status === CaregiverStatus.ACTIVE) ||
        (isInviteExpired && item.status === CaregiverStatus.PENDING);
      if (hasElapsed && item.id) {
        expiredIds.push(item.id);
      }
      const effectiveStatus = hasElapsed ? CaregiverStatus.EXPIRED : item.status;
      const { invitationToken: _omittedTokenHash, ...safeItem } = item as any;
      return {
        ...safeItem,
        status: effectiveStatus,
      };
    });

    if (expiredIds.length > 0 && typeof this.prisma.caregiverAccess.updateMany === 'function') {
      await this.prisma.caregiverAccess.updateMany({
        where: { id: { in: expiredIds } },
        data: { status: CaregiverStatus.EXPIRED, invitationToken: null },
      });
    }

    return mapped;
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
        invitationToken: null,
      },
    });

    if (access.caregiverUserId) {
      await this.notificationsService.createNotification({
        userId: access.caregiverUserId,
        title: `Caregiver Access Revoked`,
        message: `${patient.fullName} has revoked your delegated caregiver access.`,
        type: NotificationType.CAREGIVER_ACCESS_REVOKED,
      });
    }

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

    if (
      access.status === CaregiverStatus.REVOKED ||
      access.status === CaregiverStatus.DECLINED ||
      access.status === CaregiverStatus.EXPIRED
    ) {
      throw new BadRequestException(
        `Cannot modify scopes on a ${access.status.toLowerCase()} caregiver access relationship. Send a new invitation instead.`,
      );
    }

    const now = new Date();
    if (
      (access.status === CaregiverStatus.ACTIVE && access.expiresAt && access.expiresAt <= now) ||
      (access.status === CaregiverStatus.PENDING && access.invitationExpiresAt && access.invitationExpiresAt <= now)
    ) {
      await this.prisma.caregiverAccess.update({
        where: { id: caregiverAccessId },
        data: { status: CaregiverStatus.EXPIRED, invitationToken: null },
      });
      throw new BadRequestException('Cannot modify scopes on an expired caregiver relationship. Please re-invite the caregiver.');
    }

    if (!dto.grantedScopes || dto.grantedScopes.length === 0) {
      throw new BadRequestException('At least one caregiver permission scope is required.');
    }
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
    if (!isEligibleCaregiverRole(caregiverUser?.role)) {
      throw new ForbiddenException('Medical staff and hospital administrator accounts cannot act as delegated caregivers.');
    }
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

    const elapsedIds = activeAccesses
      .filter((access) => Boolean(access.expiresAt && access.expiresAt <= now))
      .map((access) => access.id)
      .filter(Boolean);

    if (elapsedIds.length > 0 && typeof this.prisma.caregiverAccess.updateMany === 'function') {
      await this.prisma.caregiverAccess.updateMany({
        where: { id: { in: elapsedIds } },
        data: { status: CaregiverStatus.EXPIRED, invitationToken: null },
      });
    }

    // Dynamic filtering for expiration & valid scopes
    return activeAccesses
      .filter((access) => !access.expiresAt || access.expiresAt > now)
      .filter((access) => !access.duration || access.duration === 'UNTIL_REVOKED' || Boolean(access.expiresAt))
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
   * Evaluates role eligibility, active status, dynamic non-expiration, non-revocation, and exact scope.
   */
  async authorizeCaregiverAccess(caregiverUser: any, targetPatientId: string, requiredScope: string) {
    if (!caregiverUser || !caregiverUser.id) {
      throw new ForbiddenException('Caregiver Access Denied: Unauthenticated user context.');
    }

    if (!isEligibleCaregiverRole(caregiverUser.role)) {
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

    validateCaregiverAccessRecord(access, [requiredScope as CaregiverScope], {
      matchMode: 'ALL',
      now,
      targetPatientId,
    });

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
