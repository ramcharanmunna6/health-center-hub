import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  BadRequestException,
  InternalServerErrorException,
  Logger,
  Optional,
} from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '../common/enums/user-role.enum';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../notifications/email.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly consumedResetTokens = new Set<string>();
  private readonly inFlightResetKeys = new Set<string>();

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private auditService: AuditService,
    @Optional() private emailService?: EmailService,
  ) {}

  private hashToken(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }

  private computePasswordDigest(passwordHash?: string | null): string {
    return createHash('sha256')
      .update(passwordHash || '')
      .digest('hex')
      .slice(0, 16);
  }

  private validatePasswordStrength(password: string) {
    if (!password || password.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters long');
    }
    const hasLetter = /[a-zA-Z]/.test(password);
    const hasDigit = /[0-9]/.test(password);
    if (!hasLetter || !hasDigit) {
      throw new BadRequestException('Password must contain both letters and numbers');
    }
  }

  async register(dto: RegisterDto) {
    this.validatePasswordStrength(dto.password);

    const normalizedEmail = (dto.email || '').trim().toLowerCase();
    if (!normalizedEmail) {
      throw new BadRequestException('Please provide a valid email address');
    }

    if (dto.role === UserRole.CAREGIVER) {
      throw new BadRequestException(
        'Direct caregiver self-registration is not permitted. Caregiver accounts are provisioned exclusively through a patient invitation link.',
      );
    }

    const allowedRegistrationRoles = [
      UserRole.PATIENT,
      UserRole.DOCTOR,
      UserRole.HOSPITAL_STAFF,
      UserRole.HOSPITAL_ADMIN,
    ];
    if (!allowedRegistrationRoles.includes(dto.role)) {
      throw new BadRequestException('Role must be PATIENT, DOCTOR, HOSPITAL_STAFF, or HOSPITAL_ADMIN');
    }

    const requiresHospital =
      dto.role === UserRole.DOCTOR ||
      dto.role === UserRole.HOSPITAL_STAFF ||
      dto.role === UserRole.HOSPITAL_ADMIN;
    const hospitalId = (dto.hospitalId || '').trim();

    if (requiresHospital && !hospitalId) {
      throw new BadRequestException(
        dto.role === UserRole.DOCTOR
          ? 'Hospital ID is required when registering a Doctor profile'
          : 'Hospital ID is required when registering Hospital Staff or Admin',
      );
    }

    let parsedDateOfBirth = new Date('1995-01-01');
    if (dto.role === UserRole.PATIENT && dto.dateOfBirth) {
      parsedDateOfBirth = new Date(dto.dateOfBirth);
      if (isNaN(parsedDateOfBirth.getTime())) {
        throw new BadRequestException('Invalid dateOfBirth format');
      }
    }

    if (typeof (this.prisma as any)?.$transaction !== 'function') {
      this.logger.error('Registration aborted: Prisma $transaction is unavailable.');
      throw new InternalServerErrorException('Database transaction support is required for user registration');
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      throw new ConflictException('An account with this email address already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    let user: any;
    try {
      user = await (this.prisma as any).$transaction(async (tx: any) => {
        const duplicateInTx = await tx.user.findUnique({
          where: { email: normalizedEmail },
        });
        if (duplicateInTx) {
          throw new ConflictException('An account with this email address already exists');
        }

        if (requiresHospital) {
          const hospital = tx.hospital?.findUnique
            ? await tx.hospital.findUnique({ where: { id: hospitalId } })
            : null;
          if (!hospital) {
            throw new BadRequestException(`Hospital with ID "${hospitalId}" does not exist`);
          }
          if (
            hospital.status &&
            ['REVOKED', 'SUSPENDED', 'INACTIVE'].includes(String(hospital.status).toUpperCase())
          ) {
            throw new BadRequestException(`Hospital "${hospitalId}" is not accepting new registrations`);
          }
        }

        const createdUser = await tx.user.create({
          data: {
            email: normalizedEmail,
            passwordHash,
            role: dto.role,
          },
        });

        // Create role-specific profile atomically within the same transaction
        if (dto.role === UserRole.PATIENT) {
          await tx.patient.create({
            data: {
              userId: createdUser.id,
              fullName: dto.fullName || 'New Patient',
              dateOfBirth: parsedDateOfBirth,
              gender: dto.gender || 'Not Specified',
              bloodGroup: dto.bloodGroup || null,
              phone: dto.phone || 'Not Provided',
            },
          });
        } else if (dto.role === UserRole.DOCTOR) {
          await tx.doctor.create({
            data: {
              userId: createdUser.id,
              hospitalId,
              specialization: dto.specialization || 'General Practice',
              licenseNumber: dto.licenseNumber || 'PENDING-VERIFICATION',
              department: dto.department || 'General Medicine',
            },
          });
        } else if (dto.role === UserRole.HOSPITAL_STAFF || dto.role === UserRole.HOSPITAL_ADMIN) {
          await tx.hospitalStaff.create({
            data: {
              userId: createdUser.id,
              hospitalId,
              department: dto.department || 'Administration',
              roleTitle:
                dto.roleTitle || (dto.role === UserRole.HOSPITAL_ADMIN ? 'Hospital Administrator' : 'Staff Member'),
            },
          });
        }

        return createdUser;
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        throw new ConflictException('An account with this email address already exists');
      }
      throw err;
    }

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'USER_REGISTERED',
      resource: 'AUTH',
      details: `User registered successfully with role ${user.role}`,
    });

    return {
      message: 'Registration successful',
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
      },
    };
  }

  issueSessionToken(user: { id: string; email: string; role: string }): string {
    return this.jwtService.sign({ sub: user.id, email: user.email, role: user.role });
  }

  private async hasActiveCaregiverAccess(userId: string, role: string): Promise<boolean> {
    if (role !== UserRole.CAREGIVER && role !== UserRole.PATIENT) {
      return false;
    }
    if (!this.prisma.caregiverAccess?.count) {
      return role === UserRole.CAREGIVER;
    }
    const now = new Date();
    const count = await this.prisma.caregiverAccess.count({
      where: {
        caregiverUserId: userId,
        status: 'ACTIVE',
        revokedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
    });
    return count > 0;
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
      include: {
        patient: true,
        doctor: { include: { hospital: true } },
        staff: { include: { hospital: true } },
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      await this.auditService.log({
        actorId: user.id,
        role: user.role,
        action: 'FAILED_LOGIN',
        resource: 'AUTH',
        details: 'Failed login attempt: Invalid password',
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'USER_LOGIN',
      resource: 'AUTH',
      details: 'User authenticated successfully',
    });

    const hasCaregiverAccess = await this.hasActiveCaregiverAccess(user.id, user.role);

    return {
      message: 'Login successful',
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        hasCaregiverAccess,
        patient: user.patient,
        doctor: user.doctor,
        staff: user.staff,
      },
    };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        isMfaEnabled: true,
        createdAt: true,
        updatedAt: true,
        patient: true,
        doctor: {
          include: {
            hospital: true,
          },
        },
        staff: {
          include: {
            hospital: true,
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('User profile not found');
    }

    const hasCaregiverAccess = await this.hasActiveCaregiverAccess(user.id, user.role);

    return {
      ...user,
      hasCaregiverAccess,
    };
  }

  async requestPasswordReset(email: string) {
    const emailDisabled = (process.env.EMAIL_PROVIDER || '').trim().toLowerCase() === 'disabled';
    const genericResponse = {
      message: emailDisabled
        ? 'If an account exists for this email, password reset email delivery is currently disabled.'
        : 'If an account exists for this email, password reset instructions have been sent.',
    };

    const targetEmail = (email || '').toLowerCase().trim();
    if (!targetEmail) {
      return genericResponse;
    }

    const user = await this.prisma.user.findUnique({ where: { email: targetEmail } });

    if (user) {
      const jti = randomBytes(32).toString('hex');
      const jtiHash = this.hashToken(jti);
      const pwdDigest = this.computePasswordDigest(user.passwordHash);
      const resetToken = this.jwtService.sign(
        {
          sub: user.id,
          purpose: 'PASSWORD_RESET',
          jti,
          pwdDigest,
        },
        { expiresIn: '15m' },
      );

      let deliveryDetails = 'Password reset token hashed and queued for email delivery (expires in 15m)';
      if (this.emailService) {
        const delivery = await this.emailService.sendPasswordResetEmail({
          toEmail: user.email,
          rawToken: resetToken,
          expiresMinutes: 15,
        });
        if (!delivery.delivered && delivery.provider === 'disabled') {
          deliveryDetails = 'Password reset requested; outbound email delivery disabled';
        } else if (!delivery.delivered && delivery.provider !== 'dev_preview') {
          this.logger.warn(`Password reset email delivery unsuccessful (${delivery.provider}): ${delivery.reason || 'unavailable'}`);
          deliveryDetails = `Password reset requested; outbound email delivery failed (${delivery.provider})`;
        }
      }

      await this.auditService.log({
        actorId: user.id,
        role: user.role,
        action: 'PASSWORD_RESET_REQUESTED',
        resource: `PASSWORD_RESET:${jtiHash}`,
        details: deliveryDetails,
      });
    }

    return genericResponse;
  }

  async resetPassword(token: string, newPassword: string) {
    const normalizedToken = (token || '').trim();
    if (!normalizedToken) {
      throw new BadRequestException('Invalid or expired password reset token');
    }

    this.validatePasswordStrength(newPassword);

    let payload: any;
    try {
      payload = this.jwtService.verify(normalizedToken);
    } catch {
      throw new BadRequestException('Invalid or expired password reset token');
    }

    if (!payload || payload.purpose !== 'PASSWORD_RESET' || typeof payload.sub !== 'string' || !payload.sub) {
      throw new BadRequestException('Invalid token type for password reset');
    }

    const tokenHash = this.hashToken(normalizedToken);
    const replayKey = payload.jti ? this.hashToken(String(payload.jti)) : tokenHash;

    if (
      this.consumedResetTokens.has(replayKey) ||
      this.consumedResetTokens.has(tokenHash) ||
      this.inFlightResetKeys.has(replayKey) ||
      this.inFlightResetKeys.has(tokenHash)
    ) {
      throw new BadRequestException('Password reset token has already been used');
    }

    if (typeof (this.prisma as any).auditLog?.findFirst === 'function') {
      const priorConsumption = await (this.prisma as any).auditLog.findFirst({
        where: {
          action: 'PASSWORD_RESET_TOKEN_CONSUMED',
          resource: `PASSWORD_RESET:${replayKey}`,
        },
      });
      if (priorConsumption) {
        this.consumedResetTokens.add(replayKey);
        this.consumedResetTokens.add(tokenHash);
        throw new BadRequestException('Password reset token has already been used');
      }
    }

    this.inFlightResetKeys.add(replayKey);
    this.inFlightResetKeys.add(tokenHash);

    try {
      const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
      if (!user) {
        throw new BadRequestException('User account no longer exists');
      }

      if (payload.pwdDigest && user.passwordHash) {
        const currentDigest = this.computePasswordDigest(user.passwordHash);
        if (currentDigest !== payload.pwdDigest) {
          throw new BadRequestException('Password reset token is no longer valid');
        }
      }

      const passwordHash = await bcrypt.hash(newPassword, 10);

      if (typeof user.passwordHash === 'string' && typeof (this.prisma.user as any).updateMany === 'function') {
        const updated = await (this.prisma.user as any).updateMany({
          where: { id: user.id, passwordHash: user.passwordHash },
          data: { passwordHash },
        });
        if (!updated || updated.count !== 1) {
          throw new BadRequestException('Password reset token has already been used or invalidated');
        }
      } else {
        await this.prisma.user.update({
          where: { id: user.id },
          data: { passwordHash },
        });
      }

      this.consumedResetTokens.add(replayKey);
      this.consumedResetTokens.add(tokenHash);

      await this.auditService.log({
        actorId: user.id,
        role: user.role,
        action: 'PASSWORD_RESET_TOKEN_CONSUMED',
        resource: `PASSWORD_RESET:${replayKey}`,
        details: 'Single-use password reset token hash consumed',
      });

      await this.auditService.log({
        actorId: user.id,
        role: user.role,
        action: 'PASSWORD_RESET_COMPLETED',
        resource: 'AUTH',
        details: 'Password successfully reset with single-use token',
      });

      return { message: 'Password reset successfully. You may now sign in with your new password.' };
    } finally {
      this.inFlightResetKeys.delete(replayKey);
      this.inFlightResetKeys.delete(tokenHash);
    }
  }
}
