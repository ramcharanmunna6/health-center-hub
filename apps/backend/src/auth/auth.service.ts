import { Injectable, ConflictException, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '../common/enums/user-role.enum';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private auditService: AuditService,
  ) {}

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

    const existingUser = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });

    if (existingUser) {
      throw new ConflictException('An account with this email address already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const user = await this.prisma.user.create({
      data: {
        email: dto.email.toLowerCase(),
        passwordHash,
        role: dto.role,
      },
    });

    // Create role-specific profile
    if (dto.role === UserRole.PATIENT) {
      await this.prisma.patient.create({
        data: {
          userId: user.id,
          fullName: dto.fullName || 'New Patient',
          dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : new Date('1995-01-01'),
          gender: dto.gender || 'Not Specified',
          bloodGroup: dto.bloodGroup || null,
          phone: dto.phone || 'Not Provided',
        },
      });
    } else if (dto.role === UserRole.DOCTOR) {
      if (!dto.hospitalId) {
        throw new BadRequestException('Hospital ID is required when registering a Doctor profile');
      }
      await this.prisma.doctor.create({
        data: {
          userId: user.id,
          hospitalId: dto.hospitalId,
          specialization: dto.specialization || 'General Practice',
          licenseNumber: dto.licenseNumber || 'PENDING-VERIFICATION',
          department: dto.department || 'General Medicine',
        },
      });
    } else if (dto.role === UserRole.HOSPITAL_STAFF || dto.role === UserRole.HOSPITAL_ADMIN) {
      if (!dto.hospitalId) {
        throw new BadRequestException('Hospital ID is required when registering Hospital Staff or Admin');
      }
      await this.prisma.hospitalStaff.create({
        data: {
          userId: user.id,
          hospitalId: dto.hospitalId,
          department: dto.department || 'Administration',
          roleTitle: dto.roleTitle || (dto.role === UserRole.HOSPITAL_ADMIN ? 'Hospital Administrator' : 'Staff Member'),
        },
      });
    }

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'USER_REGISTERED',
      resource: 'AUTH',
      details: `User registered successfully with role ${user.role}`,
    });

    const tokenPayload = { sub: user.id, email: user.email, role: user.role };
    const accessToken = this.jwtService.sign(tokenPayload);

    return {
      message: 'Registration successful',
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
      },
      accessToken,
    };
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

    const tokenPayload = { sub: user.id, email: user.email, role: user.role };
    const accessToken = this.jwtService.sign(tokenPayload);

    return {
      message: 'Login successful',
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        patient: user.patient,
        doctor: user.doctor,
        staff: user.staff,
      },
      accessToken,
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

    return user;
  }

  async requestPasswordReset(email: string) {
    const targetEmail = (email || '').toLowerCase().trim();
    const user = await this.prisma.user.findUnique({ where: { email: targetEmail } });

    if (user) {
      const resetToken = this.jwtService.sign(
        { sub: user.id, email: user.email, purpose: 'PASSWORD_RESET' },
        { expiresIn: '15m' },
      );

      await this.auditService.log({
        actorId: user.id,
        role: user.role,
        action: 'PASSWORD_RESET_REQUESTED',
        resource: 'AUTH',
        details: 'Password reset token generated (expires in 15m)',
      });

      return {
        message: 'If an account exists for this email, password reset instructions have been generated.',
        resetToken,
      };
    }

    return {
      message: 'If an account exists for this email, password reset instructions have been generated.',
    };
  }

  async resetPassword(token: string, newPassword: string) {
    this.validatePasswordStrength(newPassword);

    let payload: any;
    try {
      payload = this.jwtService.verify(token);
    } catch (err) {
      throw new BadRequestException('Invalid or expired password reset token');
    }

    if (payload.purpose !== 'PASSWORD_RESET') {
      throw new BadRequestException('Invalid token type for password reset');
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) {
      throw new BadRequestException('User account no longer exists');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'PASSWORD_RESET_COMPLETED',
      resource: 'AUTH',
      details: 'Password successfully reset with token',
    });

    return { message: 'Password reset successfully. You may now sign in with your new password.' };
  }
}
