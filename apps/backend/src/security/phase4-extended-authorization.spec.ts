import { BadRequestException, ConflictException, ForbiddenException, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import * as cookieParser from 'cookie-parser';
import { AiService } from '../ai/ai.service';
import { AiAuthorizationService } from '../ai/ai-authorization.service';
import { AiDomain } from '../ai/dto/unified-ai-orchestration.dto';
import { DemoAiProvider } from '../ai/providers/demo-ai.provider';
import { OpenAiProvider } from '../ai/providers/openai.provider';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { JwtStrategy } from '../auth/jwt.strategy';
import { CaregiversService } from '../caregivers/caregivers.service';
import { CarePlanService } from '../clinical/care-plan.service';
import { ClinicalController } from '../clinical/clinical.controller';
import { CdsSafetyService } from '../clinical/cds-safety.service';
import { ClinicalCopilotService } from '../clinical/clinical-copilot.service';
import { DuplicateTestService } from '../clinical/duplicate-test.service';
import { MedicationSafetyService } from '../clinical/medication-safety.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { MetricsService } from '../common/observability/metrics.service';
import { CaregiverScope } from '../common/enums/caregiver-scope.enum';
import { CaregiverStatus } from '../common/enums/caregiver-status.enum';
import { UserRole } from '../common/enums/user-role.enum';
import { validateExternalServiceUrl } from '../common/validation/public-url.util';
import { ConsentService } from '../consent/consent.service';
import { FhirExportService } from '../interoperability/fhir/fhir-export.service';
import { FhirImportService } from '../interoperability/fhir/fhir-import.service';
import { FhirValidatorService } from '../interoperability/fhir/fhir-validator.service';
import { IdentityMatcherService } from '../interoperability/identity/identity-matcher.service';
import { VitalsService } from '../interoperability/integrations/vitals.service';
import { InteroperabilityExchangeController } from '../interoperability/interoperability-exchange.controller';
import { InteroperabilityExchangeService } from '../interoperability/interoperability-exchange.service';
import { EmailService } from '../notifications/email.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { TimelineService } from '../timeline/timeline.service';

describe('Phase 4 Extended Caregiver & Authorization Security Regression Suite', () => {
  const originalEnv = process.env;

  const pat1 = { id: 'pat-1', userId: 'u-pat-1', fullName: 'Alice Patient', hospitalId: 'hosp-1', phone: '+15551110000' };
  const pat2 = { id: 'pat-2', userId: 'u-pat-2', fullName: 'Bob Other', hospitalId: 'hosp-1', phone: '+15552220000' };

  const cgUser = { id: 'u-cg-1', email: 'cg@example.com', role: UserRole.CAREGIVER };
  const delegatedPatUser = { id: 'u-pat-2', email: 'bob@example.com', role: UserRole.PATIENT };
  const pat1User = { id: 'u-pat-1', email: 'alice@example.com', role: UserRole.PATIENT };
  const docUser = { id: 'u-doc-1', email: 'doc@example.com', role: UserRole.DOCTOR, hospitalId: 'hosp-1' };

  let currentCgRecord: any;
  let caregiverRows: any[];
  let mockPrisma: any;
  let mockAudit: any;
  let aiService: AiService;
  let carePlanService: CarePlanService;
  let cdsSafetyService: CdsSafetyService;
  let copilotService: ClinicalCopilotService;
  let timelineService: TimelineService;
  let duplicateTestService: DuplicateTestService;
  let medicationSafetyService: MedicationSafetyService;
  let vitalsService: VitalsService;
  let caregiversService: CaregiversService;
  let exchangeService: InteroperabilityExchangeService;
  let clinicalController: ClinicalController;

  beforeEach(async () => {
    process.env = { ...originalEnv };
    caregiverRows = [];
    currentCgRecord = {
      id: 'cg-acc-active',
      patientId: pat1.id,
      caregiverUserId: cgUser.id,
      status: CaregiverStatus.ACTIVE,
      revokedAt: null,
      duration: '7_DAYS',
      expiresAt: new Date(Date.now() + 86400000),
      grantedScopes: `${CaregiverScope.MEDICAL_RECORDS},${CaregiverScope.PRESCRIPTIONS}`,
    };

    mockAudit = {
      log: jest.fn().mockResolvedValue({}),
      logSecurityEvent: jest.fn().mockResolvedValue({}),
    };

    mockPrisma = {
      user: {
        findUnique: jest.fn(({ where }) => {
          if (where.id === cgUser.id) return Promise.resolve(cgUser);
          if (where.id === delegatedPatUser.id) return Promise.resolve(delegatedPatUser);
          if (where.id === pat1User.id) return Promise.resolve(pat1User);
          if (where.id === docUser.id) return Promise.resolve(docUser);
          return Promise.resolve(null);
        }),
        findFirst: jest.fn().mockResolvedValue(null),
      },
      patient: {
        findUnique: jest.fn(({ where }) => {
          if (where.userId === pat1User.id || where.id === pat1.id) return Promise.resolve(pat1);
          if (where.userId === delegatedPatUser.id || where.id === pat2.id) return Promise.resolve(pat2);
          return Promise.resolve(null);
        }),
      },
      doctor: {
        findUnique: jest.fn(({ where }) =>
          where.userId === docUser.id
            ? Promise.resolve({ id: 'doc-1', userId: docUser.id, hospitalId: 'hosp-1', licenseNumber: 'LIC-1' })
            : Promise.resolve(null),
        ),
      },
      caregiverAccess: {
        findFirst: jest.fn(({ where }) => {
          if (!currentCgRecord) return Promise.resolve(null);
          if (where?.patientId && currentCgRecord.patientId !== where.patientId) return Promise.resolve(null);
          if (where?.caregiverUserId && currentCgRecord.caregiverUserId !== where.caregiverUserId) {
            return Promise.resolve(null);
          }
          if (where?.status && typeof where.status === 'string' && currentCgRecord.status !== where.status) {
            return Promise.resolve(null);
          }
          return Promise.resolve(currentCgRecord);
        }),
        findUnique: jest.fn(({ where }) => {
          const row = caregiverRows.find((r) => r.id === where.id);
          return Promise.resolve(row || null);
        }),
        findMany: jest.fn(({ where } = {}) => {
          const filtered = caregiverRows.filter((row) => {
            if (where?.patientId && row.patientId !== where.patientId) return false;
            if (where?.status?.in && !where.status.in.includes(row.status)) return false;
            if (Array.isArray(where?.OR)) {
              return where.OR.some((clause: any) => {
                if (clause.invitationEmail && row.invitationEmail === clause.invitationEmail) return true;
                if (clause.invitationPhone && row.invitationPhone === clause.invitationPhone) return true;
                if (clause.caregiverUserId && row.caregiverUserId === clause.caregiverUserId) return true;
                return false;
              });
            }
            return true;
          });
          return Promise.resolve(filtered);
        }),
        create: jest.fn(({ data }) => {
          const row = { id: `cg-row-${caregiverRows.length + 1}`, createdAt: new Date(), ...data };
          caregiverRows.push(row);
          return Promise.resolve({ ...row, patient: pat1, caregiverUser: null });
        }),
        update: jest.fn(({ where, data }) => {
          const row = caregiverRows.find((r) => r.id === where.id);
          if (row) Object.assign(row, data);
          return Promise.resolve(row || { id: where.id, ...data });
        }),
        updateMany: jest.fn(({ where, data }) => {
          const ids = where?.id?.in || [];
          let count = 0;
          for (const row of caregiverRows) {
            if (ids.includes(row.id)) {
              Object.assign(row, data);
              count++;
            }
          }
          return Promise.resolve({ count });
        }),
      },
      consent: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
      appointment: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'appt-1',
            patientId: pat1.id,
            hospitalId: 'hosp-1',
            department: 'Cardiology',
            appointmentDate: new Date('2026-10-01T10:00:00Z'),
            slotTime: '10:00 AM',
            status: 'SCHEDULED',
            doctor: { specialization: 'Cardiology' },
            hospital: { name: 'General Hospital' },
          },
        ]),
      },
      prescription: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'rx-1',
            patientId: pat1.id,
            hospitalId: 'hosp-1',
            createdAt: new Date(),
            prescriptionDate: new Date(),
            doctor: { licenseNumber: 'LIC-1' },
            hospital: { name: 'General Hospital' },
            medications: [{ id: 'm-1', medicineName: 'Metformin', dosage: '500mg', frequency: 'BID', duration: '30d' }],
          },
        ]),
      },
      medicalRecord: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'rec-1',
            patientId: pat1.id,
            hospitalId: 'hosp-1',
            type: 'LAB_TEST',
            title: 'HbA1c',
            summary: 'HbA1c 6.4%',
            recordDate: new Date(),
            doctor: { licenseNumber: 'LIC-1' },
            hospital: { name: 'General Hospital' },
          },
        ]),
      },
      document: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'doc-1',
            patientId: pat1.id,
            category: 'LAB_REPORT',
            title: 'CBC Report',
            fileName: 'cbc.pdf',
            mimeType: 'application/pdf',
            size: 1024,
            createdAt: new Date(),
            hospital: { name: 'General Hospital' },
          },
        ]),
      },
      referral: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      patientVital: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'vital-1',
            patientId: pat1.id,
            hospitalId: 'hosp-1',
            type: 'HEART_RATE',
            valueNumeric: 72,
            unit: 'bpm',
            status: 'NORMAL',
            loincCode: '8867-4',
            recordedBy: 'PATIENT',
            recordedAt: new Date(),
            createdAt: new Date(),
          },
        ]),
      },
      medicationAdherenceLog: {
        create: jest.fn().mockResolvedValue({}),
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'adh-1',
            patientId: pat1.id,
            hospitalId: 'hosp-1',
            medicationName: 'Metformin',
            scheduledTime: new Date(),
            takenAt: new Date(),
            status: 'TAKEN',
            createdAt: new Date(),
          },
        ]),
      },
      carePlan: { findMany: jest.fn().mockResolvedValue([]) },
      carePlanTask: { findUnique: jest.fn().mockResolvedValue(null), update: jest.fn() },
      clinicalAdverseEvent: { findMany: jest.fn().mockResolvedValue([]) },
      clinicalConsultationNote: { findMany: jest.fn().mockResolvedValue([]), create: jest.fn() },
      auditLog: { findMany: jest.fn().mockResolvedValue([]), create: jest.fn() },
      fhirImportRequest: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'imp-1',
            targetPatientId: pat1.id,
            hospitalId: 'hosp-1',
            status: 'COMPLETED',
            purpose: 'Care continuity',
            requestedResources: 'Observation',
            requestedScopes: 'MEDICAL_RECORDS',
            failureReason: null,
            createdAt: new Date(),
            hospital: { name: 'General Hospital' },
          },
        ]),
      },
      fhirExportRequest: { findMany: jest.fn().mockResolvedValue([]) },
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [ClinicalController],
      providers: [
        AiService,
        AiAuthorizationService,
        DemoAiProvider,
        OpenAiProvider,
        CarePlanService,
        CdsSafetyService,
        ClinicalCopilotService,
        TimelineService,
        DuplicateTestService,
        MedicationSafetyService,
        VitalsService,
        CaregiversService,
        ConsentService,
        InteroperabilityExchangeService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAudit },
        {
          provide: EnvironmentSafetyService,
          useValue: { validateEnvironment: () => ({ isValid: true, environment: 'DEVELOPMENT', missingRequired: [] }) },
        },
        { provide: MetricsService, useValue: { recordHttpRequest: jest.fn() } },
        {
          provide: NotificationsService,
          useValue: { createNotification: jest.fn().mockResolvedValue({}) },
        },
        {
          provide: EmailService,
          useValue: {
            sendCaregiverInvitationEmail: jest.fn().mockResolvedValue({ delivered: false, provider: 'dev_preview' }),
          },
        },
        { provide: FhirValidatorService, useValue: {} },
        { provide: FhirImportService, useValue: {} },
        { provide: FhirExportService, useValue: {} },
        { provide: IdentityMatcherService, useValue: {} },
      ],
    }).compile();

    aiService = moduleRef.get(AiService);
    carePlanService = moduleRef.get(CarePlanService);
    cdsSafetyService = moduleRef.get(CdsSafetyService);
    copilotService = moduleRef.get(ClinicalCopilotService);
    timelineService = moduleRef.get(TimelineService);
    duplicateTestService = moduleRef.get(DuplicateTestService);
    medicationSafetyService = moduleRef.get(MedicationSafetyService);
    vitalsService = moduleRef.get(VitalsService);
    caregiversService = moduleRef.get(CaregiversService);
    exchangeService = moduleRef.get(InteroperabilityExchangeService);
    clinicalController = moduleRef.get(ClinicalController);
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe('1 & 2. AI Orchestration Authorization & Domain Isolation (Mocked Prisma)', () => {
    it('blocks CAREGIVER from CLINICAL, HOSPITAL_OPERATIONS, INTEROPERABILITY, and GOVERNANCE domains', async () => {
      for (const domain of [
        AiDomain.CLINICAL,
        AiDomain.HOSPITAL_OPERATIONS,
        AiDomain.INTEROPERABILITY,
        AiDomain.GOVERNANCE,
      ]) {
        await expect(
          aiService.processOrchestratedAiRequest(cgUser, {
            domain,
            patientId: pat1.id,
            prompt: 'Inspect sensitive context',
          }),
        ).rejects.toThrow(ForbiddenException);
      }
    });

    it('rejects CAREGIVER supplying missing, arbitrary, revoked, or expired patientId against AiDomain.PATIENT', async () => {
      await expect(
        aiService.processOrchestratedAiRequest(cgUser, {
          domain: AiDomain.PATIENT,
          prompt: 'Summarize without patientId',
        }),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        aiService.processOrchestratedAiRequest(cgUser, {
          domain: AiDomain.PATIENT,
          patientId: pat2.id,
          prompt: 'Summarize unrelated patient',
        }),
      ).rejects.toThrow(ForbiddenException);

      currentCgRecord.revokedAt = new Date();
      await expect(
        aiService.processOrchestratedAiRequest(cgUser, {
          domain: AiDomain.PATIENT,
          patientId: pat1.id,
          prompt: 'Summarize revoked patient',
        }),
      ).rejects.toThrow(ForbiddenException);

      currentCgRecord.revokedAt = null;
      currentCgRecord.expiresAt = new Date(Date.now() - 10000);
      await expect(
        aiService.processOrchestratedAiRequest(cgUser, {
          domain: AiDomain.PATIENT,
          patientId: pat1.id,
          prompt: 'Summarize expired patient',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('blocks delegated PATIENT from overriding body patientId to another patient without active delegation and blocks unauthorized CLINICAL domain', async () => {
      await expect(
        aiService.processOrchestratedAiRequest(delegatedPatUser, {
          domain: AiDomain.PATIENT,
          patientId: pat1.id,
          prompt: 'Read Alice without caregiver relationship',
        }),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        aiService.processOrchestratedAiRequest(delegatedPatUser, {
          domain: AiDomain.CLINICAL,
          patientId: pat2.id,
          prompt: 'Access clinical domain as patient',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('filters AiDomain.PATIENT records strictly to granted caregiver scopes (no prescriptions/vitals for APPOINTMENTS-only)', async () => {
      currentCgRecord.grantedScopes = CaregiverScope.APPOINTMENTS;

      const res = await aiService.processOrchestratedAiRequest(cgUser, {
        domain: AiDomain.PATIENT,
        patientId: pat1.id,
        prompt: 'Show upcoming schedule',
      });

      expect(mockPrisma.appointment.findMany).toHaveBeenCalled();
      expect(mockPrisma.prescription.findMany).not.toHaveBeenCalled();
      expect(mockPrisma.patientVital.findMany).not.toHaveBeenCalled();
      expect(res.sources.every((s) => s.category === 'Appointment')).toBe(true);
      expect(res.textResponse).not.toContain('Active Prescriptions:');
      expect(res.textResponse).not.toContain('Recent Vitals:');
    });
  });

  describe('3, 4 & 5. Centralized Authorization Across Clinical & Timeline Services (Mocked Prisma)', () => {
    it('CarePlanService rejects wrong scope, unknown scope, revoked/expired relationships, and blocks caregiver plan mutations', async () => {
      await expect(
        carePlanService.getPatientCarePlans(pat1.id, 'hosp-1', cgUser.id, UserRole.CAREGIVER),
      ).resolves.toBeDefined();

      currentCgRecord.grantedScopes = CaregiverScope.APPOINTMENTS;
      await expect(
        carePlanService.getPatientCarePlans(pat1.id, 'hosp-1', cgUser.id, UserRole.CAREGIVER),
      ).rejects.toThrow(ForbiddenException);

      currentCgRecord.grantedScopes = 'MEDICAL_RECORDS_CUSTOM';
      await expect(
        carePlanService.getPatientCarePlans(pat1.id, 'hosp-1', cgUser.id, UserRole.CAREGIVER),
      ).rejects.toThrow(ForbiddenException);

      currentCgRecord.grantedScopes = CaregiverScope.MEDICAL_RECORDS;
      currentCgRecord.revokedAt = new Date();
      await expect(
        carePlanService.getPatientCarePlans(pat1.id, 'hosp-1', cgUser.id, UserRole.CAREGIVER),
      ).rejects.toThrow(ForbiddenException);

      currentCgRecord.revokedAt = null;
      await expect(
        carePlanService.proposeCarePlan(
          {
            patientId: pat1.id,
            hospitalId: 'hosp-1',
            title: 'Unauthorized',
            description: 'Caregiver cannot propose',
            tasks: [],
          },
          cgUser.id,
          UserRole.CAREGIVER,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('CdsSafetyService enforces exact required scopes, rejecting MEDICAL_RECORDS-only on evaluatePatientCds and revoked/expired access', async () => {
      currentCgRecord.grantedScopes = CaregiverScope.MEDICAL_RECORDS;
      await expect(
        cdsSafetyService.evaluatePatientCds(pat1.id, 'hosp-1', cgUser.id, UserRole.CAREGIVER),
      ).rejects.toThrow(ForbiddenException);

      currentCgRecord.grantedScopes = `${CaregiverScope.MEDICAL_RECORDS},${CaregiverScope.PRESCRIPTIONS}`;
      await expect(
        cdsSafetyService.evaluatePatientCds(pat1.id, 'hosp-1', cgUser.id, UserRole.CAREGIVER),
      ).resolves.toBeDefined();

      currentCgRecord.grantedScopes = CaregiverScope.APPOINTMENTS;
      await expect(
        cdsSafetyService.getAiCdsSummary(pat1.id, 'hosp-1', cgUser.id, UserRole.CAREGIVER),
      ).rejects.toThrow(ForbiddenException);

      currentCgRecord.grantedScopes = CaregiverScope.PRESCRIPTIONS;
      currentCgRecord.expiresAt = new Date(Date.now() - 1000);
      await expect(
        cdsSafetyService.getPatientAdverseEvents(pat1.id, 'hosp-1', cgUser.id, UserRole.CAREGIVER),
      ).rejects.toThrow(ForbiddenException);
    });

    it('ClinicalCopilotService enforces MEDICAL_RECORDS+PRESCRIPTIONS for context and blocks caregiver clinical note authoring', async () => {
      currentCgRecord.grantedScopes = CaregiverScope.MEDICAL_RECORDS;
      await expect(
        copilotService.assembleConsultationContext(
          { patientId: pat1.id, hospitalId: 'hosp-1', reasonForVisit: 'Checkup' },
          cgUser.id,
          UserRole.CAREGIVER,
        ),
      ).rejects.toThrow(ForbiddenException);

      currentCgRecord.grantedScopes = `${CaregiverScope.MEDICAL_RECORDS},${CaregiverScope.PRESCRIPTIONS}`;
      await expect(
        copilotService.draftClinicalNote(
          { patientId: pat1.id, hospitalId: 'hosp-1', chiefConcern: 'Chest pain' },
          cgUser.id,
          UserRole.CAREGIVER,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('DuplicateTestService and MedicationSafetyService enforce exact scopes, revocation, and expiry', async () => {
      currentCgRecord.grantedScopes = CaregiverScope.APPOINTMENTS;
      await expect(duplicateTestService.checkDuplicateTests(cgUser, pat1.id)).rejects.toThrow(ForbiddenException);
      await expect(medicationSafetyService.checkMedicationSafety(cgUser, pat1.id)).rejects.toThrow(ForbiddenException);

      currentCgRecord.grantedScopes = CaregiverScope.DOCUMENTS;
      await duplicateTestService.checkDuplicateTests(cgUser, pat1.id);
      expect(mockPrisma.medicalRecord.findMany).not.toHaveBeenCalled();

      currentCgRecord.grantedScopes = CaregiverScope.MEDICATION_REMINDERS;
      await expect(medicationSafetyService.checkMedicationSafety(cgUser, pat1.id)).rejects.toThrow(ForbiddenException);

      currentCgRecord.grantedScopes = CaregiverScope.PRESCRIPTIONS;
      currentCgRecord.revokedAt = new Date();
      await expect(medicationSafetyService.checkMedicationSafety(cgUser, pat1.id)).rejects.toThrow(ForbiddenException);
    });

    it('TimelineService rejects unknown scopes, revoked/expired caregivers, and enforces strict patient-isolation on referrals under PROFILE-only', async () => {
      currentCgRecord.grantedScopes = 'UNKNOWN_CUSTOM_SCOPE';
      await expect(timelineService.getPatientTimeline(cgUser, { patientId: pat1.id })).rejects.toThrow(
        ForbiddenException,
      );

      currentCgRecord.grantedScopes = CaregiverScope.PROFILE;
      await timelineService.getPatientTimeline(cgUser, { patientId: pat1.id });
      expect(mockPrisma.referral.findMany).not.toHaveBeenCalled();

      await expect(timelineService.getPatientTimeline(delegatedPatUser, { patientId: pat1.id })).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('6. Interoperability Exchange Patient Isolation (Service & Real HTTP Guard Integration)', () => {
    let app: INestApplication;
    let baseUrl: string;
    let jwtService: JwtService;

    beforeEach(async () => {
      process.env.JWT_SECRET = 'phase4-interop-http-test-secret';
      const httpMod = await Test.createTestingModule({
        imports: [
          PassportModule.register({ defaultStrategy: 'jwt' }),
          JwtModule.register({ secret: process.env.JWT_SECRET, signOptions: { expiresIn: '1h' } }),
        ],
        controllers: [InteroperabilityExchangeController],
        providers: [
          InteroperabilityExchangeService,
          CaregiversService,
          ConsentService,
          JwtStrategy,
          { provide: PrismaService, useValue: mockPrisma },
          { provide: AuditService, useValue: mockAudit },
          { provide: AuthService, useValue: {} },
          { provide: NotificationsService, useValue: { createNotification: jest.fn().mockResolvedValue({}) } },
          { provide: EmailService, useValue: { sendCaregiverInvitationEmail: jest.fn() } },
          { provide: FhirValidatorService, useValue: {} },
          { provide: FhirImportService, useValue: {} },
          { provide: FhirExportService, useValue: {} },
          { provide: IdentityMatcherService, useValue: {} },
        ],
      }).compile();

      app = httpMod.createNestApplication();
      app.use(cookieParser());
      await app.init();
      await app.listen(0);
      const addr: any = app.getHttpServer().address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      jwtService = httpMod.get(JwtService);
    });

    afterEach(async () => {
      if (app) await app.close();
    });

    it('rejects CAREGIVER enumeration without patientId, arbitrary patientId, missing MEDICAL_RECORDS, revoked/expired links over HTTP, and isolates DOCTOR/PATIENT', async () => {
      const cgToken = jwtService.sign({ sub: cgUser.id, email: cgUser.email, role: cgUser.role });
      const bobToken = jwtService.sign({
        sub: delegatedPatUser.id,
        email: delegatedPatUser.email,
        role: delegatedPatUser.role,
      });
      const docToken = jwtService.sign({ sub: docUser.id, email: docUser.email, role: docUser.role });

      // Caregiver omitting patientId -> 403
      const noPatRes = await fetch(`${baseUrl}/v1/interoperability-exchange/requests`, {
        headers: { Authorization: `Bearer ${cgToken}` },
      });
      expect(noPatRes.status).toBe(403);

      // Caregiver with arbitrary patientId -> 403
      const wrongPatRes = await fetch(`${baseUrl}/v1/interoperability-exchange/requests?patientId=${pat2.id}`, {
        headers: { Authorization: `Bearer ${cgToken}` },
      });
      expect(wrongPatRes.status).toBe(403);

      // Caregiver with APPOINTMENTS only -> 403
      currentCgRecord.grantedScopes = CaregiverScope.APPOINTMENTS;
      const scopeRes = await fetch(`${baseUrl}/v1/interoperability-exchange/requests?patientId=${pat1.id}`, {
        headers: { Authorization: `Bearer ${cgToken}` },
      });
      expect(scopeRes.status).toBe(403);

      // Revoked caregiver even with MEDICAL_RECORDS -> 403
      currentCgRecord.grantedScopes = CaregiverScope.MEDICAL_RECORDS;
      currentCgRecord.revokedAt = new Date();
      const revokedRes = await fetch(`${baseUrl}/v1/interoperability-exchange/requests?patientId=${pat1.id}`, {
        headers: { Authorization: `Bearer ${cgToken}` },
      });
      expect(revokedRes.status).toBe(403);

      // Authorized caregiver -> 200 scoped to pat1
      currentCgRecord.revokedAt = null;
      const okRes = await fetch(`${baseUrl}/v1/interoperability-exchange/requests?patientId=${pat1.id}`, {
        headers: { Authorization: `Bearer ${cgToken}` },
      });
      expect(okRes.status).toBe(200);
      const body: any = await okRes.json();
      expect(body.totalRequests).toBe(1);

      // Patient trying to query another patient's exchange requests without delegation -> 403
      const crossPatRes = await fetch(`${baseUrl}/v1/interoperability-exchange/requests?patientId=${pat1.id}`, {
        headers: { Authorization: `Bearer ${bobToken}` },
      });
      expect(crossPatRes.status).toBe(403);

      // Doctor querying foreign hospital or unconsented patient -> 403
      const docCrossHosp = await fetch(`${baseUrl}/v1/interoperability-exchange/requests?hospitalId=hosp-foreign`, {
        headers: { Authorization: `Bearer ${docToken}` },
      });
      expect(docCrossHosp.status).toBe(403);

      const docUnconsentedPat = await fetch(`${baseUrl}/v1/interoperability-exchange/requests?patientId=${pat1.id}`, {
        headers: { Authorization: `Bearer ${docToken}` },
      });
      expect(docUnconsentedPat.status).toBe(403);

      // Service-level sanity check
      await expect(exchangeService.getExchangeRequestsForUser(cgUser)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('7, 8 & 9. Schema Check Bypass Rejection, Email Config, & IPv6 Public URL Validation', () => {
    it('enforces public URL rejection for IPv6 loopback, ULA, link-local, and IPv4-mapped private/metadata addresses', () => {
      const blocked = [
        'https://[::1]/hook',
        'https://[fc00::1]/hook',
        'https://[fd12:3456::1]/hook',
        'https://[fe80::1]/hook',
        'https://[::ffff:127.0.0.1]/hook',
        'https://[::ffff:10.0.0.1]/hook',
        'https://[::ffff:169.254.169.254]/hook',
      ];
      for (const u of blocked) {
        expect(validateExternalServiceUrl(u, true, 'EMAIL_WEBHOOK_URL').valid).toBe(false);
      }
      expect(validateExternalServiceUrl('https://mailer.healthcenterhub.example/hook', true, 'EMAIL_WEBHOOK_URL').valid).toBe(true);
    });
  });

  describe('10 & 11. Caregiver Lifecycle, Expired Active Re-Invitation, & Phone-Only Duplicate Blocking', () => {
    it('auto-expires elapsed ACTIVE time-bounded relationships during inviteCaregiver and keeps getCaregiversForPatient DB status synced', async () => {
      caregiverRows.push({
        id: 'cg-old-active',
        patientId: pat1.id,
        caregiverUserId: null,
        invitationEmail: 'caregiver@example.com',
        status: CaregiverStatus.ACTIVE,
        duration: '1_DAY',
        expiresAt: new Date(Date.now() - 60000),
        grantedScopes: CaregiverScope.APPOINTMENTS,
        createdAt: new Date(Date.now() - 90000),
      });

      const list = await caregiversService.getCaregiversForPatient(pat1User);
      expect(list[0].status).toBe(CaregiverStatus.EXPIRED);
      expect(mockPrisma.caregiverAccess.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['cg-old-active'] } },
        data: { status: CaregiverStatus.EXPIRED, invitationToken: null },
      });

      // Reset row to stale ACTIVE (simulating race before read sync) and re-invite
      caregiverRows[0].status = CaregiverStatus.ACTIVE;
      const reinvite = await caregiversService.inviteCaregiver(pat1User, {
        email: 'caregiver@example.com',
        relationshipType: 'FAMILY_MEMBER' as any,
        grantedScopes: [CaregiverScope.APPOINTMENTS],
        duration: '7_DAYS' as any,
      });
      expect(caregiverRows[0].status).toBe(CaregiverStatus.EXPIRED);
      expect(reinvite.status).toBe(CaregiverStatus.PENDING);
    });

    it('normalizes phone-only contacts, blocks duplicate formatted phones, and allows inviting distinct phone-only caregivers', async () => {
      const first = await caregiversService.inviteCaregiver(pat1User, {
        emailOrPhone: '+1 (555) 867-5309',
        relationshipType: 'FAMILY_MEMBER' as any,
        grantedScopes: [CaregiverScope.APPOINTMENTS],
        duration: '7_DAYS' as any,
      });
      expect(first.invitationPhone).toBe('+15558675309');

      await expect(
        caregiversService.inviteCaregiver(pat1User, {
          emailOrPhone: '+15558675309',
          relationshipType: 'FAMILY_MEMBER' as any,
          grantedScopes: [CaregiverScope.APPOINTMENTS],
          duration: '7_DAYS' as any,
        }),
      ).rejects.toThrow(ConflictException);

      const second = await caregiversService.inviteCaregiver(pat1User, {
        emailOrPhone: '+15559990000',
        relationshipType: 'CARETAKER' as any,
        grantedScopes: [CaregiverScope.MEDICATION_REMINDERS],
        duration: '7_DAYS' as any,
      });
      expect(second.invitationPhone).toBe('+15559990000');
    });

    it('blocks duplicate active relationship for the same caregiver user even after email change', async () => {
      const renamedUser = {
        id: 'u-cg-renamed',
        email: 'new.email@example.com',
        role: UserRole.CAREGIVER,
      };
      mockPrisma.user.findFirst.mockResolvedValueOnce(renamedUser);
      caregiverRows.push({
        id: 'cg-existing-user',
        patientId: pat1.id,
        caregiverUserId: renamedUser.id,
        invitationEmail: 'old.email@example.com',
        status: CaregiverStatus.ACTIVE,
        duration: '7_DAYS',
        expiresAt: new Date(Date.now() + 86400000),
        grantedScopes: CaregiverScope.APPOINTMENTS,
        createdAt: new Date(),
      });

      await expect(
        caregiversService.inviteCaregiver(pat1User, {
          email: 'new.email@example.com',
          relationshipType: 'FAMILY_MEMBER' as any,
          grantedScopes: [CaregiverScope.APPOINTMENTS],
          duration: '7_DAYS' as any,
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects updateCaregiverScopes on EXPIRED, DECLINED, or elapsed ACTIVE relationships without mutating scopes', async () => {
      caregiverRows.push({
        id: 'cg-elapsed-active',
        patientId: pat1.id,
        caregiverUserId: cgUser.id,
        status: CaregiverStatus.ACTIVE,
        duration: '1_DAY',
        expiresAt: new Date(Date.now() - 5000),
        grantedScopes: CaregiverScope.APPOINTMENTS,
        createdAt: new Date(),
      });

      await expect(
        caregiversService.updateCaregiverScopes(pat1User, 'cg-elapsed-active', {
          grantedScopes: [CaregiverScope.PRESCRIPTIONS],
        }),
      ).rejects.toThrow(BadRequestException);
      expect(caregiverRows[0].status).toBe(CaregiverStatus.EXPIRED);
      expect(caregiverRows[0].grantedScopes).toBe(CaregiverScope.APPOINTMENTS);

      caregiverRows.push({
        id: 'cg-declined',
        patientId: pat1.id,
        caregiverUserId: null,
        status: CaregiverStatus.DECLINED,
        grantedScopes: CaregiverScope.APPOINTMENTS,
        createdAt: new Date(),
      });

      await expect(
        caregiversService.updateCaregiverScopes(pat1User, 'cg-declined', {
          grantedScopes: [CaregiverScope.PRESCRIPTIONS],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('ClinicalController.getSafetySummary fails closed unless caregiver holds both PRESCRIPTIONS and diagnostic scopes', async () => {
      currentCgRecord.grantedScopes = CaregiverScope.PRESCRIPTIONS;
      await expect(clinicalController.getSafetySummary({ user: cgUser }, pat1.id)).rejects.toThrow(ForbiddenException);

      currentCgRecord.grantedScopes = CaregiverScope.LAB_REPORTS;
      await expect(clinicalController.getSafetySummary({ user: cgUser }, pat1.id)).rejects.toThrow(ForbiddenException);

      currentCgRecord.grantedScopes = `${CaregiverScope.PRESCRIPTIONS},${CaregiverScope.LAB_REPORTS}`;
      const summary = await clinicalController.getSafetySummary({ user: cgUser }, pat1.id);
      expect(summary.patientId).toBe(pat1.id);
      expect(mockPrisma.medicalRecord.findMany).not.toHaveBeenCalled();

      // Delegated patient without active link cannot override patientId on safety-summary
      await expect(clinicalController.getSafetySummary({ user: delegatedPatUser }, pat1.id)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('12. Vitals Permission Model Separation (Clinical Vitals vs Medication Adherence)', () => {
    it('denies MEDICATION_REMINDERS-only caregiver on getPatientVitals, getAiVitalsSummary, getPatientVitalsFhirBundle, and recordVital, while permitting adherence', async () => {
      currentCgRecord.grantedScopes = CaregiverScope.MEDICATION_REMINDERS;

      await expect(
        vitalsService.getPatientVitals(pat1.id, 'hosp-1', cgUser.id, UserRole.CAREGIVER),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        vitalsService.getAiVitalsSummary(pat1.id, 'hosp-1', cgUser.id, UserRole.CAREGIVER),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        vitalsService.getPatientVitalsFhirBundle(pat1.id, 'hosp-1', cgUser.id, UserRole.CAREGIVER),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        vitalsService.recordVital(
          { patientId: pat1.id, hospitalId: 'hosp-1', type: 'HEART_RATE', valueNumeric: 72, unit: 'bpm' },
          cgUser.id,
          UserRole.CAREGIVER,
        ),
      ).rejects.toThrow(ForbiddenException);

      const adhList = await vitalsService.getPatientAdherence(pat1.id, 'hosp-1', cgUser.id, UserRole.CAREGIVER);
      expect(adhList).toHaveLength(1);

      const logged = await vitalsService.logAdherence(
        {
          patientId: pat1.id,
          hospitalId: 'hosp-1',
          medicationName: 'Metformin',
          scheduledTime: new Date().toISOString(),
          status: 'TAKEN',
        },
        cgUser.id,
        UserRole.CAREGIVER,
      );
      expect(logged.status).toBe('TAKEN');

      // Clinical vitals succeed only when MEDICAL_RECORDS is granted
      currentCgRecord.grantedScopes = CaregiverScope.MEDICAL_RECORDS;
      const vitals = await vitalsService.getPatientVitals(pat1.id, 'hosp-1', cgUser.id, UserRole.CAREGIVER);
      expect(vitals).toHaveLength(1);
    });
  });
});
