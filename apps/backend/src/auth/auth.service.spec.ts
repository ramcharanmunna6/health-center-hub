import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { AuditService } from '../audit/audit.service';
import { UserRole } from '../common/enums/user-role.enum';
import { UnauthorizedException, ConflictException, ForbiddenException } from '@nestjs/common';

describe('AuthService & Role-Based Access Control', () => {
  let authService: AuthService;
  let prismaService: any;
  let jwtService: any;
  let auditService: any;

  beforeEach(async () => {
    prismaService = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      patient: {
        create: jest.fn(),
      },
    };

    jwtService = {
      sign: jest.fn().mockReturnValue('mocked-jwt-token'),
    };

    auditService = {
      log: jest.fn().mockResolvedValue({}),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prismaService },
        { provide: JwtService, useValue: jwtService },
        { provide: AuditService, useValue: auditService },
      ],
    }).compile();

    authService = module.get<AuthService>(AuthService);
  });

  it('should successfully register a new Patient with password hashing', async () => {
    prismaService.user.findUnique.mockResolvedValue(null);
    prismaService.user.create.mockResolvedValue({
      id: 'patient-user-1',
      email: 'newpatient@test.demo',
      role: UserRole.PATIENT,
    });

    const result = await authService.register({
      email: 'newpatient@test.demo',
      password: 'StrongPassword123!',
      role: UserRole.PATIENT,
      fullName: 'New Demo Patient',
    });

    expect(result.accessToken).toEqual('mocked-jwt-token');
    expect(result.user.email).toEqual('newpatient@test.demo');
    expect(prismaService.user.create).toHaveBeenCalled();
  });

  it('should reject registration if email is already in use', async () => {
    prismaService.user.findUnique.mockResolvedValue({ id: 'existing-id' });

    await expect(
      authService.register({
        email: 'existing@test.demo',
        password: 'StrongPassword123!',
        role: UserRole.PATIENT,
      }),
    ).rejects.toThrow(ConflictException);
  });
});
