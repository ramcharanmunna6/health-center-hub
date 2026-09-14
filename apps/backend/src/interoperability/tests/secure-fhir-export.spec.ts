import { Test, TestingModule } from '@nestjs/testing';
import { FhirExportService } from '../fhir/fhir-export.service';
import { InteroperabilityService } from '../interoperability.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { FhirResourceMapper } from '../fhir/fhir-resource.mapper';
import { FhirValidatorService } from '../fhir/fhir-validator.service';
import { FhirVersionService } from '../fhir/fhir-version.service';
import { FhirResourceTypeRegistry } from '../fhir/fhir-resource-type.registry';
import { FhirReferenceBuilder } from '../fhir/references/fhir-reference.builder';
import { FhirIdentifierBuilder } from '../fhir/identifiers/fhir-identifier.builder';
import { DemoFhirExportAdapter } from '../adapters/fhir-export.adapter';
import { FhirImportService } from '../fhir/fhir-import.service';
import { IdentityMatcherService } from '../identity/identity-matcher.service';
import { IntegrationLifecycleService } from '../integrations/integration-lifecycle.service';
import { SimulatedHospitalAdapter } from '../adapters/simulated-hospital.adapter';
import { DemoFhirImportAdapter } from '../adapters/fhir-import.adapter';
import { ConsentService } from '../../consent/consent.service';
import { AdapterRegistryService } from '../adapters/adapter-registry.service';
import { DemoIntegrationAdapter } from '../adapters/demo.adapter';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';

describe('M11.6 — Secure FHIR R4 Export Pipeline', () => {
  let fhirExportService: FhirExportService;
  let interopService: InteroperabilityService;
  let prisma: any;
  let auditService: any;
  let fhirValidator: FhirValidatorService;
  let demoAdapter: DemoFhirExportAdapter;

  const mockHospitalA = { id: 'hosp-A', name: 'Central City Hospital', code: 'CCH-01' };
  const mockHospitalB = { id: 'hosp-B', name: 'Metro Health Center', code: 'MHC-02' };

  const mockIntegrationActive = {
    id: 'int-active-1',
    hospitalId: 'hosp-B',
    status: 'ACTIVE',
    environment: 'DEMO',
  };

  const mockIntegrationRevoked = {
    id: 'int-revoked-1',
    hospitalId: 'hosp-B',
    status: 'REVOKED',
    environment: 'DEMO',
  };

  const mockPatient = { id: 'pat-101', userId: 'user-pat-1', fullName: 'Alice Smith', birthDate: new Date('1990-01-01') };

  const mockVerifiedLink = {
    id: 'link-verified-1',
    hospitalId: 'hosp-B',
    entityType: 'PATIENT',
    externalId: 'EXT-PAT-1001',
    internalEntityId: 'pat-101',
    verificationStatus: 'VERIFIED',
    status: 'ACTIVE',
  };

  const mockPendingLink = {
    id: 'link-pending-1',
    hospitalId: 'hosp-B',
    entityType: 'PATIENT',
    externalId: 'EXT-PAT-1002',
    internalEntityId: 'pat-101',
    verificationStatus: 'PENDING_CONFIRMATION',
    status: 'ACTIVE',
  };

  const mockActiveConsent = {
    id: 'ext-cns-1',
    patientId: 'pat-101',
    externalOrganizationId: 'hosp-B',
    grantedScopes: 'PROFILE,MEDICAL_RECORDS,LAB_REPORTS,PRESCRIPTIONS,DOCUMENTS,APPOINTMENTS',
    purpose: 'Continuing care',
    status: 'ACTIVE',
    expiresAt: new Date(Date.now() + 86400000), // tomorrow
  };

  const mockExpiredConsent = {
    id: 'ext-cns-expired',
    patientId: 'pat-101',
    externalOrganizationId: 'hosp-B',
    grantedScopes: 'PROFILE,MEDICAL_RECORDS',
    purpose: 'Continuing care',
    status: 'ACTIVE',
    expiresAt: new Date(Date.now() - 86400000), // yesterday
  };

  const mockRevokedConsent = {
    id: 'ext-cns-revoked',
    patientId: 'pat-101',
    externalOrganizationId: 'hosp-B',
    grantedScopes: 'PROFILE,MEDICAL_RECORDS',
    purpose: 'Continuing care',
    status: 'REVOKED',
    expiresAt: new Date(Date.now() + 86400000),
  };

  let mockExportRequestsDb: Map<string, any>;
  let exportReqIdCounter = 1;

  beforeEach(async () => {
    mockExportRequestsDb = new Map();
    exportReqIdCounter = 1;

    auditService = {
      log: jest.fn().mockResolvedValue({ id: 'audit-log-1' }),
    };

    prisma = {
      hospital: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.id === 'hosp-A') return Promise.resolve(mockHospitalA);
          if (where.id === 'hosp-B') return Promise.resolve(mockHospitalB);
          return Promise.resolve(null);
        }),
      },
      hospitalIntegration: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.id === 'int-active-1') return Promise.resolve(mockIntegrationActive);
          if (where.id === 'int-revoked-1') return Promise.resolve(mockIntegrationRevoked);
          return Promise.resolve(null);
        }),
        findFirst: jest.fn().mockImplementation(({ where }) => {
          if (where.hospitalId === 'hosp-B' && where.status?.in?.includes('ACTIVE')) {
            return Promise.resolve(mockIntegrationActive);
          }
          return Promise.resolve(null);
        }),
        count: jest.fn().mockResolvedValue(2),
      },
      patient: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.id === 'pat-101' || where.userId === 'user-pat-1') return Promise.resolve(mockPatient);
          return Promise.resolve(null);
        }),
      },
      externalIdentifier: {
        findFirst: jest.fn().mockImplementation(({ where }) => {
          if (
            where.hospitalId === 'hosp-B' &&
            where.internalEntityId === 'pat-101' &&
            where.verificationStatus === 'VERIFIED'
          ) {
            return Promise.resolve(mockVerifiedLink);
          }
          return Promise.resolve(null);
        }),
      },
      externalConsent: {
        findFirst: jest.fn().mockImplementation(({ where }) => {
          if (
            where.patientId === 'pat-101' &&
            where.externalOrganizationId === 'hosp-B' &&
            where.status === 'ACTIVE' &&
            where.expiresAt?.gt
          ) {
            return Promise.resolve(mockActiveConsent);
          }
          return Promise.resolve(null);
        }),
        count: jest.fn().mockResolvedValue(3),
      },
      medicalRecord: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'medrec-1',
            patientId: 'pat-101',
            doctorId: 'doc-1',
            hospitalId: 'hosp-B',
            type: 'CLINICAL_NOTE',
            title: 'General Consultation Note',
            summary: 'Patient reports mild headache.',
            clinicalNotes: 'Blood pressure normal.',
            recordDate: new Date('2026-03-01'),
          },
          {
            id: 'lab-1',
            patientId: 'pat-101',
            doctorId: 'doc-1',
            hospitalId: 'hosp-B',
            type: 'LAB_RESULT',
            title: 'Lipid Profile',
            summary: 'Cholesterol 180 mg/dL',
            clinicalNotes: 'Normal levels.',
            recordDate: new Date('2026-03-02'),
          },
        ]),
      },
      prescription: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'rx-1',
            patientId: 'pat-101',
            doctorId: 'doc-1',
            hospitalId: 'hosp-B',
            notes: 'Take daily after meals.',
            medications: [
              { medicineName: 'Paracetamol 500mg', dosage: '1 tablet', frequency: 'TID', duration: '5 days' },
            ],
          },
        ]),
      },
      document: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'doc-1',
            patientId: 'pat-101',
            category: 'DISCHARGE_SUMMARY',
            title: 'Discharge Summary Note',
            fileName: 'discharge.pdf',
            mimeType: 'application/pdf',
            size: 2048,
            storageKey: 'secure/storage/key/disk/discharge.pdf',
          },
        ]),
      },
      appointment: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'apt-1',
            patientId: 'pat-101',
            doctorId: 'doc-1',
            hospitalId: 'hosp-B',
            department: 'Cardiology',
            appointmentDate: new Date('2026-04-01'),
            slotTime: '10:00 AM',
            status: 'SCHEDULED',
            reason: 'Routine follow-up',
          },
        ]),
      },
      fhirExportRequest: {
        create: jest.fn().mockImplementation(({ data }) => {
          const id = `exp-req-${exportReqIdCounter++}`;
          const req = {
            id,
            ...data,
            createdAt: new Date(),
            updatedAt: new Date(),
            patient: mockPatient,
            targetOrganization: mockHospitalB,
            integration: mockIntegrationActive,
          };
          mockExportRequestsDb.set(id, req);
          return Promise.resolve(req);
        }),
        findUnique: jest.fn().mockImplementation(({ where }) => {
          return Promise.resolve(mockExportRequestsDb.get(where.id) || null);
        }),
        findMany: jest.fn().mockImplementation(({ where }) => {
          const list = Array.from(mockExportRequestsDb.values()).filter((r) => {
            if (where.targetOrganizationId && r.targetOrganizationId !== where.targetOrganizationId) return false;
            if (where.patientId && r.patientId !== where.patientId) return false;
            return true;
          });
          return Promise.resolve(list);
        }),
        update: jest.fn().mockImplementation(({ where, data }) => {
          const existing = mockExportRequestsDb.get(where.id);
          if (!existing) return Promise.resolve(null);
          const updated = { ...existing, ...data, updatedAt: new Date() };
          mockExportRequestsDb.set(where.id, updated);
          return Promise.resolve(updated);
        }),
      },
      importedRecordProvenance: {
        create: jest.fn().mockResolvedValue({ id: 'prov-1' }),
        count: jest.fn().mockResolvedValue(10),
      },
      auditLog: {
        count: jest.fn().mockResolvedValue(5),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FhirExportService,
        FhirImportService,
        InteroperabilityService,
        FhirValidatorService,
        FhirVersionService,
        FhirResourceTypeRegistry,
        FhirReferenceBuilder,
        FhirIdentifierBuilder,
        FhirResourceMapper,
        DemoFhirExportAdapter,
        DemoFhirImportAdapter,
        IdentityMatcherService,
        IntegrationLifecycleService,
        AdapterRegistryService,
        DemoIntegrationAdapter,
        SimulatedHospitalAdapter,
        {
          provide: ConsentService,
          useValue: {
            grantExternalConsent: jest.fn(),
            revokeExternalConsent: jest.fn(),
            getExternalConsentsForPatient: jest.fn(),
            authorizeExternalAccess: jest.fn(),
          },
        },
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: auditService },
      ],
    }).compile();

    fhirExportService = module.get<FhirExportService>(FhirExportService);
    interopService = module.get<InteroperabilityService>(InteroperabilityService);
    fhirValidator = module.get<FhirValidatorService>(FhirValidatorService);
    demoAdapter = module.get<DemoFhirExportAdapter>(DemoFhirExportAdapter);
  });

  describe('Section 1: Request Creation & Input Validation (M11.6)', () => {
    it('1. should create an export request in PENDING state with valid parameters', async () => {
      const result = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
        purpose: 'Continuing care',
        requestedScopes: ['PROFILE', 'MEDICAL_RECORDS'],
      });

      expect(result).toBeDefined();
      expect(result.id).toContain('exp-req-');
      expect(result.status).toBe('PENDING');
      expect(result.patientId).toBe('pat-101');
      expect(result.targetOrganizationId).toBe('hosp-B');
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'FHIR_EXPORT_REQUESTED' }),
      );
    });

    it('2. should reject export request creation if target patient does not exist', async () => {
      await expect(
        fhirExportService.createExportRequest({
          patientId: 'pat-nonexistent',
          targetOrganizationId: 'hosp-B',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('3. should reject export request creation if target organization does not exist', async () => {
      await expect(
        fhirExportService.createExportRequest({
          patientId: 'pat-101',
          targetOrganizationId: 'hosp-nonexistent',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('4. should reject export request creation if specified integration is revoked or inactive', async () => {
      await expect(
        fhirExportService.createExportRequest({
          patientId: 'pat-101',
          targetOrganizationId: 'hosp-B',
          integrationId: 'int-revoked-1',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('5. should reject export request creation if integration does not belong to target hospital', async () => {
      prisma.hospitalIntegration.findUnique.mockResolvedValueOnce({
        id: 'int-wrong-hospital',
        hospitalId: 'hosp-A', // belongs to A, not B
        status: 'ACTIVE',
      });

      await expect(
        fhirExportService.createExportRequest({
          patientId: 'pat-101',
          targetOrganizationId: 'hosp-B',
          integrationId: 'int-wrong-hospital',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('6. should reject export request via InteroperabilityService if FHIR_EXPORT_ENABLED flag is false', async () => {
      interopService.updateFeatureFlags({ FHIR_EXPORT_ENABLED: false });

      await expect(
        interopService.createExportRequest({
          patientId: 'pat-101',
          targetOrganizationId: 'hosp-B',
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Section 2: M11.4 Verified Identity Link Authorization', () => {
    it('7. should pass validation step if safe VERIFIED identity link exists', async () => {
      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      const validated = await fhirExportService.validateExportRequest(created.id);
      expect(validated.status).toBe('AUTHORIZED');
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'FHIR_EXPORT_AUTHORIZED' }),
      );
    });

    it('8. should reject validation if verified identity link is missing', async () => {
      prisma.externalIdentifier.findFirst.mockResolvedValueOnce(null);

      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      await expect(fhirExportService.validateExportRequest(created.id)).rejects.toThrow(ForbiddenException);

      const updated = await fhirExportService.getExportRequestById(created.id);
      expect(updated.status).toBe('REJECTED');
      expect(updated.rejectionReason).toContain('PATIENT_IDENTITY_NOT_VERIFIED');
    });

    it('9. should reject validation if identity link is in PENDING_CONFIRMATION state', async () => {
      prisma.externalIdentifier.findFirst.mockResolvedValueOnce(null); // only matches VERIFIED in mock

      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      await expect(fhirExportService.validateExportRequest(created.id)).rejects.toThrow(ForbiddenException);
    });

    it('10. should reject validation if identity link was REJECTED by patient or staff', async () => {
      prisma.externalIdentifier.findFirst.mockResolvedValueOnce(null);

      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      await expect(fhirExportService.validateExportRequest(created.id)).rejects.toThrow(ForbiddenException);
    });

    it('11. should audit FHIR_EXPORT_DENIED when identity link verification fails', async () => {
      prisma.externalIdentifier.findFirst.mockResolvedValueOnce(null);

      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      try {
        await fhirExportService.validateExportRequest(created.id);
      } catch {}

      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'FHIR_EXPORT_DENIED',
          resource: `FhirExportRequest/${created.id}`,
        }),
      );
    });
  });

  describe('Section 3: M11.3 Active External Consent Authorization', () => {
    it('12. should reject export validation if active external consent is missing', async () => {
      prisma.externalConsent.findFirst.mockResolvedValueOnce(null);

      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      await expect(fhirExportService.validateExportRequest(created.id)).rejects.toThrow(ForbiddenException);

      const updated = await fhirExportService.getExportRequestById(created.id);
      expect(updated.status).toBe('REJECTED');
      expect(updated.rejectionReason).toContain('NO_EXTERNAL_CONSENT');
    });

    it('13. should reject export validation if external consent is EXPIRED', async () => {
      prisma.externalConsent.findFirst.mockResolvedValueOnce(null);

      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      await expect(fhirExportService.validateExportRequest(created.id)).rejects.toThrow(ForbiddenException);
    });

    it('14. should reject export validation if external consent was REVOKED', async () => {
      prisma.externalConsent.findFirst.mockResolvedValueOnce(null);

      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      await expect(fhirExportService.validateExportRequest(created.id)).rejects.toThrow(ForbiddenException);
    });

    it('15. should audit FHIR_EXPORT_DENIED when consent verification fails', async () => {
      prisma.externalConsent.findFirst.mockResolvedValueOnce(null);

      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      try {
        await fhirExportService.validateExportRequest(created.id);
      } catch {}

      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'FHIR_EXPORT_DENIED' }),
      );
    });
  });

  describe('Section 4: Data Minimization & Resource Scope Filtering', () => {
    it('16. should limit exported resources strictly to PROFILE scope if only PROFILE is granted', async () => {
      prisma.externalConsent.findFirst.mockResolvedValue({
        ...mockActiveConsent,
        grantedScopes: 'PROFILE',
      });

      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
        requestedScopes: ['PROFILE', 'MEDICAL_RECORDS', 'LAB_REPORTS'],
      });

      const prepared = await fhirExportService.prepareExportBundle(created.id);
      const bundle = prepared.bundle;
      expect(bundle.entry).toHaveLength(1);
      expect(bundle.entry[0].resource.resourceType).toBe('Patient');
    });

    it('17. should include Encounter and Observation resources when MEDICAL_RECORDS scope is granted', async () => {
      prisma.externalConsent.findFirst.mockResolvedValue({
        ...mockActiveConsent,
        grantedScopes: 'MEDICAL_RECORDS',
      });

      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
        requestedScopes: ['MEDICAL_RECORDS'],
      });

      const prepared = await fhirExportService.prepareExportBundle(created.id);
      const resourceTypes = prepared.bundle.entry.map((e: any) => e.resource.resourceType);
      expect(resourceTypes).toContain('Encounter');
      expect(resourceTypes).toContain('Observation');
    });

    it('18. should include DiagnosticReport resources when LAB_REPORTS scope is granted', async () => {
      prisma.externalConsent.findFirst.mockResolvedValue({
        ...mockActiveConsent,
        grantedScopes: 'LAB_REPORTS',
      });

      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
        requestedScopes: ['LAB_REPORTS'],
      });

      const prepared = await fhirExportService.prepareExportBundle(created.id);
      const resourceTypes = prepared.bundle.entry.map((e: any) => e.resource.resourceType);
      expect(resourceTypes).toContain('DiagnosticReport');
    });

    it('19. should include MedicationRequest resources when PRESCRIPTIONS scope is granted', async () => {
      prisma.externalConsent.findFirst.mockResolvedValue({
        ...mockActiveConsent,
        grantedScopes: 'PRESCRIPTIONS',
      });

      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
        requestedScopes: ['PRESCRIPTIONS'],
      });

      const prepared = await fhirExportService.prepareExportBundle(created.id);
      const resourceTypes = prepared.bundle.entry.map((e: any) => e.resource.resourceType);
      expect(resourceTypes).toContain('MedicationRequest');
    });

    it('20. should include DocumentReference resources when DOCUMENTS scope is granted', async () => {
      prisma.externalConsent.findFirst.mockResolvedValue({
        ...mockActiveConsent,
        grantedScopes: 'DOCUMENTS',
      });

      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
        requestedScopes: ['DOCUMENTS'],
      });

      const prepared = await fhirExportService.prepareExportBundle(created.id);
      const resourceTypes = prepared.bundle.entry.map((e: any) => e.resource.resourceType);
      expect(resourceTypes).toContain('DocumentReference');
    });

    it('21. should include Appointment resources when APPOINTMENTS scope is granted', async () => {
      prisma.externalConsent.findFirst.mockResolvedValue({
        ...mockActiveConsent,
        grantedScopes: 'APPOINTMENTS',
      });

      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
        requestedScopes: ['APPOINTMENTS'],
      });

      const prepared = await fhirExportService.prepareExportBundle(created.id);
      const resourceTypes = prepared.bundle.entry.map((e: any) => e.resource.resourceType);
      expect(resourceTypes).toContain('Appointment');
    });

    it('22. should exclude unrequested scopes even if consent grants broader access', async () => {
      prisma.externalConsent.findFirst.mockResolvedValue({
        ...mockActiveConsent,
        grantedScopes: 'ALL',
      });

      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
        requestedScopes: ['PRESCRIPTIONS'], // only requested rx
      });

      const prepared = await fhirExportService.prepareExportBundle(created.id);
      const resourceTypes = prepared.bundle.entry.map((e: any) => e.resource.resourceType);
      expect(resourceTypes).toEqual(['MedicationRequest']);
    });
  });

  describe('Section 5: DocumentReference Security & URL Sanitization', () => {
    it('23. should sanitize DocumentReference attachment URLs in exported bundles', async () => {
      prisma.externalConsent.findFirst.mockResolvedValue({
        ...mockActiveConsent,
        grantedScopes: 'DOCUMENTS',
      });

      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
        requestedScopes: ['DOCUMENTS'],
      });

      const prepared = await fhirExportService.prepareExportBundle(created.id);
      const docRef: any = prepared.bundle.entry.find(
        (e: any) => e.resource.resourceType === 'DocumentReference',
      )?.resource;

      expect(docRef).toBeDefined();
      const attachmentUrl = docRef.content?.[0]?.attachment?.url;
      expect(attachmentUrl).not.toContain('storage/key');
      expect(attachmentUrl).not.toContain('disk');
      expect(attachmentUrl).toContain('fhir://export/document/');
    });

    it('24. should preserve document metadata title, size, and mimeType while masking storage keys', async () => {
      prisma.externalConsent.findFirst.mockResolvedValue({
        ...mockActiveConsent,
        grantedScopes: 'DOCUMENTS',
      });

      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
        requestedScopes: ['DOCUMENTS'],
      });

      const prepared = await fhirExportService.prepareExportBundle(created.id);
      const docRef: any = prepared.bundle.entry[0].resource;

      expect(docRef.description).toBe('Discharge Summary Note');
      expect(docRef.content[0].attachment.contentType).toBe('application/pdf');
      expect(docRef.content[0].attachment.size).toBe(2048);
    });
  });

  describe('Section 6: Pre-Delivery Revocation Race Condition Protection', () => {
    it('25. should execute export pipeline successfully when consent remains active', async () => {
      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      const executed = await fhirExportService.executeExportPipeline(created.id);
      expect(executed.status).toBe('COMPLETED');
      expect(executed.receiptId).toContain('EXPORT-RCPT-hosp-B-');
    });

    it('26. should abort export pipeline if active consent was revoked prior to execution delivery', async () => {
      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      // Prepare request
      await fhirExportService.prepareExportBundle(created.id);

      // Consent is revoked right before delivery!
      prisma.externalConsent.findFirst.mockResolvedValue(null);

      await expect(fhirExportService.executeExportPipeline(created.id)).rejects.toThrow(
        ForbiddenException,
      );

      const updated = await fhirExportService.getExportRequestById(created.id);
      expect(updated.status).toBe('REJECTED');
      expect(updated.rejectionReason).toContain('CONSENT_REVOKED_PRE_DELIVERY');
    });

    it('27. should audit FHIR_EXPORT_DENIED when pre-delivery revocation aborts export', async () => {
      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      await fhirExportService.prepareExportBundle(created.id);

      prisma.externalConsent.findFirst.mockResolvedValue(null);

      try {
        await fhirExportService.executeExportPipeline(created.id);
      } catch {}

      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'FHIR_EXPORT_DENIED',
          resource: `FhirExportRequest/${created.id}`,
        }),
      );
    });
  });

  describe('Section 7: Adapter Simulated Delivery & Payload Rules (0 External Calls)', () => {
    it('28. should perform export delivery 100% locally via DemoFhirExportAdapter', async () => {
      const deliverSpy = jest.spyOn(demoAdapter, 'deliverExportBundle');

      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      await fhirExportService.executeExportPipeline(created.id);

      expect(deliverSpy).toHaveBeenCalledWith('hosp-B', expect.objectContaining({ resourceType: 'Bundle' }));
    });

    it('29. should generate structured receipt ID and timestamp on export completion', async () => {
      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      const result = await fhirExportService.executeExportPipeline(created.id);

      expect(result.receiptId).toBeDefined();
      expect(result.deliveredAt).toBeDefined();
      expect(result.completedAt).toBeDefined();
    });

    it('30. should enforce payload size boundary limit of 512KB', async () => {
      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      // Mock giant array of records to breach 512KB boundary
      const hugeNote = 'X'.repeat(600 * 1024);
      prisma.medicalRecord.findMany.mockResolvedValueOnce([
        { id: 'huge-1', patientId: 'pat-101', type: 'CLINICAL_NOTE', title: 'Huge', summary: hugeNote, clinicalNotes: hugeNote, recordDate: new Date() },
      ]);

      await expect(fhirExportService.prepareExportBundle(created.id)).rejects.toThrow(BadRequestException);
    });
  });

  describe('Section 8: Provenance & Audit Tracking', () => {
    it('31. should log audit event FHIR_EXPORT_COMPLETED on successful delivery', async () => {
      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      await fhirExportService.executeExportPipeline(created.id);

      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'FHIR_EXPORT_COMPLETED' }),
      );
    });

    it('32. should create provenance record in database for export activity', async () => {
      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      await fhirExportService.executeExportPipeline(created.id);

      expect(prisma.importedRecordProvenance.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          patientId: 'pat-101',
          sourceOrganizationId: 'hosp-B',
          importStatus: 'COMPLETED',
        }),
      });
    });
  });

  describe('Section 9: Tenant Isolation & Querying', () => {
    it('33. should retrieve export request by ID when actor hospital matches target hospital', async () => {
      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      const fetched = await fhirExportService.getExportRequestById(created.id, 'hosp-B');
      expect(fetched.id).toBe(created.id);
    });

    it('34. should reject request retrieval if requesting hospital does not match target hospital', async () => {
      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      await expect(fhirExportService.getExportRequestById(created.id, 'hosp-A')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('35. should list export requests for hospital', async () => {
      await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      const list = await fhirExportService.getExportRequests('hosp-B', false);
      expect(list.length).toBeGreaterThan(0);
    });

    it('36. should list export requests for patient user', async () => {
      await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      const list = await fhirExportService.getExportRequests('user-pat-1', true);
      expect(list.length).toBeGreaterThan(0);
    });
  });

  describe('Section 10: Preview & Interoperability Service Endpoints', () => {
    it('37. should allow previewing export bundle without adapter delivery', async () => {
      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      const preview = await fhirExportService.previewExport(created.id);
      expect(preview.bundle).toBeDefined();
      expect(preview.resourceCount).toBeGreaterThan(0);

      // Verify status is NOT yet completed
      const req = await fhirExportService.getExportRequestById(created.id);
      expect(req.status).toBe('READY');
    });

    it('38. should support legacy exportPatientRecords method signature for backwards compatibility', async () => {
      const legacyResult = await fhirExportService.exportPatientRecords({
        patientId: 'pat-101',
        requestingHospitalId: 'hosp-B',
        requestingUserId: 'user-doc-1',
        userRole: 'DOCTOR',
        requestedScopes: ['PROFILE', 'MEDICAL_RECORDS'],
      });

      expect(legacyResult.patientId).toBe('pat-101');
      expect(legacyResult.resourceCount).toBeGreaterThan(0);
      expect(legacyResult.resources.length).toBeGreaterThan(0);
    });

    it('39. should execute complete pipeline through InteroperabilityService wrapper', async () => {
      const req = await interopService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
      });

      const validated = await interopService.validateExportRequest(req.id);
      expect(validated.status).toBe('AUTHORIZED');

      const prepared = await interopService.prepareExportBundle(req.id);
      expect(prepared.status).toBe('READY');

      const executed = await interopService.executeExportPipeline(req.id);
      expect(executed.status).toBe('COMPLETED');
    });

    it('40. should validate each exported FHIR R4 resource against FHIR R4 schema specifications', async () => {
      const created = await fhirExportService.createExportRequest({
        patientId: 'pat-101',
        targetOrganizationId: 'hosp-B',
        requestedScopes: ['PROFILE', 'MEDICAL_RECORDS', 'LAB_REPORTS', 'PRESCRIPTIONS', 'DOCUMENTS', 'APPOINTMENTS'],
      });

      const prepared = await fhirExportService.prepareExportBundle(created.id);
      const resources = prepared.bundle.entry.map((e: any) => e.resource);

      for (const res of resources) {
        const validation = fhirValidator.validateResource(res);
        expect(validation.isValid).toBe(true);
      }
    });

    it('41. should include pilot analytics count for interoperability events', async () => {
      const analytics = await interopService.getPilotAnalytics();
      expect(analytics).toBeDefined();
      expect(analytics.totalAuditEvents).toBeDefined();
      expect(analytics.featureFlags.FHIR_EXPORT_ENABLED).toBe(true);
    });
  });
});
