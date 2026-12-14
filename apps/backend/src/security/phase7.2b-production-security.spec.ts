import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import * as fs from 'fs';
import * as path from 'path';
import * as cookieParser from 'cookie-parser';
import {
  isProductionOrPilotEnv,
  resolveApplicationEnvironment,
  resolveJwtExpiresIn,
  resolveJwtSecret,
  shouldEnableSwagger,
  validateJwtSecret,
  validatePostgresTlsUrl,
} from '../common/env/environment.util';
import { configureSwaggerIfAllowed } from '../common/env/swagger.util';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { AuthModule } from '../auth/auth.module';
import { AuthService } from '../auth/auth.service';
import { CaregiversModule } from '../caregivers/caregivers.module';
import { JwtStrategy } from '../auth/jwt.strategy';
import { getAuthCookieOptions, resolveSessionMaxAgeMs } from '../auth/auth-cookie.util';
import { SecurityHeadersMiddleware } from '../common/middleware/security-headers.middleware';
import { FileStorageService } from '../documents/file-storage.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MetricsService } from '../common/observability/metrics.service';
import { ErrorReporterService } from '../common/observability/error-reporter.service';
import { DeploymentReadinessService } from '../governance/deployment-readiness.service';
import { GovernanceDisasterRecoveryService } from '../governance/governance-disaster-recovery.service';
import { ReleaseCandidateHardeningService } from '../governance/release-candidate-hardening.service';
import { SystemOperationsController } from '../governance/system-operations.controller';
import { UserRole } from '../common/enums/user-role.enum';

describe('Phase 7.2B — Critical Production Security Remediation Suite', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  describe('1. JWT Secret, Fallback Removal & Initialization Safety', () => {
    it('rejects missing, placeholder, default dev, voice fallback, and <32 char JWT secrets in PRODUCTION and PILOT', () => {
      for (const envName of ['production', 'prod', 'pilot', 'pilot-staging']) {
        process.env.NODE_ENV = envName;

        delete process.env.JWT_SECRET;
        expect(() => resolveJwtSecret()).toThrow('JWT_SECRET_INVALID');

        for (const bad of [
          'dev-secret-key-health-center-hub-2026',
          'replace_with_high_entropy_secret_min_64_chars_in_production',
          'health_hub_voice_secret_key_2026',
          'short-secret-under-32-chars',
        ]) {
          process.env.JWT_SECRET = bad;
          expect(() => resolveJwtSecret()).toThrow('JWT_SECRET_INVALID');
          expect(validateJwtSecret(bad).valid).toBe(false);
        }

        process.env.JWT_SECRET = 'p72b_valid_production_secret_with_more_than_32_characters_987654';
        expect(resolveJwtSecret()).toBe(process.env.JWT_SECRET);
      }
    });

    it('contains zero hardcoded JWT fallback secrets across AuthModule, CaregiversModule, JwtStrategy, and VoiceService', () => {
      const files = [
        '../auth/auth.module.ts',
        '../caregivers/caregivers.module.ts',
        '../auth/jwt.strategy.ts',
        '../voice/voice.service.ts',
      ];
      for (const rel of files) {
        const content = fs.readFileSync(path.resolve(__dirname, rel), 'utf8');
        expect(content).not.toContain('dev-secret-key-health-center-hub-2026');
        expect(content).not.toContain('health_hub_voice_secret_key_2026');
      }

      const mainContent = fs.readFileSync(path.resolve(__dirname, '../main.ts'), 'utf8');
      const loadEnvLine = mainContent.indexOf("import './common/env/load-env'");
      const appModuleLine = mainContent.indexOf("import { AppModule }");
      expect(loadEnvLine).toBeGreaterThanOrEqual(0);
      expect(appModuleLine).toBeGreaterThan(loadEnvLine);
    });

    it('uses identical async JWT secret and configurable JWT_EXPIRES_IN across AuthModule, CaregiversModule, JwtStrategy, and auth-cookie.util', async () => {
      process.env.NODE_ENV = 'production';
      process.env.JWT_SECRET = 'phase72b_consistent_jwt_signing_key_minimum_64_characters_long_0001';
      process.env.JWT_EXPIRES_IN = '2h';
      process.env.DATABASE_URL = 'postgresql://user:pass@db.example.com:6543/postgres?pgbouncer=true&sslmode=require';
      process.env.DIRECT_URL = 'postgresql://user:pass@db.example.com:5432/postgres?sslmode=require';

      const mockPrisma = {
        user: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'user-1',
            email: 'admin@hosp-a.test',
            role: UserRole.HOSPITAL_ADMIN,
            patient: null,
            doctor: null,
            staff: { id: 'staff-1', hospitalId: 'hosp-a' },
          }),
        },
        caregiverAccess: { count: jest.fn().mockResolvedValue(0) },
      };

      const moduleRef: TestingModule = await Test.createTestingModule({
        imports: [AuthModule, CaregiversModule],
      })
        .overrideProvider(PrismaService)
        .useValue(mockPrisma)
        .overrideProvider(AuditService)
        .useValue({ log: jest.fn().mockResolvedValue({}) })
        .compile();

      const authService = moduleRef.get<AuthService>(AuthService);
      const jwtFromModule = moduleRef.get<JwtService>(JwtService);
      const strategy = moduleRef.get<JwtStrategy>(JwtStrategy);

      expect(resolveJwtExpiresIn()).toBe('2h');
      expect(resolveSessionMaxAgeMs()).toBe(2 * 60 * 60 * 1000);
      expect(getAuthCookieOptions().maxAge).toBe(2 * 60 * 60 * 1000);

      const signed = authService.issueSessionToken({
        id: 'user-1',
        email: 'admin@hosp-a.test',
        role: UserRole.HOSPITAL_ADMIN,
      });
      const verified: any = jwtFromModule.verify(signed, {
        secret: process.env.JWT_SECRET,
      });
      expect(verified.exp - verified.iat).toBe(2 * 60 * 60);

      const validatedUser = await strategy.validate(verified);
      expect(validatedUser.id).toBe('user-1');

      await moduleRef.close();
    });
  });

  describe('2. System Operations Authorization, Tenant Isolation & Response Sanitization', () => {
    let app: INestApplication;
    let baseUrl: string;
    let jwtService: JwtService;
    let readinessService: DeploymentReadinessService;
    let drService: GovernanceDisasterRecoveryService;

    const usersById: Record<string, any> = {
      'admin-a': {
        id: 'admin-a',
        email: 'admin-a@hosp.test',
        role: UserRole.HOSPITAL_ADMIN,
        patient: null,
        doctor: null,
        staff: { id: 'st-a', hospitalId: 'hosp-a' },
      },
      'admin-unbound': {
        id: 'admin-unbound',
        email: 'admin-unbound@hosp.test',
        role: UserRole.HOSPITAL_ADMIN,
        patient: null,
        doctor: null,
        staff: null,
      },
      'doctor-a': {
        id: 'doctor-a',
        email: 'doc-a@hosp.test',
        role: UserRole.DOCTOR,
        patient: null,
        doctor: { id: 'doc-a', hospitalId: 'hosp-a' },
        staff: null,
      },
      'staff-a': {
        id: 'staff-a',
        email: 'staff-a@hosp.test',
        role: UserRole.HOSPITAL_STAFF,
        patient: null,
        doctor: null,
        staff: { id: 'st-staff-a', hospitalId: 'hosp-a' },
      },
      'patient-1': {
        id: 'patient-1',
        email: 'pat@hosp.test',
        role: UserRole.PATIENT,
        patient: { id: 'pat-1' },
        doctor: null,
        staff: null,
      },
    };

    beforeEach(async () => {
      process.env.NODE_ENV = 'development';
      process.env.JWT_SECRET = 'phase72b_sysops_http_integration_secret_minimum_64_characters_1234';
      process.env.FILE_STORAGE_PATH = '/var/app/secret-private-health-uploads';
      process.env.FRONTEND_URL = 'https://secret-internal-origin.example.com';

      const mockPrisma = {
        $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
        user: { findUnique: jest.fn(({ where }) => Promise.resolve(usersById[where.id] || null)) },
        caregiverAccess: { count: jest.fn().mockResolvedValue(0) },
      };

      const moduleRef: TestingModule = await Test.createTestingModule({
        imports: [
          PassportModule.register({ defaultStrategy: 'jwt' }),
          JwtModule.registerAsync({
            useFactory: () => ({
              secret: resolveJwtSecret(),
              signOptions: { expiresIn: '1h' },
            }),
          }),
        ],
        controllers: [SystemOperationsController],
        providers: [
          JwtStrategy,
          EnvironmentSafetyService,
          MetricsService,
          ErrorReporterService,
          DeploymentReadinessService,
          GovernanceDisasterRecoveryService,
          ReleaseCandidateHardeningService,
          { provide: PrismaService, useValue: mockPrisma },
          { provide: AuditService, useValue: { log: jest.fn().mockResolvedValue({}) } },
        ],
      }).compile();

      app = moduleRef.createNestApplication();
      app.use(cookieParser());
      app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
      app.setGlobalPrefix('api');
      await app.listen(0);
      baseUrl = await app.getUrl();
      jwtService = moduleRef.get(JwtService);
      readinessService = moduleRef.get(DeploymentReadinessService);
      drService = moduleRef.get(GovernanceDisasterRecoveryService);
    });

    afterEach(async () => {
      if (app) await app.close();
    });

    const tokenFor = (id: string) =>
      jwtService.sign({ sub: usersById[id].id, email: usersById[id].email, role: usersById[id].role });

    it('enforces 401 unauthenticated and 403 non-HOSPITAL_ADMIN across all 5 system endpoints', async () => {
      const routes = [
        '/api/v1/system/version',
        '/api/v1/system/readiness-check',
        '/api/v1/system/disaster-recovery',
        '/api/v1/system/release-candidate-check',
        '/api/v1/system/telemetry',
      ];

      for (const route of routes) {
        const unauthRes = await fetch(`${baseUrl}${route}`);
        expect(unauthRes.status).toBe(401);

        for (const nonAdminId of ['doctor-a', 'staff-a', 'patient-1']) {
          const res = await fetch(`${baseUrl}${route}`, {
            headers: { Authorization: `Bearer ${tokenFor(nonAdminId)}` },
          });
          expect(res.status).toBe(403);
        }

        const adminRes = await fetch(`${baseUrl}${route}`, {
          headers: { Authorization: `Bearer ${tokenFor('admin-a')}` },
        });
        expect(adminRes.status).toBe(200);
      }
    });

    it('derives hospitalId from authenticated HOSPITAL_ADMIN and rejects cross-hospital query override or unbound admins', async () => {
      // No query param -> derives bound hosp-a cleanly
      const ownRes = await fetch(`${baseUrl}/api/v1/system/readiness-check`, {
        headers: { Authorization: `Bearer ${tokenFor('admin-a')}` },
      });
      expect(ownRes.status).toBe(200);
      const ownBody: any = await ownRes.json();
      expect(ownBody.hospitalId).toBe('hosp-a');

      // Matching query param -> allowed
      const matchingRes = await fetch(`${baseUrl}/api/v1/system/disaster-recovery?hospitalId=hosp-a`, {
        headers: { Authorization: `Bearer ${tokenFor('admin-a')}` },
      });
      expect(matchingRes.status).toBe(200);

      // Cross-hospital query param -> 403 Forbidden
      for (const route of ['readiness-check', 'disaster-recovery', 'release-candidate-check']) {
        const crossRes = await fetch(`${baseUrl}/api/v1/system/${route}?hospitalId=hosp-b`, {
          headers: { Authorization: `Bearer ${tokenFor('admin-a')}` },
        });
        expect(crossRes.status).toBe(403);
      }

      // Unbound admin -> 403 Forbidden (never falls back to hosp-main-001)
      const unboundRes = await fetch(`${baseUrl}/api/v1/system/readiness-check`, {
        headers: { Authorization: `Bearer ${tokenFor('admin-unbound')}` },
      });
      expect(unboundRes.status).toBe(403);
    });

    it('removes filesystem paths, raw environment values, and commit hashes from operational responses', async () => {
      const report = await readinessService.runDeploymentReadinessCheck('hosp-a');
      const reportJson = JSON.stringify(report);
      expect(reportJson).not.toContain('/var/app/secret-private-health-uploads');
      expect(reportJson).not.toContain('FILE_STORAGE_PATH');
      expect(reportJson).not.toContain('https://secret-internal-origin.example.com');
      expect(reportJson).not.toContain('http://localhost:3000');

      const dr = await drService.getDisasterRecoveryStatus('hosp-a');
      expect(dr.drRunbookPath).not.toContain('docs/');

      const verRes = await fetch(`${baseUrl}/api/v1/system/version`, {
        headers: { Authorization: `Bearer ${tokenFor('admin-a')}` },
      });
      const verBody: any = await verRes.json();
      expect(verBody.commitHash).toBeUndefined();
    });
  });

  describe('3. Vercel API Proxy Validation (next.config.js & backend-proxy.config.js)', () => {
    const proxyConfigPath = path.resolve(__dirname, '../../../frontend/backend-proxy.config.js');
    const nextConfigPath = path.resolve(__dirname, '../../../frontend/next.config.js');
    const { resolveBackendInternalUrl } = require(proxyConfigPath);
    const nextConfig = require(nextConfigPath);

    it('rejects missing, invalid, HTTP, localhost, loopback, private IP, and credentialed URLs in production/Vercel', () => {
      for (const env of [
        { NODE_ENV: 'production' },
        { NODE_ENV: 'pilot' },
        { NODE_ENV: 'test', VERCEL_ENV: 'production' },
        { NODE_ENV: 'test', VERCEL_ENV: 'preview' },
      ]) {
        expect(() => resolveBackendInternalUrl({ ...env })).toThrow('BACKEND_INTERNAL_URL is required');
        expect(() => resolveBackendInternalUrl({ ...env, BACKEND_INTERNAL_URL: 'not-a-url' })).toThrow();
        expect(() =>
          resolveBackendInternalUrl({ ...env, BACKEND_INTERNAL_URL: 'http://api.healthcenterhub.example' }),
        ).toThrow('https://');
        expect(() =>
          resolveBackendInternalUrl({ ...env, BACKEND_INTERNAL_URL: 'https://localhost:4000' }),
        ).toThrow('localhost');
        expect(() =>
          resolveBackendInternalUrl({ ...env, BACKEND_INTERNAL_URL: 'https://127.0.0.1:4000' }),
        ).toThrow('localhost');
        expect(() =>
          resolveBackendInternalUrl({ ...env, BACKEND_INTERNAL_URL: 'https://10.0.0.5:4000' }),
        ).toThrow('localhost');
        expect(() =>
          resolveBackendInternalUrl({ ...env, BACKEND_INTERNAL_URL: 'https://user:pass@api.healthcenterhub.example' }),
        ).toThrow('credentials');
      }
    });

    it('accepts valid HTTPS backend URL without trailing slash in production and preserves localhost fallback in development', async () => {
      expect(
        resolveBackendInternalUrl({
          NODE_ENV: 'production',
          BACKEND_INTERNAL_URL: 'https://hch-backend.onrender.com/',
        }),
      ).toBe('https://hch-backend.onrender.com');

      expect(resolveBackendInternalUrl({ NODE_ENV: 'development' })).toBe('http://localhost:4000');

      process.env.NODE_ENV = 'production';
      process.env.BACKEND_INTERNAL_URL = 'https://hch-backend.onrender.com/';
      const rewrites = await nextConfig.rewrites();
      expect(rewrites).toEqual([
        {
          source: '/api/:path*',
          destination: 'https://hch-backend.onrender.com/api/:path*',
        },
      ]);
    });
  });

  describe('4. Centralized Environment Tier, Cookies, HSTS, Storage & DB TLS Validation', () => {
    it('applies secure cookies, HSTS, and strict storage checks consistently across production/pilot variants', () => {
      const headersMiddleware = new SecurityHeadersMiddleware();

      for (const variant of ['production', 'prod', 'pilot', 'pilot-staging']) {
        process.env.NODE_ENV = variant;
        expect(isProductionOrPilotEnv()).toBe(true);

        const cookieOpts = getAuthCookieOptions();
        expect(cookieOpts.httpOnly).toBe(true);
        expect(cookieOpts.secure).toBe(true);
        expect(cookieOpts.sameSite).toBe('lax');

        const setHeader = jest.fn();
        headersMiddleware.use({} as any, { setHeader } as any, jest.fn());
        expect(setHeader).toHaveBeenCalledWith(
          'Strict-Transport-Security',
          'max-age=31536000; includeSubDomains; preload',
        );

        process.env.STORAGE_PROVIDER = 'local';
        expect(() => new FileStorageService()).toThrow('Security Violation');
        delete process.env.STORAGE_PROVIDER;
      }

      process.env.NODE_ENV = 'development';
      expect(resolveApplicationEnvironment()).toBe('DEVELOPMENT');
      expect(getAuthCookieOptions().secure).toBe(false);
    });

    it('requires sslmode=require on both DATABASE_URL and DIRECT_URL in production and pilot', () => {
      expect(validatePostgresTlsUrl('postgresql://u:p@db.example.com:6543/db?pgbouncer=true', 'DATABASE_URL').valid).toBe(
        false,
      );
      expect(validatePostgresTlsUrl('postgresql://u:p@db.example.com:5432/db?sslmode=disable', 'DIRECT_URL').valid).toBe(
        false,
      );
      expect(
        validatePostgresTlsUrl('postgresql://u:p@db.example.com:6543/db?pgbouncer=true&sslmode=require', 'DATABASE_URL')
          .valid,
      ).toBe(true);

      process.env.NODE_ENV = 'production';
      process.env.JWT_SECRET = 'phase72b_valid_tls_env_secret_with_64_characters_length_999999999';
      process.env.FRONTEND_URL = 'https://app.healthcenterhub.example';
      process.env.CORS_ORIGINS = 'https://app.healthcenterhub.example';
      process.env.EMAIL_PROVIDER = 'resend';
      process.env.RESEND_API_KEY = 're_test_123';
      process.env.EMAIL_FROM = 'noreply@healthcenterhub.example';
      process.env.SUPABASE_URL = 'https://example.supabase.co';
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'valid-service-role-key';
      process.env.DATABASE_URL = 'postgresql://u:p@db.example.com:6543/db?pgbouncer=true';
      process.env.DIRECT_URL = 'postgresql://u:p@db.example.com:5432/db';

      const safety = new EnvironmentSafetyService();
      const missingTls = safety.validateEnvironment();
      expect(missingTls.isValid).toBe(false);
      expect(missingTls.missingRequired.some((m) => m.includes('DATABASE_URL'))).toBe(true);
      expect(missingTls.missingRequired.some((m) => m.includes('DIRECT_URL'))).toBe(true);

      process.env.DATABASE_URL = 'postgresql://u:p@db.example.com:6543/db?pgbouncer=true&sslmode=require';
      process.env.DIRECT_URL = 'postgresql://u:p@db.example.com:5432/db?sslmode=require';
      expect(safety.validateEnvironment().isValid).toBe(true);
    });
  });

  describe('5. Swagger Production/Pilot Disablement', () => {
    it('disables Swagger UI and OpenAPI JSON in PRODUCTION and PILOT and keeps it enabled in DEVELOPMENT', async () => {
      expect(shouldEnableSwagger('production')).toBe(false);
      expect(shouldEnableSwagger('pilot')).toBe(false);
      expect(shouldEnableSwagger('development')).toBe(true);

      const createApp = async (nodeEnv: string) => {
        process.env.NODE_ENV = nodeEnv;
        const mod = await Test.createTestingModule({
          controllers: [],
        }).compile();
        const app = mod.createNestApplication();
        const enabled = configureSwaggerIfAllowed(app, nodeEnv);
        await app.listen(0);
        return { app, baseUrl: await app.getUrl(), enabled };
      };

      const prod = await createApp('production');
      try {
        expect(prod.enabled).toBe(false);
        expect((await fetch(`${prod.baseUrl}/api/docs`)).status).toBe(404);
        expect((await fetch(`${prod.baseUrl}/api/docs-json`)).status).toBe(404);
      } finally {
        await prod.app.close();
      }

      const pilot = await createApp('pilot');
      try {
        expect(pilot.enabled).toBe(false);
        expect((await fetch(`${pilot.baseUrl}/api/docs`)).status).toBe(404);
      } finally {
        await pilot.app.close();
      }

      const dev = await createApp('development');
      try {
        expect(dev.enabled).toBe(true);
        const docsJsonRes = await fetch(`${dev.baseUrl}/api/docs-json`);
        expect(docsJsonRes.status).toBe(200);
      } finally {
        await dev.app.close();
      }
    });
  });
});
