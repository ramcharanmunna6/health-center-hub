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
import { UserRole } from '../common/enums/user-role.enum';
import { ConflictException, Controller, Get, INestApplication, UseGuards, Request } from '@nestjs/common';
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

    auditService = {
      log: jest.fn().mockResolvedValue({}),
    };

    const module: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({
          secret: process.env.JWT_SECRET || 'dev-secret-key-health-center-hub-2026',
          signOptions: { expiresIn: '1d' },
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
});
