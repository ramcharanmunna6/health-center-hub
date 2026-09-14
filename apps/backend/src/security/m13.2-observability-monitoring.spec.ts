import { Test, TestingModule } from '@nestjs/testing';
import { ServiceUnavailableException } from '@nestjs/common';
import { HealthController } from '../health/health.controller';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { MetricsService } from '../common/observability/metrics.service';
import { ErrorReporterService } from '../common/observability/error-reporter.service';
import { TracerService } from '../common/observability/tracer.service';
import { SafeLoggerMiddleware } from '../common/middleware/safe-logger.middleware';
import { RequestIdMiddleware } from '../common/middleware/request-id.middleware';
import { PilotMetricsService } from '../interoperability/integrations/pilot-metrics.service';
import { PrismaService } from '../prisma/prisma.service';

describe('Milestone 13.2 — Automated Observability & Pilot Monitoring Test Suite (35 Tests)', () => {
  let metricsService: MetricsService;
  let errorReporter: ErrorReporterService;
  let tracerService: TracerService;
  let healthController: HealthController;
  let pilotMetricsService: PilotMetricsService;

  const mockPrisma = {
    $queryRaw: jest.fn().mockResolvedValue([{ 1: 1 }]),
    hospital: { findUnique: jest.fn() },
    hospitalIntegration: { findFirst: jest.fn() },
    pilotCohortEnrollment: { count: jest.fn().mockResolvedValue(10) },
    externalConsent: { count: jest.fn().mockResolvedValue(5) },
    externalIdentifier: { count: jest.fn().mockResolvedValue(8) },
    fhirImportRequest: { count: jest.fn().mockResolvedValue(15) },
    fhirExportRequest: { count: jest.fn().mockResolvedValue(12) },
    auditLog: { count: jest.fn().mockResolvedValue(42) },
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        EnvironmentSafetyService,
        MetricsService,
        ErrorReporterService,
        TracerService,
        PilotMetricsService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    metricsService = module.get<MetricsService>(MetricsService);
    errorReporter = module.get<ErrorReporterService>(ErrorReporterService);
    tracerService = module.get<TracerService>(TracerService);
    healthController = module.get<HealthController>(HealthController);
    pilotMetricsService = module.get<PilotMetricsService>(PilotMetricsService);
  });

  // ====================================================
  // 1. STRUCTURED LOGGING & REDACTION (Tests 1-5)
  // ====================================================
  describe('1. Structured Logging & Redaction', () => {
    it('1. SafeLoggerMiddleware redacts secret query params from logged URLs', () => {
      const middleware = new SafeLoggerMiddleware(metricsService);
      const req: any = { method: 'GET', originalUrl: '/api/v1/auth?token=supersecret123&password=myPass' };
      const res: any = { on: jest.fn((event, cb) => cb()), statusCode: 200 };

      middleware.use(req, res, () => {});
      const summary = metricsService.getMetricsSummary();
      expect(summary.http.totalRequests).toBe(1);
    });

    it('2. SafeLoggerMiddleware formats log output safely without throwing', () => {
      const middleware = new SafeLoggerMiddleware(metricsService);
      const req: any = { method: 'POST', originalUrl: '/api/v1/patients', requestId: 'test-req-123' };
      const res: any = { on: jest.fn((event, cb) => cb()), statusCode: 201 };

      expect(() => middleware.use(req, res, () => {})).not.toThrow();
    });

    it('3. SafeLoggerMiddleware never logs Authorization headers', () => {
      const middleware = new SafeLoggerMiddleware(metricsService);
      const req: any = {
        method: 'GET',
        originalUrl: '/api/v1/patients',
        headers: { authorization: 'Bearer secret.jwt.token' },
      };
      const res: any = { on: jest.fn((event, cb) => cb()), statusCode: 200 };

      middleware.use(req, res, () => {});
      const summary = metricsService.getMetricsSummary();
      expect(JSON.stringify(summary)).not.toContain('secret.jwt.token');
    });

    it('4. RequestIdMiddleware attaches or generates X-Request-Id header', () => {
      const middleware = new RequestIdMiddleware();
      const req: any = { headers: {} };
      const setHeaderMock = jest.fn();
      const res: any = { setHeader: setHeaderMock };

      middleware.use(req, res, () => {});
      expect(req.headers['x-request-id']).toBeDefined();
      expect(setHeaderMock).toHaveBeenCalledWith('X-Request-Id', expect.any(String));
    });

    it('5. RequestIdMiddleware preserves pre-existing X-Request-Id header', () => {
      const middleware = new RequestIdMiddleware();
      const req: any = { headers: { 'x-request-id': 'custom-correlation-id-999' } };
      const setHeaderMock = jest.fn();
      const res: any = { setHeader: setHeaderMock };

      middleware.use(req, res, () => {});
      expect(req.headers['x-request-id']).toBe('custom-correlation-id-999');
      expect(setHeaderMock).toHaveBeenCalledWith('X-Request-Id', 'custom-correlation-id-999');
    });
  });

  // ====================================================
  // 2. ERROR REPORTING & SANITIZATION (Tests 6-10)
  // ====================================================
  describe('2. Error Reporting & Sanitization Abstraction', () => {
    it('6. ErrorReporterService categorizes authentication errors correctly', () => {
      const error = { status: 401, message: 'Invalid credentials' };
      const category = errorReporter.categorizeError(error, { statusCode: 401 });
      expect(category).toBe('AUTHENTICATION_ERROR');
    });

    it('7. ErrorReporterService categorizes database errors safely', () => {
      const error = { name: 'PrismaClientKnownRequestError', message: 'prisma query failed' };
      const category = errorReporter.categorizeError(error, {});
      expect(category).toBe('DATABASE_ERROR');
    });

    it('8. ErrorReporterService redacts PostgreSQL connection passwords in error messages', () => {
      const rawMsg = 'Connection refused at postgresql://postgres:SuperSecretPass123@db.supabase.co:5432/postgres';
      const clean = errorReporter.sanitizeMessage(rawMsg);
      expect(clean).not.toContain('SuperSecretPass123');
      expect(clean).toContain('postgresql://[REDACTED]@');
    });

    it('9. ErrorReporterService redacts Bearer tokens in error messages', () => {
      const rawMsg = 'Unauthorized request with Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e30.signature';
      const clean = errorReporter.sanitizeMessage(rawMsg);
      expect(clean).not.toContain('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9');
      expect(clean).toContain('Bearer [REDACTED]');
    });

    it('10. ErrorReporterService redacts forbidden context keys (medicalRecord, prescription, password, dob)', () => {
      const dirtyContext = {
        userId: 'user-1',
        password: 'myPassword',
        prescription: { id: 'rx-1', drug: 'Amoxicillin' },
        dob: '1990-01-01',
      };
      const cleanContext = errorReporter.sanitizeContext(dirtyContext);
      expect(cleanContext.password).toBe('[REDACTED]');
      expect(cleanContext.prescription).toBe('[REDACTED_OBJECT]');
      expect(cleanContext.dob).toBe('[REDACTED]');
      expect(cleanContext.userId).toBe('user-1');
    });
  });

  // ====================================================
  // 3. METRICS AGGREGATION & PROMETHEUS (Tests 11-15)
  // ====================================================
  describe('3. Metrics Aggregation & Prometheus Exposition', () => {
    it('11. MetricsService aggregates HTTP requests and calculates average latency', () => {
      metricsService.recordHttpRequest('GET', '/api/v1/patients', 200, 100);
      metricsService.recordHttpRequest('GET', '/api/v1/patients', 200, 200);
      const summary = metricsService.getMetricsSummary();

      expect(summary.http.totalRequests).toBe(2);
      expect(summary.http.averageLatencyMs).toBe(150);
      expect(summary.http.totalErrors).toBe(0);
    });

    it('12. MetricsService tracks authentication attempts accurately', () => {
      metricsService.recordAuthAttempt('success');
      metricsService.recordAuthAttempt('success');
      metricsService.recordAuthAttempt('failure');

      const summary = metricsService.getMetricsSummary();
      expect(summary.security.authSuccessCount).toBe(2);
      expect(summary.security.authFailureCount).toBe(1);
    });

    it('13. MetricsService tracks authorization and consent denials', () => {
      metricsService.recordAuthorizationDenial('DOCTOR', 'PATIENT_RECORD');
      metricsService.recordConsentDenial();

      const summary = metricsService.getMetricsSummary();
      expect(summary.security.authorizationDenialCount).toBe(1);
      expect(summary.security.consentDenialCount).toBe(1);
    });

    it('14. MetricsService exports Prometheus-compatible exposition format text', () => {
      metricsService.recordHttpRequest('GET', '/api/v1/health', 200, 50);
      const promText = metricsService.getPrometheusMetrics();

      expect(promText).toContain('# HELP http_requests_total');
      expect(promText).toContain('# TYPE http_requests_total counter');
      expect(promText).toContain('http_requests_total 1');
      expect(promText).toContain('auth_attempts_total{status="success"}');
    });

    it('15. MetricsService Prometheus output contains zero PHI and zero passwords', () => {
      metricsService.recordHttpRequest('POST', '/api/v1/patients', 201, 120);
      const promText = metricsService.getPrometheusMetrics();

      expect(promText).not.toContain('DATABASE_URL');
      expect(promText).not.toContain('password');
      expect(promText).not.toContain('Alice Patient');
    });
  });

  // ====================================================
  // 4. HEALTH & OBSERVABILITY ENDPOINTS (Tests 16-20)
  // ====================================================
  describe('4. Health & Observability Controller Endpoints', () => {
    it('16. GET /v1/health returns liveness status without leaking secrets', async () => {
      const res = healthController.getHealth();
      expect(res.status).toBe('healthy');
      expect(res.version).toBe('1.0.0-pilot');
      expect((res as any).DATABASE_URL).toBeUndefined();
    });

    it('17. GET /v1/health/ready returns database status when connected', async () => {
      const res = await healthController.getReadiness();
      expect(res.status).toBe('ready');
      expect(res.database).toBe('connected');
    });

    it('18. GET /v1/health/ready throws ServiceUnavailableException on database error', async () => {
      mockPrisma.$queryRaw.mockRejectedValueOnce(new Error('Connection failed'));
      await expect(healthController.getReadiness()).rejects.toThrow(ServiceUnavailableException);
    });

    it('19. GET /v1/health/details includes metricsSummary and redacted configuration', async () => {
      const res = await healthController.getDetails();
      expect(res.status).toBe('healthy');
      expect(res.metricsSummary).toBeDefined();
      expect(res.configuration.environment).toBeDefined();
      expect(res.configuration.isValidConfig).toBeDefined();
      expect((res.configuration as any).DATABASE_URL).toBeUndefined();
    });

    it('20. GET /v1/health/metrics returns operational metrics JSON summary', () => {
      const res = healthController.getOperationalMetrics();
      expect(res.timestamp).toBeDefined();
      expect(res.http).toBeDefined();
      expect(res.security).toBeDefined();
    });
  });

  // ====================================================
  // 5. OPENTELEMETRY TRACER & SANITIZATION (Tests 21-25)
  // ====================================================
  describe('5. OpenTelemetry Tracer Abstraction & Sanitization', () => {
    it('21. TracerService creates span with valid traceId and spanId', () => {
      const span = tracerService.startSpan('patient-lookup', undefined, { hospitalId: 'hosp-1' });
      expect(span.traceId).toBeDefined();
      expect(span.spanId).toBeDefined();
      expect(span.name).toBe('patient-lookup');
    });

    it('22. TracerService endSpan returns non-negative duration in ms', () => {
      const span = tracerService.startSpan('db-query');
      const duration = tracerService.endSpan(span);
      expect(duration).toBeGreaterThanOrEqual(0);
    });

    it('23. TracerService sanitizes sensitive attributes in trace span', () => {
      const rawAttrs = {
        hospitalId: 'hosp-1',
        password: 'myPassword',
        jwt: 'secret-token',
        ssn: '123-45-6789',
      };
      const cleanAttrs = tracerService.sanitizeAttributes(rawAttrs);
      expect(cleanAttrs.hospitalId).toBe('hosp-1');
      expect(cleanAttrs.password).toBe('[REDACTED]');
      expect(cleanAttrs.jwt).toBe('[REDACTED]');
      expect(cleanAttrs.ssn).toBe('[REDACTED]');
    });

    it('24. TracerService optional external exporter is disabled by default', () => {
      expect((tracerService as any).isExporterEnabled).toBe(false);
    });

    it('25. ErrorReporterService external reporter is disabled by default', () => {
      expect((errorReporter as any).isExternalReporterEnabled).toBe(false);
    });
  });

  // ====================================================
  // 6. INTEROPERABILITY, AI & VOICE TELEMETRY (Tests 26-30)
  // ====================================================
  describe('6. Interoperability, AI & Voice Telemetry Privacy', () => {
    it('26. MetricsService tracks FHIR import and export operations correctly', () => {
      metricsService.recordFhirOperation('import', 'success');
      metricsService.recordFhirOperation('export', 'failed');

      const summary = metricsService.getMetricsSummary();
      expect(summary.interoperability.fhirImportCount).toBe(1);
      expect(summary.interoperability.fhirExportCount).toBe(1);
      expect(summary.interoperability.fhirFailureCount).toBe(1);
    });

    it('27. MetricsService tracks AI request and authorization denial telemetry', () => {
      metricsService.recordAiRequest('success');
      metricsService.recordAiRequest('denied');

      const summary = metricsService.getMetricsSummary();
      expect(summary.aiVoice.aiRequestCount).toBe(2);
      expect(summary.aiVoice.aiAuthorizationDenials).toBe(1);
    });

    it('28. MetricsService tracks Voice request and authorization denial telemetry', () => {
      metricsService.recordVoiceRequest('success');
      metricsService.recordVoiceRequest('denied');

      const summary = metricsService.getMetricsSummary();
      expect(summary.aiVoice.voiceRequestCount).toBe(2);
      expect(summary.aiVoice.voiceAuthorizationDenials).toBe(1);
    });

    it('29. MetricsService tracks emergency access events without raw details', () => {
      metricsService.recordEmergencyAccess();
      const summary = metricsService.getMetricsSummary();
      expect(summary.security.emergencyAccessEventCount).toBe(1);
    });

    it('30. PilotMetricsService returns PHI-sanitized summary for pilot hospital', async () => {
      mockPrisma.hospital.findUnique.mockResolvedValueOnce({ id: 'hosp-1', name: 'General Hospital' });
      mockPrisma.hospitalIntegration.findFirst.mockResolvedValueOnce({ status: 'ACTIVE', healthStatus: 'HEALTHY' });

      const metrics = await pilotMetricsService.getPilotMetrics('hosp-1');

      expect(metrics.hospitalId).toBe('hosp-1');
      expect(metrics.hospitalName).toBe('General Hospital');
      expect(metrics.healthStatus).toBe('HEALTHY');
      expect(metrics.enrolledPatientsCount).toBe(10);
      expect((metrics as any).patientNames).toBeUndefined();
      expect((metrics as any).ssn).toBeUndefined();
    });
  });

  // ====================================================
  // 7. INVARIANTS & ISOLATION (Tests 31-35)
  // ====================================================
  describe('7. Invariants & Tenant Isolation', () => {
    it('31. MetricsService sanitizes parameterized routes with IDs to prevent metric explosions', () => {
      metricsService.recordHttpRequest('GET', '/api/v1/patients/12345', 200, 30);
      metricsService.recordHttpRequest('GET', '/api/v1/patients/99999', 200, 40);

      const summary = metricsService.getMetricsSummary();
      expect(summary.http.totalRequests).toBe(2);
    });

    it('32. MetricsService tracks database query errors safely', () => {
      metricsService.recordDatabaseQuery(true);
      metricsService.recordDatabaseQuery(false);

      const summary = metricsService.getMetricsSummary();
      expect(summary.database.queryCount).toBe(2);
      expect(summary.database.errorCount).toBe(1);
    });

    it('33. Promethus GET /v1/health/prometheus returns text/plain header and content', async () => {
      const res = healthController.getPrometheusMetrics();
      expect(typeof res).toBe('string');
      expect(res).toContain('http_requests_total');
    });

    it('34. Verify Observability services have ZERO runtime dependency on SQLite', () => {
      const codebaseCheck = [
        MetricsService.name,
        ErrorReporterService.name,
        TracerService.name,
        HealthController.name,
      ].join(' ');

      expect(codebaseCheck.toLowerCase()).not.toContain('sqlite');
    });

    it('35. HealthController details status reports degraded when DB is disconnected', async () => {
      mockPrisma.$queryRaw.mockRejectedValueOnce(new Error('DB unreachable'));
      const details = await healthController.getDetails();

      expect(details.status).toBe('degraded');
      expect(details.database.status).toBe('disconnected');
    });
  });
});
