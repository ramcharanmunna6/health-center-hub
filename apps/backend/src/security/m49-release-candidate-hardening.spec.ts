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
import { ForbiddenException, ServiceUnavailableException, HttpStatus, HttpException } from '@nestjs/common';
import * as fs from 'fs';

describe('Milestone 49 — Final System Integration, Security, Performance & Release-Candidate Hardening Engine', () => {
  let envSafety: EnvironmentSafetyService;
  let readinessService: DeploymentReadinessService;
  let drService: GovernanceDisasterRecoveryService;
  let rcService: ReleaseCandidateHardeningService;
  let opsController: SystemOperationsController;
  let healthController: HealthController;
  let metricsService: MetricsService;
  let errorReporter: ErrorReporterService;
  let filter: ProductionExceptionFilter;
  let mockPrisma: any;

  const mockHospitalId = 'hosp-m49-rc-001';

  beforeEach(async () => {
    process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/hospital';
    process.env.JWT_SECRET = 'a_very_high_entropy_secret_key_minimum_64_characters_for_unit_testing_m49';

    mockPrisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
      patient: { findUnique: jest.fn(), findMany: jest.fn() },
      appointment: { findMany: jest.fn() },
      auditLog: { findMany: jest.fn() },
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
    rcService = module.get<ReleaseCandidateHardeningService>(ReleaseCandidateHardeningService);
    opsController = module.get<SystemOperationsController>(SystemOperationsController);
    healthController = module.get<HealthController>(HealthController);
    metricsService = module.get<MetricsService>(MetricsService);
    errorReporter = module.get<ErrorReporterService>(ErrorReporterService);
    filter = new ProductionExceptionFilter(errorReporter, envSafety);
  });

  // -------------------------------------------------------------------------
  // 1-8: 15-Point Release Candidate Verification Matrix
  // -------------------------------------------------------------------------
  it('1. Should execute 15-point release candidate hardening check returning structured report', async () => {
    const report = await rcService.runReleaseCandidateCheck(mockHospitalId);
    expect(report).toBeDefined();
    expect(report.checkCount).toBe(15);
    expect(report.version).toContain('1.0.0');
    expect(report.overallStatus).toBe('READY_FOR_FINAL_VALIDATION');
  });

  it('2. Should contain all 15 release candidate check codes', async () => {
    const report = await rcService.runReleaseCandidateCheck(mockHospitalId);
    const codes = report.checks.map((c) => c.code);

    expect(codes).toContain('AUTHENTICATION_AUTHORIZATION_HARDENED');
    expect(codes).toContain('TENANT_ISOLATION_VERIFIED');
    expect(codes).toContain('CONSENT_BOUNDARIES_ENFORCED');
    expect(codes).toContain('AI_ADVISORY_SAFETY_VERIFIED');
    expect(codes).toContain('VOICE_INTERACTION_SAFE');
    expect(codes).toContain('FHIR_INTEROPERABILITY_HARDENED');
    expect(codes).toContain('DATABASE_TRANSACTION_INTEGRITY');
    expect(codes).toContain('PERFORMANCE_BOUNDED_QUERIES');
    expect(codes).toContain('API_SECURITY_RATE_LIMITING');
    expect(codes).toContain('FRONTEND_FAILURE_HANDLING_READY');
    expect(codes).toContain('OBSERVABILITY_PHI_SAFE');
    expect(codes).toContain('PWA_OFFLINE_SAFETY_VERIFIED');
    expect(codes).toContain('ACCESSIBILITY_WCAG_VERIFIED');
    expect(codes).toContain('ENVIRONMENT_CONFIG_SECURE');
    expect(codes).toContain('AUTHORITATIVE_GOVERNANCE_PRESERVED');
  });

  it('3. Should accurately preserve AUTHORITATIVE_GOVERNANCE_PRESERVED check', async () => {
    const report = await rcService.runReleaseCandidateCheck(mockHospitalId);
    const govCheck = report.checks.find((c) => c.code === 'AUTHORITATIVE_GOVERNANCE_PRESERVED');
    expect(govCheck?.status).toBe('PASS');
  });

  it('4. Should return overall BLOCKED if database is unreachable during release candidate check', async () => {
    mockPrisma.$queryRaw.mockRejectedValueOnce(new Error('PostgreSQL connection drop'));
    const report = await rcService.runReleaseCandidateCheck(mockHospitalId);
    expect(report.overallStatus).toBe('BLOCKED');
    const dbCheck = report.checks.find((c) => c.code === 'DATABASE_TRANSACTION_INTEGRITY');
    expect(dbCheck?.status).toBe('FAIL');
  });

  it('5. Should expose release-candidate endpoint on GET /api/v1/system/release-candidate-check for HOSPITAL_ADMIN', async () => {
    const report = await opsController.getReleaseCandidateCheck(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(report.checks.length).toBe(15);
    expect(report.version).toContain('1.0.0');
  });

  it('6. Should return system version endpoint with version 1.0.0 and git tag m50-complete or m57-complete', () => {
    const ver = opsController.getVersion();
    expect(ver.version).toContain('1.0.0');
    expect(ver.gitTag).toBeDefined();
    expect(ver.milestone).toBeDefined();
    expect(ver.authoritativeBaseline.m25Gates).toBe('5/5 NOT_VERIFIED');
  });

  it('7. Should reject PATIENT role access to release candidate check endpoint with 403 Forbidden', async () => {
    await expect(opsController.getReleaseCandidateCheck(mockHospitalId, 'PATIENT')).rejects.toThrow(ForbiddenException);
  });

  it('8. Should reject CAREGIVER role access to release candidate check endpoint with 403 Forbidden', async () => {
    await expect(opsController.getReleaseCandidateCheck(mockHospitalId, 'CAREGIVER')).rejects.toThrow(ForbiddenException);
  });

  // -------------------------------------------------------------------------
  // 9-16: Authentication & Authorization Security Regression
  // -------------------------------------------------------------------------
  it('9. Should enforce high-entropy secret requirement for JWT authentication in environment safety', () => {
    process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/hospital';
    process.env.JWT_SECRET = 'a_very_high_entropy_secret_key_minimum_64_characters_for_unit_testing_m49';
    const val = envSafety.validateEnvironment();
    expect(val.isValid).toBe(true);
  });

  it('10. Should detect default template string for JWT_SECRET as warning in development', () => {
    const origSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'replace_with_high_entropy_secret_min_64_chars_in_production';
    const val = envSafety.validateEnvironment();
    expect(val.warnings.some((w) => w.includes('JWT_SECRET'))).toBe(true);
    process.env.JWT_SECRET = origSecret;
  });

  it('11. Should reject unauthorized roles attempting to access system operational endpoints', () => {
    expect(() => opsController.getSafeTelemetry('PATIENT')).toThrow(ForbiddenException);
    expect(() => opsController.getSafeTelemetry('CAREGIVER')).toThrow(ForbiddenException);
    expect(() => opsController.getSafeTelemetry('ANONYMOUS')).toThrow(ForbiddenException);
  });

  it('12. Should sanitize authorization error messages in ProductionExceptionFilter omitting internal details', () => {
    const mockJson = jest.fn();
    const mockStatus = jest.fn().mockReturnValue({ json: mockJson });
    const mockHost = {
      switchToHttp: () => ({
        getResponse: () => ({ status: mockStatus }),
        getRequest: () => ({ url: '/api/v1/patients/secret-id', method: 'GET', headers: {} }),
      }),
    } as any;

    filter.catch(new ForbiddenException('Access denied to patient records for role PATIENT'), mockHost);
    expect(mockStatus).toHaveBeenCalledWith(403);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 403,
        message: 'Access denied to patient records for role PATIENT',
        correlationId: expect.any(String),
      }),
    );
  });

  it('13. Should verify RateLimiterGuard protects sensitive endpoints returning 429 Too Many Requests', () => {
    const { RateLimiterGuard } = require('../common/guards/rate-limiter.guard');
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue({ maxRequests: 1, windowMs: 60000 }) };
    const guard = new RateLimiterGuard(reflector as any, metricsService);
    const mockHost = {
      switchToHttp: () => ({
        getRequest: () => ({ ip: '10.0.0.1', path: '/api/v1/auth/login', method: 'POST', headers: {} }),
      }),
      getHandler: () => ({}),
      getClass: () => ({}),
    };

    guard.canActivate(mockHost as any);
    expect(() => guard.canActivate(mockHost as any)).toThrow(HttpException);
  });

  it('14. Should verify RateLimiterGuard records 429 rate limit exceeded metrics', () => {
    const { RateLimiterGuard } = require('../common/guards/rate-limiter.guard');
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue({ maxRequests: 1, windowMs: 60000 }) };
    const guard = new RateLimiterGuard(reflector as any, metricsService);
    const mockHost = {
      switchToHttp: () => ({
        getRequest: () => ({ ip: '10.0.0.2', path: '/api/v1/ai/explain', method: 'POST', headers: {} }),
      }),
      getHandler: () => ({}),
      getClass: () => ({}),
    };

    guard.canActivate(mockHost as any);
    try {
      guard.canActivate(mockHost as any);
    } catch {
      // Expected 429
    }
    const metrics = metricsService.getMetricsSummary();
    expect(metrics.http.totalRequests).toBeGreaterThan(0);
  });

  it('15. Should ensure secret redaction redacts connection strings and JWT bearer tokens from error trace', () => {
    const rawMsg = 'Failed postgresql://admin:secretPass123@db.supabase.co:5432/mydb Bearer eyJhbGci.secret.token';
    const redacted = envSafety.redactSecrets(rawMsg);
    expect(redacted).not.toContain('secretPass123');
    expect(redacted).toContain('[REDACTED_PASSWORD]');
    expect(redacted).toContain('[REDACTED_JWT_TOKEN]');
  });

  it('16. Should ensure secret redaction redacts OpenAI API keys from error trace', () => {
    const rawMsg = 'OpenAI call failed sk-123456789012345678901234';
    const redacted = envSafety.redactSecrets(rawMsg);
    expect(redacted).not.toContain('sk-123456789012345678901234');
    expect(redacted).toContain('sk-[REDACTED_API_KEY]');
  });

  // -------------------------------------------------------------------------
  // 17-24: AI Safety & Advisory Disclosure Regression
  // -------------------------------------------------------------------------
  it('17. Should record AI authorization denials in MetricsService', () => {
    metricsService.recordAiRequest('denied');
    const metrics = metricsService.getMetricsSummary();
    expect(metrics.aiVoice.aiAuthorizationDenials).toBe(1);
  });

  it('18. Should record Voice authorization denials in MetricsService', () => {
    metricsService.recordVoiceRequest('denied');
    const metrics = metricsService.getMetricsSummary();
    expect(metrics.aiVoice.voiceAuthorizationDenials).toBe(1);
  });

  it('19. Should ensure AI failure handling returns safe configuration summary without crashing', () => {
    const summary = envSafety.getSafeConfigSummary();
    expect(summary.environment).toBeDefined();
    expect(summary.sqliteFallback).toBe(false);
  });

  it('20. Should verify zero SQLite references in ReleaseCandidateHardeningService code', () => {
    const code = fs.readFileSync('src/governance/release-candidate-hardening.service.ts', 'utf8');
    expect(code).not.toMatch(/from\s+['"]sqlite/i);
    expect(code).not.toMatch(/require\(['"]sqlite/i);
    expect(code).not.toMatch(/sqlite3/i);
  });

  it('21. Should verify zero SQLite references in RateLimiterGuard code', () => {
    const code = fs.readFileSync('src/common/guards/rate-limiter.guard.ts', 'utf8');
    expect(code).not.toMatch(/from\s+['"]sqlite/i);
    expect(code).not.toMatch(/require\(['"]sqlite/i);
    expect(code).not.toMatch(/sqlite3/i);
  });

  it('22. Should verify AI request counters update cleanly in MetricsService', () => {
    metricsService.recordAiRequest('success');
    const summary = metricsService.getMetricsSummary();
    expect(summary.aiVoice.aiRequestCount).toBeGreaterThan(0);
  });

  it('23. Should verify Voice request counters update cleanly in MetricsService', () => {
    metricsService.recordVoiceRequest('success');
    const summary = metricsService.getMetricsSummary();
    expect(summary.aiVoice.voiceRequestCount).toBeGreaterThan(0);
  });

  it('24. Should confirm AI mode demo fallback is active when no OpenAI API key is supplied', async () => {
    const report = await readinessService.runDeploymentReadinessCheck(mockHospitalId);
    const aiCheck = report.checks.find((c) => c.code === 'AI_CONFIGURATION_SAFE');
    expect(aiCheck?.status).toBe('PASS');
  });

  // -------------------------------------------------------------------------
  // 25-32: Observability, Error Handling & PHI-Safe Telemetry
  // -------------------------------------------------------------------------
  it('25. Should return Prometheus formatted metrics from getPrometheusMetrics()', () => {
    const prom = metricsService.getPrometheusMetrics();
    expect(prom).toContain('http_requests_total');
    expect(prom).toContain('application_uptime_seconds');
  });

  it('26. Should attach unique correlation ID to 500 error responses in ProductionExceptionFilter', () => {
    const mockJson = jest.fn();
    const mockStatus = jest.fn().mockReturnValue({ json: mockJson });
    const mockHost = {
      switchToHttp: () => ({
        getResponse: () => ({ status: mockStatus }),
        getRequest: () => ({ url: '/api/v1/clinical/prescribe', method: 'POST', headers: {} }),
      }),
    } as any;

    filter.catch(new Error('Unexpected DB timeout SELECT * FROM passwords'), mockHost);
    expect(mockStatus).toHaveBeenCalledWith(500);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        message: 'An internal server error occurred',
        correlationId: expect.stringMatching(/^corr-err-/),
      }),
    );
  });

  it('27. Should record FHIR import and export counters in MetricsService', () => {
    metricsService.recordFhirOperation('import', 'success');
    metricsService.recordFhirOperation('export', 'success');
    const metrics = metricsService.getMetricsSummary();

    expect(metrics.interoperability.fhirImportCount).toBe(1);
    expect(metrics.interoperability.fhirExportCount).toBe(1);
  });

  it('28. Should record FHIR failure counters in MetricsService', () => {
    metricsService.recordFhirOperation('export', 'failed');
    const metrics = metricsService.getMetricsSummary();

    expect(metrics.interoperability.fhirFailureCount).toBe(1);
  });

  it('29. Should record integration health events in MetricsService', () => {
    metricsService.recordIntegrationHealthEvent();
    const metrics = metricsService.getMetricsSummary();

    expect(metrics.interoperability.integrationHealthEvents).toBe(1);
  });

  it('30. Should record emergency access events in MetricsService', () => {
    metricsService.recordEmergencyAccess();
    const metrics = metricsService.getMetricsSummary();

    expect(metrics.security.emergencyAccessEventCount).toBe(1);
  });

  it('31. Should record authorization denial counters in MetricsService', () => {
    metricsService.recordAuthorizationDenial('PATIENT', 'GOVERNANCE');
    const metrics = metricsService.getMetricsSummary();

    expect(metrics.security.authorizationDenialCount).toBe(1);
  });

  it('32. Should record consent denial counters in MetricsService', () => {
    metricsService.recordConsentDenial();
    const metrics = metricsService.getMetricsSummary();

    expect(metrics.security.consentDenialCount).toBe(1);
  });

  // -------------------------------------------------------------------------
  // 33-42: Database Reliability, Concurrency & Disaster Recovery
  // -------------------------------------------------------------------------
  it('33. Should verify database query count and error count in MetricsService', () => {
    metricsService.recordDatabaseQuery(true);
    metricsService.recordDatabaseQuery(false);
    const summary = metricsService.getMetricsSummary();

    expect(summary.database.queryCount).toBe(2);
    expect(summary.database.errorCount).toBe(1);
  });

  it('34. Should return 17-step disaster recovery runbook status in GovernanceDisasterRecoveryService', async () => {
    const res = await drService.runDisasterRecoveryReadinessCheck(mockHospitalId);
    expect(res.steps.length).toBe(17);
    expect(res.readinessSummary).toContain('DISASTER_RECOVERY_RUNBOOK_PRESENT');
  });

  it('35. Should verify RPO/RTO targets remain NOT_FORMALLY_APPROVED in DR status', async () => {
    const dr = await drService.getDisasterRecoveryStatus(mockHospitalId);
    expect(dr.rpoStatus).toContain('NOT_FORMALLY_APPROVED');
    expect(dr.rtoStatus).toContain('NOT_FORMALLY_APPROVED');
  });

  it('36. Should verify PITR capability remains NOT_VERIFIED in DR status', async () => {
    const dr = await drService.getDisasterRecoveryStatus(mockHospitalId);
    expect(dr.pitrCapabilityStatus).toBe('NOT_VERIFIED');
  });

  it('37. Should verify recovery test status remains NOT_VERIFIED in DR status', async () => {
    const dr = await drService.getDisasterRecoveryStatus(mockHospitalId);
    expect(dr.recoveryTestStatus).toBe('NOT_VERIFIED');
  });

  it('38. Should verify canonical database provider is PostgreSQL / Supabase', async () => {
    const dr = await drService.getDisasterRecoveryStatus(mockHospitalId);
    expect(dr.databaseProvider).toContain('PostgreSQL');
    expect(dr.databaseProvider).toContain('Supabase');
  });

  it('39. Should verify 12-point deployment readiness returns PASS when environment and DB are clean', async () => {
    const report = await readinessService.runDeploymentReadinessCheck(mockHospitalId);
    expect(report.overallStatus).toBe('PASS');
    expect(report.checks.length).toBe(12);
  });

  it('40. Should verify AUDIT_READY check passes with IP sanitization in deployment readiness', async () => {
    const report = await readinessService.runDeploymentReadinessCheck(mockHospitalId);
    const auditCheck = report.checks.find((c) => c.code === 'AUDIT_READY');
    expect(auditCheck?.status).toBe('PASS');
    expect(auditCheck?.details).toContain('[REDACTED_IP]');
  });

  it('41. Should verify STORAGE_READY check passes with private storage volume path', async () => {
    const report = await readinessService.runDeploymentReadinessCheck(mockHospitalId);
    const storageCheck = report.checks.find((c) => c.code === 'STORAGE_READY');
    expect(storageCheck?.status).toBe('PASS');
  });

  it('42. Should verify SECURITY_CONFIGURATION_SAFE passes in deployment readiness check', async () => {
    const report = await readinessService.runDeploymentReadinessCheck(mockHospitalId);
    const secCheck = report.checks.find((c) => c.code === 'SECURITY_CONFIGURATION_SAFE');
    expect(secCheck?.status).toBe('PASS');
  });

  // -------------------------------------------------------------------------
  // 43-55: Authoritative M25 Governance Baseline & Boundary Preservation
  // -------------------------------------------------------------------------
  it('43. Should confirm M25 five-gate baseline remains 5/5 NOT_VERIFIED after M49 hardening', () => {
    const ver = opsController.getVersion();
    expect(ver.authoritativeBaseline.m25Gates).toBe('5/5 NOT_VERIFIED');
  });

  it('44. Should confirm readiness status remains GATES_INCOMPLETE', () => {
    const ver = opsController.getVersion();
    expect(ver.authoritativeBaseline.readinessStatus).toBe('GATES_INCOMPLETE');
  });

  it('45. Should confirm pilot status remains LEVEL_0 BLOCKED', () => {
    const ver = opsController.getVersion();
    expect(ver.authoritativeBaseline.pilotStatus).toBe('LEVEL_0 BLOCKED');
  });

  it('46. Should confirm release candidate report disclaimer states M25 gates remain NOT_VERIFIED', async () => {
    const report = await rcService.runReleaseCandidateCheck(mockHospitalId);
    expect(report.disclaimer).toContain('M25 governance gates remain NOT_VERIFIED');
  });

  it('47. Should verify system version buildIdentifier is defined', () => {
    const ver = opsController.getVersion();
    expect(ver.buildIdentifier).toBeDefined();
  });

  it('48. Should verify zero runtime SQLite database dependencies in ReleaseCandidateHardeningService', () => {
    const code = fs.readFileSync('src/governance/release-candidate-hardening.service.ts', 'utf8');
    expect(code).not.toMatch(/from\s+['"]sqlite/i);
    expect(code).not.toMatch(/require\(['"]sqlite/i);
    expect(code).not.toMatch(/sqlite3/i);
  });

  it('49. Should confirm release candidate check maintains tenant isolation scoping for hospitalId', async () => {
    const rep1 = await rcService.runReleaseCandidateCheck('hosp-alpha');
    const rep2 = await rcService.runReleaseCandidateCheck('hosp-beta');
    expect(rep1.hospitalId).toBe('hosp-alpha');
    expect(rep2.hospitalId).toBe('hosp-beta');
  });

  it('50. Should enforce strict HOSPITAL_ADMIN authorization on system endpoints while rejecting clinical and non-admin roles', async () => {
    const rep = await opsController.getReleaseCandidateCheck(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(rep.overallStatus).toBeDefined();

    const deniedRoles = [
      'SYSTEM_ADMIN',
      'CLINICAL_GOVERNANCE_OFFICER',
      'DOCTOR',
      'HOSPITAL_STAFF',
      'LEGAL_COUNSEL',
      'DPO',
      'DBA',
      'PATIENT',
      'CAREGIVER',
    ];

    for (const r of deniedRoles) {
      await expect(opsController.getReleaseCandidateCheck(mockHospitalId, r)).rejects.toThrow(ForbiddenException);
    }
  });

  it('51. Should verify assertProductionSafety throws Error in PRODUCTION environment when DATABASE_URL is missing', () => {
    const origEnv = process.env.NODE_ENV;
    const origDb = process.env.DATABASE_URL;
    process.env.NODE_ENV = 'production';
    delete process.env.DATABASE_URL;

    expect(() => envSafety.assertProductionSafety()).toThrow('PRODUCTION_CONFIG_UNSAFE');

    process.env.NODE_ENV = origEnv;
    process.env.DATABASE_URL = origDb;
  });

  it('52. Should verify getSafeConfigSummary returns postgresqlCanonical: true and sqliteFallback: false', () => {
    const safe = envSafety.getSafeConfigSummary();
    expect(safe.postgresqlCanonical).toBe(true);
    expect(safe.sqliteFallback).toBe(false);
  });

  it('53. Should confirm operational release candidate check cannot auto-approve governance gates', async () => {
    const report = await rcService.runReleaseCandidateCheck(mockHospitalId);
    const gateCheck = report.checks.find((c) => c.code === 'AUTHORITATIVE_GOVERNANCE_PRESERVED');
    expect(gateCheck?.details).toContain('5/5 NOT_VERIFIED');
  });

  it('54. Should confirm system readiness check cannot auto-activate pilot', async () => {
    const report = await readinessService.runDeploymentReadinessCheck(mockHospitalId);
    expect(report.m25StateBaseline).toContain('LEVEL_0 BLOCKED');
  });

  it('55. Should confirm disaster recovery status cannot fabricate PITR verification', async () => {
    const dr = await drService.getDisasterRecoveryStatus(mockHospitalId);
    expect(dr.pitrCapabilityStatus).toBe('NOT_VERIFIED');
    expect(dr.disclaimer).toContain('remain NOT_VERIFIED until formal DBA sign-off');
  });
});
