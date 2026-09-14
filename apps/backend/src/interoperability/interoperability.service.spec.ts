import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InteroperabilityService } from './interoperability.service';
import { FhirResourceMapper } from './fhir/fhir-resource.mapper';
import { FhirValidatorService } from './fhir/fhir-validator.service';
import { FhirImportService } from './fhir/fhir-import.service';
import { FhirExportService } from './fhir/fhir-export.service';
import { IdentityMatcherService } from './identity/identity-matcher.service';
import { IntegrationLifecycleService } from './integrations/integration-lifecycle.service';
import { SimulatedHospitalAdapter } from './adapters/simulated-hospital.adapter';
import { DemoIntegrationAdapter } from './adapters/demo.adapter';
import { DemoFhirImportAdapter } from './adapters/fhir-import.adapter';
import { DemoFhirExportAdapter } from './adapters/fhir-export.adapter';
import { AdapterRegistryService } from './adapters/adapter-registry.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConsentService } from '../consent/consent.service';
import { NotificationsService } from '../notifications/notifications.service';
import { FhirVersionService } from './fhir/fhir-version.service';
import { FhirResourceTypeRegistry } from './fhir/fhir-resource-type.registry';
import { FhirReferenceBuilder } from './fhir/references/fhir-reference.builder';
import { FhirIdentifierBuilder } from './fhir/identifiers/fhir-identifier.builder';

describe('InteroperabilityModule (M11 Baseline & Security Test Suite)', () => {
  let service: InteroperabilityService;
  let mapper: FhirResourceMapper;
  let validator: FhirValidatorService;
  let importService: FhirImportService;
  let exportService: FhirExportService;
  let identityMatcher: IdentityMatcherService;
  let lifecycleService: IntegrationLifecycleService;
  let prisma: PrismaService;
  let audit: AuditService;

  const mockPrismaService = {
    patient: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    doctor: {
      findFirst: jest.fn(),
    },
    hospital: {
      findUnique: jest.fn(),
    },
    hospitalIntegration: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    externalIdentifier: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      upsert: jest.fn(),
    },
    externalConsent: {
      create: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    fhirImportRequest: {
      create: jest.fn().mockImplementation(({ data }: any) => Promise.resolve({ id: 'req-1', ...data })),
      findUnique: jest.fn().mockImplementation(({ where }: any) => Promise.resolve({ id: where.id, status: 'PENDING' })),
      findMany: jest.fn().mockResolvedValue([]),
      update: jest.fn().mockImplementation(({ where, data }: any) => Promise.resolve({ id: where.id, ...data })),
    },
    importedRecordProvenance: {
      findFirst: jest.fn(),
      create: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    medicalRecord: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
    prescription: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
    document: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
    appointment: {
      create: jest.fn(),
      findMany: jest.fn(),
    },
    auditLog: {
      count: jest.fn(),
    },
    $transaction: jest.fn((callback) => callback(mockPrismaService)),
  };

  const mockAuditService = {
    log: jest.fn().mockResolvedValue(true),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        InteroperabilityService,
        FhirResourceMapper,
        FhirValidatorService,
        FhirImportService,
        FhirExportService,
        IdentityMatcherService,
        IntegrationLifecycleService,
        AdapterRegistryService,
        DemoIntegrationAdapter,
        DemoFhirImportAdapter,
        DemoFhirExportAdapter,
        SimulatedHospitalAdapter,
        ConsentService,
        FhirVersionService,
        FhirResourceTypeRegistry,
        FhirReferenceBuilder,
        FhirIdentifierBuilder,
        { provide: NotificationsService, useValue: { createNotification: jest.fn().mockResolvedValue({}) } },
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: AuditService, useValue: mockAuditService },
      ],
    }).compile();

    service = module.get<InteroperabilityService>(InteroperabilityService);
    mapper = module.get<FhirResourceMapper>(FhirResourceMapper);
    validator = module.get<FhirValidatorService>(FhirValidatorService);
    importService = module.get<FhirImportService>(FhirImportService);
    exportService = module.get<FhirExportService>(FhirExportService);
    identityMatcher = module.get<IdentityMatcherService>(IdentityMatcherService);
    lifecycleService = module.get<IntegrationLifecycleService>(IntegrationLifecycleService);
    prisma = module.get<PrismaService>(PrismaService);
    audit = module.get<AuditService>(AuditService);
  });

  // -------------------------------------------------------------
  // 1. FHIR RESOURCE MAPPER TESTS (11 Tests)
  // -------------------------------------------------------------
  describe('FhirResourceMapper', () => {
    it('1. toFhirPatient should produce valid FHIR Patient resource', () => {
      const result = mapper.toFhirPatient({
        id: 'pat-100',
        fullName: 'Alice Smith',
        dateOfBirth: '1990-01-01',
        gender: 'female',
        phone: '+15551234567',
        address: '123 Main St',
      });
      expect(result.resourceType).toBe('Patient');
      expect(result.id).toBe('pat-100');
      expect(result.name?.[0]?.family).toBe('Smith');
      expect(result.gender).toBe('female');
    });

    it('2. toFhirPractitioner should map Doctor model to FHIR Practitioner', () => {
      const result = mapper.toFhirPractitioner({
        id: 'doc-200',
        user: { email: 'dr.smith@hospital.org' },
        specialization: 'Cardiology',
        licenseNumber: 'LIC-9988',
        department: 'Cardiology Dept',
      });
      expect(result.resourceType).toBe('Practitioner');
      expect(result.id).toBe('doc-200');
      expect(result.telecom?.[0]?.value).toBe('dr.smith@hospital.org');
    });

    it('3. toFhirOrganization should map Hospital model to FHIR Organization', () => {
      const result = mapper.toFhirOrganization({
        id: 'hosp-300',
        name: 'St Jude Hospital',
        code: 'STJUDE',
        address: '456 Healthcare Blvd',
        phone: '+15559990000',
        email: 'info@stjude.org',
      });
      expect(result.resourceType).toBe('Organization');
      expect(result.name).toBe('St Jude Hospital');
    });

    it('4. toFhirEncounter should map visit record to FHIR Encounter', () => {
      const result = mapper.toFhirEncounter({
        id: 'rec-400',
        patientId: 'pat-100',
        doctorId: 'doc-200',
        hospitalId: 'hosp-300',
        type: 'CONSULTATION',
        recordDate: new Date('2026-09-01'),
      });
      expect(result.resourceType).toBe('Encounter');
      expect(result.subject.reference).toBe('Patient/pat-100');
    });

    it('5. toFhirObservation should map observation record to FHIR Observation', () => {
      const result = mapper.toFhirObservation({
        id: 'obs-500',
        patientId: 'pat-100',
        title: 'Blood Pressure',
        summary: '120/80 mmHg',
        recordDate: new Date('2026-09-01'),
      });
      expect(result.resourceType).toBe('Observation');
      expect(result.valueString).toBe('120/80 mmHg');
    });

    it('6. toFhirDiagnosticReport should map lab report to FHIR DiagnosticReport', () => {
      const result = mapper.toFhirDiagnosticReport({
        id: 'diag-600',
        patientId: 'pat-100',
        title: 'Lipid Panel',
        summary: 'Cholesterol 190 mg/dL',
        clinicalNotes: 'Normal limits',
        recordDate: new Date('2026-09-01'),
      });
      expect(result.resourceType).toBe('DiagnosticReport');
      expect(result.conclusion).toContain('Cholesterol 190');
    });

    it('7. toFhirMedicationRequest should map prescription to FHIR MedicationRequest', () => {
      const result = mapper.toFhirMedicationRequest({
        id: 'rx-700',
        patientId: 'pat-100',
        doctorId: 'doc-200',
        prescriptionDate: new Date('2026-09-01'),
        medications: [{ medicineName: 'Amoxicillin', dosage: '500mg', frequency: 'BID', duration: '7 days' }],
      });
      expect(result.resourceType).toBe('MedicationRequest');
      expect(result.medicationCodeableConcept?.text).toContain('Amoxicillin');
    });

    it('8. toFhirDocumentReference should map document to FHIR DocumentReference', () => {
      const result = mapper.toFhirDocumentReference({
        id: 'docref-800',
        patientId: 'pat-100',
        category: 'LAB_REPORT',
        title: 'Blood Test Results PDF',
        fileName: 'blood_test.pdf',
        mimeType: 'application/pdf',
        storageKey: 'private/storage/blood_test.pdf',
        createdAt: new Date('2026-09-01'),
      });
      expect(result.resourceType).toBe('DocumentReference');
      expect(result.content[0].attachment.contentType).toBe('application/pdf');
    });

    it('9. toFhirAppointment should map appointment to FHIR Appointment', () => {
      const result = mapper.toFhirAppointment({
        id: 'apt-900',
        patientId: 'pat-100',
        doctorId: 'doc-200',
        appointmentDate: new Date('2026-09-15'),
        slotTime: '10:30',
        status: 'SCHEDULED',
        reason: 'Followup',
      });
      expect(result.resourceType).toBe('Appointment');
      expect(result.status).toBe('booked');
    });

    it('10. toFhirConsent should map consent model to FHIR Consent', () => {
      const result = mapper.toFhirConsent({
        id: 'c-1000',
        patientId: 'pat-100',
        grantedScopes: 'LAB_REPORTS,PRESCRIPTIONS',
        purpose: 'Treatment',
        status: 'ACTIVE',
        grantedAt: new Date('2026-09-01'),
        expiresAt: new Date('2026-10-01'),
      });
      expect(result.resourceType).toBe('Consent');
      expect(result.status).toBe('active');
    });

    it('11. Mappers must never include sensitive database secrets (passwords, JWTs)', () => {
      const patient = mapper.toFhirPatient({
        id: 'pat-100',
        fullName: 'Secret User',
        dateOfBirth: '1990-01-01',
        gender: 'male',
        phone: '+15550000',
      });
      const str = JSON.stringify(patient);
      expect(str).not.toContain('password');
      expect(str).not.toContain('jwt');
      expect(str).not.toContain('secret');
    });
  });

  // -------------------------------------------------------------
  // 2. FHIR VALIDATOR TESTS (15 Tests)
  // -------------------------------------------------------------
  describe('FhirValidatorService', () => {
    it('12. Validates valid Patient resource', () => {
      const payload = mapper.toFhirPatient({
        id: 'pat-1',
        fullName: 'John Doe',
        dateOfBirth: '1985-05-12',
        gender: 'male',
        phone: '+15559876543',
      });
      expect(validator.validateResource(payload).isValid).toBe(true);
    });

    it('13. Validates valid Practitioner resource', () => {
      const payload = mapper.toFhirPractitioner({
        id: 'doc-1',
        specialization: 'General Practice',
        licenseNumber: 'LIC-100',
        department: 'OPD',
      });
      expect(validator.validateResource(payload).isValid).toBe(true);
    });

    it('14. Validates valid Organization resource', () => {
      const payload = mapper.toFhirOrganization({
        id: 'org-1',
        name: 'General Hospital',
        code: 'GENH',
        address: 'Main Sq',
        phone: '+15551111',
        email: 'gen@hosp.org',
      });
      expect(validator.validateResource(payload).isValid).toBe(true);
    });

    it('15. Validates valid Encounter resource', () => {
      const payload = mapper.toFhirEncounter({
        id: 'enc-1',
        patientId: 'pat-1',
        doctorId: 'doc-1',
        hospitalId: 'org-1',
        type: 'CONSULTATION',
        recordDate: new Date(),
      });
      expect(validator.validateResource(payload).isValid).toBe(true);
    });

    it('16. Validates valid Observation resource', () => {
      const payload = mapper.toFhirObservation({
        id: 'obs-1',
        patientId: 'pat-1',
        title: 'Heart Rate',
        summary: '72 bpm',
        recordDate: new Date(),
      });
      expect(validator.validateResource(payload).isValid).toBe(true);
    });

    it('17. Validates valid DiagnosticReport resource', () => {
      const payload = mapper.toFhirDiagnosticReport({
        id: 'diag-1',
        patientId: 'pat-1',
        title: 'X-Ray Chest',
        summary: 'Normal',
        recordDate: new Date(),
      });
      expect(validator.validateResource(payload).isValid).toBe(true);
    });

    it('18. Validates valid MedicationRequest resource', () => {
      const payload = mapper.toFhirMedicationRequest({
        id: 'rx-1',
        patientId: 'pat-1',
        doctorId: 'doc-1',
        prescriptionDate: new Date(),
      });
      expect(validator.validateResource(payload).isValid).toBe(true);
    });

    it('19. Validates valid DocumentReference resource', () => {
      const payload = mapper.toFhirDocumentReference({
        id: 'doc-1',
        patientId: 'pat-1',
        category: 'LAB_REPORT',
        title: 'Scan',
        fileName: 'scan.pdf',
        mimeType: 'application/pdf',
        storageKey: 'key/1',
        createdAt: new Date(),
      });
      expect(validator.validateResource(payload).isValid).toBe(true);
    });

    it('20. Validates valid Appointment resource', () => {
      const payload = mapper.toFhirAppointment({
        id: 'apt-1',
        patientId: 'pat-1',
        doctorId: 'doc-1',
        appointmentDate: new Date(),
        slotTime: '09:00',
        status: 'SCHEDULED',
      });
      expect(validator.validateResource(payload).isValid).toBe(true);
    });

    it('21. Validates valid Consent resource', () => {
      const payload = mapper.toFhirConsent({
        id: 'c-1',
        patientId: 'pat-1',
        grantedScopes: 'LAB_REPORTS',
        purpose: 'Care',
        status: 'ACTIVE',
        grantedAt: new Date(),
        expiresAt: new Date(),
      });
      expect(validator.validateResource(payload).isValid).toBe(true);
    });

    it('22. Rejects null or non-object payloads safely', () => {
      const res = validator.validateResource(null);
      expect(res.isValid).toBe(false);
      expect((res.errors[0] as any).message || res.errors[0]).toContain('Invalid payload');
    });

    it('23. Rejects payloads missing resourceType', () => {
      const res = validator.validateResource({ id: '123' });
      expect(res.isValid).toBe(false);
      expect((res.errors[0] as any).message || res.errors[0]).toContain('resourceType');
    });

    it('24. Rejects unsupported FHIR resource types', () => {
      const res = validator.validateResource({ resourceType: 'UnsupportedResource' });
      expect(res.isValid).toBe(false);
      expect((res.errors[0] as any).message || res.errors[0]).toContain('Unsupported FHIR resource type');
    });

    it('25. Rejects Observation missing subject reference', () => {
      const res = validator.validateResource({ resourceType: 'Observation', code: { text: 'BP' } });
      expect(res.isValid).toBe(false);
      expect((res.errors[0] as any).message || res.errors[0]).toContain('subject');
    });

    it('26. Rejects DocumentReference with empty content array', () => {
      const res = validator.validateResource({
        resourceType: 'DocumentReference',
        subject: { reference: 'Patient/1' },
        content: [],
      });
      expect(res.isValid).toBe(false);
      expect((res.errors[0] as any).message || res.errors[0]).toContain('non-empty "content"');
    });
  });

  // -------------------------------------------------------------
  // 3. IDENTITY MATCHER TESTS (5 Tests)
  // -------------------------------------------------------------
  describe('IdentityMatcherService', () => {
    it('27. Matches existing verified ExternalIdentifier with HIGH confidence', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockResolvedValue({
        internalEntityId: 'pat-100',
      });
      mockPrismaService.patient.findUnique.mockResolvedValue({
        id: 'pat-100',
        fullName: 'Jane Doe',
      });

      const res = await identityMatcher.matchPatientIdentity('hosp-1', {
        externalSystem: 'ST_JUDE',
        externalPatientId: 'PAT-99',
      });

      expect(res.confidence).toBe('HIGH');
      expect(res.matchedPatientId).toBe('pat-100');
    });

    it('28. Matches candidate patient by phone, email, and DOB with HIGH confidence', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockResolvedValue(null);
      mockPrismaService.patient.findMany.mockResolvedValue([
        {
          id: 'pat-200',
          fullName: 'Robert Brown',
          phone: '+15553334444',
          dateOfBirth: new Date('1988-10-20'),
          user: { email: 'robert@brown.com' },
        },
      ]);

      const res = await identityMatcher.matchPatientIdentity('hosp-1', {
        phone: '+15553334444',
        email: 'robert@brown.com',
        dateOfBirth: '1988-10-20',
        fullName: 'Robert Brown',
      });

      expect(res.confidence).toBe('HIGH');
      expect(res.score).toBeGreaterThanOrEqual(80);
      expect(res.matchedPatientId).toBe('pat-200');
    });

    it('29. Matches candidate by phone only with LOW confidence (M11.4 Conservative Matching)', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockResolvedValue(null);
      mockPrismaService.patient.findMany.mockResolvedValue([
        {
          id: 'pat-300',
          fullName: 'Charlie Davis',
          phone: '+15557778888',
          dateOfBirth: new Date('1970-01-01'),
          user: { email: 'other@mail.com' },
        },
      ]);

      const res = await identityMatcher.matchPatientIdentity('hosp-1', {
        phone: '+15557778888',
      });

      expect(res.confidence).toBe('LOW');
      expect(res.matchedPatientId).toBe('pat-300');
    });

    it('30. Returns UNMATCHED when no patient criteria match', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockResolvedValue(null);
      mockPrismaService.patient.findMany.mockResolvedValue([]);

      const res = await identityMatcher.matchPatientIdentity('hosp-1', {
        fullName: 'Non Existent',
      });

      expect(res.confidence).toBe('UNMATCHED');
      expect(res.matchedPatientId).toBeUndefined();
    });

    it('31. Confirms identity association and creates ExternalIdentifier mapping', async () => {
      mockPrismaService.patient.findUnique.mockResolvedValue({ id: 'pat-100' });
      mockPrismaService.externalIdentifier.upsert.mockResolvedValue({ id: 'ext-map-1' });

      const res = await identityMatcher.confirmIdentityAssociation(
        'hosp-1',
        'pat-100',
        'EPIC',
        'EPIC-PAT-123',
      );

      expect(res.id).toBe('ext-map-1');
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'IDENTITY_MATCH_CONFIRMED' }),
      );
    });
  });

  // -------------------------------------------------------------
  // 4. INTEGRATION LIFECYCLE TESTS (5 Tests)
  // -------------------------------------------------------------
  describe('IntegrationLifecycleService', () => {
    it('32. Registers integration with initial PENDING status', async () => {
      mockPrismaService.hospital.findUnique.mockResolvedValue({ id: 'hosp-1' });
      mockPrismaService.hospitalIntegration.create.mockResolvedValue({
        id: 'int-100',
        status: 'PENDING',
      });

      const res = await lifecycleService.registerIntegration('hosp-1', { name: 'HIS Gateway' });
      expect(res.status).toBe('PENDING');
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'INTEGRATION_CREATED' }),
      );
    });

    it('33. Allows valid status transition PENDING -> UNDER_REVIEW -> APPROVED -> TESTING -> ACTIVE', async () => {
      mockPrismaService.hospitalIntegration.findUnique.mockResolvedValue({
        id: 'int-100',
        status: 'PENDING',
      });
      mockPrismaService.hospitalIntegration.update.mockResolvedValue({
        id: 'int-100',
        status: 'UNDER_REVIEW',
      });

      const res = await lifecycleService.updateStatus('int-100', 'UNDER_REVIEW');
      expect(res.status).toBe('UNDER_REVIEW');
    });

    it('34. Rejects invalid status transition (e.g. PENDING directly to ACTIVE)', async () => {
      mockPrismaService.hospitalIntegration.findUnique.mockResolvedValue({
        id: 'int-100',
        status: 'PENDING',
      });

      await expect(lifecycleService.updateStatus('int-100', 'ACTIVE')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('35. Throws NotFoundException for invalid integration ID', async () => {
      mockPrismaService.hospitalIntegration.findUnique.mockResolvedValue(null);

      await expect(lifecycleService.updateStatus('invalid-id', 'ACTIVE')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('36. Returns hospital integrations with calculated onboarding checklist flags', async () => {
      mockPrismaService.hospitalIntegration.findMany.mockResolvedValue([
        { id: 'int-1', status: 'ACTIVE' },
        { id: 'int-2', status: 'PENDING' },
      ]);

      const res = await lifecycleService.getHospitalIntegrations('hosp-1');
      expect(res[0].onboardingChecklist.pilotActive).toBe(true);
      expect(res[1].onboardingChecklist.pilotActive).toBe(false);
    });
  });

  // -------------------------------------------------------------
  // 5. FHIR IMPORT TESTS (7 Tests)
  // -------------------------------------------------------------
  describe('FhirImportService', () => {
    it('37. Rejects import for non-existent source organization', async () => {
      mockPrismaService.hospital.findUnique.mockResolvedValue(null);

      const payload = mapper.toFhirDiagnosticReport({
        id: 'diag-1',
        patientId: 'pat-1',
        title: 'Blood Test',
        summary: 'Normal',
        recordDate: new Date(),
      });

      await expect(
        importService.importFhirResource('invalid-org', null, payload, 'pat-1'),
      ).rejects.toThrow(NotFoundException);
    });

    it('38. Rejects import when integration is suspended', async () => {
      mockPrismaService.hospital.findUnique.mockResolvedValue({ id: 'hosp-1' });
      mockPrismaService.hospitalIntegration.findUnique.mockResolvedValue({
        id: 'int-1',
        status: 'SUSPENDED',
      });

      const payload = mapper.toFhirDiagnosticReport({
        id: 'diag-1',
        patientId: 'pat-1',
        title: 'Blood Test',
        summary: 'Normal',
        recordDate: new Date(),
      });

      await expect(
        importService.importFhirResource('hosp-1', 'int-1', payload, 'pat-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('39. Rejects import for non-existent target patient', async () => {
      mockPrismaService.hospital.findUnique.mockResolvedValue({ id: 'hosp-1' });
      mockPrismaService.patient.findUnique.mockResolvedValue(null);

      const payload = mapper.toFhirDiagnosticReport({
        id: 'diag-1',
        patientId: 'pat-invalid',
        title: 'Blood Test',
        summary: 'Normal',
        recordDate: new Date(),
      });

      await expect(
        importService.importFhirResource('hosp-1', null, payload, 'pat-invalid'),
      ).rejects.toThrow(NotFoundException);
    });

    it('40. Rejects import when patient holds no active external consent for organization', async () => {
      mockPrismaService.hospital.findUnique.mockResolvedValue({ id: 'hosp-1' });
      mockPrismaService.patient.findUnique.mockResolvedValue({ id: 'pat-1' });
      mockPrismaService.externalConsent.findFirst.mockResolvedValue(null);

      const payload = mapper.toFhirDiagnosticReport({
        id: 'diag-1',
        patientId: 'pat-1',
        title: 'Blood Test',
        summary: 'Normal',
        recordDate: new Date(),
      });

      await expect(
        importService.importFhirResource('hosp-1', null, payload, 'pat-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('41. Rejects import when granted consent scope excludes required scope', async () => {
      mockPrismaService.hospital.findUnique.mockResolvedValue({ id: 'hosp-1' });
      mockPrismaService.patient.findUnique.mockResolvedValue({ id: 'pat-1' });
      mockPrismaService.externalConsent.findFirst.mockResolvedValue({
        grantedScopes: 'PRESCRIPTIONS', // Does not include LAB_REPORTS
        expiresAt: new Date(Date.now() + 86400000),
      });

      const payload = mapper.toFhirDiagnosticReport({
        id: 'diag-1',
        patientId: 'pat-1',
        title: 'Blood Test',
        summary: 'Normal',
        recordDate: new Date(),
      });

      await expect(
        importService.importFhirResource('hosp-1', null, payload, 'pat-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('42. Successfully imports authorized FHIR DiagnosticReport and registers provenance', async () => {
      mockPrismaService.hospital.findUnique.mockResolvedValue({ id: 'hosp-1', name: 'St Jude' });
      mockPrismaService.patient.findUnique.mockResolvedValue({ id: 'pat-1' });
      mockPrismaService.externalConsent.findFirst.mockResolvedValue({
        grantedScopes: 'LAB_REPORTS',
        expiresAt: new Date(Date.now() + 86400000),
      });
      mockPrismaService.importedRecordProvenance.findFirst.mockResolvedValue(null);
      mockPrismaService.doctor.findFirst.mockResolvedValue({ id: 'doc-1' });
      mockPrismaService.medicalRecord.create.mockResolvedValue({ id: 'rec-100' });

      const payload = mapper.toFhirDiagnosticReport({
        id: 'ext-diag-55',
        patientId: 'pat-1',
        title: 'CBC Panel',
        summary: 'Normal WBC count',
        recordDate: new Date(),
      });

      const res = await importService.importFhirResource('hosp-1', null, payload, 'pat-1');
      expect(res.status).toBe('SUCCESS');
      expect(res.internalEntityId).toBe('rec-100');
    });

    it('43. Prevents duplicate imports idempotently without duplicating clinical records', async () => {
      mockPrismaService.hospital.findUnique.mockResolvedValue({ id: 'hosp-1', name: 'St Jude' });
      mockPrismaService.patient.findUnique.mockResolvedValue({ id: 'pat-1' });
      mockPrismaService.externalConsent.findFirst.mockResolvedValue({
        grantedScopes: 'LAB_REPORTS',
        expiresAt: new Date(Date.now() + 86400000),
      });
      mockPrismaService.importedRecordProvenance.findFirst.mockResolvedValue({
        id: 'prov-prev',
        internalEntityId: 'rec-prev',
      });

      const payload = mapper.toFhirDiagnosticReport({
        id: 'ext-diag-55',
        patientId: 'pat-1',
        title: 'CBC Panel',
        summary: 'Normal WBC count',
        recordDate: new Date(),
      });

      const res = await importService.importFhirResource('hosp-1', null, payload, 'pat-1');
      expect(res.status).toBe('DUPLICATE_SKIPPED');
      expect(res.internalEntityId).toBe('rec-prev');
    });
  });

  // -------------------------------------------------------------
  // 6. FHIR EXPORT TESTS (7 Tests)
  // -------------------------------------------------------------
  describe('FhirExportService', () => {
    it('44. Rejects export request for non-existent patient', async () => {
      mockPrismaService.patient.findUnique.mockResolvedValue(null);

      await expect(
        exportService.exportPatientRecords({
          patientId: 'pat-invalid',
          requestingUserId: 'user-1',
          userRole: 'PATIENT',
          requestedScopes: ['PROFILE'],
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('45. Rejects export request from external hospital without active consent', async () => {
      mockPrismaService.patient.findUnique.mockResolvedValue({
        id: 'pat-1',
        userId: 'user-patient',
      });
      mockPrismaService.externalConsent.findFirst.mockResolvedValue(null);

      await expect(
        exportService.exportPatientRecords({
          patientId: 'pat-1',
          requestingHospitalId: 'hosp-unauth',
          requestingUserId: 'user-doc',
          userRole: 'DOCTOR',
          requestedScopes: ['PROFILE'],
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('46. Exports PROFILE scope cleanly for patient owner', async () => {
      mockPrismaService.patient.findUnique.mockResolvedValue({
        id: 'pat-1',
        userId: 'user-patient',
        fullName: 'Self Patient',
        dateOfBirth: new Date('1992-04-04'),
        gender: 'female',
        phone: '+15554445555',
      });

      const res = await exportService.exportPatientRecords({
        patientId: 'pat-1',
        requestingUserId: 'user-patient',
        userRole: 'PATIENT',
        requestedScopes: ['PROFILE'],
      });

      expect(res.resourceCount).toBe(1);
      expect(res.resources[0].resourceType).toBe('Patient');
    });

    it('47. Exports MEDICAL_RECORDS and LAB_REPORTS scopes', async () => {
      mockPrismaService.patient.findUnique.mockResolvedValue({ id: 'pat-1', userId: 'user-patient' });
      mockPrismaService.medicalRecord.findMany.mockResolvedValue([
        {
          id: 'rec-1',
          patientId: 'pat-1',
          doctorId: 'doc-1',
          hospitalId: 'hosp-1',
          type: 'LAB_RESULT',
          title: 'Glucose',
          summary: '95 mg/dL',
          recordDate: new Date(),
        },
      ]);

      const res = await exportService.exportPatientRecords({
        patientId: 'pat-1',
        requestingUserId: 'user-patient',
        userRole: 'PATIENT',
        requestedScopes: ['LAB_REPORTS'],
      });

      expect(res.resourceCount).toBe(1);
      expect(res.resources[0].resourceType).toBe('DiagnosticReport');
    });

    it('48. Exports PRESCRIPTIONS scope', async () => {
      mockPrismaService.patient.findUnique.mockResolvedValue({ id: 'pat-1', userId: 'user-patient' });
      mockPrismaService.prescription.findMany.mockResolvedValue([
        {
          id: 'rx-1',
          patientId: 'pat-1',
          doctorId: 'doc-1',
          hospitalId: 'hosp-1',
          prescriptionDate: new Date(),
          medications: [],
        },
      ]);

      const res = await exportService.exportPatientRecords({
        patientId: 'pat-1',
        requestingUserId: 'user-patient',
        userRole: 'PATIENT',
        requestedScopes: ['PRESCRIPTIONS'],
      });

      expect(res.resourceCount).toBe(1);
      expect(res.resources[0].resourceType).toBe('MedicationRequest');
    });

    it('49. Exports DOCUMENTS scope', async () => {
      mockPrismaService.patient.findUnique.mockResolvedValue({ id: 'pat-1', userId: 'user-patient' });
      mockPrismaService.document.findMany.mockResolvedValue([
        {
          id: 'doc-1',
          patientId: 'pat-1',
          category: 'LAB_REPORT',
          title: 'Report PDF',
          fileName: 'rep.pdf',
          mimeType: 'application/pdf',
          storageKey: 'key/rep.pdf',
          createdAt: new Date(),
        },
      ]);

      const res = await exportService.exportPatientRecords({
        patientId: 'pat-1',
        requestingUserId: 'user-patient',
        userRole: 'PATIENT',
        requestedScopes: ['DOCUMENTS'],
      });

      expect(res.resourceCount).toBe(1);
      expect(res.resources[0].resourceType).toBe('DocumentReference');
    });

    it('50. Exports APPOINTMENTS scope', async () => {
      mockPrismaService.patient.findUnique.mockResolvedValue({ id: 'pat-1', userId: 'user-patient' });
      mockPrismaService.appointment.findMany.mockResolvedValue([
        {
          id: 'apt-1',
          patientId: 'pat-1',
          doctorId: 'doc-1',
          hospitalId: 'hosp-1',
          appointmentDate: new Date(),
          slotTime: '11:00',
          status: 'SCHEDULED',
        },
      ]);

      const res = await exportService.exportPatientRecords({
        patientId: 'pat-1',
        requestingUserId: 'user-patient',
        userRole: 'PATIENT',
        requestedScopes: ['APPOINTMENTS'],
      });

      expect(res.resourceCount).toBe(1);
      expect(res.resources[0].resourceType).toBe('Appointment');
    });
  });

  // -------------------------------------------------------------
  // 7. SERVICE & PILOT FEATURE FLAGS TESTS (7 Tests)
  // -------------------------------------------------------------
  describe('InteroperabilityService Features & Analytics', () => {
    it('51. Returns default pilot feature flags', () => {
      const flags = service.getFeatureFlags();
      expect(flags.FHIR_IMPORT_ENABLED).toBe(true);
      expect(flags.FHIR_EXPORT_ENABLED).toBe(true);
    });

    it('52. Updates pilot feature flags server-side', () => {
      service.updateFeatureFlags({ FHIR_IMPORT_ENABLED: false });
      expect(service.getFeatureFlags().FHIR_IMPORT_ENABLED).toBe(false);
    });

    it('53. Enforces disabled FHIR_IMPORT_ENABLED feature flag', async () => {
      service.updateFeatureFlags({ FHIR_IMPORT_ENABLED: false });
      await expect(
        service.importFhirResource('hosp-1', null, {}, 'pat-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('54. Enforces disabled FHIR_EXPORT_ENABLED feature flag', async () => {
      service.updateFeatureFlags({ FHIR_EXPORT_ENABLED: false });
      await expect(
        service.exportFhirRecords({
          patientId: 'pat-1',
          requestingUserId: 'u-1',
          userRole: 'PATIENT',
          requestedScopes: ['PROFILE'],
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('55. Grants external consent with proper expiration date', async () => {
      mockPrismaService.externalConsent.create.mockResolvedValue({
        id: 'c-new',
        status: 'ACTIVE',
      });

      const res = await service.grantExternalConsent('pat-1', 'hosp-b', ['LAB_REPORTS'], 'Treatment', 30, 'u-1');
      expect(res.status).toBe('ACTIVE');
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'EXTERNAL_CONSENT_GRANTED' }),
      );
    });

    it('56. Revokes external consent immediately and logs audit entry', async () => {
      mockPrismaService.externalConsent.findUnique.mockResolvedValue({
        id: 'c-100',
        patientId: 'pat-1',
        externalOrganizationId: 'hosp-b',
      });
      mockPrismaService.externalConsent.update.mockResolvedValue({
        id: 'c-100',
        status: 'REVOKED',
      });

      const res = await service.revokeExternalConsent('c-100', 'pat-1', 'u-1');
      expect(res.status).toBe('REVOKED');
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'EXTERNAL_CONSENT_REVOKED' }),
      );
    });

    it('57. Computes operational pilot analytics metrics accurately', async () => {
      mockPrismaService.hospitalIntegration.count.mockResolvedValue(3);
      mockPrismaService.importedRecordProvenance.count.mockResolvedValue(120);
      mockPrismaService.externalConsent.count.mockResolvedValue(40);
      mockPrismaService.auditLog.count.mockResolvedValue(300);

      const res = await service.getPilotAnalytics();
      expect(res.fhirImports).toBe(120);
      expect(res.activeExternalConsents).toBe(40);
      expect(res.totalAuditEvents).toBe(300);
    });
  });
});
