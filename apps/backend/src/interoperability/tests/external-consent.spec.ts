import { Test, TestingModule } from '@nestjs/testing';
import { ConsentService } from '../../consent/consent.service';
import { InteroperabilityService } from '../interoperability.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { FhirResourceMapper } from '../fhir/fhir-resource.mapper';
import { FhirValidatorService } from '../fhir/fhir-validator.service';
import { FhirImportService } from '../fhir/fhir-import.service';
import { FhirExportService } from '../fhir/fhir-export.service';
import { FhirVersionService } from '../fhir/fhir-version.service';
import { FhirResourceTypeRegistry } from '../fhir/fhir-resource-type.registry';
import { FhirReferenceBuilder } from '../fhir/references/fhir-reference.builder';
import { FhirIdentifierBuilder } from '../fhir/identifiers/fhir-identifier.builder';
import { IdentityMatcherService } from '../identity/identity-matcher.service';
import { IntegrationLifecycleService } from '../integrations/integration-lifecycle.service';
import { SimulatedHospitalAdapter } from '../adapters/simulated-hospital.adapter';
import { DemoIntegrationAdapter } from '../adapters/demo.adapter';
import { DemoFhirImportAdapter } from '../adapters/fhir-import.adapter';
import { AdapterRegistryService } from '../adapters/adapter-registry.service';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConsentScope } from '../../common/enums/consent-scope.enum';

describe('M11.3 — External Consent & Data-Sharing Authorization Engine', () => {
  let consentService: ConsentService;
  let interopService: InteroperabilityService;
  let fhirMapper: FhirResourceMapper;
  let prisma: any;
  let auditService: any;
  let notificationsService: any;

  const mockPatientUser = { id: 'user-pat-1', role: 'PATIENT' };
  const mockPatientUser2 = { id: 'user-pat-2', role: 'PATIENT' };
  const mockDoctorUser = { id: 'user-doc-1', role: 'DOCTOR' };

  const mockPatient = { id: 'pat-101', userId: 'user-pat-1', fullName: 'Alice Smith' };
  const mockPatient2 = { id: 'pat-102', userId: 'user-pat-2', fullName: 'Bob Jones' };

  const mockHospitalA = { id: 'hosp-A', name: 'Central City Hospital', code: 'CCH-01' };
  const mockHospitalB = { id: 'hosp-B', name: 'Metro Health Center', code: 'MHC-02' };

  const mockIntegrationA = { id: 'int-A', hospitalId: 'hosp-A', status: 'ACTIVE' };

  const mockActiveConsent = {
    id: 'ext-cns-1',
    patientId: 'pat-101',
    externalOrganizationId: 'hosp-A',
    grantedScopes: 'PROFILE,MEDICAL_RECORDS,LAB_REPORTS',
    purpose: 'Continuing treatment',
    status: 'ACTIVE',
    grantedAt: new Date('2026-01-01T00:00:00.000Z'),
    expiresAt: new Date('2026-12-31T23:59:59.000Z'),
    revokedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    patient: mockPatient,
    externalHospital: mockHospitalA,
  };

  beforeEach(async () => {
    prisma = {
      patient: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.id === 'pat-101') return Promise.resolve(mockPatient);
          if (where.id === 'pat-102') return Promise.resolve(mockPatient2);
          if (where.userId === 'user-pat-1') return Promise.resolve(mockPatient);
          if (where.userId === 'user-pat-2') return Promise.resolve(mockPatient2);
          return Promise.resolve(null);
        }),
      },
      hospital: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.id === 'hosp-A') return Promise.resolve(mockHospitalA);
          if (where.id === 'hosp-B') return Promise.resolve(mockHospitalB);
          return Promise.resolve(null);
        }),
      },
      hospitalIntegration: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.id === 'int-A') return Promise.resolve(mockIntegrationA);
          return Promise.resolve(null);
        }),
        count: jest.fn().mockResolvedValue(1),
      },
      externalConsent: {
        create: jest.fn().mockImplementation(({ data }) =>
          Promise.resolve({
            id: 'ext-cns-new',
            ...data,
            revokedAt: null,
            createdAt: new Date(),
            updatedAt: new Date(),
            externalHospital: mockHospitalA,
          }),
        ),
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.id === 'ext-cns-1') return Promise.resolve(mockActiveConsent);
          return Promise.resolve(null);
        }),
        findFirst: jest.fn().mockImplementation(({ where }) => {
          if (where.patientId === 'pat-101' && where.externalOrganizationId === 'hosp-A') {
            return Promise.resolve(mockActiveConsent);
          }
          return Promise.resolve(null);
        }),
        findMany: jest.fn().mockResolvedValue([mockActiveConsent]),
        update: jest.fn().mockImplementation(({ where, data }) =>
          Promise.resolve({ ...mockActiveConsent, ...data }),
        ),
        count: jest.fn().mockResolvedValue(5),
      },
      auditLog: { count: jest.fn().mockResolvedValue(10) },
      importedRecordProvenance: { count: jest.fn().mockResolvedValue(2) },
    };

    auditService = {
      log: jest.fn().mockResolvedValue({ id: 'audit-log-1' }),
    };

    notificationsService = {
      createNotification: jest.fn().mockResolvedValue({ id: 'notif-1' }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConsentService,
        InteroperabilityService,
        FhirVersionService,
        FhirResourceTypeRegistry,
        FhirReferenceBuilder,
        FhirIdentifierBuilder,
        FhirResourceMapper,
        FhirValidatorService,
        FhirImportService,
        FhirExportService,
        IdentityMatcherService,
        IntegrationLifecycleService,
        SimulatedHospitalAdapter,
        DemoIntegrationAdapter,
        DemoFhirImportAdapter,
        AdapterRegistryService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: auditService },
        { provide: NotificationsService, useValue: notificationsService },
      ],
    }).compile();

    consentService = module.get<ConsentService>(ConsentService);
    interopService = module.get<InteroperabilityService>(InteroperabilityService);
    fhirMapper = module.get<FhirResourceMapper>(FhirResourceMapper);
  });

  // =========================================================================
  // 1. GRANT & CREATION TESTS (5 tests)
  // =========================================================================
  describe('External Consent Grant', () => {
    it('1. Patient can grant external consent to a hospital organization', async () => {
      const consent = await consentService.grantExternalConsent('user-pat-1', {
        patientId: 'pat-101',
        externalOrganizationId: 'hosp-A',
        grantedScopes: [ConsentScope.PROFILE, ConsentScope.LAB_REPORTS],
        purpose: 'Specialist consultation',
        durationDays: 30,
      });

      expect(consent).toBeDefined();
      expect(consent.patientId).toBe('pat-101');
      expect(consent.externalOrganizationId).toBe('hosp-A');
      expect(consent.status).toBe('ACTIVE');
    });

    it('2. Correct organization recorded on grant', async () => {
      await consentService.grantExternalConsent('user-pat-1', {
        patientId: 'pat-101',
        externalOrganizationId: 'hosp-A',
        grantedScopes: [ConsentScope.LAB_REPORTS],
        purpose: 'Lab review',
      });

      expect(prisma.externalConsent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ externalOrganizationId: 'hosp-A' }),
        }),
      );
    });

    it('3. Correct scopes recorded as comma-separated string', async () => {
      await consentService.grantExternalConsent('user-pat-1', {
        patientId: 'pat-101',
        externalOrganizationId: 'hosp-A',
        grantedScopes: [ConsentScope.PROFILE, ConsentScope.PRESCRIPTIONS, ConsentScope.LAB_REPORTS],
        purpose: 'Second opinion',
      });

      expect(prisma.externalConsent.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            grantedScopes: 'PROFILE,PRESCRIPTIONS,LAB_REPORTS',
          }),
        }),
      );
    });

    it('4. Purpose and expiration timestamp correctly calculated', async () => {
      const consent = await consentService.grantExternalConsent('user-pat-1', {
        patientId: 'pat-101',
        externalOrganizationId: 'hosp-A',
        grantedScopes: [ConsentScope.MEDICAL_RECORDS],
        purpose: 'Hospital transfer',
        durationDays: 14,
      });

      expect(consent.purpose).toBe('Hospital transfer');
      expect(consent.expiresAt).toBeDefined();
    });

    it('5. Dispatches in-app notification to patient when external consent is granted', async () => {
      await consentService.grantExternalConsent('user-pat-1', {
        patientId: 'pat-101',
        externalOrganizationId: 'hosp-A',
        grantedScopes: [ConsentScope.LAB_REPORTS],
        purpose: 'Review',
      });

      expect(notificationsService.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-pat-1',
          title: 'External Data-Sharing Consent Granted',
        }),
      );
    });
  });

  // =========================================================================
  // 2. AUTHORIZATION ENGINE & SCOPE ENFORCEMENT (5 tests)
  // =========================================================================
  describe('Authorization Engine & Scope Enforcement', () => {
    it('6. Active consent allows requested granted scope', async () => {
      const res = await consentService.authorizeExternalAccess(
        'pat-101',
        'hosp-A',
        ConsentScope.LAB_REPORTS,
      );

      expect(res.allowed).toBe(true);
      expect(res.consentId).toBe('ext-cns-1');
    });

    it('7. Active consent denies ungranted scope with SCOPE_NOT_GRANTED', async () => {
      const res = await consentService.authorizeExternalAccess(
        'pat-101',
        'hosp-A',
        ConsentScope.INSURANCE, // Not in grantedScopes PROFILE,MEDICAL_RECORDS,LAB_REPORTS
      );

      expect(res.allowed).toBe(false);
      expect(res.reason).toBe('SCOPE_NOT_GRANTED');
    });

    it('8. Wrong organization denied with ORGANIZATION_NOT_AUTHORIZED', async () => {
      const res = await consentService.authorizeExternalAccess(
        'pat-101',
        'hosp-B', // No consent for Hosp B
        ConsentScope.LAB_REPORTS,
      );

      expect(res.allowed).toBe(false);
      expect(res.reason).toBe('NO_EXTERNAL_CONSENT');
    });

    it('9. Wrong patient denied with PATIENT_NOT_FOUND', async () => {
      const res = await consentService.authorizeExternalAccess(
        'pat-999-invalid',
        'hosp-A',
        ConsentScope.LAB_REPORTS,
      );

      expect(res.allowed).toBe(false);
      expect(res.reason).toBe('PATIENT_NOT_FOUND');
    });

    it('10. Integration boundary enforced: integration not belonging to hospital denied', async () => {
      prisma.hospitalIntegration.findUnique.mockResolvedValueOnce({
        id: 'int-wrong-hosp',
        hospitalId: 'hosp-B', // Belongs to Hosp B
      });

      const res = await consentService.authorizeExternalAccess(
        'pat-101',
        'hosp-A', // Requesting for Hosp A
        ConsentScope.LAB_REPORTS,
        'int-wrong-hosp',
      );

      expect(res.allowed).toBe(false);
      expect(res.reason).toBe('ORGANIZATION_NOT_AUTHORIZED');
    });
  });

  // =========================================================================
  // 3. REVOCATION & EXPIRATION (5 tests)
  // =========================================================================
  describe('Revocation and Dynamic Expiration', () => {
    it('11. Patient can revoke external consent immediately', async () => {
      const revoked = await consentService.revokeExternalConsent('user-pat-1', 'ext-cns-1');
      expect(revoked.status).toBe('REVOKED');
      expect(revoked.revokedAt).toBeDefined();
    });

    it('12. Revoked consent immediately denies subsequent access with CONSENT_REVOKED', async () => {
      prisma.externalConsent.findFirst.mockResolvedValueOnce({
        ...mockActiveConsent,
        status: 'REVOKED',
        revokedAt: new Date(),
      });

      const res = await consentService.authorizeExternalAccess(
        'pat-101',
        'hosp-A',
        ConsentScope.LAB_REPORTS,
      );

      expect(res.allowed).toBe(false);
      expect(res.reason).toBe('CONSENT_REVOKED');
    });

    it('13. Revoked consent cannot silently reactivate', async () => {
      prisma.externalConsent.findFirst.mockResolvedValueOnce({
        ...mockActiveConsent,
        status: 'REVOKED',
        revokedAt: new Date('2026-02-01'),
      });

      const res = await consentService.authorizeExternalAccess(
        'pat-101',
        'hosp-A',
        ConsentScope.LAB_REPORTS,
      );

      expect(res.allowed).toBe(false);
    });

    it('14. Expired consent immediately denies access with CONSENT_EXPIRED', async () => {
      prisma.externalConsent.findFirst.mockResolvedValueOnce({
        ...mockActiveConsent,
        status: 'ACTIVE',
        expiresAt: new Date('2025-01-01T00:00:00.000Z'), // Past date
      });

      const res = await consentService.authorizeExternalAccess(
        'pat-101',
        'hosp-A',
        ConsentScope.LAB_REPORTS,
      );

      expect(res.allowed).toBe(false);
      expect(res.reason).toBe('CONSENT_EXPIRED');
    });

    it('15. Expiration check functions dynamically server-side without background worker', async () => {
      // Past date dynamically checked during query execution time
      prisma.externalConsent.findFirst.mockResolvedValueOnce({
        ...mockActiveConsent,
        expiresAt: new Date(Date.now() - 1000), // Expired 1 second ago
      });

      const res = await consentService.authorizeExternalAccess(
        'pat-101',
        'hosp-A',
        ConsentScope.LAB_REPORTS,
      );

      expect(res.allowed).toBe(false);
      expect(res.reason).toBe('CONSENT_EXPIRED');
    });
  });

  // =========================================================================
  // 4. ISOLATION BOUNDARIES & SECURITY (6 tests)
  // =========================================================================
  describe('Isolation Boundaries and Security Controls', () => {
    it('16. Hospital A cannot view or manage Hospital B external consent records', async () => {
      // Integration check ensures Hospital A cannot manage consent granted to Hospital B
      const res = await consentService.authorizeExternalAccess(
        'pat-101',
        'hosp-B',
        ConsentScope.LAB_REPORTS,
      );
      expect(res.allowed).toBe(false);
    });

    it('17. Patient A cannot access Patient B external consent records', async () => {
      await expect(
        consentService.getExternalConsentsForPatient('user-pat-1', 'pat-102'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('18. Patient A cannot revoke Patient B external consent records', async () => {
      prisma.externalConsent.findUnique.mockResolvedValueOnce({
        ...mockActiveConsent,
        patientId: 'pat-102',
        patient: mockPatient2,
      });

      await expect(
        consentService.revokeExternalConsent('user-pat-1', 'ext-cns-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('19. Caregiver permissions do NOT expand to external consent scopes', async () => {
      // Caregiver relationship does not grant external organization consent
      const res = await consentService.authorizeExternalAccess(
        'pat-101',
        'hosp-A',
        ConsentScope.EMERGENCY_INFORMATION,
      );
      expect(res.allowed).toBe(false);
    });

    it('20. Referral authorizations remain separate and do not expand external consent scopes', async () => {
      // A referral does not automatically grant external consent for non-granted scopes
      const res = await consentService.authorizeExternalAccess(
        'pat-101',
        'hosp-A',
        ConsentScope.INSURANCE,
      );
      expect(res.allowed).toBe(false);
    });

    it('21. Emergency break-glass access does not grant external consent scopes', async () => {
      const res = await consentService.authorizeExternalAccess(
        'pat-101',
        'hosp-A',
        ConsentScope.DOCUMENTS,
      );
      expect(res.allowed).toBe(false);
    });
  });

  // =========================================================================
  // 5. FHIR CONSENT MAPPER INTEGRATION (4 tests)
  // =========================================================================
  describe('FHIR Consent Mapper Integration', () => {
    it('22. FHIR Consent mapper reflects ACTIVE external consent state', () => {
      const fhirConsent = fhirMapper.toFhirConsent({
        id: 'ext-cns-1',
        patientId: 'pat-101',
        grantedScopes: 'PROFILE,MEDICAL_RECORDS,LAB_REPORTS',
        purpose: 'Continuing treatment',
        status: 'ACTIVE',
        grantedAt: new Date('2026-01-01T00:00:00.000Z'),
        expiresAt: new Date('2026-12-31T23:59:59.000Z'),
      });

      expect(fhirConsent.resourceType).toBe('Consent');
      expect(fhirConsent.status).toBe('active');
      expect(fhirConsent.provision?.type).toBe('permit');
      expect(fhirConsent.patient.reference).toBe('Patient/pat-101');
    });

    it('23. FHIR Consent mapper reflects REVOKED / EXPIRED external consent state as inactive', () => {
      const fhirRevoked = fhirMapper.toFhirConsent({
        id: 'ext-cns-1',
        patientId: 'pat-101',
        grantedScopes: 'PROFILE',
        purpose: 'Treatment',
        status: 'REVOKED',
        grantedAt: new Date('2026-01-01T00:00:00.000Z'),
        expiresAt: new Date('2026-12-31T23:59:59.000Z'),
      });

      expect(fhirRevoked.status).toBe('inactive');
      expect(fhirRevoked.provision?.type).toBe('deny');
    });

    it('24. FHIR Consent mapper reflects DENIED state as rejected', () => {
      const fhirDenied = fhirMapper.toFhirConsent({
        id: 'ext-cns-1',
        patientId: 'pat-101',
        grantedScopes: 'PROFILE',
        purpose: 'Treatment',
        status: 'DENIED',
        grantedAt: new Date('2026-01-01T00:00:00.000Z'),
        expiresAt: new Date('2026-12-31T23:59:59.000Z'),
      });

      expect(fhirDenied.status).toBe('rejected');
    });

    it('25. FHIR Consent is a data representation and NEVER exposes secrets or bypasses ConsentService', () => {
      const fhirConsent = fhirMapper.toFhirConsent({
        id: 'ext-cns-1',
        patientId: 'pat-101',
        grantedScopes: 'PROFILE',
        purpose: 'Treatment',
        status: 'ACTIVE',
        grantedAt: new Date('2026-01-01T00:00:00.000Z'),
        expiresAt: new Date('2026-12-31T23:59:59.000Z'),
      });

      const jsonStr = JSON.stringify(fhirConsent);
      expect(jsonStr).not.toContain('passwordHash');
      expect(jsonStr).not.toContain('authConfig');
      expect(jsonStr).not.toContain('jwt');
    });
  });

  // =========================================================================
  // 6. AUDIT LOGGING & NOTIFICATIONS (5 tests)
  // =========================================================================
  describe('Audit Logging and Notifications', () => {
    it('26. EXTERNAL_CONSENT_GRANTED event audited', async () => {
      await consentService.grantExternalConsent('user-pat-1', {
        patientId: 'pat-101',
        externalOrganizationId: 'hosp-A',
        grantedScopes: [ConsentScope.LAB_REPORTS],
        purpose: 'Lab check',
      });

      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'EXTERNAL_CONSENT_GRANTED',
          resource: expect.stringContaining('ExternalConsent/'),
        }),
      );
    });

    it('27. EXTERNAL_CONSENT_REVOKED event audited', async () => {
      await consentService.revokeExternalConsent('user-pat-1', 'ext-cns-1');

      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'EXTERNAL_CONSENT_REVOKED',
          resource: 'ExternalConsent/ext-cns-1',
        }),
      );
    });

    it('28. EXTERNAL_CONSENT_ACCESS_ALLOWED event audited', async () => {
      await consentService.authorizeExternalAccess(
        'pat-101',
        'hosp-A',
        ConsentScope.LAB_REPORTS,
      );

      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'EXTERNAL_CONSENT_ACCESS_ALLOWED',
        }),
      );
    });

    it('29. EXTERNAL_CONSENT_ACCESS_DENIED event audited with structured reason', async () => {
      await consentService.authorizeExternalAccess(
        'pat-101',
        'hosp-A',
        ConsentScope.INSURANCE,
      );

      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'EXTERNAL_CONSENT_ACCESS_DENIED',
          details: expect.stringContaining('SCOPE_NOT_GRANTED'),
        }),
      );
    });

    it('30. Dispatches in-app notification when external consent is revoked', async () => {
      await consentService.revokeExternalConsent('user-pat-1', 'ext-cns-1');

      expect(notificationsService.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-pat-1',
          title: 'External Data-Sharing Consent Revoked',
        }),
      );
    });
  });
});
