import {
  BadRequestException,
  ForbiddenException,
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PassportModule } from '@nestjs/passport';
import { JwtModule, JwtService } from '@nestjs/jwt';
import * as cookieParser from 'cookie-parser';
import * as bcrypt from 'bcryptjs';

import { UserRole } from '../common/enums/user-role.enum';
import { ConsentScope } from '../common/enums/consent-scope.enum';
import { ConsentStatus } from '../common/enums/consent-status.enum';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { MetricsService } from '../common/observability/metrics.service';
import { ErrorReporterService } from '../common/observability/error-reporter.service';
import { RateLimiterGuard } from '../common/guards/rate-limiter.guard';

// Task 1: Alerting
import { AlertingController } from '../alerting/alerting.controller';
import { IncidentService } from '../alerting/incident.service';
import { AlertRuleService } from '../alerting/alert-rule.service';
import { WebhookDispatcherService } from '../alerting/webhook-dispatcher.service';
import { SsrfValidatorService } from '../alerting/security/ssrf-validator.service';
import { PayloadSanitizerService } from '../alerting/payload-sanitizer.service';

// Task 2: Doctor Consent
import { AiAuthorizationService } from '../ai/ai-authorization.service';
import { CarePlanService } from '../clinical/care-plan.service';
import { CdsSafetyService } from '../clinical/cds-safety.service';
import { ClinicalCopilotService } from '../clinical/clinical-copilot.service';
import { VitalsService } from '../interoperability/integrations/vitals.service';
import { PatientHealthIntelligenceService } from '../patients/patient-health-intelligence.service';
import { TimelineService } from '../timeline/timeline.service';
import { ConsentService } from '../consent/consent.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CaregiversService } from '../caregivers/caregivers.service';
import { AiService } from '../ai/ai.service';

// Task 3: Auth & Email
import { AuthController } from '../auth/auth.controller';
import { AuthService } from '../auth/auth.service';
import { JwtStrategy } from '../auth/jwt.strategy';
import { EmailService } from '../notifications/email.service';
import { AUTH_COOKIE_NAME } from '../auth/auth-cookie.util';

// Task 4: Health
import { HealthController } from '../health/health.controller';

// Task 5: Clinical Governance
import { ClinicalRiskController } from '../clinical/clinical-risk.controller';
import { ClinicalRiskService } from '../clinical/clinical-risk.service';
import { AuditVerificationController } from '../clinical/audit-verification.controller';
import { AuditVerificationService } from '../clinical/audit-verification.service';
import { QualityMetricsController } from '../clinical/quality-metrics.controller';
import { QualityMetricsService } from '../clinical/quality-metrics.service';
import { SafetyRemediationController } from '../clinical/safety-remediation.controller';
import { SafetyRemediationService } from '../clinical/safety-remediation.service';
import { resolveJwtSecret } from '../common/env/environment.util';

const TEST_JWT_SECRET = resolveJwtSecret();

describe('Phase 6 — Critical & High Security Remediation Verification Suite', () => {
  // =========================================================================
  // TASK 1: ALERTING CONTROLLER, INCIDENTS & WEBHOOK OWNERSHIP (HTTP + SERVICE)
  // =========================================================================
  describe('Task 1 — AlertingController & Tenant Isolation (HTTP Pipeline)', () => {
    let app: INestApplication;
    let baseUrl: string;
    let jwtService: JwtService;
    let controller: AlertingController;

    const usersById: Record<string, any> = {
      'user-pat': { id: 'user-pat', email: 'pat@example.com', role: UserRole.PATIENT, patient: { id: 'pat-a' } },
      'user-cg': { id: 'user-cg', email: 'cg@example.com', role: UserRole.CAREGIVER },
      'user-staff-a': {
        id: 'user-staff-a',
        email: 'staff.a@example.com',
        role: UserRole.HOSPITAL_STAFF,
        staff: { id: 'staff-a', hospitalId: 'hosp-A' },
      },
      'user-admin-a': {
        id: 'user-admin-a',
        email: 'admin.a@example.com',
        role: UserRole.HOSPITAL_ADMIN,
        staff: { id: 'admin-a', hospitalId: 'hosp-A' },
      },
      'user-doc-a': {
        id: 'user-doc-a',
        email: 'doc.a@example.com',
        role: UserRole.DOCTOR,
        doctor: { id: 'doc-a', hospitalId: 'hosp-A', licenseNumber: 'LIC-A' },
      },
      'user-doc-no-hosp': {
        id: 'user-doc-no-hosp',
        email: 'doc.none@example.com',
        role: UserRole.DOCTOR,
      },
    };

    const incidents: Record<string, any> = {
      'inc-a': {
        id: 'inc-a',
        ruleId: 'RULE_READINESS_FAILURE',
        severity: 'CRITICAL',
        status: 'OPEN',
        hospitalId: 'hosp-A',
        title: 'Hosp A DB Alert',
        safeSummary: 'Latency elevated',
        createdAt: new Date(),
      },
      'inc-b': {
        id: 'inc-b',
        ruleId: 'RULE_READINESS_FAILURE',
        severity: 'CRITICAL',
        status: 'OPEN',
        hospitalId: 'hosp-B',
        title: 'Hosp B Secret Alert',
        safeSummary: 'Internal error',
        createdAt: new Date(),
      },
    };

    const webhookDestinations: Record<string, any> = {
      'wh-a': {
        id: 'wh-a',
        name: 'Hosp A SOC',
        destinationType: 'DEMO',
        environment: 'development',
        hospitalId: 'hosp-A',
        url: 'https://soc.hosp-a.org/hook',
        enabled: true,
        createdAt: new Date(),
      },
      'wh-b': {
        id: 'wh-b',
        name: 'Hosp B SOC',
        destinationType: 'DEMO',
        environment: 'development',
        hospitalId: 'hosp-B',
        url: 'https://soc.hosp-b.org/hook',
        enabled: true,
        createdAt: new Date(),
      },
    };

    const mockPrisma: any = {
      user: {
        findUnique: jest.fn().mockImplementation(({ where }) => Promise.resolve(usersById[where.id] || null)),
      },
      incident: {
        findMany: jest.fn().mockImplementation(({ where }) =>
          Promise.resolve(
            Object.values(incidents).filter((i) => !where?.hospitalId || i.hospitalId === where.hospitalId),
          ),
        ),
        findUnique: jest.fn().mockImplementation(({ where }) => Promise.resolve(incidents[where.id] || null)),
        update: jest.fn().mockImplementation(({ where, data }) => {
          incidents[where.id] = { ...incidents[where.id], ...data };
          return Promise.resolve(incidents[where.id]);
        }),
      },
      webhookDestination: {
        create: jest.fn().mockImplementation(({ data }) => {
          const rec = { id: 'wh-created-1', ...data, createdAt: new Date() };
          webhookDestinations[rec.id] = rec;
          return Promise.resolve(rec);
        }),
        findMany: jest.fn().mockImplementation(({ where }) =>
          Promise.resolve(
            Object.values(webhookDestinations).filter((w) => !where?.hospitalId || w.hospitalId === where.hospitalId),
          ),
        ),
        findUnique: jest
          .fn()
          .mockImplementation(({ where }) => Promise.resolve(webhookDestinations[where.id] || null)),
        update: jest.fn().mockImplementation(({ where, data }) => {
          webhookDestinations[where.id] = { ...webhookDestinations[where.id], ...data };
          return Promise.resolve(webhookDestinations[where.id]);
        }),
      },
      webhookDeliveryLog: {
        create: jest.fn().mockResolvedValue({ id: 'log-1', status: 'PENDING' }),
        update: jest.fn().mockResolvedValue({ id: 'log-1', status: 'DELIVERED', lastStatusCode: 200 }),
      },
    };

    const mockAudit = { log: jest.fn().mockResolvedValue(true) };

    beforeAll(async () => {
      const moduleRef: TestingModule = await Test.createTestingModule({
        imports: [
          PassportModule.register({ defaultStrategy: 'jwt' }),
          JwtModule.register({ secret: TEST_JWT_SECRET, signOptions: { expiresIn: '1h' } }),
        ],
        controllers: [AlertingController],
        providers: [
          JwtStrategy,
          IncidentService,
          AlertRuleService,
          WebhookDispatcherService,
          SsrfValidatorService,
          PayloadSanitizerService,
          MetricsService,
          EnvironmentSafetyService,
          { provide: PrismaService, useValue: mockPrisma },
          { provide: AuditService, useValue: mockAudit },
        ],
      }).compile();

      app = moduleRef.createNestApplication();
      app.use(cookieParser());
      await app.listen(0);
      baseUrl = await app.getUrl();
      jwtService = moduleRef.get(JwtService);
      controller = moduleRef.get(AlertingController);
    });

    afterAll(async () => {
      if (app) await app.close();
    });

    const tokenFor = (userId: string) => {
      const u = usersById[userId];
      return jwtService.sign({ sub: u.id, email: u.email, role: u.role });
    };

    it('rejects all anonymous requests with 401 and removes mock-staff fallback', async () => {
      const anonymousRoutes: Array<[string, string, any?]> = [
        ['GET', '/v1/alerts/rules'],
        ['GET', '/v1/incidents'],
        ['GET', '/v1/incidents/inc-a'],
        ['POST', '/v1/incidents/inc-a/acknowledge'],
        ['POST', '/v1/incidents/inc-a/resolve'],
        ['GET', '/v1/webhooks/destinations'],
        ['POST', '/v1/webhooks/destinations', { name: 'x', destinationType: 'DEMO', url: 'https://example.com' }],
        ['POST', '/v1/webhooks/destinations/wh-a/test'],
        ['POST', '/v1/webhooks/destinations/wh-a/disable'],
      ];

      for (const [method, path, body] of anonymousRoutes) {
        const res = await fetch(`${baseUrl}${path}`, {
          method,
          headers: body ? { 'Content-Type': 'application/json' } : undefined,
          body: body ? JSON.stringify(body) : undefined,
        });
        expect(res.status).toBe(401);
      }

      await expect(controller.getIncidents({})).rejects.toThrow(UnauthorizedException);
      await expect(controller.acknowledgeIncident('inc-a', { user: {} })).rejects.toThrow(UnauthorizedException);
    });

    it('denies PATIENT, CAREGIVER, and non-admin webhook management with 403', async () => {
      const patToken = tokenFor('user-pat');
      const cgToken = tokenFor('user-cg');
      const staffToken = tokenFor('user-staff-a');

      const r1 = await fetch(`${baseUrl}/v1/incidents`, { headers: { Authorization: `Bearer ${patToken}` } });
      expect(r1.status).toBe(403);

      const r2 = await fetch(`${baseUrl}/v1/incidents`, { headers: { Authorization: `Bearer ${cgToken}` } });
      expect(r2.status).toBe(403);

      // Staff can read incidents, NOT create/test/disable webhooks
      const r3 = await fetch(`${baseUrl}/v1/webhooks/destinations`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${staffToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Staff Hook', destinationType: 'DEMO', url: 'https://example.com/wh' }),
      });
      expect(r3.status).toBe(403);

      const r4 = await fetch(`${baseUrl}/v1/webhooks/destinations/wh-a/disable`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${staffToken}` },
      });
      expect(r4.status).toBe(403);
    });

    it('blocks cross-hospital incident access, doctor hospitalId omission, and caller hospitalId injection on webhooks', async () => {
      const staffTokenA = tokenFor('user-staff-a');
      const adminTokenA = tokenFor('user-admin-a');
      const docNoHospToken = tokenFor('user-doc-no-hosp');

      // Hospital A staff cannot query or inspect Hospital B incidents
      const crossList = await fetch(`${baseUrl}/v1/incidents?hospitalId=hosp-B`, {
        headers: { Authorization: `Bearer ${staffTokenA}` },
      });
      expect(crossList.status).toBe(403);

      const crossAck = await fetch(`${baseUrl}/v1/incidents/inc-b/acknowledge`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${staffTokenA}` },
      });
      expect(crossAck.status).toBe(403);

      // Doctor from Hospital A can read own incidents, NOT Hospital B incidents
      const docOwn = await fetch(`${baseUrl}/v1/incidents`, { headers: { Authorization: `Bearer ${tokenFor('user-doc-a')}` } });
      expect(docOwn.status).toBe(200);
      const docCross = await fetch(`${baseUrl}/v1/incidents?hospitalId=hosp-B`, {
        headers: { Authorization: `Bearer ${tokenFor('user-doc-a')}` },
      });
      expect(docCross.status).toBe(403);

      // Doctor with no hospital relation cannot query incidents
      const noHospRes = await fetch(`${baseUrl}/v1/incidents?hospitalId=hosp-B`, {
        headers: { Authorization: `Bearer ${docNoHospToken}` },
      });
      expect(noHospRes.status).toBe(403);

      // Hospital A admin cannot inject hospitalId='hosp-B' into webhook creation or disable Hospital B webhook
      const injectRes = await fetch(`${baseUrl}/v1/webhooks/destinations`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminTokenA}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Injected',
          destinationType: 'DEMO',
          url: 'https://example.com/wh',
          hospitalId: 'hosp-B',
        }),
      });
      expect(injectRes.status).toBe(403);

      const crossDisable = await fetch(`${baseUrl}/v1/webhooks/destinations/wh-b/disable`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminTokenA}` },
      });
      expect(crossDisable.status).toBe(403);
    });

    it('permits authorized Hospital A staff for incidents and Hospital A admin for webhooks', async () => {
      const staffTokenA = tokenFor('user-staff-a');
      const adminTokenA = tokenFor('user-admin-a');

      const listRes = await fetch(`${baseUrl}/v1/incidents`, {
        headers: { Authorization: `Bearer ${staffTokenA}` },
      });
      expect(listRes.status).toBe(200);
      const listBody: any[] = await listRes.json();
      expect(listBody.every((i) => i.hospitalId === 'hosp-A')).toBe(true);

      const ackRes = await fetch(`${baseUrl}/v1/incidents/inc-a/acknowledge`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${staffTokenA}` },
      });
      expect(ackRes.status).toBe(201);

      const createWh = await fetch(`${baseUrl}/v1/webhooks/destinations`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminTokenA}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Valid Hosp A Hook',
          destinationType: 'DEMO',
          url: 'https://alerts.hosp-a.org/webhook',
        }),
      });
      expect(createWh.status).toBe(201);
      const created: any = await createWh.json();
      expect(created.hospitalId).toBe('hosp-A');
    });
  });

  // =========================================================================
  // TASK 2: DOCTOR CONSENT EXPIRY, REVOCATION, OWNERSHIP & SCOPE ENFORCEMENT
  // =========================================================================
  describe('Task 2 — Doctor Consent Expiry, Revocation, Ownership & Scopes Across 7 Services', () => {
    const doctorUser = { id: 'doc-u-1', role: UserRole.DOCTOR };
    const doctorRecord = { id: 'doc-1', userId: 'doc-u-1', hospitalId: 'hosp-1', licenseNumber: 'MD-1' };
    const patientRecord = { id: 'pat-1', userId: 'pat-u-1', fullName: 'Alice QA' };
    const futureDate = new Date(Date.now() + 86400_000);
    const pastDate = new Date(Date.now() - 86400_000);

    let activeConsentStub: any = null;
    let activeReferralStub: any = null;

    const buildPrisma = (): any => ({
      doctor: { findUnique: jest.fn().mockResolvedValue(doctorRecord) },
      patient: { findUnique: jest.fn().mockResolvedValue(patientRecord) },
      consent: {
        findFirst: jest.fn().mockImplementation(({ where }) => {
          if (!activeConsentStub) return Promise.resolve(null);
          // Even if a query omitted some filters, if stub matches patient/doctor/hospital return stub
          // so post-fetch JS validation is ALWAYS tested too!
          if (where.patientId && activeConsentStub.patientId !== where.patientId) return Promise.resolve(null);
          return Promise.resolve(activeConsentStub);
        }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      referral: {
        findFirst: jest.fn().mockImplementation(() => Promise.resolve(activeReferralStub)),
        findUnique: jest.fn().mockImplementation(() => Promise.resolve(activeReferralStub)),
        findMany: jest.fn().mockResolvedValue([]),
      },
      caregiverAccess: { findFirst: jest.fn().mockResolvedValue(null), findMany: jest.fn().mockResolvedValue([]) },
      appointment: { findMany: jest.fn().mockResolvedValue([]) },
      medicalRecord: { findMany: jest.fn().mockResolvedValue([]) },
      prescription: { findMany: jest.fn().mockResolvedValue([{ id: 'rx-1', medications: [{ medicineName: 'Aspirin', dosage: '81mg', frequency: 'OD' }], prescriptionDate: new Date(), doctor: { licenseNumber: 'MD-1' } }]) },
      patientVital: { findMany: jest.fn().mockResolvedValue([]) },
      carePlanTask: { findMany: jest.fn().mockResolvedValue([]) },
      document: { findMany: jest.fn().mockResolvedValue([]) },
      cdsAlertLog: { findMany: jest.fn().mockResolvedValue([]), create: jest.fn() },
      clinicalAdverseEvent: { findMany: jest.fn().mockResolvedValue([]) },
      carePlan: { findMany: jest.fn().mockResolvedValue([]) },
      accessRequest: { findMany: jest.fn().mockResolvedValue([]) },
    });

    let prisma: any;
    let audit: any;
    let phiService: PatientHealthIntelligenceService;
    let vitalsService: VitalsService;
    let carePlanService: CarePlanService;
    let cdsSafetyService: CdsSafetyService;
    let copilotService: ClinicalCopilotService;
    let aiAuthService: AiAuthorizationService;
    let timelineService: TimelineService;

    beforeEach(() => {
      activeConsentStub = {
        id: 'consent-valid',
        patientId: 'pat-1',
        requestingDoctorId: 'doc-1',
        requestingHospitalId: 'hosp-1',
        status: ConsentStatus.ACTIVE,
        grantedScopes: 'APPOINTMENTS',
        expiresAt: futureDate,
        revokedAt: null,
      };
      activeReferralStub = null;
      prisma = buildPrisma();
      audit = { log: jest.fn().mockResolvedValue(true) };

      const envSafety = new EnvironmentSafetyService();
      aiAuthService = new AiAuthorizationService(prisma);
      const mockAiService: any = { processOrchestratedAiRequest: jest.fn() };
      const consentService = new ConsentService(prisma, audit, new NotificationsService(prisma));
      const caregiversService = { hasActiveAccess: jest.fn() } as unknown as CaregiversService;

      phiService = new PatientHealthIntelligenceService(prisma, audit, mockAiService);
      vitalsService = new VitalsService(prisma, audit, envSafety, aiAuthService);
      carePlanService = new CarePlanService(prisma, audit, consentService, caregiversService);
      cdsSafetyService = new CdsSafetyService(prisma, audit, consentService, caregiversService, aiAuthService, envSafety, new MetricsService());
      copilotService = new ClinicalCopilotService(prisma, audit, consentService, caregiversService, aiAuthService, cdsSafetyService, vitalsService);
      timelineService = new TimelineService(prisma, audit, consentService, caregiversService);
    });

    it('rejects revoked, expired, null-expiry, wrong-hospital, and wrong-doctor consents across all 7 services', async () => {
      const invalidVariants = [
        { label: 'revoked', stub: { ...activeConsentStub, grantedScopes: 'MEDICAL_RECORDS,PRESCRIPTIONS', revokedAt: new Date() } },
        { label: 'expired', stub: { ...activeConsentStub, grantedScopes: 'MEDICAL_RECORDS,PRESCRIPTIONS', expiresAt: pastDate } },
        { label: 'nullExpiry', stub: { ...activeConsentStub, grantedScopes: 'MEDICAL_RECORDS,PRESCRIPTIONS', expiresAt: null } },
        { label: 'nonActiveStatus', stub: { ...activeConsentStub, grantedScopes: 'MEDICAL_RECORDS,PRESCRIPTIONS', status: 'REVOKED' } },
        { label: 'wrongHospital', stub: { ...activeConsentStub, grantedScopes: 'MEDICAL_RECORDS,PRESCRIPTIONS', requestingHospitalId: 'hosp-OTHER' } },
        { label: 'wrongDoctor', stub: { ...activeConsentStub, grantedScopes: 'MEDICAL_RECORDS,PRESCRIPTIONS', requestingDoctorId: 'doc-OTHER' } },
      ];

      for (const variant of invalidVariants) {
        activeConsentStub = variant.stub;

        await expect(phiService.resolveAuthorizedPatientContext(doctorUser, 'pat-1')).rejects.toThrow(ForbiddenException);
        await expect(vitalsService.getPatientVitals('pat-1', 'hosp-1', 'doc-u-1', 'DOCTOR', 'hosp-1')).rejects.toThrow(ForbiddenException);
        await expect(carePlanService.getPatientCarePlans('pat-1', 'hosp-1', 'doc-u-1', 'DOCTOR', 'hosp-1')).rejects.toThrow(ForbiddenException);
        await expect(cdsSafetyService.getPatientAdverseEvents('pat-1', 'hosp-1', 'doc-u-1', 'DOCTOR', 'hosp-1')).rejects.toThrow(ForbiddenException);
        await expect(copilotService.assembleConsultationContext({ patientId: 'pat-1', hospitalId: 'hosp-1', reasonForVisit: 'Checkup' }, 'doc-u-1', 'DOCTOR', 'hosp-1')).rejects.toThrow(ForbiddenException);
        await expect(aiAuthService.validateAiAccess(doctorUser, 'pat-1', [ConsentScope.MEDICAL_RECORDS], 'SUMMARY')).rejects.toThrow(ForbiddenException);
        await expect(timelineService.getPatientTimeline(doctorUser, { patientId: 'pat-1' })).rejects.toThrow(ForbiddenException);
      }

      // Wrong patient check
      await expect(phiService.resolveAuthorizedPatientContext(doctorUser, 'pat-OTHER')).rejects.toThrow(ForbiddenException);
      await expect(vitalsService.getPatientVitals('pat-OTHER', 'hosp-1', 'doc-u-1', 'DOCTOR', 'hosp-1')).rejects.toThrow(ForbiddenException);

      // Expired referral must also be rejected in Timeline and AiAuthorizationService
      activeConsentStub = null;
      activeReferralStub = {
        id: 'ref-exp',
        patientId: 'pat-1',
        receivingHospitalId: 'hosp-1',
        status: 'APPROVED',
        approvedScopes: 'PRESCRIPTIONS',
        expiresAt: pastDate,
      };
      await expect(timelineService.getPatientTimeline(doctorUser, { patientId: 'pat-1' })).rejects.toThrow(ForbiddenException);
      await expect(aiAuthService.validateReferralAiAccess(doctorUser, 'ref-exp', ConsentScope.PRESCRIPTIONS)).rejects.toThrow(ForbiddenException);
    });

    it('enforces exact grantedScopes isolation for Doctor (APPOINTMENTS-only cannot read vitals/care-plan/CDS/Rx/consents)', async () => {
      activeConsentStub.grantedScopes = 'APPOINTMENTS';

      // Multi-section overview/timeline succeeds for APPOINTMENTS only without leaking clinical data or consent lists
      const overview = await phiService.getOverview(doctorUser, 'pat-1');
      expect(overview).toBeDefined();
      expect(prisma.patientVital.findMany).not.toHaveBeenCalled();
      expect(prisma.prescription.findMany).not.toHaveBeenCalled();
      expect(prisma.medicalRecord.findMany).not.toHaveBeenCalled();
      expect(prisma.carePlanTask.findMany).not.toHaveBeenCalled();

      // Timeline rejects clinical/prescription eventType queries
      await expect(phiService.getTimeline(doctorUser, { targetPatientId: 'pat-1', eventType: 'PRESCRIPTION' })).rejects.toThrow(ForbiddenException);
      await expect(phiService.getTimeline(doctorUser, { targetPatientId: 'pat-1', eventType: 'VITAL_READING' })).rejects.toThrow(ForbiddenException);
      await phiService.getTimeline(doctorUser, { targetPatientId: 'pat-1', eventType: 'APPOINTMENT' });
      expect(prisma.consent.findMany).not.toHaveBeenCalled();
      expect(prisma.caregiverAccess.findMany).not.toHaveBeenCalled();

      // Single-category clinical endpoints & services reject APPOINTMENTS-only consent
      await expect(phiService.getVitalTrends(doctorUser, 'pat-1')).rejects.toThrow(ForbiddenException);
      await expect(phiService.getMedicationOverview(doctorUser, 'pat-1')).rejects.toThrow(ForbiddenException);
      await expect(phiService.getCarePlanProgress(doctorUser, 'pat-1')).rejects.toThrow(ForbiddenException);
      await expect(vitalsService.getPatientVitals('pat-1', 'hosp-1', 'doc-u-1', 'DOCTOR', 'hosp-1')).rejects.toThrow(ForbiddenException);
      await expect(carePlanService.getPatientCarePlans('pat-1', 'hosp-1', 'doc-u-1', 'DOCTOR', 'hosp-1')).rejects.toThrow(ForbiddenException);
      await expect(cdsSafetyService.evaluatePatientCds('pat-1', 'hosp-1', 'doc-u-1', 'DOCTOR', 'hosp-1')).rejects.toThrow(ForbiddenException);

      // Grant MEDICAL_RECORDS only -> CarePlan/Vitals succeed, ClinicalCopilot (needs MEDICAL_RECORDS + PRESCRIPTIONS) still rejects
      activeConsentStub.grantedScopes = 'MEDICAL_RECORDS';
      await expect(vitalsService.getPatientVitals('pat-1', 'hosp-1', 'doc-u-1', 'DOCTOR', 'hosp-1')).resolves.toBeDefined();
      await expect(carePlanService.getPatientCarePlans('pat-1', 'hosp-1', 'doc-u-1', 'DOCTOR', 'hosp-1')).resolves.toBeDefined();
      await expect(copilotService.assembleConsultationContext({ patientId: 'pat-1', hospitalId: 'hosp-1', reasonForVisit: 'Followup' }, 'doc-u-1', 'DOCTOR', 'hosp-1')).rejects.toThrow(ForbiddenException);

      // Grant MEDICAL_RECORDS + PRESCRIPTIONS -> CDS & Copilot succeed
      activeConsentStub.grantedScopes = 'MEDICAL_RECORDS,PRESCRIPTIONS';
      await expect(cdsSafetyService.getAiCdsSummary('pat-1', 'hosp-1', 'doc-u-1', 'DOCTOR', 'hosp-1')).resolves.toBeDefined();
      await expect(copilotService.assembleConsultationContext({ patientId: 'pat-1', hospitalId: 'hosp-1', reasonForVisit: 'Followup' }, 'doc-u-1', 'DOCTOR', 'hosp-1')).resolves.toBeDefined();
    });
  });

  // =========================================================================
  // TASK 3: AUTH RATE LIMITING & SINGLE-USE PASSWORD RESET (HTTP + EMAIL)
  // =========================================================================
  describe('Task 3 — Authentication Rate Limiting & Secure Password Reset (HTTP)', () => {
    let app: INestApplication;
    let baseUrl: string;
    let prisma: any;
    let auditLogs: any[];
    let userRecord: any;
    let sentResetEmails: Array<{ toEmail: string; rawToken: string; expiresMinutes: number }>;

    beforeEach(async () => {
      auditLogs = [];
      sentResetEmails = [];
      const initialHash = await bcrypt.hash('OldPassword123', 10);
      userRecord = {
        id: 'u-reset-1',
        email: 'patient.reset@example.com',
        role: UserRole.PATIENT,
        passwordHash: initialHash,
        patient: { id: 'pat-reset-1', fullName: 'Reset Patient' },
      };

      prisma = {
        $transaction: jest.fn(async (cb: (tx: any) => Promise<any>) => cb(prisma)),
        user: {
          findUnique: jest.fn().mockImplementation(({ where }) => {
            if (where.id === userRecord.id || where.email === userRecord.email) {
              return Promise.resolve({ ...userRecord });
            }
            return Promise.resolve(null);
          }),
          updateMany: jest.fn().mockImplementation(({ where, data }) => {
            if (where.id === userRecord.id && where.passwordHash === userRecord.passwordHash) {
              userRecord = { ...userRecord, passwordHash: data.passwordHash };
              return Promise.resolve({ count: 1 });
            }
            return Promise.resolve({ count: 0 });
          }),
          update: jest.fn().mockImplementation(({ where, data }) => {
            if (where.id === userRecord.id) {
              userRecord = { ...userRecord, passwordHash: data.passwordHash };
            }
            return Promise.resolve(userRecord);
          }),
          create: jest.fn().mockResolvedValue({ id: 'u-new', email: 'new@example.com', role: UserRole.PATIENT }),
        },
        patient: {
          create: jest.fn().mockResolvedValue({ id: 'pat-new' }),
        },
        caregiverAccess: {
          findFirst: jest.fn().mockResolvedValue(null),
        },
        auditLog: {
          create: jest.fn().mockImplementation(({ data }) => {
            const entry = { id: `audit-${auditLogs.length + 1}`, ...data };
            auditLogs.push(entry);
            return Promise.resolve(entry);
          }),
          findFirst: jest.fn().mockImplementation(({ where }) => {
            const hit = auditLogs.find((l) => l.action === where.action && l.resource === where.resource);
            return Promise.resolve(hit || null);
          }),
        },
      };

      const mockEmailService = {
        sendPasswordResetEmail: jest.fn().mockImplementation((input) => {
          sentResetEmails.push(input);
          return Promise.resolve({ delivered: true, provider: 'webhook' });
        }),
      };

      const moduleRef: TestingModule = await Test.createTestingModule({
        imports: [
          PassportModule.register({ defaultStrategy: 'jwt' }),
          JwtModule.register({ secret: TEST_JWT_SECRET, signOptions: { expiresIn: '1h' } }),
        ],
        controllers: [AuthController],
        providers: [
          AuthService,
          JwtStrategy,
          AuditService,
          RateLimiterGuard,
          { provide: PrismaService, useValue: prisma },
          { provide: EmailService, useValue: mockEmailService },
        ],
      }).compile();

      app = moduleRef.createNestApplication();
      app.use(cookieParser());
      app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
      await app.listen(0);
      baseUrl = await app.getUrl();
    });

    afterEach(async () => {
      if (app) await app.close();
    });

    it('never exposes resetToken in HTTP response, prevents enumeration, delivers email link, and enforces single-use reset', async () => {
      // Unknown email vs known email yield identical generic response & zero token leak
      const unknownRes = await fetch(`${baseUrl}/v1/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'nobody@example.com' }),
      });
      expect(unknownRes.status).toBe(200);
      const unknownBody: any = await unknownRes.json();

      const knownRes = await fetch(`${baseUrl}/v1/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'patient.reset@example.com' }),
      });
      expect(knownRes.status).toBe(200);
      const knownBody: any = await knownRes.json();

      expect(knownBody).toEqual(unknownBody);
      expect(knownBody.resetToken).toBeUndefined();
      expect(sentResetEmails).toHaveLength(1);

      const capturedToken = sentResetEmails[0].rawToken;
      // Ensure neither raw token nor password was written to audit logs
      for (const entry of auditLogs) {
        expect(JSON.stringify(entry)).not.toContain(capturedToken);
      }

      // First password reset succeeds
      const reset1 = await fetch(`${baseUrl}/v1/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: capturedToken, newPassword: 'BrandNewPassword123' }),
      });
      expect(reset1.status).toBe(200);
      expect(await bcrypt.compare('BrandNewPassword123', userRecord.passwordHash)).toBe(true);

      // Replaying the same token fails with 400
      const resetReplay = await fetch(`${baseUrl}/v1/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: capturedToken, newPassword: 'AnotherPassword456' }),
      });
      expect(resetReplay.status).toBe(400);

      // Request a fresh reset token, change password via second flow, or test expired/malformed/wrong-purpose reset tokens
      const jwtUtil = new JwtService({ secret: TEST_JWT_SECRET });
      const expiredToken = jwtUtil.sign(
        { sub: userRecord.id, purpose: 'PASSWORD_RESET', jti: 'exp-jti' },
        { expiresIn: '-10s' },
      );
      const wrongPurposeToken = jwtUtil.sign({ sub: userRecord.id, purpose: 'ACCESS_TOKEN', jti: 'wrong-p' });

      expect(
        (
          await fetch(`${baseUrl}/v1/auth/reset-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: expiredToken, newPassword: 'ValidPassword123' }),
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await fetch(`${baseUrl}/v1/auth/reset-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: wrongPurposeToken, newPassword: 'ValidPassword123' }),
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await fetch(`${baseUrl}/v1/auth/reset-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: 'not-a-jwt-at-all', newPassword: 'ValidPassword123' }),
          })
        ).status,
      ).toBe(400);

      // Can sign in with new password and receive HttpOnly session cookie
      const loginRes = await fetch(`${baseUrl}/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'patient.reset@example.com', password: 'BrandNewPassword123' }),
      });
      expect(loginRes.status).toBe(200);
      const setCookie = loginRes.headers.get('set-cookie') || '';
      expect(setCookie).toContain(`${AUTH_COOKIE_NAME}=`);
      expect(setCookie.toLowerCase()).toContain('httponly');

      // Ensure completed reset logs never contain raw password or raw token
      for (const entry of auditLogs) {
        const serialized = JSON.stringify(entry);
        expect(serialized).not.toContain(capturedToken);
        expect(serialized).not.toContain('BrandNewPassword123');
      }
    });

    it('enforces rate limiting (429) on forgot-password, reset-password, login, and register', async () => {
      // forgot-password limit = 5
      for (let i = 0; i < 5; i++) {
        const res = await fetch(`${baseUrl}/v1/auth/forgot-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'nobody@example.com' }),
        });
        expect(res.status).toBe(200);
      }
      const forgotBlocked = await fetch(`${baseUrl}/v1/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'nobody@example.com' }),
      });
      expect(forgotBlocked.status).toBe(429);

      // reset-password limit = 5
      for (let i = 0; i < 5; i++) {
        const res = await fetch(`${baseUrl}/v1/auth/reset-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: 'bad-token', newPassword: 'ValidPassword1' }),
        });
        expect(res.status).toBe(400);
      }
      const resetBlocked = await fetch(`${baseUrl}/v1/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: 'bad-token', newPassword: 'ValidPassword1' }),
      });
      expect(resetBlocked.status).toBe(429);

      // login limit = 10
      for (let i = 0; i < 10; i++) {
        const res = await fetch(`${baseUrl}/v1/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'nobody@example.com', password: 'WrongPassword1' }),
        });
        expect(res.status).toBe(401);
      }
      const loginBlocked = await fetch(`${baseUrl}/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'nobody@example.com', password: 'WrongPassword1' }),
      });
      expect(loginBlocked.status).toBe(429);

      // register limit = 5
      for (let i = 0; i < 5; i++) {
        const res = await fetch(`${baseUrl}/v1/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: 'patient.reset@example.com',
            password: 'StrongPassword1',
            role: UserRole.PATIENT,
          }),
        });
        expect(res.status).toBe(409);
      }
      const regBlocked = await fetch(`${baseUrl}/v1/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'patient.reset@example.com',
          password: 'StrongPassword1',
          role: UserRole.PATIENT,
        }),
      });
      expect(regBlocked.status).toBe(429);
    });

    it('enforces production EmailService safety for password reset links (rejects dev_preview, HTTP URLs, failed webhook)', async () => {
      const emailSvc = new EmailService();
      const origEnv = process.env.NODE_ENV;
      const origProvider = process.env.EMAIL_PROVIDER;
      const origFrontend = process.env.FRONTEND_URL;
      const origWebhook = process.env.EMAIL_WEBHOOK_URL;
      const origFetch = global.fetch;

      try {
        process.env.NODE_ENV = 'production';
        process.env.FRONTEND_URL = 'https://healthcenterhub.org';
        process.env.EMAIL_PROVIDER = 'dev_preview';
        const res1 = await emailSvc.sendPasswordResetEmail({
          toEmail: 'p@example.com',
          rawToken: 'secret-token-value',
          expiresMinutes: 15,
        });
        expect(res1.delivered).toBe(false);
        expect(res1.provider).toBe('disabled');
        expect(res1.previewLink).toBeUndefined();

        process.env.EMAIL_PROVIDER = 'webhook';
        process.env.FRONTEND_URL = 'http://healthcenterhub.org';
        const res2 = await emailSvc.sendPasswordResetEmail({
          toEmail: 'p@example.com',
          rawToken: 'secret-token-value',
          expiresMinutes: 15,
        });
        expect(res2.delivered).toBe(false);

        process.env.FRONTEND_URL = 'https://healthcenterhub.org';
        process.env.EMAIL_WEBHOOK_URL = 'https://mail.healthcenterhub.org/send';
        let capturedPayload: any = null;
        global.fetch = jest.fn().mockImplementation(async (_url, init: any) => {
          capturedPayload = JSON.parse(init.body);
          return { ok: true, status: 202 } as any;
        });
        const res3 = await emailSvc.sendPasswordResetEmail({
          toEmail: 'p@example.com',
          rawToken: 'secret-token-value',
          expiresMinutes: 15,
        });
        expect(res3.delivered).toBe(true);
        expect(capturedPayload.html).toContain('https://healthcenterhub.org/reset-password#token=secret-token-value');

        global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 503 } as any);
        const res4 = await emailSvc.sendPasswordResetEmail({
          toEmail: 'p@example.com',
          rawToken: 'secret-token-value',
          expiresMinutes: 15,
        });
        expect(res4.delivered).toBe(false);
      } finally {
        process.env.NODE_ENV = origEnv;
        process.env.EMAIL_PROVIDER = origProvider;
        process.env.FRONTEND_URL = origFrontend;
        process.env.EMAIL_WEBHOOK_URL = origWebhook;
        global.fetch = origFetch;
      }
    });
  });

  // =========================================================================
  // TASK 4 & TASK 5: HEALTH TELEMETRY & CLINICAL GOVERNANCE CONTROLLERS (HTTP)
  // =========================================================================
  describe('Task 4 & Task 5 — Health Telemetry & Governance Controllers Authorization (HTTP)', () => {
    let app: INestApplication;
    let baseUrl: string;
    let jwtService: JwtService;

    const usersById: Record<string, any> = {
      'u-pat': { id: 'u-pat', email: 'p@example.com', role: UserRole.PATIENT, patient: { id: 'p-1' } },
      'u-doc-a': {
        id: 'u-doc-a',
        email: 'doca@example.com',
        role: UserRole.DOCTOR,
        doctor: { id: 'doc-a', hospitalId: 'hosp-A' },
      },
      'u-staff-a': {
        id: 'u-staff-a',
        email: 'staffa@example.com',
        role: UserRole.HOSPITAL_STAFF,
        staff: { id: 'staff-a', hospitalId: 'hosp-A' },
      },
      'u-admin-a': {
        id: 'u-admin-a',
        email: 'admina@example.com',
        role: UserRole.HOSPITAL_ADMIN,
        staff: { id: 'admin-a', hospitalId: 'hosp-A' },
      },
      'u-admin-no-hosp': {
        id: 'u-admin-no-hosp',
        email: 'admin.nohosp@example.com',
        role: UserRole.HOSPITAL_ADMIN,
      },
    };

    const mockPrisma: any = {
      $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
      user: { findUnique: jest.fn().mockImplementation(({ where }) => Promise.resolve(usersById[where.id] || null)) },
      patientVital: { findMany: jest.fn().mockResolvedValue([]) },
      cdsAlertLog: { findMany: jest.fn().mockResolvedValue([]) },
      clinicalAdverseEvent: { findMany: jest.fn().mockResolvedValue([]) },
      carePlan: { findMany: jest.fn().mockResolvedValue([]) },
      carePlanTask: { findMany: jest.fn().mockResolvedValue([]) },
      clinicalNoteDraft: { findMany: jest.fn().mockResolvedValue([]) },
      referral: { findMany: jest.fn().mockResolvedValue([]) },
      aiAuditLog: { findMany: jest.fn().mockResolvedValue([]) },
      externalConsent: { count: jest.fn().mockResolvedValue(0) },
      externalOrganization: { count: jest.fn().mockResolvedValue(0) },
      patient: { findUnique: jest.fn().mockResolvedValue(null) },
      clinicalRiskAssessment: { findMany: jest.fn().mockResolvedValue([]) },
      clinicalEscalationProtocol: { findMany: jest.fn().mockResolvedValue([]) },
      safetyRemediationTask: { findMany: jest.fn().mockResolvedValue([]) },
      clinicalShiftHandover: { findMany: jest.fn().mockResolvedValue([]) },
      auditEvidencePackage: {
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn().mockImplementation(({ where }) => {
          const id = where.id || where.packageId;
          if (id === 'PKG-HOSP-A') {
            return Promise.resolve({ id: 'PKG-HOSP-A', hospitalId: 'hosp-A', sha256Checksum: 'abc', evidenceJson: '{}' });
          }
          if (id === 'PKG-HOSP-B') {
            return Promise.resolve({ id: 'PKG-HOSP-B', hospitalId: 'hosp-B', sha256Checksum: 'def', evidenceJson: '{}' });
          }
          return Promise.resolve(null);
        }),
      },
    };

    beforeAll(async () => {
      const moduleRef: TestingModule = await Test.createTestingModule({
        imports: [
          PassportModule.register({ defaultStrategy: 'jwt' }),
          JwtModule.register({ secret: TEST_JWT_SECRET, signOptions: { expiresIn: '1h' } }),
        ],
        controllers: [
          HealthController,
          ClinicalRiskController,
          AuditVerificationController,
          QualityMetricsController,
          SafetyRemediationController,
        ],
        providers: [
          JwtStrategy,
          EnvironmentSafetyService,
          MetricsService,
          ErrorReporterService,
          ClinicalRiskService,
          AuditVerificationService,
          QualityMetricsService,
          SafetyRemediationService,
          { provide: PrismaService, useValue: mockPrisma },
          { provide: AuditService, useValue: { log: jest.fn().mockResolvedValue(true) } },
        ],
      }).compile();

      app = moduleRef.createNestApplication();
      await app.listen(0);
      baseUrl = await app.getUrl();
      jwtService = moduleRef.get(JwtService);
    });

    afterAll(async () => {
      if (app) await app.close();
    });

    const tokenFor = (id: string) => {
      const u = usersById[id];
      return jwtService.sign({ sub: u.id, email: u.email, role: u.role });
    };

    it('keeps /v1/health and /v1/health/ready public while restricting /details, /metrics, and /prometheus to HOSPITAL_ADMIN', async () => {
      expect((await fetch(`${baseUrl}/v1/health`)).status).toBe(200);
      expect((await fetch(`${baseUrl}/v1/health/ready`)).status).toBe(200);

      for (const path of ['/v1/health/details', '/v1/health/metrics', '/v1/health/prometheus']) {
        expect((await fetch(`${baseUrl}${path}`)).status).toBe(401);
        expect((await fetch(`${baseUrl}${path}`, { headers: { Authorization: `Bearer ${tokenFor('u-pat')}` } })).status).toBe(403);
        expect((await fetch(`${baseUrl}${path}`, { headers: { Authorization: `Bearer ${tokenFor('u-doc-a')}` } })).status).toBe(403);
        expect((await fetch(`${baseUrl}${path}`, { headers: { Authorization: `Bearer ${tokenFor('u-staff-a')}` } })).status).toBe(403);
        expect((await fetch(`${baseUrl}${path}`, { headers: { Authorization: `Bearer ${tokenFor('u-admin-a')}` } })).status).toBe(200);
      }
    });

    it('enforces auth, RBAC, and non-bypassable hospital tenant boundaries on all 4 governance controllers', async () => {
      const govPaths: Array<[string, string, any?]> = [
        ['GET', '/v1/clinical-risk/cohort?hospitalId=hosp-B'],
        ['GET', '/v1/quality-metrics?hospitalId=hosp-B'],
        ['GET', '/v1/safety-remediation/dashboard?hospitalId=hosp-B'],
        ['GET', '/v1/audit-verification/packages/PKG-HOSP-1-NONEXISTENT'],
      ];

      for (const [method, path] of govPaths) {
        // Anonymous -> 401
        expect((await fetch(`${baseUrl}${path}`, { method })).status).toBe(401);
        // Patient -> 403
        expect(
          (await fetch(`${baseUrl}${path}`, { method, headers: { Authorization: `Bearer ${tokenFor('u-pat')}` } })).status,
        ).toBe(403);
      }

      // Cross-hospital requests (Hospital A actor querying Hospital B) -> 403
      expect(
        (await fetch(`${baseUrl}/v1/clinical-risk/cohort?hospitalId=hosp-B`, { headers: { Authorization: `Bearer ${tokenFor('u-doc-a')}` } })).status,
      ).toBe(403);
      expect(
        (await fetch(`${baseUrl}/v1/quality-metrics?hospitalId=hosp-B`, { headers: { Authorization: `Bearer ${tokenFor('u-admin-a')}` } })).status,
      ).toBe(403);
      expect(
        (await fetch(`${baseUrl}/v1/quality-metrics/executive-summary?hospitalId=hosp-B`, { headers: { Authorization: `Bearer ${tokenFor('u-admin-a')}` } })).status,
      ).toBe(403);
      expect(
        (await fetch(`${baseUrl}/v1/safety-remediation/dashboard?hospitalId=hosp-B`, { headers: { Authorization: `Bearer ${tokenFor('u-admin-a')}` } })).status,
      ).toBe(403);

      // Admin WITHOUT bound hospitalId cannot spoof hospitalId='hosp-B' or fall back to 'hosp-1'
      expect(
        (await fetch(`${baseUrl}/v1/clinical-risk/cohort?hospitalId=hosp-B`, { headers: { Authorization: `Bearer ${tokenFor('u-admin-no-hosp')}` } })).status,
      ).toBe(403);
      expect(
        (await fetch(`${baseUrl}/v1/quality-metrics?hospitalId=hosp-B`, { headers: { Authorization: `Bearer ${tokenFor('u-admin-no-hosp')}` } })).status,
      ).toBe(403);
      expect(
        (await fetch(`${baseUrl}/v1/safety-remediation/dashboard?hospitalId=hosp-B`, { headers: { Authorization: `Bearer ${tokenFor('u-admin-no-hosp')}` } })).status,
      ).toBe(403);

      // Missing hospitalId with no bound hospitalId returns 400 (no silent 'hosp-1' fallback)
      expect(
        (await fetch(`${baseUrl}/v1/clinical-risk/cohort`, { headers: { Authorization: `Bearer ${tokenFor('u-admin-no-hosp')}` } })).status,
      ).toBe(400);

      // Authorized own-hospital requests succeed (200)
      expect(
        (await fetch(`${baseUrl}/v1/clinical-risk/cohort`, { headers: { Authorization: `Bearer ${tokenFor('u-admin-a')}` } })).status,
      ).toBe(200);
      expect(
        (await fetch(`${baseUrl}/v1/quality-metrics`, { headers: { Authorization: `Bearer ${tokenFor('u-admin-a')}` } })).status,
      ).toBe(200);
      expect(
        (await fetch(`${baseUrl}/v1/safety-remediation/dashboard`, { headers: { Authorization: `Bearer ${tokenFor('u-admin-a')}` } })).status,
      ).toBe(200);
      expect(
        (await fetch(`${baseUrl}/v1/audit-verification/packages/PKG-HOSP-A`, { headers: { Authorization: `Bearer ${tokenFor('u-admin-a')}` } })).status,
      ).toBe(200);
      expect(
        (await fetch(`${baseUrl}/v1/audit-verification/packages/PKG-HOSP-B`, { headers: { Authorization: `Bearer ${tokenFor('u-admin-a')}` } })).status,
      ).toBe(403);
      expect(
        (await fetch(`${baseUrl}/v1/audit-verification/packages/PKG-HOSP-B`, { headers: { Authorization: `Bearer ${tokenFor('u-admin-no-hosp')}` } })).status,
      ).toBe(403);
    });
  });
});
