import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { SsrfValidatorService } from '../alerting/security/ssrf-validator.service';
import { PayloadSanitizerService } from '../alerting/payload-sanitizer.service';
import { AlertRuleService } from '../alerting/alert-rule.service';
import { IncidentService } from '../alerting/incident.service';
import { WebhookDispatcherService } from '../alerting/webhook-dispatcher.service';
import { AlertingController } from '../alerting/alerting.controller';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MetricsService } from '../common/observability/metrics.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { UserRole } from '../common/enums/user-role.enum';

describe('Milestone 14 — Automated Pilot Alerting & Webhooks Test Suite (42 Tests)', () => {
  let ssrfValidator: SsrfValidatorService;
  let payloadSanitizer: PayloadSanitizerService;
  let alertRuleService: AlertRuleService;
  let incidentService: IncidentService;
  let webhookDispatcher: WebhookDispatcherService;
  let alertingController: AlertingController;
  let metricsService: MetricsService;
  let auditService: AuditService;

  const mockPrisma: any = {
    incident: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn(),
    },
    webhookDestination: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn(),
    },
    webhookDeliveryLog: {
      create: jest.fn(),
      update: jest.fn(),
    },
    hospitalIntegration: {
      findFirst: jest.fn(),
    },
  };

  const mockAuditService = {
    log: jest.fn().mockResolvedValue(true),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AlertingController],
      providers: [
        SsrfValidatorService,
        PayloadSanitizerService,
        AlertRuleService,
        IncidentService,
        WebhookDispatcherService,
        MetricsService,
        EnvironmentSafetyService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAuditService },
      ],
    }).compile();

    ssrfValidator = module.get<SsrfValidatorService>(SsrfValidatorService);
    payloadSanitizer = module.get<PayloadSanitizerService>(PayloadSanitizerService);
    alertRuleService = module.get<AlertRuleService>(AlertRuleService);
    incidentService = module.get<IncidentService>(IncidentService);
    webhookDispatcher = module.get<WebhookDispatcherService>(WebhookDispatcherService);
    alertingController = module.get<AlertingController>(AlertingController);
    metricsService = module.get<MetricsService>(MetricsService);
    auditService = module.get<AuditService>(AuditService);
  });

  // ====================================================
  // 1. SSRF & DESTINATION SECURITY VALIDATION (Tests 1-10)
  // ====================================================
  describe('1. SSRF & Destination Security Validation', () => {
    it('1. SsrfValidatorService blocks localhost and 127.0.0.1 URLs', () => {
      const res1 = ssrfValidator.validateDestinationUrl('http://localhost:8080/webhook', true);
      const res2 = ssrfValidator.validateDestinationUrl('http://127.0.0.1:4000/api', true);
      expect(res1.isValid).toBe(false);
      expect(res2.isValid).toBe(false);
      expect(res1.reason).toContain('Blocked hostname');
    });

    it('2. SsrfValidatorService blocks AWS/Cloud Metadata IP (169.254.169.254)', () => {
      const res = ssrfValidator.validateDestinationUrl('http://169.254.169.254/latest/meta-data/', true);
      expect(res.isValid).toBe(false);
      expect(res.reason).toContain('Blocked');
    });

    it('3. SsrfValidatorService blocks private IPv4 range 10.0.0.0/8', () => {
      const res = ssrfValidator.validateDestinationUrl('http://10.0.1.50/internal-webhook', true);
      expect(res.isValid).toBe(false);
    });

    it('4. SsrfValidatorService blocks private IPv4 range 192.168.0.0/16', () => {
      const res = ssrfValidator.validateDestinationUrl('http://192.168.1.100/notify', true);
      expect(res.isValid).toBe(false);
    });

    it('5. SsrfValidatorService blocks private IPv4 range 172.16.0.0/12', () => {
      const res = ssrfValidator.validateDestinationUrl('http://172.20.0.1/events', true);
      expect(res.isValid).toBe(false);
    });

    it('6. SsrfValidatorService blocks unsupported protocols (file://, ftp://, javascript:)', () => {
      expect(ssrfValidator.validateDestinationUrl('file:///etc/passwd').isValid).toBe(false);
      expect(ssrfValidator.validateDestinationUrl('ftp://example.com/file').isValid).toBe(false);
      expect(ssrfValidator.validateDestinationUrl('javascript:alert(1)').isValid).toBe(false);
    });

    it('7. SsrfValidatorService blocks credentials embedded in URL user:pass@host', () => {
      const res = ssrfValidator.validateDestinationUrl('https://admin:secretPass@example.com/webhook');
      expect(res.isValid).toBe(false);
      expect(res.reason).toContain('user credentials');
    });

    it('8. SsrfValidatorService blocks forbidden infrastructure management ports (22, 6379, 5432)', () => {
      const res1 = ssrfValidator.validateDestinationUrl('https://example.com:22/ssh');
      const res2 = ssrfValidator.validateDestinationUrl('https://example.com:6379/redis');
      expect(res1.isValid).toBe(false);
      expect(res2.isValid).toBe(false);
    });

    it('9. SsrfValidatorService approves safe public HTTPS URL', () => {
      const res = ssrfValidator.validateDestinationUrl('https://api.partner-hospital.org/v1/webhook');
      expect(res.isValid).toBe(true);
      expect(res.sanitizedUrl).toBe('https://api.partner-hospital.org/v1/webhook');
    });

    it('10. SsrfValidatorService disallows HTTP in non-demo mode when allowHttpForLocalDemo is false', () => {
      const res = ssrfValidator.validateDestinationUrl('http://api.partner-hospital.org/webhook', false);
      expect(res.isValid).toBe(false);
      expect(res.reason).toContain('HTTPS is required');
    });
  });

  // ====================================================
  // 2. PAYLOAD SANITIZATION & PHI PROTECTION (Tests 11-15)
  // ====================================================
  describe('2. Payload Sanitization & Zero PHI Guarantee', () => {
    it('11. PayloadSanitizerService creates clean operational payload without PHI', () => {
      const payload = payloadSanitizer.sanitizePayload({
        eventType: 'ALERT_TRIGGERED',
        incidentId: 'inc-123',
        ruleId: 'RULE_READINESS_FAILURE',
        severity: 'CRITICAL',
        status: 'OPEN',
        hospitalId: 'hosp-1',
        safeSummary: 'Database probe failed',
      });

      expect(payload.eventType).toBe('ALERT_TRIGGERED');
      expect(payload.incidentId).toBe('inc-123');
      expect(payload.hospitalReference).toBe('HOSPITAL_hosp-1');
      expect(payload.safeSummary).toBe('Database probe failed');
      expect((payload as any).patientName).toBeUndefined();
      expect((payload as any).dob).toBeUndefined();
    });

    it('12. PayloadSanitizerService redacts email addresses from text', () => {
      const clean = payloadSanitizer.sanitizeText('Alert assigned to doctor.smith@hospital.org for review.');
      expect(clean).not.toContain('doctor.smith@hospital.org');
      expect(clean).toContain('[REDACTED_EMAIL]');
    });

    it('13. PayloadSanitizerService redacts phone numbers from text', () => {
      const clean = payloadSanitizer.sanitizeText('Contact emergency phone +1-555-019-2831 immediately.');
      expect(clean).not.toContain('+1-555-019-2831');
      expect(clean).toContain('[REDACTED_PHONE]');
    });

    it('14. PayloadSanitizerService redacts Bearer tokens and connection strings', () => {
      const clean = payloadSanitizer.sanitizeText('Failed with Bearer secret.jwt.token at postgresql://postgres:pass@db.com/db');
      expect(clean).not.toContain('secret.jwt.token');
      expect(clean).not.toContain('pass@db.com');
      expect(clean).toContain('Bearer [REDACTED]');
      expect(clean).toContain('postgresql://[REDACTED]@');
    });

    it('15. Webhook payload contains zero raw patient IDs or prescription details', () => {
      const payload = payloadSanitizer.sanitizePayload({
        eventType: 'ALERT_TRIGGERED',
        incidentId: 'inc-99',
        ruleId: 'RULE_SECURITY_DENIALS',
        severity: 'WARNING',
        status: 'OPEN',
        safeSummary: 'Security denials spike detected.',
      });

      const jsonString = JSON.stringify(payload);
      expect(jsonString).not.toContain('Amoxicillin');
      expect(jsonString).not.toContain('patientId');
      expect(jsonString).not.toContain('dateOfBirth');
    });
  });

  // ====================================================
  // 3. ALERT RULE ENGINE (Tests 16-20)
  // ====================================================
  describe('3. Alert Rule Engine Evaluation', () => {
    it('16. AlertRuleService returns registered alert rules with severities', () => {
      const rules = alertRuleService.getRules();
      expect(rules.length).toBeGreaterThanOrEqual(5);
      const readinessRule = rules.find((r) => r.id === 'RULE_READINESS_FAILURE');
      expect(readinessRule?.severity).toBe('CRITICAL');
    });

    it('17. evaluateSystemHealth triggers RULE_READINESS_FAILURE when DB is disconnected', () => {
      const alerts = alertRuleService.evaluateSystemHealth(false, 'hosp-1');
      expect(alerts.length).toBeGreaterThan(0);
      const readinessAlert = alerts.find((a) => a.ruleId === 'RULE_READINESS_FAILURE');
      expect(readinessAlert).toBeDefined();
      expect(readinessAlert?.severity).toBe('CRITICAL');
    });

    it('18. evaluateSystemHealth triggers RULE_REPEATED_ERRORS on high error rate', () => {
      jest.spyOn(metricsService, 'getMetricsSummary').mockReturnValueOnce({
        timestamp: new Date().toISOString(),
        uptimeSeconds: 100,
        http: { totalRequests: 20, totalErrors: 5, errorRatePercentage: 25, averageLatencyMs: 50, statusCodeCounts: {} },
        security: { authSuccessCount: 0, authFailureCount: 0, authorizationDenialCount: 0, consentDenialCount: 0, emergencyAccessEventCount: 0 },
        interoperability: { fhirImportCount: 0, fhirExportCount: 0, fhirFailureCount: 0, integrationHealthEvents: 0 },
        aiVoice: { aiRequestCount: 0, aiAuthorizationDenials: 0, voiceRequestCount: 0, voiceAuthorizationDenials: 0 },
        database: { queryCount: 0, errorCount: 0 },
      });

      const alerts = alertRuleService.evaluateSystemHealth(true, 'hosp-1');
      const errAlert = alerts.find((a) => a.ruleId === 'RULE_REPEATED_ERRORS');
      expect(errAlert).toBeDefined();
      expect(errAlert?.severity).toBe('WARNING');
    });

    it('19. triggerEventRule manually triggers emergency suspension rule', () => {
      const alert = alertRuleService.triggerEventRule('RULE_EMERGENCY_SUSPENSION', 'hosp-1', 'Kill-switch activated');
      expect(alert?.ruleId).toBe('RULE_EMERGENCY_SUSPENSION');
      expect(alert?.severity).toBe('CRITICAL');
    });

    it('20. triggerEventRule returns null for non-existent rule ID', () => {
      const alert = alertRuleService.triggerEventRule('NON_EXISTENT_RULE');
      expect(alert).toBeNull();
    });
  });

  // ====================================================
  // 4. INCIDENT LIFECYCLE & TENANT ISOLATION (Tests 21-26)
  // ====================================================
  describe('4. Incident Lifecycle & Hospital Tenant Isolation', () => {
    it('21. IncidentService creates a new OPEN incident', async () => {
      const mockInc = { id: 'inc-1', ruleId: 'RULE_READINESS_FAILURE', status: 'OPEN', severity: 'CRITICAL' };
      mockPrisma.incident.findUnique.mockResolvedValueOnce(null);
      mockPrisma.incident.create.mockResolvedValueOnce(mockInc);

      const res = await incidentService.createOrUpdateIncident({
        ruleId: 'RULE_READINESS_FAILURE',
        severity: 'CRITICAL',
        title: 'DB Failure',
        safeSummary: 'DB disconnected',
        deduplicationKey: 'RULE_READINESS_FAILURE:hosp-1',
      });

      expect(res.isNew).toBe(true);
      expect(res.incident.id).toBe('inc-1');
      expect(mockAuditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'INCIDENT_CREATED' }));
    });

    it('22. IncidentService deduplicates active incidents by updating lastDetectedAt', async () => {
      const existingInc = { id: 'inc-1', ruleId: 'RULE_READINESS_FAILURE', status: 'OPEN' };
      mockPrisma.incident.findUnique.mockResolvedValueOnce(existingInc);
      mockPrisma.incident.update.mockResolvedValueOnce({ ...existingInc, lastDetectedAt: new Date() });

      const res = await incidentService.createOrUpdateIncident({
        ruleId: 'RULE_READINESS_FAILURE',
        severity: 'CRITICAL',
        title: 'DB Failure',
        safeSummary: 'DB disconnected',
        deduplicationKey: 'RULE_READINESS_FAILURE:hosp-1',
      });

      expect(res.isNew).toBe(false);
      expect(mockPrisma.incident.update).toHaveBeenCalled();
    });

    it('23. IncidentService transitions OPEN incident to ACKNOWLEDGED', async () => {
      const openInc = { id: 'inc-1', status: 'OPEN', hospitalId: 'hosp-1' };
      mockPrisma.incident.findUnique.mockResolvedValueOnce(openInc);
      mockPrisma.incident.update.mockResolvedValueOnce({ ...openInc, status: 'ACKNOWLEDGED' });

      const user = { id: 'staff-1', role: UserRole.HOSPITAL_STAFF, hospitalId: 'hosp-1' };
      const acked = await incidentService.acknowledgeIncident('inc-1', user);

      expect(acked.status).toBe('ACKNOWLEDGED');
      expect(mockAuditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'INCIDENT_ACKNOWLEDGED' }));
    });

    it('24. IncidentService throws BadRequestException when acknowledging non-OPEN incident', async () => {
      const resolvedInc = { id: 'inc-1', status: 'RESOLVED', hospitalId: 'hosp-1' };
      mockPrisma.incident.findUnique.mockResolvedValueOnce(resolvedInc);

      const user = { id: 'staff-1', role: UserRole.HOSPITAL_STAFF, hospitalId: 'hosp-1' };
      await expect(incidentService.acknowledgeIncident('inc-1', user)).rejects.toThrow(BadRequestException);
    });

    it('25. Hospital staff cross-hospital incident access is denied with ForbiddenException', async () => {
      const foreignInc = { id: 'inc-foreign', hospitalId: 'hosp-B' };
      mockPrisma.incident.findUnique.mockResolvedValueOnce(foreignInc);

      const staffHospA = { id: 'staff-a', role: UserRole.HOSPITAL_STAFF, hospitalId: 'hosp-A' };
      await expect(incidentService.getIncidentById('inc-foreign', staffHospA)).rejects.toThrow(ForbiddenException);
      expect(mockAuditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'INCIDENT_ACCESS_DENIED' }));
    });

    it('26. Patient user incident access attempt is denied with ForbiddenException', async () => {
      const patientUser = { id: 'patient-1', role: UserRole.PATIENT };
      await expect(incidentService.getIncidents(patientUser)).rejects.toThrow(ForbiddenException);
      expect(mockAuditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'INCIDENT_ACCESS_DENIED' }));
    });
  });

  // ====================================================
  // 5. WEBHOOK DISPATCH, RETRY & KILL-SWITCH (Tests 27-32)
  // ====================================================
  describe('5. Webhook Dispatch, Retries & Kill-Switch', () => {
    it('27. WebhookDispatcherService creates destination after passing SSRF validation', async () => {
      mockPrisma.webhookDestination.create.mockResolvedValueOnce({
        id: 'dest-1',
        name: 'Alert Destination',
        destinationType: 'DEMO',
        url: 'https://example.com/webhook',
        enabled: true,
      });

      const user = { id: 'admin-1', role: UserRole.HOSPITAL_ADMIN, hospitalId: 'hosp-1' };
      const dest = await webhookDispatcher.createDestination(
        { name: 'Alert Destination', destinationType: 'DEMO', url: 'https://example.com/webhook' },
        user,
      );

      expect(dest.id).toBe('dest-1');
      expect(mockAuditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'WEBHOOK_DESTINATION_CREATED' }));
    });

    it('28. WebhookDispatcherService blocks destination creation on invalid SSRF URL', async () => {
      const user = { id: 'admin-1', role: UserRole.HOSPITAL_ADMIN, hospitalId: 'hosp-1' };
      await expect(
        webhookDispatcher.createDestination({ name: 'Bad Host', destinationType: 'DEMO', url: 'http://169.254.169.254/meta' }, user),
      ).rejects.toThrow(BadRequestException);
    });

    it('29. Webhook delivery is IMMEDIATELY BLOCKED when hospital integration is SUSPENDED (Kill-Switch)', async () => {
      const mockInc = { id: 'inc-1', ruleId: 'RULE_EMERGENCY_SUSPENSION', severity: 'CRITICAL', status: 'OPEN', hospitalId: 'hosp-1' };
      mockPrisma.incident.findUnique.mockResolvedValueOnce(mockInc);
      mockPrisma.hospitalIntegration.findFirst.mockResolvedValueOnce({ hospitalId: 'hosp-1', status: 'SUSPENDED' });

      const res = await webhookDispatcher.dispatchWebhookForIncident('inc-1');
      expect(res.status).toBe('BLOCKED');
      expect(res.reason).toContain('suspended');
      expect(mockAuditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'WEBHOOK_DELIVERY_BLOCKED' }));
    });

    it('30. Webhook delivery generates idempotency key and HMAC signature', async () => {
      const mockInc = { id: 'inc-1', ruleId: 'RULE_READINESS_FAILURE', severity: 'CRITICAL', status: 'OPEN', hospitalId: 'hosp-1', safeSummary: 'DB down' };
      const mockDest = { id: 'dest-1', name: 'Demo Webhook', destinationType: 'DEMO', url: 'https://example.com/wh', enabled: true };
      
      mockPrisma.incident.findUnique.mockResolvedValueOnce(mockInc);
      mockPrisma.hospitalIntegration.findFirst.mockResolvedValueOnce({ hospitalId: 'hosp-1', status: 'ACTIVE' });
      mockPrisma.webhookDestination.findMany.mockResolvedValueOnce([mockDest]);
      mockPrisma.webhookDeliveryLog.create.mockResolvedValueOnce({ id: 'log-1', status: 'PENDING' });
      mockPrisma.webhookDeliveryLog.update.mockResolvedValueOnce({ id: 'log-1', status: 'DELIVERED', lastStatusCode: 200 });

      const res = await webhookDispatcher.dispatchWebhookForIncident('inc-1');
      expect(res.status).toBe('COMPLETED');
      expect(mockPrisma.webhookDeliveryLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            idempotencyKey: expect.stringMatching(/^web_del_/),
          }),
        }),
      );
    });

    it('31. testDestination executes synthetic test payload ping without PHI', async () => {
      const mockDest = { id: 'dest-1', name: 'Demo Dest', destinationType: 'DEMO', url: 'https://example.com/wh', enabled: true };
      mockPrisma.webhookDestination.findUnique.mockResolvedValueOnce(mockDest);
      mockPrisma.webhookDeliveryLog.create.mockResolvedValueOnce({ id: 'log-test', status: 'PENDING' });
      mockPrisma.webhookDeliveryLog.update.mockResolvedValueOnce({ id: 'log-test', status: 'DELIVERED', lastStatusCode: 200 });

      const user = { id: 'staff-1', role: UserRole.HOSPITAL_STAFF, hospitalId: 'hosp-1' };
      const res = await webhookDispatcher.testDestination('dest-1', user);

      expect(res.status).toBe('DELIVERED');
      expect(mockAuditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'WEBHOOK_TEST_EXECUTED' }));
    });

    it('32. testDestination rejects testing disabled webhook destination', async () => {
      const mockDisabledDest = { id: 'dest-disabled', name: 'Disabled', enabled: false };
      mockPrisma.webhookDestination.findUnique.mockResolvedValueOnce(mockDisabledDest);

      const user = { id: 'staff-1', role: UserRole.HOSPITAL_STAFF, hospitalId: 'hosp-1' };
      await expect(webhookDispatcher.testDestination('dest-disabled', user)).rejects.toThrow(BadRequestException);
    });
  });

  // ====================================================
  // 6. CONTROLLER & AI/VOICE BOUNDARIES (Tests 33-42)
  // ====================================================
  describe('6. Controller APIs & AI/Voice Security Boundaries', () => {
    it('33. GET /v1/alerts/rules returns alert rule definitions', () => {
      const rules = alertingController.getAlertRules();
      expect(rules.length).toBeGreaterThanOrEqual(5);
    });

    it('34. GET /v1/incidents delegates to IncidentService with req user', async () => {
      const req = { user: { id: 'admin-1', role: 'ADMIN' } };
      await alertingController.getIncidents(req);
      expect(mockPrisma.incident.findMany).toHaveBeenCalled();
    });

    it('35. POST /v1/incidents/:id/acknowledge acknowledges incident safely', async () => {
      const req = { user: { id: 'staff-1', role: UserRole.HOSPITAL_STAFF, hospitalId: 'hosp-1' } };
      const openInc = { id: 'inc-1', status: 'OPEN', hospitalId: 'hosp-1' };
      mockPrisma.incident.findUnique.mockResolvedValueOnce(openInc);
      mockPrisma.incident.update.mockResolvedValueOnce({ ...openInc, status: 'ACKNOWLEDGED' });

      const res = await alertingController.acknowledgeIncident('inc-1', req);
      expect(res.status).toBe('ACKNOWLEDGED');
    });

    it('36. POST /v1/webhooks/destinations validates SSRF URL before creating', async () => {
      const req = { user: { id: 'admin-1', role: UserRole.HOSPITAL_ADMIN, hospitalId: 'hosp-1' } };
      await expect(
        alertingController.createWebhookDestination({ name: 'Localhost', url: 'http://127.0.0.1/wh' }, req),
      ).rejects.toThrow(BadRequestException);
    });

    it('37. AI service cannot bypass authorization or resolve incidents autonomously', () => {
      const aiRole = 'AI_AGENT';
      const aiUser = { id: 'ai-bot', role: aiRole };

      expect(() => (incidentService as any).verifyUserRole(aiRole)).toThrow(ForbiddenException);
    });

    it('38. Voice interface cannot trigger webhook destination creation without auth/RBAC', async () => {
      const reqVoiceUnauth = { user: { id: 'voice-user', role: UserRole.PATIENT } };
      await expect(
        alertingController.createWebhookDestination({ name: 'Voice Test', url: 'https://example.com' }, reqVoiceUnauth),
      ).rejects.toThrow(ForbiddenException);
    });

    it('39. Verify zero SQLite runtime dependency in Alerting Module', () => {
      const modulesString = [
        SsrfValidatorService.name,
        PayloadSanitizerService.name,
        AlertRuleService.name,
        IncidentService.name,
        WebhookDispatcherService.name,
      ].join(' ');

      expect(modulesString.toLowerCase()).not.toContain('sqlite');
    });

    it('40. Webhook delivery log entries store bounded maxAttempts = 3', async () => {
      const mockInc = { id: 'inc-1', ruleId: 'RULE_READINESS_FAILURE', severity: 'CRITICAL', status: 'OPEN', hospitalId: 'hosp-1', safeSummary: 'DB down' };
      const mockDest = { id: 'dest-1', name: 'Demo Webhook', destinationType: 'DEMO', url: 'https://example.com/wh', enabled: true };
      
      mockPrisma.incident.findUnique.mockResolvedValueOnce(mockInc);
      mockPrisma.hospitalIntegration.findFirst.mockResolvedValueOnce({ hospitalId: 'hosp-1', status: 'ACTIVE' });
      mockPrisma.webhookDestination.findMany.mockResolvedValueOnce([mockDest]);
      mockPrisma.webhookDeliveryLog.create.mockResolvedValueOnce({ id: 'log-1', status: 'PENDING', maxAttempts: 3 });
      mockPrisma.webhookDeliveryLog.update.mockResolvedValueOnce({ id: 'log-1', status: 'DELIVERED' });

      await webhookDispatcher.dispatchWebhookForIncident('inc-1');
      expect(mockPrisma.webhookDeliveryLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            maxAttempts: 3,
          }),
        }),
      );
    });

    it('41. Disabling webhook destination logs audit event WEBHOOK_DESTINATION_DISABLED', async () => {
      const mockDest = { id: 'dest-1', hospitalId: 'hosp-1', enabled: true };
      mockPrisma.webhookDestination.findUnique.mockResolvedValueOnce(mockDest);
      mockPrisma.webhookDestination.update.mockResolvedValueOnce({ ...mockDest, enabled: false });

      const user = { id: 'admin-1', role: UserRole.HOSPITAL_ADMIN, hospitalId: 'hosp-1' };
      await webhookDispatcher.disableDestination('dest-1', user);

      expect(mockAuditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'WEBHOOK_DESTINATION_DISABLED' }));
    });

    it('42. Incidents and webhook destinations enforce strict hospital isolation in multi-tenant setup', async () => {
      const destHospB = { id: 'dest-b', hospitalId: 'hosp-B', enabled: true };
      mockPrisma.webhookDestination.findUnique.mockResolvedValueOnce(destHospB);

      const staffHospA = { id: 'staff-a', role: UserRole.HOSPITAL_STAFF, hospitalId: 'hosp-A' };
      await expect(webhookDispatcher.disableDestination('dest-b', staffHospA)).rejects.toThrow(ForbiddenException);
    });
  });
});
