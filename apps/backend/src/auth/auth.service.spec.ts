import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './jwt.strategy';
import { JwtAuthGuard } from './jwt-auth.guard';
import { AUTH_COOKIE_NAME } from './auth-cookie.util';
import { PrismaService } from '../prisma/prisma.service';
import { JwtService, JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../notifications/email.service';
import { UserRole } from '../common/enums/user-role.enum';
import { resolveJwtSecret } from '../common/env/environment.util';
import {
  BadRequestException,
  ConflictException,
  Controller,
  Get,
  INestApplication,
  InternalServerErrorException,
  UseGuards,
  Request,
  ValidationPipe,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import * as cookieParser from 'cookie-parser';
import * as http from 'http';
import * as fs from 'fs';
import * as path from 'path';

@Controller('test-auth-guard')
class TestProtectedController {
  @Get('profile')
  @UseGuards(JwtAuthGuard)
  getProtected(@Request() req: any) {
    return { id: req.user.id, role: req.user.role, email: req.user.email };
  }
}

describe('AuthService, AuthController & HttpOnly Cookie Authentication', () => {
  let authService: AuthService;
  let authController: AuthController;
  let prismaService: any;
  let jwtService: JwtService;
  let auditService: any;
  let app: INestApplication;
  let baseUrl: string;

  let usersStore: any[];
  let patientsStore: any[];
  let doctorsStore: any[];
  let staffStore: any[];
  let hospitalsStore: any[];

  beforeEach(async () => {
    usersStore = [];
    patientsStore = [];
    doctorsStore = [];
    staffStore = [];
    hospitalsStore = [{ id: 'hosp-1', name: 'Central General Hospital', status: 'ACTIVE' }];

    const createTxModels = (stores: {
      users: any[];
      patients: any[];
      doctors: any[];
      staff: any[];
      hospitals: any[];
    }) => ({
      user: {
        findUnique: jest.fn(({ where }) =>
          Promise.resolve(
            stores.users.find((u) => (where.email ? u.email === where.email : u.id === where.id)) || null,
          ),
        ),
        create: jest.fn(({ data }) => {
          const rec = { id: `user-${stores.users.length + 1}`, ...data };
          stores.users.push(rec);
          return Promise.resolve(rec);
        }),
      },
      patient: {
        create: jest.fn(({ data }) => {
          const rec = { id: `pat-${stores.patients.length + 1}`, ...data };
          stores.patients.push(rec);
          return Promise.resolve(rec);
        }),
      },
      doctor: {
        create: jest.fn(({ data }) => {
          const rec = { id: `doc-${stores.doctors.length + 1}`, ...data };
          stores.doctors.push(rec);
          return Promise.resolve(rec);
        }),
      },
      hospitalStaff: {
        create: jest.fn(({ data }) => {
          const rec = { id: `staff-${stores.staff.length + 1}`, ...data };
          stores.staff.push(rec);
          return Promise.resolve(rec);
        }),
      },
      hospital: {
        findUnique: jest.fn(({ where }) =>
          Promise.resolve(stores.hospitals.find((h) => h.id === where.id) || null),
        ),
      },
    });

    const baseModels = createTxModels({
      users: usersStore,
      patients: patientsStore,
      doctors: doctorsStore,
      staff: staffStore,
      hospitals: hospitalsStore,
    });

    prismaService = {
      ...baseModels,
      $transaction: jest.fn(async (cb: (tx: any) => Promise<any>) => {
        const snapshot = {
          users: [...usersStore],
          patients: [...patientsStore],
          doctors: [...doctorsStore],
          staff: [...staffStore],
          hospitals: [...hospitalsStore],
        };
        const tx = {
          user: {
            findUnique: jest.fn((arg: any) => baseModels.user.findUnique(arg)),
            create: jest.fn((arg: any) => baseModels.user.create(arg)),
          },
          patient: {
            create: jest.fn((arg: any) => baseModels.patient.create(arg)),
          },
          doctor: {
            create: jest.fn((arg: any) => baseModels.doctor.create(arg)),
          },
          hospitalStaff: {
            create: jest.fn((arg: any) => baseModels.hospitalStaff.create(arg)),
          },
          hospital: {
            findUnique: jest.fn((arg: any) => baseModels.hospital.findUnique(arg)),
          },
        };
        try {
          return await cb(tx);
        } catch (err) {
          // Simulate PostgreSQL ACID transaction rollback on error
          usersStore.splice(0, usersStore.length, ...snapshot.users);
          patientsStore.splice(0, patientsStore.length, ...snapshot.patients);
          doctorsStore.splice(0, doctorsStore.length, ...snapshot.doctors);
          staffStore.splice(0, staffStore.length, ...snapshot.staff);
          throw err;
        }
      }),
    };

    auditService = {
      log: jest.fn().mockResolvedValue({}),
    };

    const module: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.registerAsync({
          useFactory: () => ({
            secret: resolveJwtSecret(),
            signOptions: { expiresIn: '1d' },
          }),
        }),
      ],
      controllers: [AuthController, TestProtectedController],
      providers: [
        AuthService,
        JwtStrategy,
        { provide: PrismaService, useValue: prismaService },
        { provide: AuditService, useValue: auditService },
      ],
    }).compile();

    authService = module.get<AuthService>(AuthService);
    authController = module.get<AuthController>(AuthController);
    jwtService = module.get<JwtService>(JwtService);

    app = module.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.listen(0);
    const address = app.getHttpServer().address();
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  it('A. Login: sets HttpOnly cookie and does NOT expose accessToken in response', async () => {
    const passwordHash = await bcrypt.hash('StrongPassword123!', 10);
    prismaService.user.findUnique.mockResolvedValue({
      id: 'user-login-1',
      email: 'patient@test.demo',
      passwordHash,
      role: UserRole.PATIENT,
      patient: { id: 'pat-1', fullName: 'Test Patient' },
      doctor: null,
      staff: null,
    });

    const mockRes: any = { cookie: jest.fn(), clearCookie: jest.fn() };
    const result: any = await authController.login(
      { email: 'patient@test.demo', password: 'StrongPassword123!' },
      mockRes,
    );

    expect(result.accessToken).toBeUndefined();
    expect(result.jwt).toBeUndefined();
    expect(result.user.email).toEqual('patient@test.demo');
    expect(mockRes.cookie).toHaveBeenCalledWith(
      AUTH_COOKIE_NAME,
      expect.any(String),
      expect.objectContaining({
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
      }),
    );
  });

  it('B. Registration: sets HttpOnly cookie and does NOT expose accessToken in response', async () => {
    prismaService.user.findUnique.mockResolvedValue(null);
    prismaService.user.create.mockResolvedValue({
      id: 'patient-user-1',
      email: 'newpatient@test.demo',
      role: UserRole.PATIENT,
    });

    const mockRes: any = { cookie: jest.fn(), clearCookie: jest.fn() };
    const result: any = await authController.register(
      {
        email: 'newpatient@test.demo',
        password: 'StrongPassword123!',
        role: UserRole.PATIENT,
        fullName: 'New Demo Patient',
      },
      mockRes,
    );

    expect(result.accessToken).toBeUndefined();
    expect(result.user.email).toEqual('newpatient@test.demo');
    expect(prismaService.user.create).toHaveBeenCalled();
    expect(mockRes.cookie).toHaveBeenCalledWith(
      AUTH_COOKIE_NAME,
      expect.any(String),
      expect.objectContaining({
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
      }),
    );
  });

  it('B2. Registration: rejects registration if email is already in use', async () => {
    prismaService.user.findUnique.mockResolvedValue({ id: 'existing-id' });

    await expect(
      authService.register({
        email: 'existing@test.demo',
        password: 'StrongPassword123!',
        role: UserRole.PATIENT,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('C. Auth Guard: accepts valid Bearer JWT, accepts valid hch_session cookie JWT, rejects missing/invalid/spoofed headers', async () => {
    const validUser = {
      id: 'user-guard-1',
      email: 'guard@test.demo',
      role: UserRole.DOCTOR,
      patient: null,
      doctor: { id: 'doc-1', hospitalId: 'hosp-1' },
      staff: null,
    };
    prismaService.user.findUnique.mockResolvedValue(validUser);

    const token = jwtService.sign({ sub: validUser.id, email: validUser.email, role: validUser.role });

    // 1. Valid Bearer JWT
    const bearerRes = await fetch(`${baseUrl}/test-auth-guard/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(bearerRes.status).toBe(200);
    const bearerBody = await bearerRes.json();
    expect(bearerBody).toEqual({ id: 'user-guard-1', role: UserRole.DOCTOR, email: 'guard@test.demo' });

    // 2. Valid HttpOnly cookie JWT
    const cookieRes = await fetch(`${baseUrl}/test-auth-guard/profile`, {
      headers: { Cookie: `${AUTH_COOKIE_NAME}=${token}` },
    });
    expect(cookieRes.status).toBe(200);
    const cookieBody = await cookieRes.json();
    expect(cookieBody).toEqual({ id: 'user-guard-1', role: UserRole.DOCTOR, email: 'guard@test.demo' });

    // 3. Missing authentication rejected with 401
    const unauthRes = await fetch(`${baseUrl}/test-auth-guard/profile`);
    expect(unauthRes.status).toBe(401);

    // 4. Invalid cookie JWT rejected with 401
    const invalidCookieRes = await fetch(`${baseUrl}/test-auth-guard/profile`, {
      headers: { Cookie: `${AUTH_COOKIE_NAME}=invalid.jwt.token` },
    });
    expect(invalidCookieRes.status).toBe(401);

    // 5. Client-controlled identity headers cannot establish identity
    const spoofedRes = await fetch(`${baseUrl}/test-auth-guard/profile`, {
      headers: {
        'x-user-id': 'admin-1',
        'x-user-role': 'HOSPITAL_ADMIN',
        'x-hospital-id': 'hosp-1',
      },
    });
    expect(spoofedRes.status).toBe(401);
  });

  it('D. Logout: clears the hch_session HttpOnly cookie', async () => {
    const mockRes: any = { cookie: jest.fn(), clearCookie: jest.fn() };
    const result = await authController.logout(mockRes);

    expect(result).toEqual({ message: 'Logged out successfully' });
    expect(mockRes.clearCookie).toHaveBeenCalledWith(
      AUTH_COOKIE_NAME,
      expect.objectContaining({
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
      }),
    );
  });

  it('E. Frontend: apiRequest uses credentials: include and AuthContext/apiRequest do not persist JWT in localStorage', () => {
    const apiTs = fs.readFileSync(path.resolve(__dirname, '../../../frontend/src/lib/api.ts'), 'utf8');
    const authCtxTsx = fs.readFileSync(
      path.resolve(__dirname, '../../../frontend/src/context/AuthContext.tsx'),
      'utf8',
    );

    expect(apiTs).toContain("credentials: 'include'");
    expect(apiTs).not.toContain('hch_token');
    expect(apiTs).not.toContain('localStorage');

    expect(authCtxTsx).not.toContain('hch_token');
    expect(authCtxTsx).not.toContain('localStorage');
    expect(authCtxTsx).not.toContain('accessToken');
    expect(authCtxTsx).toContain("apiRequest('/v1/auth/logout'");
  });

  describe('Phase 7.1B — Atomic Registration Transaction & Validation Tests', () => {
    it('1. Registers PATIENT atomically inside $transaction with hashed password and patient profile', async () => {
      const res = await authService.register({
        email: '  Patient.One@Test.Demo  ',
        password: 'StrongPassword123!',
        role: UserRole.PATIENT,
        fullName: 'Alice Patient',
        phone: '+15550001111',
      });

      expect(prismaService.$transaction).toHaveBeenCalledTimes(1);
      expect(res.message).toBe('Registration successful');
      expect(res.user).toEqual({
        id: expect.any(String),
        email: 'patient.one@test.demo',
        role: UserRole.PATIENT,
      });
      expect(usersStore).toHaveLength(1);
      expect(patientsStore).toHaveLength(1);
      expect(patientsStore[0].userId).toBe(usersStore[0].id);
      expect(await bcrypt.compare('StrongPassword123!', usersStore[0].passwordHash)).toBe(true);
      expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'USER_REGISTERED' }));
    }, 15000);

    it('2. Registers DOCTOR atomically when valid active hospitalId exists', async () => {
      const res = await authService.register({
        email: 'doctor.one@test.demo',
        password: 'StrongPassword123!',
        role: UserRole.DOCTOR,
        hospitalId: 'hosp-1',
        specialization: 'Cardiology',
        licenseNumber: 'MD-99123',
        department: 'Cardiology',
      });

      expect(prismaService.$transaction).toHaveBeenCalledTimes(1);
      expect(res.user.role).toBe(UserRole.DOCTOR);
      expect(usersStore).toHaveLength(1);
      expect(doctorsStore).toHaveLength(1);
      expect(doctorsStore[0]).toEqual(
        expect.objectContaining({
          userId: usersStore[0].id,
          hospitalId: 'hosp-1',
          specialization: 'Cardiology',
          licenseNumber: 'MD-99123',
        }),
      );
    }, 15000);

    it('3. Registers HOSPITAL_STAFF atomically when valid active hospitalId exists', async () => {
      const res = await authService.register({
        email: 'staff.one@test.demo',
        password: 'StrongPassword123!',
        role: UserRole.HOSPITAL_STAFF,
        hospitalId: 'hosp-1',
        department: 'Front Desk',
        roleTitle: 'Intake Coordinator',
      });

      expect(prismaService.$transaction).toHaveBeenCalledTimes(1);
      expect(res.user.role).toBe(UserRole.HOSPITAL_STAFF);
      expect(usersStore).toHaveLength(1);
      expect(staffStore).toHaveLength(1);
      expect(staffStore[0]).toEqual(
        expect.objectContaining({
          userId: usersStore[0].id,
          hospitalId: 'hosp-1',
          department: 'Front Desk',
          roleTitle: 'Intake Coordinator',
        }),
      );
    }, 15000);

    it('4. Rejects DOCTOR and HOSPITAL_STAFF registration with missing hospitalId before any user insert', async () => {
      await expect(
        authService.register({
          email: 'doc.nohospital@test.demo',
          password: 'StrongPassword123!',
          role: UserRole.DOCTOR,
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        authService.register({
          email: 'staff.blankhosp@test.demo',
          password: 'StrongPassword123!',
          role: UserRole.HOSPITAL_STAFF,
          hospitalId: '   ',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(prismaService.user.create).not.toHaveBeenCalled();
      expect(usersStore).toHaveLength(0);
    });

    it('5. Rejects registration when hospitalId does not exist or hospital is inactive without creating user', async () => {
      await expect(
        authService.register({
          email: 'doc.badhosp@test.demo',
          password: 'StrongPassword123!',
          role: UserRole.DOCTOR,
          hospitalId: 'hosp-nonexistent',
        }),
      ).rejects.toThrow(BadRequestException);

      hospitalsStore.push({ id: 'hosp-suspended', name: 'Suspended Hospital', status: 'SUSPENDED' });
      await expect(
        authService.register({
          email: 'staff.suspended@test.demo',
          password: 'StrongPassword123!',
          role: UserRole.HOSPITAL_STAFF,
          hospitalId: 'hosp-suspended',
        }),
      ).rejects.toThrow(BadRequestException);

      expect(usersStore).toHaveLength(0);
      expect(doctorsStore).toHaveLength(0);
      expect(staffStore).toHaveLength(0);
    });

    it('6. Rolls back user creation completely if profile creation fails mid-transaction', async () => {
      prismaService.doctor.create.mockRejectedValueOnce(new Error('DB constraint failure on doctor profile'));

      await expect(
        authService.register({
          email: 'doc.rollback@test.demo',
          password: 'StrongPassword123!',
          role: UserRole.DOCTOR,
          hospitalId: 'hosp-1',
        }),
      ).rejects.toThrow('DB constraint failure on doctor profile');

      // Transaction attempted user insert inside tx, then rolled back zero orphaned user rows
      expect(prismaService.$transaction).toHaveBeenCalledTimes(1);
      expect(prismaService.user.create).toHaveBeenCalledTimes(1);
      expect(usersStore).toHaveLength(0);
      expect(doctorsStore).toHaveLength(0);
      expect(auditService.log).not.toHaveBeenCalledWith(expect.objectContaining({ action: 'USER_REGISTERED' }));

      // Same for patient profile creation failure
      prismaService.patient.create.mockRejectedValueOnce(new Error('Patient insert failed'));
      await expect(
        authService.register({
          email: 'pat.rollback@test.demo',
          password: 'StrongPassword123!',
          role: UserRole.PATIENT,
        }),
      ).rejects.toThrow('Patient insert failed');
      expect(prismaService.$transaction).toHaveBeenCalledTimes(2);
      expect(prismaService.user.create).toHaveBeenCalledTimes(2);
      expect(usersStore).toHaveLength(0);
      expect(patientsStore).toHaveLength(0);
    }, 15000);

    it('7. Explicitly rejects direct CAREGIVER self-registration in service and HTTP ValidationPipe (invitation workflow required)', async () => {
      await expect(
        authService.register({
          email: 'caregiver.self@test.demo',
          password: 'StrongPassword123!',
          role: UserRole.CAREGIVER,
          fullName: 'Unauthorized Self Reg',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(usersStore).toHaveLength(0);

      const httpRes = await fetch(`${baseUrl}/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'caregiver.http@test.demo',
          password: 'StrongPassword123!',
          role: UserRole.CAREGIVER,
        }),
      });
      expect(httpRes.status).toBe(400);
      expect(usersStore).toHaveLength(0);
    });

    it('8. Rejects duplicate email on initial check and handles P2002 race inside transaction', async () => {
      await authService.register({
        email: 'dup@test.demo',
        password: 'StrongPassword123!',
        role: UserRole.PATIENT,
      });

      await expect(
        authService.register({
          email: 'DUP@Test.Demo',
          password: 'StrongPassword123!',
          role: UserRole.PATIENT,
        }),
      ).rejects.toThrow(ConflictException);

      // Simulate concurrent insert P2002 race inside transaction
      const p2002 = Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
      prismaService.user.create.mockRejectedValueOnce(p2002);
      await expect(
        authService.register({
          email: 'race@test.demo',
          password: 'StrongPassword123!',
          role: UserRole.PATIENT,
        }),
      ).rejects.toThrow(ConflictException);
      expect(usersStore).toHaveLength(1);
    }, 15000);

    it('9. Fails safely without creating User or role profile when Prisma $transaction is unavailable', async () => {
      delete prismaService.$transaction;

      await expect(
        authService.register({
          email: 'notx.patient@test.demo',
          password: 'StrongPassword123!',
          role: UserRole.PATIENT,
        }),
      ).rejects.toThrow(InternalServerErrorException);

      prismaService.$transaction = 'not-a-function';
      await expect(
        authService.register({
          email: 'notx.doctor@test.demo',
          password: 'StrongPassword123!',
          role: UserRole.DOCTOR,
          hospitalId: 'hosp-1',
        }),
      ).rejects.toThrow(InternalServerErrorException);

      expect(prismaService.user.create).not.toHaveBeenCalled();
      expect(prismaService.patient.create).not.toHaveBeenCalled();
      expect(prismaService.doctor.create).not.toHaveBeenCalled();
      expect(usersStore).toHaveLength(0);
      expect(patientsStore).toHaveLength(0);
      expect(doctorsStore).toHaveLength(0);
      expect(auditService.log).not.toHaveBeenCalledWith(expect.objectContaining({ action: 'USER_REGISTERED' }));
    });
  });

  describe('Deferred Production Email Policy (EMAIL_PROVIDER=disabled)', () => {
    const origEnv = process.env;

    beforeEach(() => {
      process.env = { ...origEnv };
    });

    afterEach(() => {
      process.env = origEnv;
    });

    it('requestPasswordReset does not claim email was sent, makes no network call, and prevents account enumeration when EMAIL_PROVIDER=disabled', async () => {
      process.env.NODE_ENV = 'production';
      process.env.EMAIL_PROVIDER = 'disabled';
      process.env.FRONTEND_URL = 'https://app.healthcenterhub.example';

      const fetchSpy = jest.spyOn(global, 'fetch');
      try {
        const authWithRealEmail = new AuthService(
          prismaService,
          jwtService,
          auditService,
          new EmailService(),
        );

        usersStore.push({
          id: 'user-reset-disabled-1',
          email: 'patient.disabled@test.demo',
          passwordHash: await bcrypt.hash('StrongPassword123!', 10),
          role: UserRole.PATIENT,
        });

        const unknownRes = await authWithRealEmail.requestPasswordReset('nobody@test.demo');
        const knownRes = await authWithRealEmail.requestPasswordReset('patient.disabled@test.demo');

        expect(knownRes).toEqual(unknownRes);
        expect(knownRes.message).toContain('disabled');
        expect(knownRes.message.toLowerCase()).not.toContain('have been sent');
        expect((knownRes as any).resetToken).toBeUndefined();
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(auditService.log).toHaveBeenCalledWith(
          expect.objectContaining({
            action: 'PASSWORD_RESET_REQUESTED',
            details: expect.stringContaining('disabled'),
          }),
        );
      } finally {
        fetchSpy.mockRestore();
      }
    }, 15000);
  });
});
