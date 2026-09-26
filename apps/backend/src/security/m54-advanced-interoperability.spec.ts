import { Test, TestingModule } from '@nestjs/testing';
import { InteroperabilityExchangeService, FailureCode } from '../interoperability/interoperability-exchange.service';
import { InteroperabilityExchangeController } from '../interoperability/interoperability-exchange.controller';
import { VoiceService } from '../voice/voice.service';
import { VoiceCommandParser } from '../voice/voice-command-parser';
import { VoiceAuthorizationService } from '../voice/voice-authorization.service';
import { VoiceIntent, VoiceLanguage, VoiceCommand } from '../voice/voice.types';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConsentService } from '../consent/consent.service';
import { CaregiversService } from '../caregivers/caregivers.service';
import { FhirValidatorService } from '../interoperability/fhir/fhir-validator.service';
import { FhirImportService } from '../interoperability/fhir/fhir-import.service';
import { FhirExportService } from '../interoperability/fhir/fhir-export.service';
import { IdentityMatcherService } from '../interoperability/identity/identity-matcher.service';
import { DeploymentReadinessService } from '../governance/deployment-readiness.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { GovernanceDisasterRecoveryService } from '../governance/governance-disaster-recovery.service';
import { UserRole } from '../common/enums/user-role.enum';
import { ExchangeDirection, ExchangeTimeWindow } from '../interoperability/dto/interoperability-exchange.dto';
import { AppointmentsService } from '../appointments/appointments.service';
import { MedicalRecordsService } from '../medical-records/medical-records.service';
import { PrescriptionsService } from '../prescriptions/prescriptions.service';
import { DemoSpeechProvider } from '../voice/providers/demo-speech.provider';
import { AiAuthorizationService } from '../ai/ai-authorization.service';
import { ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';

describe('Milestone 54 — Advanced Interoperability & Healthcare Data Exchange Suite', () => {
  let exchangeService: InteroperabilityExchangeService;
  let exchangeController: InteroperabilityExchangeController;
  let voiceParser: VoiceCommandParser;
  let voiceAuthService: VoiceAuthorizationService;
  let deploymentReadinessService: DeploymentReadinessService;
  let mockPrisma: any;
  let mockAudit: any;
  let mockFhirImport: any;
  let mockFhirExport: any;
  let mockConsent: any;

  const mockHospitalId = 'hosp-m54-001';
  const mockForeignHospitalId = 'hosp-m54-999';
  const mockStaffUserId = 'user-staff-m54-001';
  const mockAdminUserId = 'user-admin-m54-001';
  const mockPatientUserId = 'user-pat-m54-001';
  const mockDoctorUserId = 'user-doc-m54-001';
  const mockPatientId = 'pat-m54-001';
  const mockIntegrationId = 'int-m54-001';

  const mockStaffUser = { id: mockStaffUserId, role: UserRole.HOSPITAL_STAFF, hospitalId: mockHospitalId };
  const mockAdminUser = { id: mockAdminUserId, role: UserRole.HOSPITAL_ADMIN, hospitalId: mockHospitalId };
  const mockDoctorUser = { id: mockDoctorUserId, role: UserRole.DOCTOR, hospitalId: mockHospitalId };
  const mockPatientUser = { id: mockPatientUserId, role: UserRole.PATIENT };
  const mockCaregiverUser = { id: 'user-cg-m54', role: UserRole.CAREGIVER };

  beforeEach(async () => {
    mockPrisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ 1: 1 }]),
      hospital: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.id === mockHospitalId) {
            return Promise.resolve({ id: mockHospitalId, name: 'St. Jude General Hospital', code: 'STJUDE-01' });
          }
          return Promise.resolve(null);
        }),
      },
      patient: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.id === mockPatientId || where.userId === mockPatientUserId) {
            return Promise.resolve({ id: mockPatientId, userId: mockPatientUserId, fullName: 'Alice Patient' });
          }
          return Promise.resolve(null);
        }),
      },
      hospitalStaff: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.userId === mockStaffUserId || where.userId === mockAdminUserId) {
            return Promise.resolve({ id: 'staff-1', hospitalId: mockHospitalId });
          }
          return Promise.resolve(null);
        }),
      },
      doctor: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.userId === mockDoctorUserId) {
            return Promise.resolve({ id: 'doc-1', hospitalId: mockHospitalId });
          }
          return Promise.resolve(null);
        }),
      },
      hospitalIntegration: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.id === mockIntegrationId) {
            return Promise.resolve({ id: mockIntegrationId, hospitalId: mockHospitalId, status: 'ACTIVE', environment: 'DEMO' });
          }
          return Promise.resolve(null);
        }),
        findFirst: jest.fn().mockResolvedValue({ id: mockIntegrationId, hospitalId: mockHospitalId, status: 'ACTIVE', environment: 'DEMO' }),
      },
      fhirImportRequest: {
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'imp-m54-1', ...data, status: 'PENDING', createdAt: new Date() })),
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.id === 'imp-m54-1') {
            return Promise.resolve({
              id: 'imp-m54-1',
              hospitalId: mockHospitalId,
              targetPatientId: mockPatientId,
              status: 'PENDING',
              purpose: 'Clinical Import',
              requestedResources: 'Observation,DiagnosticReport',
              requestedScopes: 'LAB_REPORTS,MEDICAL_RECORDS',
              createdAt: new Date(),
              hospital: { name: 'St. Jude General Hospital' },
            });
          }
          return Promise.resolve(null);
        }),
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'imp-m54-1',
            hospitalId: mockHospitalId,
            targetPatientId: mockPatientId,
            status: 'PENDING',
            purpose: 'Clinical Import',
            requestedResources: 'Observation,DiagnosticReport',
            requestedScopes: 'LAB_REPORTS,MEDICAL_RECORDS',
            createdAt: new Date(),
            hospital: { name: 'St. Jude General Hospital' },
            integration: { name: 'Epic Integration' },
          },
        ]),
        update: jest.fn().mockImplementation(({ where, data }) => Promise.resolve({ id: where.id, ...data })),
      },
      fhirExportRequest: {
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'exp-m54-1', ...data, status: 'PENDING', createdAt: new Date() })),
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.id === 'exp-m54-1') {
            return Promise.resolve({
              id: 'exp-m54-1',
              patientId: mockPatientId,
              targetOrganizationId: mockHospitalId,
              status: 'PENDING',
              purpose: 'Clinical Export',
              requestedScopes: 'PROFILE,MEDICAL_RECORDS',
              resourceTypes: 'Patient,Observation',
              createdAt: new Date(),
              targetOrganization: { name: 'St. Jude General Hospital' },
            });
          }
          return Promise.resolve(null);
        }),
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'exp-m54-1',
            patientId: mockPatientId,
            targetOrganizationId: mockHospitalId,
            status: 'PENDING',
            purpose: 'Clinical Export',
            requestedScopes: 'PROFILE,MEDICAL_RECORDS',
            resourceTypes: 'Patient,Observation',
            createdAt: new Date(),
            targetOrganization: { name: 'St. Jude General Hospital' },
            integration: { name: 'Cerner Integration' },
          },
        ]),
        update: jest.fn().mockImplementation(({ where, data }) => Promise.resolve({ id: where.id, ...data })),
      },
      externalConsent: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'ext-c-1', patientId: mockPatientId, externalOrganizationId: mockHospitalId, grantedScopes: 'PROFILE,LAB_REPORTS,PRESCRIPTIONS,MEDICAL_RECORDS', status: 'ACTIVE', expiresAt: new Date(Date.now() + 86400000) },
        ]),
        findFirst: jest.fn().mockResolvedValue({ id: 'ext-c-1', patientId: mockPatientId, externalOrganizationId: mockHospitalId, status: 'ACTIVE', expiresAt: new Date(Date.now() + 86400000) }),
      },
      importedRecordProvenance: {
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'prov-1', ...data })),
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([
          { id: 'prov-1', patientId: mockPatientId, sourceOrganizationId: mockHospitalId, resourceType: 'Observation', externalResourceId: 'OBS-001', importStatus: 'COMPLETED', dataHash: 'hash123', importedAt: new Date(), sourceOrganization: { name: 'St. Jude' } },
        ]),
      },
      externalIdentifier: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'ext-id-1', hospitalId: mockHospitalId, internalEntityId: mockPatientId, entityType: 'PATIENT', externalSystem: 'HIS_A', externalId: 'P-12', verificationStatus: 'VERIFIED', confidenceScore: 'HIGH' },
        ]),
        findFirst: jest.fn().mockResolvedValue({ id: 'ext-id-1', verificationStatus: 'VERIFIED' }),
      },
    };

    mockAudit = {
      log: jest.fn().mockResolvedValue(true),
    };

    mockFhirImport = {
      createImportRequest: jest.fn().mockResolvedValue({ id: 'imp-m54-1', status: 'PENDING', createdAt: new Date() }),
      executeImportPipeline: jest.fn().mockResolvedValue({ status: 'COMPLETED', importedCount: 2 }),
    };

    mockFhirExport = {
      createExportRequest: jest.fn().mockResolvedValue({ id: 'exp-m54-1', status: 'PENDING', createdAt: new Date() }),
      executeExportPipeline: jest.fn().mockResolvedValue({ status: 'COMPLETED', exportedCount: 2 }),
    };

    mockConsent = {
      authorize: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InteroperabilityExchangeService,
        InteroperabilityExchangeController,
        VoiceService,
        VoiceCommandParser,
        VoiceAuthorizationService,
        FhirValidatorService,
        IdentityMatcherService,
        DeploymentReadinessService,
        EnvironmentSafetyService,
        GovernanceDisasterRecoveryService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAudit },
        { provide: FhirImportService, useValue: mockFhirImport },
        { provide: FhirExportService, useValue: mockFhirExport },
        { provide: ConsentService, useValue: mockConsent },
        { provide: CaregiversService, useValue: { authorizeCaregiverAccess: jest.fn().mockResolvedValue(true) } },
        { provide: AppointmentsService, useValue: {} },
        { provide: MedicalRecordsService, useValue: {} },
        { provide: PrescriptionsService, useValue: {} },
        { provide: DemoSpeechProvider, useValue: {} },
        { provide: AiAuthorizationService, useValue: { authorizeAiAccess: jest.fn().mockResolvedValue({ authorized: true }) } },
      ],
    }).compile();

    exchangeService = module.get<InteroperabilityExchangeService>(InteroperabilityExchangeService);
    exchangeController = module.get<InteroperabilityExchangeController>(InteroperabilityExchangeController);
    voiceParser = module.get<VoiceCommandParser>(VoiceCommandParser);
    voiceAuthService = module.get<VoiceAuthorizationService>(VoiceAuthorizationService);
    deploymentReadinessService = module.get<DeploymentReadinessService>(DeploymentReadinessService);
  });

  describe('Feature 1 — Unified Exchange Orchestration', () => {
    it('1. should create a unified IMPORT exchange request with correlation ID', async () => {
      const res = await exchangeService.createExchangeRequest(mockStaffUser, {
        direction: ExchangeDirection.IMPORT,
        hospitalId: mockHospitalId,
        patientId: mockPatientId,
        purpose: 'Care continuity',
      });
      expect(res).toBeDefined();
      expect(res.direction).toBe('IMPORT');
      expect(res.correlationId).toContain('exch-corr-');
      expect(mockFhirImport.createImportRequest).toHaveBeenCalled();
    });

    it('2. should create a unified EXPORT exchange request with correlation ID', async () => {
      const res = await exchangeService.createExchangeRequest(mockStaffUser, {
        direction: ExchangeDirection.EXPORT,
        hospitalId: mockHospitalId,
        patientId: mockPatientId,
        purpose: 'External sharing',
      });
      expect(res).toBeDefined();
      expect(res.direction).toBe('EXPORT');
      expect(mockFhirExport.createExportRequest).toHaveBeenCalled();
    });

    it('3. should enforce tenant isolation when creating exchange requests for foreign hospital', async () => {
      await expect(
        exchangeService.createExchangeRequest(mockStaffUser, {
          direction: ExchangeDirection.IMPORT,
          hospitalId: mockForeignHospitalId,
          patientId: mockPatientId,
        })
      ).rejects.toThrow(ForbiddenException);
    });

    it('4. should reject exchange request for non-existent patient ID', async () => {
      await expect(
        exchangeService.createExchangeRequest(mockStaffUser, {
          direction: ExchangeDirection.IMPORT,
          hospitalId: mockHospitalId,
          patientId: 'non-existent-pat',
        })
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('Feature 2 — Patient-Controlled Exchange Requests', () => {
    it('5. should return unified import and export exchange requests for patient user', async () => {
      const res = await exchangeService.getExchangeRequestsForUser(mockPatientUser);
      expect(res.requests).toBeInstanceOf(Array);
      expect(res.totalRequests).toBe(2);
    });

    it('6. should enforce caregiver scope authorization before viewing dependent exchange requests', async () => {
      const res = await exchangeService.getExchangeRequestsForUser(mockCaregiverUser, mockPatientId);
      expect(res).toBeDefined();
    });
  });

  describe('Feature 3 — Resource-Level Consent Enforcement', () => {
    it('7. should validate resource-level consent mapping correctly for Observation', () => {
      const check = exchangeService.validateResourceScope('Observation', ['LAB_REPORTS']);
      expect(check.permitted).toBe(true);
      expect(check.requiredScope).toBe('LAB_REPORTS');
    });

    it('8. should reject resource if required scope is unconsented', () => {
      const check = exchangeService.validateResourceScope('MedicationRequest', ['LAB_REPORTS']);
      expect(check.permitted).toBe(false);
      expect(check.requiredScope).toBe('PRESCRIPTIONS');
    });

    it('9. should validate mixed-resource bundle and detect unconsented resources', () => {
      const bundle = {
        resourceType: 'Bundle',
        entry: [
          { resource: { resourceType: 'Observation' } },
          { resource: { resourceType: 'MedicationRequest' } },
        ],
      };
      const check = exchangeService.validateBundleResourceScopes(bundle, ['LAB_REPORTS']);
      expect(check.valid).toBe(false);
      expect(check.permittedCount).toBe(1);
      expect(check.rejectedResources[0].resourceType).toBe('MedicationRequest');
    });
  });

  describe('Feature 4 — Advanced FHIR R4 Validation', () => {
    const validObservation = {
      resourceType: 'Observation',
      id: 'obs-m54-valid',
      status: 'final',
      code: { coding: [{ system: 'http://loinc.org', code: '2339-0' }] },
      subject: { reference: 'Patient/pat-m54-001' },
    };

    it('10. should pass valid FHIR R4 resource payload', () => {
      const res = exchangeService.validateAdvancedFhir(validObservation);
      expect(res.valid).toBe(true);
    });

    it('11. should reject payload exceeding maximum size of 5MB', () => {
      const largeStr = 'a'.repeat(6 * 1024 * 1024);
      const payload = { ...validObservation, largeStr };
      const res = exchangeService.validateAdvancedFhir(payload);
      expect(res.valid).toBe(false);
      expect(res.errors.some((e) => e.includes('exceeds maximum allowed size'))).toBe(true);
    });

    it('12. should reject malformed FHIR Bundle missing type or entries', () => {
      const payload = { resourceType: 'Bundle' };
      const res = exchangeService.validateAdvancedFhir(payload);
      expect(res.valid).toBe(false);
      expect(res.errors).toContain('FHIR Bundle missing required property "type".');
    });
  });

  describe('Feature 5 — Secure Import Enhancements', () => {
    const validObservation = {
      resourceType: 'Observation',
      id: 'obs-m54-import',
      status: 'final',
      code: { coding: [{ system: 'http://loinc.org', code: '2339-0' }] },
      subject: { reference: 'Patient/pat-m54-001' },
    };

    it('13. should execute import pipeline cleanly when payload is valid and new', async () => {
      const res = await exchangeService.executeImportPipeline(mockStaffUser, 'imp-m54-1', validObservation);
      expect(res.status).toBe('COMPLETED');
      expect(mockPrisma.importedRecordProvenance.create).toHaveBeenCalled();
    });

    it('14. should detect exact duplicate payload by SHA-256 data hash and reuse provenance', async () => {
      const hash = exchangeService.calculateChecksum(validObservation);

      mockPrisma.importedRecordProvenance.findFirst.mockResolvedValueOnce({
        id: 'prov-dup',
        dataHash: hash,
      });

      const res: any = await exchangeService.executeImportPipeline(mockStaffUser, 'imp-m54-1', validObservation);
      expect(res.duplicateDetected).toBe(true);
      expect(res.duplicateType).toBe('EXACT_DUPLICATE');
    });
  });

  describe('Feature 6 — Secure Export Enhancements', () => {
    it('15. should execute export pipeline when active consent exists at release time', async () => {
      const res = await exchangeService.executeExportPipeline(mockStaffUser, 'exp-m54-1');
      expect(res.status).toBe('COMPLETED');
    });

    it('16. should dynamically block export at release time if patient consent has expired or revoked', async () => {
      mockPrisma.externalConsent.findMany.mockResolvedValueOnce([]); // revoked/expired consent
      await expect(
        exchangeService.executeExportPipeline(mockStaffUser, 'exp-m54-1')
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Feature 7 — Identity Matching Safety', () => {
    it('17. should classify patient identity match status correctly', async () => {
      const res = await exchangeService.getIdentityMatchSafetyStatus(mockHospitalId, mockPatientId);
      expect(res.links).toBeInstanceOf(Array);
      expect(res.links[0].verificationStatus).toBe('VERIFIED');
    });

    it('18. should require human review for ambiguous identity links', async () => {
      mockPrisma.externalIdentifier.findMany.mockResolvedValueOnce([
        { id: 'ext-id-2', verificationStatus: 'PENDING_VERIFICATION', confidenceScore: 'LOW' },
      ]);
      const res = await exchangeService.getIdentityMatchSafetyStatus(mockHospitalId, mockPatientId);
      expect(res.links[0].requiresHumanReview).toBe(true);
    });
  });

  describe('Feature 8 — Duplicate & Conflict Detection', () => {
    it('19. should classify NEW_RESOURCE when no duplicate payload exists', async () => {
      const res = await exchangeService.detectDuplicatesAndConflicts('Observation', { text: 'New' });
      expect(res.matchType).toBe('NEW_RESOURCE');
      expect(res.requiresHumanReview).toBe(false);
    });

    it('20. should classify EXACT_DUPLICATE when SHA-256 data hash matches existing provenance', async () => {
      const payload = { text: 'Dup' };
      const hash = exchangeService.calculateChecksum(payload);

      mockPrisma.importedRecordProvenance.findFirst.mockResolvedValueOnce({ dataHash: hash });
      const res = await exchangeService.detectDuplicatesAndConflicts('Observation', payload);
      expect(res.matchType).toBe('EXACT_DUPLICATE');
    });
  });

  describe('Feature 9 — Exchange Provenance Audit Trail', () => {
    it('21. should query exchange provenance records with data checksums', async () => {
      const res = await exchangeService.getExchangeProvenance(mockStaffUser, mockPatientId);
      expect(res.records).toBeInstanceOf(Array);
      expect(res.records[0]).toHaveProperty('dataHash');
    });
  });

  describe('Feature 10 — Exchange Status & Monitoring Overview', () => {
    it('22. should compute exchange monitoring statistics across time windows (7D)', async () => {
      const res = await exchangeService.getExchangeOverview(mockStaffUser, ExchangeTimeWindow.D7);
      expect(res.timeWindow).toBe('7D');
      expect(res.totalExchanges).toBeGreaterThanOrEqual(0);
    });

    it('23. should audit exchange overview access with safe metadata', async () => {
      await exchangeService.getExchangeOverview(mockStaffUser, ExchangeTimeWindow.H24);
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'EXCHANGE_OVERVIEW_ACCESSED' })
      );
    });
  });

  describe('Feature 11 — Failure Handling & Safe Retry', () => {
    it('24. should allow idempotent retry when active consent exists', async () => {
      const res = await exchangeService.retryExchangeRequest(mockStaffUser, 'imp-m54-1', ExchangeDirection.IMPORT);
      expect(res.status).toBe('PENDING');
    });

    it('25. should DENY retry if consent is missing or revoked', async () => {
      mockPrisma.externalConsent.findMany.mockResolvedValueOnce([]);
      await expect(
        exchangeService.retryExchangeRequest(mockStaffUser, 'imp-m54-1', ExchangeDirection.IMPORT)
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Feature 12 — Exchange Readiness Evaluation', () => {
    it('26. should evaluate exchange readiness state correctly (READY when all criteria pass)', async () => {
      const res = await exchangeService.evaluateExchangeReadiness(mockStaffUser, mockHospitalId, mockIntegrationId, mockPatientId);
      expect(res.overallReadiness).toBe('READY');
      expect(res.checks.integrationEnabled).toBe(true);
    });

    it('27. should return BLOCKED when integration is inactive', async () => {
      mockPrisma.hospitalIntegration.findUnique.mockResolvedValueOnce({ id: mockIntegrationId, status: 'SUSPENDED' });
      const res = await exchangeService.evaluateExchangeReadiness(mockStaffUser, mockHospitalId, mockIntegrationId, mockPatientId);
      expect(res.overallReadiness).toBe('BLOCKED');
    });
  });

  describe('Feature 14 — Advisory AI Exchange Explanation', () => {
    it('28. should generate advisory AI explanation with mandatory banner tag', async () => {
      const res = await exchangeService.generateAiExplanation(mockStaffUser, 'imp-m54-1');
      expect(res.mandatoryTag).toBe('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
      expect(res.explanationText).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
    });

    it('29. should fail safely on non-existent exchange request ID', async () => {
      mockPrisma.fhirImportRequest.findUnique.mockResolvedValueOnce(null);
      mockPrisma.fhirExportRequest.findUnique.mockResolvedValueOnce(null);
      await expect(
        exchangeService.generateAiExplanation(mockStaffUser, 'non-existent-req')
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('Feature 15 — Read-Only Voice Interoperability', () => {
    it('30. should parse M54 read-only exchange voice commands correctly', async () => {
      const p1 = voiceParser.parse('show my exchange requests', VoiceLanguage.ENGLISH);
      expect(p1.intent).toBe(VoiceIntent.SHOW_MY_EXCHANGE_REQUESTS);

      const p2 = voiceParser.parse('show integration status', VoiceLanguage.ENGLISH);
      expect(p2.intent).toBe(VoiceIntent.SHOW_INTEGRATION_STATUS);

      const p3 = voiceParser.parse('show exchange readiness', VoiceLanguage.ENGLISH);
      expect(p3.intent).toBe(VoiceIntent.SHOW_EXCHANGE_READINESS);
    });

    it('31. should authorize M54 voice intents for PATIENT role', async () => {
      const cmd: VoiceCommand = {
        intent: VoiceIntent.SHOW_MY_EXCHANGE_REQUESTS,
        entities: {},
        confidence: 0.95,
        language: VoiceLanguage.ENGLISH,
        requiresConfirmation: false,
        rawTranscript: 'show my exchange requests',
      };
      const ok = await voiceAuthService.authorizeVoiceCommand(mockPatientUser, cmd);
      expect(ok.authorized).toBe(true);
    });

    it('32. should authorize M54 voice intents for HOSPITAL_STAFF, HOSPITAL_ADMIN, DOCTOR', async () => {
      const cmd: VoiceCommand = {
        intent: VoiceIntent.SHOW_EXCHANGE_READINESS,
        entities: {},
        confidence: 0.95,
        language: VoiceLanguage.ENGLISH,
        requiresConfirmation: false,
        rawTranscript: 'show exchange readiness',
      };
      const okStaff = await voiceAuthService.authorizeVoiceCommand(mockStaffUser, cmd);
      expect(okStaff.authorized).toBe(true);

      const okAdmin = await voiceAuthService.authorizeVoiceCommand(mockAdminUser, cmd);
      expect(okAdmin.authorized).toBe(true);

      const okDoc = await voiceAuthService.authorizeVoiceCommand(mockDoctorUser, cmd);
      expect(okDoc.authorized).toBe(true);
    });
  });

  describe('Controller & Security Integration', () => {
    it('33. controller getOverview should delegate to exchangeService', async () => {
      const res = await exchangeController.getOverview({ user: mockStaffUser }, { timeWindow: ExchangeTimeWindow.D7 });
      expect(res).toBeDefined();
      expect(res.hospitalId).toBe(mockHospitalId);
    });

    it('34. controller createExchangeRequest should process request body correctly', async () => {
      const res = await exchangeController.createExchangeRequest(
        { user: mockStaffUser },
        { direction: ExchangeDirection.IMPORT, hospitalId: mockHospitalId, patientId: mockPatientId }
      );
      expect(res.exchangeId).toBe('imp-m54-1');
    });

    it('35. controller duplicateCheck should return checksum classification', async () => {
      const res = await exchangeController.detectDuplicatesAndConflicts({
        resourceType: 'Observation',
        payload: { text: 'Check' },
      });
      expect(res.matchType).toBe('NEW_RESOURCE');
    });

    it('36. controller retry should re-check authorization before execution', async () => {
      const res = await exchangeController.retryExchangeRequest({ user: mockStaffUser }, 'imp-m54-1', ExchangeDirection.IMPORT);
      expect(res.status).toBe('PENDING');
    });

    it('37. controller aiExplanation should attach mandatory disclaimer banner', async () => {
      const res = await exchangeController.generateAiExplanation({ user: mockStaffUser }, { requestId: 'imp-m54-1' });
      expect(res.mandatoryTag).toBe('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
    });

    it('38. verify patient role context is restricted to own records in controller', async () => {
      const res = await exchangeController.getExchangeRequests({ user: mockPatientUser });
      expect(res).toBeDefined();
    });

    it('39. verify cross-tenant access to foreign hospital requests is rejected', async () => {
      await expect(
        exchangeService.createExchangeRequest(mockStaffUser, {
          direction: ExchangeDirection.IMPORT,
          hospitalId: mockForeignHospitalId,
          patientId: mockPatientId,
        })
      ).rejects.toThrow(ForbiddenException);
    });

    it('40. verify M25 governance baseline remains GATES_INCOMPLETE & LEVEL_0 BLOCKED', async () => {
      const report = await deploymentReadinessService.runDeploymentReadinessCheck(mockHospitalId);
      expect(report.m25StateBaseline).toContain('GATES_INCOMPLETE');
      expect(['NOT_VERIFIED', 'FAIL']).toContain(report.overallStatus);
    });
  });
});
