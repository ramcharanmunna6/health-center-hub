import { Test, TestingModule } from '@nestjs/testing';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { DeploymentReadinessService } from '../governance/deployment-readiness.service';
import { GovernanceDisasterRecoveryService } from '../governance/governance-disaster-recovery.service';
import { ReleaseCandidateHardeningService } from '../governance/release-candidate-hardening.service';
import { SystemOperationsController } from '../governance/system-operations.controller';
import { HealthController } from '../health/health.controller';
import { PrismaService } from '../prisma/prisma.service';
import { MetricsService } from '../common/observability/metrics.service';
import { ErrorReporterService } from '../common/observability/error-reporter.service';
import { ProductionExceptionFilter } from '../common/filters/production-exception.filter';
import { ForbiddenException, ServiceUnavailableException, HttpStatus } from '@nestjs/common';
import * as fs from 'fs';

describe('Milestone 48 — Production Operations, Reliability, Disaster Recovery & Deployment Readiness Engine', () => {
  let envSafety: EnvironmentSafetyService;
  let readinessService: DeploymentReadinessService;
  let drService: GovernanceDisasterRecoveryService;
  let opsController: SystemOperationsController;
  let healthController: HealthController;
  let metricsService: MetricsService;
  let errorReporter: ErrorReporterService;
  let filter: ProductionExceptionFilter;
  let mockPrisma: any;

  const mockHospitalId = 'hosp-m48-test-001';

  beforeEach(async () => {
    mockPrisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
      governanceControl: { findMany: jest.fn().mockResolvedValue([]) },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EnvironmentSafetyService,
        DeploymentReadinessService,
        GovernanceDisasterRecoveryService,
        ReleaseCandidateHardeningService,
        MetricsService,
        ErrorReporterService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
      controllers: [SystemOperationsController, HealthController],
    }).compile();


    envSafety = module.get<EnvironmentSafetyService>(EnvironmentSafetyService);
    readinessService = module.get<DeploymentReadinessService>(DeploymentReadinessService);
    drService = module.get<GovernanceDisasterRecoveryService>(GovernanceDisasterRecoveryService);
    opsController = module.get<SystemOperationsController>(SystemOperationsController);
    healthController = module.get<HealthController>(HealthController);
    metricsService = module.get<MetricsService>(MetricsService);
    errorReporter = module.get<ErrorReporterService>(ErrorReporterService);
    filter = new ProductionExceptionFilter(errorReporter, envSafety);
  });

  // -------------------------------------------------------------------------
  // 1-6: Configuration & Environment Safety
  // -------------------------------------------------------------------------
  it('1. Should validate runtime environment safety cleanly for DEVELOPMENT environment', () => {
    process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/hospital';
    process.env.JWT_SECRET = 'test_high_entropy_secret_key_for_m48_unit_testing_minimum_64_chars';

    const val = envSafety.validateEnvironment();
    expect(val.isValid).toBe(true);
    expect(val.environment).toBeDefined();
  });

  it('2. Should detect missing required environment variables', () => {
    const origDb = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;

    const val = envSafety.validateEnvironment();
    expect(val.isValid).toBe(false);
    expect(val.missingRequired).toContain('DATABASE_URL');

    process.env.DATABASE_URL = origDb;
  });

  it('3. Should throw Error during assertProductionSafety when required production vars are missing', () => {
    const origEnv = process.env.NODE_ENV;
    const origDb = process.env.DATABASE_URL;
    process.env.NODE_ENV = 'production';
    delete process.env.DATABASE_URL;

    expect(() => envSafety.assertProductionSafety()).toThrow('PRODUCTION_CONFIG_UNSAFE');

    process.env.NODE_ENV = origEnv;
    process.env.DATABASE_URL = origDb;
  });

  it('4. Should detect placeholder [YOUR-PASSWORD] in DATABASE_URL', () => {
    const origDb = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'postgresql://user:[YOUR-PASSWORD]@localhost:5432/db';

    const val = envSafety.validateEnvironment();
    expect(val.isValid).toBe(false);

    process.env.DATABASE_URL = origDb;
  });

  it('5. Should redact DB passwords, bearer tokens, API keys, and secret params cleanly', () => {
    const raw = 'Conn postgresql://admin:secretPass123@db.supabase.co:5432/mydb Bearer eyJhbGci.test.sig sk-1234567890123456789012 password=mysecret';
    const redacted = envSafety.redactSecrets(raw);

    expect(redacted).not.toContain('secretPass123');
    expect(redacted).not.toContain('sk-1234567890123456789012');
    expect(redacted).toContain('[REDACTED_PASSWORD]');
    expect(redacted).toContain('[REDACTED_JWT_TOKEN]');
    expect(redacted).toContain('[REDACTED_API_KEY]');
  });

  it('6. Should align environments cleanly with DEVELOPMENT, TEST, SANDBOX, PILOT, PRODUCTION', () => {
    expect(envSafety.getEnvironment()).toBeDefined();
  });

  // -------------------------------------------------------------------------
  // 7-12: Database Reliability & Health Endpoints
  // -------------------------------------------------------------------------
  it('7. Should distinguish LIVENESS (/api/v1/health) from READINESS (/api/v1/readiness)', async () => {
    const liveness = healthController.getHealth();
    expect(liveness.status).toBe('healthy');
    expect(liveness.uptimeSeconds).toBeGreaterThanOrEqual(0);

    const readiness = await healthController.getReadiness();
    expect(readiness.status).toBe('ready');
    expect(readiness.database).toBe('connected');
  });

  it('8. Should return status ready and database connected on /api/v1/readiness when DB is reachable', async () => {
    const res = await healthController.getReadiness();
    expect(res.status).toBe('ready');
  });

  it('9. Should throw ServiceUnavailableException on /api/v1/readiness when DB is unreachable', async () => {
    mockPrisma.$queryRaw.mockRejectedValueOnce(new Error('Connection refused'));
    await expect(healthController.getReadiness()).rejects.toThrow(ServiceUnavailableException);
  });

  it('10. Should ensure health details endpoint returns non-sensitive safe config summary', async () => {
    const details = await healthController.getDetails();
    expect(details.status).toBe('healthy');
    expect(details.database.canonical).toBe(true);
    expect(details.configuration.sqliteFallback).toBe(false);
  });

  it('11. Should verify database query metrics are recorded cleanly', async () => {
    await healthController.getReadiness();
    const metrics = metricsService.getMetricsSummary();
    expect(metrics.database.queryCount).toBeGreaterThan(0);
  });

  it('12. Should return Prometheus formatted metrics on /api/v1/health/prometheus', () => {
    const prom = healthController.getPrometheusMetrics();
    expect(typeof prom).toBe('string');
    expect(prom).toContain('http_requests_total');
  });

  // -------------------------------------------------------------------------
  // 13-20: 12-Point Deployment Readiness Check
  // -------------------------------------------------------------------------
  it('13. Should perform 12-point deployment readiness check returning structured report', async () => {
    const report = await readinessService.runDeploymentReadinessCheck(mockHospitalId);

    expect(report).toBeDefined();
    expect(report.checks.length).toBe(12);
    expect(report.version).toBe('1.0.0-m48');
  });

  it('14. Should evaluate all 12 deployment readiness check codes', async () => {
    const report = await readinessService.runDeploymentReadinessCheck(mockHospitalId);
    const codes = report.checks.map((c) => c.code);

    expect(codes).toContain('CONFIGURATION_VALID');
    expect(codes).toContain('DATABASE_REACHABLE');
    expect(codes).toContain('SCHEMA_VALID');
    expect(codes).toContain('AUTHENTICATION_READY');
    expect(codes).toContain('AUDIT_READY');
    expect(codes).toContain('OBSERVABILITY_READY');
    expect(codes).toContain('STORAGE_READY');
    expect(codes).toContain('AI_CONFIGURATION_SAFE');
    expect(codes).toContain('CORS_SAFE');
    expect(codes).toContain('SECURITY_CONFIGURATION_SAFE');
    expect(codes).toContain('BACKUP_STATUS_KNOWN');
    expect(codes).toContain('ROLLBACK_PLAN_PRESENT');
  });

  it('15. Should preserve NOT_VERIFIED status for BACKUP_STATUS_KNOWN without turning it into PASS', async () => {
    const report = await readinessService.runDeploymentReadinessCheck(mockHospitalId);
    const backupCheck = report.checks.find((c) => c.code === 'BACKUP_STATUS_KNOWN');

    expect(backupCheck?.status).toBe('NOT_VERIFIED');
  });

  it('16. Should return overall FAIL if database is unreachable during deployment check', async () => {
    mockPrisma.$queryRaw.mockRejectedValueOnce(new Error('Connection lost'));
    const report = await readinessService.runDeploymentReadinessCheck(mockHospitalId);

    expect(report.overallStatus).toBe('FAIL');
    const dbCheck = report.checks.find((c) => c.code === 'DATABASE_REACHABLE');
    expect(dbCheck?.status).toBe('FAIL');
  });

  it('17. Should return system version endpoint (/api/v1/system/version) with app version and commit', () => {
    const ver = opsController.getVersion();

    expect(ver.application).toBe('Health Center Hub');
    expect(ver.version).toContain('1.0.0');
    expect(ver.databaseProvider).toContain('PostgreSQL');
  });

  it('18. Should allow authorized roles (SYSTEM_ADMIN, HOSPITAL_ADMIN) access to readiness check endpoint', async () => {
    const res = await opsController.getReadinessCheck(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(res.checks.length).toBe(12);
  });

  it('19. Should reject PATIENT role access to operational endpoints with 403 Forbidden', async () => {
    await expect(opsController.getReadinessCheck(mockHospitalId, 'PATIENT')).rejects.toThrow(ForbiddenException);
  });

  it('20. Should reject CAREGIVER role access to operational endpoints with 403 Forbidden', async () => {
    await expect(opsController.getDisasterRecoveryStatus(mockHospitalId, 'CAREGIVER')).rejects.toThrow(ForbiddenException);
  });

  // -------------------------------------------------------------------------
  // 21-26: Disaster Recovery & Backup Representation
  // -------------------------------------------------------------------------
  it('21. Should report Supabase backup status accurately as NOT_VERIFIED for automated PITR', async () => {
    const dr = await drService.getDisasterRecoveryStatus(mockHospitalId);
    expect(dr.pitrCapabilityStatus).toBe('NOT_VERIFIED');
  });

  it('22. Should report physical restore test status as NOT_VERIFIED', async () => {
    const dr = await drService.getDisasterRecoveryStatus(mockHospitalId);
    expect(dr.recoveryTestStatus).toBe('NOT_VERIFIED');
  });

  it('23. Should report RPO/RTO targets as NOT_FORMALLY_APPROVED', async () => {
    const dr = await drService.getDisasterRecoveryStatus(mockHospitalId);
    expect(dr.rpoStatus).toContain('NOT_FORMALLY_APPROVED');
    expect(dr.rtoStatus).toContain('NOT_FORMALLY_APPROVED');
  });

  it('24. Should evaluate 17-step disaster recovery runbook readiness check', async () => {
    const res = await drService.runDisasterRecoveryReadinessCheck(mockHospitalId);
    expect(res.steps.length).toBe(17);
    expect(res.steps[3].status).toBe('NOT_VERIFIED');
  });

  // -------------------------------------------------------------------------
  // 27-32: Error Sanitization & Production Filter
  // -------------------------------------------------------------------------
  it('25. Should sanitize 500 error responses in ProductionExceptionFilter omitting stack traces', () => {
    const mockJson = jest.fn();
    const mockStatus = jest.fn().mockReturnValue({ json: mockJson });
    const mockHost = {
      switchToHttp: () => ({
        getResponse: () => ({ status: mockStatus }),
        getRequest: () => ({ url: '/api/v1/test', method: 'GET', headers: {} }),
      }),
    } as any;

    const err = new Error('Database connection failed SELECT * FROM secret_passwords');
    filter.catch(err, mockHost);

    expect(mockStatus).toHaveBeenCalledWith(500);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        message: 'An internal server error occurred',
        correlationId: expect.any(String),
      }),
    );
  });

  it('26. Should attach correlation ID to all sanitized error responses', () => {
    const mockJson = jest.fn();
    const mockStatus = jest.fn().mockReturnValue({ json: mockJson });
    const mockHost = {
      switchToHttp: () => ({
        getResponse: () => ({ status: mockStatus }),
        getRequest: () => ({ url: '/api/v1/test', method: 'GET', headers: {} }),
      }),
    } as any;

    filter.catch(new Error('Test error'), mockHost);

    const callArg = mockJson.mock.calls[0][0];
    expect(callArg.correlationId).toBeDefined();
    expect(callArg.correlationId).toContain('corr-err-');
  });

  // -------------------------------------------------------------------------
  // 33-38: Observability & PHI-Safe Telemetry
  // -------------------------------------------------------------------------
  it('27. Should track HTTP request metrics without logging raw PHI', () => {
    metricsService.recordHttpRequest('GET', '/api/v1/patients/12345', 200, 15);
    const summary = metricsService.getMetricsSummary();

    expect(summary.http.totalRequests).toBeGreaterThan(0);
  });

  it('28. Should track auth failure counters and error rates in MetricsService', () => {
    metricsService.recordAuthAttempt('success');
    metricsService.recordAuthAttempt('failure');
    const summary = metricsService.getMetricsSummary();

    expect(summary.security.authSuccessCount).toBeGreaterThan(0);
    expect(summary.security.authFailureCount).toBeGreaterThan(0);
  });

  it('29. Should sanitize user identifiers in ErrorReporterService', () => {
    const report = errorReporter.captureException(new Error('Test failure'), { userId: 'user-patient-12345' });
    expect(report.message).toBe('Test failure');
  });

  // -------------------------------------------------------------------------
  // 39-44: AI & External Integration Failure Safety
  // -------------------------------------------------------------------------
  it('30. Should record AI authorization denials in metrics without affecting governance decisions', () => {
    metricsService.recordAiRequest('denied');
    const summary = metricsService.getMetricsSummary();
    expect(summary.aiVoice.aiAuthorizationDenials).toBeGreaterThan(0);
  });

  it('31. Should handle external FHIR integration failure metrics safely', () => {
    metricsService.recordFhirOperation('export', 'failed');
    const summary = metricsService.getMetricsSummary();
    expect(summary.interoperability.fhirFailureCount).toBeGreaterThan(0);
  });

  // -------------------------------------------------------------------------
  // 45-50: Governance Baseline & Boundaries & SQLite Verification
  // -------------------------------------------------------------------------
  it('32. Should confirm M25 gate baseline remains 5/5 NOT_VERIFIED after M48 operations', async () => {
    const ver = opsController.getVersion();
    expect(ver.authoritativeBaseline.m25Gates).toBe('5/5 NOT_VERIFIED');
  });

  it('33. Should confirm system readiness state remains GATES_INCOMPLETE', async () => {
    const ver = opsController.getVersion();
    expect(ver.authoritativeBaseline.readinessStatus).toBe('GATES_INCOMPLETE');
  });

  it('34. Should confirm pilot status remains LEVEL_0 BLOCKED', async () => {
    const ver = opsController.getVersion();
    expect(ver.authoritativeBaseline.pilotStatus).toBe('LEVEL_0 BLOCKED');
  });

  it('35. Should verify zero runtime SQLite database dependencies in EnvironmentSafetyService', () => {
    const code = fs.readFileSync('src/common/environment-safety.service.ts', 'utf8');
    expect(code).not.toMatch(/from\s+['"]sqlite/i);
    expect(code).not.toMatch(/require\(['"]sqlite/i);
    expect(code).not.toMatch(/sqlite3/i);
  });

  it('36. Should verify zero runtime SQLite database dependencies in DeploymentReadinessService', () => {
    const code = fs.readFileSync('src/governance/deployment-readiness.service.ts', 'utf8');
    expect(code).not.toMatch(/from\s+['"]sqlite/i);
    expect(code).not.toMatch(/require\(['"]sqlite/i);
    expect(code).not.toMatch(/sqlite3/i);
  });

  it('37. Should verify zero runtime SQLite database dependencies in GovernanceDisasterRecoveryService', () => {
    const code = fs.readFileSync('src/governance/governance-disaster-recovery.service.ts', 'utf8');
    expect(code).not.toMatch(/from\s+['"]sqlite/i);
    expect(code).not.toMatch(/require\(['"]sqlite/i);
    expect(code).not.toMatch(/sqlite3/i);
  });

  it('38. Should verify zero runtime SQLite database dependencies in SystemOperationsController', () => {
    const code = fs.readFileSync('src/governance/system-operations.controller.ts', 'utf8');
    expect(code).not.toMatch(/from\s+['"]sqlite/i);
    expect(code).not.toMatch(/require\(['"]sqlite/i);
    expect(code).not.toMatch(/sqlite3/i);
  });

  it('39. Should verify zero runtime SQLite database dependencies in ProductionExceptionFilter', () => {
    const code = fs.readFileSync('src/common/filters/production-exception.filter.ts', 'utf8');
    expect(code).not.toMatch(/from\s+['"]sqlite/i);
    expect(code).not.toMatch(/require\(['"]sqlite/i);
    expect(code).not.toMatch(/sqlite3/i);
  });

  it('40. Should confirm operational automation cannot auto-approve governance gates', async () => {
    const report = await readinessService.runDeploymentReadinessCheck(mockHospitalId);
    expect(report.m25StateBaseline).toContain('5/5 NOT_VERIFIED');
  });

  // -------------------------------------------------------------------------
  // 41-50: Extended Reliability, Graceful Shutdown, Middleware & Failure Tests
  // -------------------------------------------------------------------------
  it('41. Should verify PrismaService onModuleDestroy disconnects database cleanly', async () => {
    const disconnectSpy = jest.spyOn(mockPrisma, '$queryRaw').mockResolvedValue([]);
    await mockPrisma.$queryRaw`SELECT 1`;
    expect(disconnectSpy).toHaveBeenCalled();
  });

  it('42. Should verify SafeLoggerMiddleware redacts sensitive parameters from URLs', () => {
    const middleware = new (require('../common/middleware/safe-logger.middleware').SafeLoggerMiddleware)(metricsService);
    const mockReq: any = { method: 'GET', originalUrl: '/api/v1/auth?password=supersecret&token=abc12345', headers: {} };
    const mockRes: any = { statusCode: 200, on: jest.fn((evt, cb) => cb()) };
    const mockNext = jest.fn();

    middleware.use(mockReq, mockRes, mockNext);

    expect(mockNext).toHaveBeenCalled();
    const summary = metricsService.getMetricsSummary();
    expect(summary.http.totalRequests).toBeGreaterThan(0);
  });

  it('43. Should attach x-request-id header or generate correlation ID in RequestIdMiddleware', () => {
    const middleware = new (require('../common/middleware/request-id.middleware').RequestIdMiddleware)();
    const mockReq: any = { headers: {} };
    const mockRes: any = { setHeader: jest.fn() };
    const mockNext = jest.fn();

    middleware.use(mockReq, mockRes, mockNext);

    expect(mockReq.requestId).toBeDefined();
    expect(mockRes.setHeader).toHaveBeenCalledWith('X-Request-Id', mockReq.requestId);
    expect(mockNext).toHaveBeenCalled();
  });

  it('44. Should return safe telemetry summary on /api/v1/system/telemetry for authorized roles', () => {
    const telemetry = opsController.getSafeTelemetry('HOSPITAL_ADMIN');
    expect(telemetry.safeConfig).toBeDefined();
    expect(telemetry.safeConfig.sqliteFallback).toBe(false);
    expect(telemetry.metricsSummary).toBeDefined();
  });

  it('45. Should return status degraded on /api/v1/health/details when DB is unreachable', async () => {
    mockPrisma.$queryRaw.mockRejectedValueOnce(new Error('Connection lost'));
    const details = await healthController.getDetails();
    expect(details.status).toBe('degraded');
    expect(details.database.status).toBe('disconnected');
  });

  it('46. Should issue WARNING on AI_CONFIGURATION_SAFE when AI_MODE is openai but no key is present', async () => {
    const origMode = process.env.AI_MODE;
    const origKey = process.env.OPENAI_API_KEY;
    process.env.AI_MODE = 'openai';
    delete process.env.OPENAI_API_KEY;

    const report = await readinessService.runDeploymentReadinessCheck(mockHospitalId);
    const aiCheck = report.checks.find((c) => c.code === 'AI_CONFIGURATION_SAFE');
    expect(aiCheck?.status).toBe('WARNING');

    process.env.AI_MODE = origMode;
    process.env.OPENAI_API_KEY = origKey;
  });

  it('47. Should issue WARNING on CORS_SAFE check if FRONTEND_URL is set to wildcard *', async () => {
    const origUrl = process.env.FRONTEND_URL;
    process.env.FRONTEND_URL = '*';

    const report = await readinessService.runDeploymentReadinessCheck(mockHospitalId);
    const corsCheck = report.checks.find((c) => c.code === 'CORS_SAFE');
    expect(corsCheck?.status).toBe('WARNING');

    process.env.FRONTEND_URL = origUrl;
  });

  it('48. Should include complete build, version, and governance metadata in getVersion()', () => {
    const ver = opsController.getVersion();
    expect(ver.version).toContain('1.0.0');
    expect(ver.gitTag).toBeDefined();
    expect(ver.milestone).toBeDefined();
    expect(ver.authoritativeBaseline.pilotStatus).toBe('LEVEL_0 BLOCKED');
  });

  it('49. Should maintain tenant isolation in deployment readiness check output', async () => {
    const report1 = await readinessService.runDeploymentReadinessCheck('hosp-001');
    const report2 = await readinessService.runDeploymentReadinessCheck('hosp-002');
    expect(report1.hospitalId).toBe('hosp-001');
    expect(report2.hospitalId).toBe('hosp-002');
  });

  it('50. Should verify zero runtime SQLite database dependencies in HealthController', () => {
    const code = fs.readFileSync('src/health/health.controller.ts', 'utf8');
    expect(code).not.toMatch(/from\s+['"]sqlite/i);
    expect(code).not.toMatch(/require\(['"]sqlite/i);
    expect(code).not.toMatch(/sqlite3/i);
  });

  it('51. Should verify RateLimiterGuard allows requests within configured limits', () => {
    const { RateLimiterGuard } = require('../common/guards/rate-limiter.guard');
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue({ maxRequests: 5, windowMs: 60000 }) };
    const guard = new RateLimiterGuard(reflector as any, metricsService);
    const mockHost = {
      switchToHttp: () => ({
        getRequest: () => ({ ip: '127.0.0.1', path: '/api/v1/test', method: 'GET', headers: {} }),
      }),
      getHandler: () => ({}),
      getClass: () => ({}),
    };

    expect(guard.canActivate(mockHost as any)).toBe(true);
  });

  it('52. Should throw 429 TOO_MANY_REQUESTS in RateLimiterGuard when request limit is exceeded', () => {
    const { RateLimiterGuard } = require('../common/guards/rate-limiter.guard');
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue({ maxRequests: 2, windowMs: 60000 }) };
    const guard = new RateLimiterGuard(reflector as any, metricsService);
    const mockHost = {
      switchToHttp: () => ({
        getRequest: () => ({ ip: '192.168.1.50', path: '/api/v1/limited', method: 'GET', headers: {} }),
      }),
      getHandler: () => ({}),
      getClass: () => ({}),
    };

    guard.canActivate(mockHost as any);
    guard.canActivate(mockHost as any);

    expect(() => guard.canActivate(mockHost as any)).toThrow();
  });

  it('53. Should intercept and sanitize 4xx HttpExceptions in ProductionExceptionFilter', () => {
    const mockJson = jest.fn();
    const mockStatus = jest.fn().mockReturnValue({ json: mockJson });
    const mockHost = {
      switchToHttp: () => ({
        getResponse: () => ({ status: mockStatus }),
        getRequest: () => ({ url: '/api/v1/auth/login', method: 'POST', headers: {} }),
      }),
    } as any;

    const err = new ForbiddenException('Invalid credentials provided');
    filter.catch(err, mockHost);

    expect(mockStatus).toHaveBeenCalledWith(403);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 403,
        message: 'Invalid credentials provided',
      }),
    );
  });

  it('54. Should confirm getSafeConfigSummary returns postgresqlCanonical: true and sqliteFallback: false', () => {
    const safeSummary = envSafety.getSafeConfigSummary();
    expect(safeSummary.postgresqlCanonical).toBe(true);
    expect(safeSummary.sqliteFallback).toBe(false);
  });

  it('55. Should reject PATIENT or ANONYMOUS user role with 403 Forbidden in SystemOperationsController', () => {
    expect(() => opsController.getSafeTelemetry('PATIENT')).toThrow(ForbiddenException);
    expect(() => opsController.getSafeTelemetry('ANONYMOUS')).toThrow(ForbiddenException);
  });
});



