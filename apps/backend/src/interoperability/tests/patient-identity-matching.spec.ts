import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { IdentityMatcherService, normalizePhone, normalizeEmail, normalizeName, normalizeId } from '../identity/identity-matcher.service';
import { InteroperabilityService } from '../interoperability.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { ConsentService } from '../../consent/consent.service';
import { FhirImportService } from '../fhir/fhir-import.service';
import { FhirExportService } from '../fhir/fhir-export.service';
import { FhirValidatorService } from '../fhir/fhir-validator.service';
import { IntegrationLifecycleService } from '../integrations/integration-lifecycle.service';
import { SimulatedHospitalAdapter } from '../adapters/simulated-hospital.adapter';
import { AiService } from '../../ai/ai.service';
import { VoiceService } from '../../voice/voice.service';

describe('M11.4 — Patient Identity Matching & Safe Cross-Hospital Identity Linking', () => {
  let identityMatcherService: IdentityMatcherService;
  let interoperabilityService: InteroperabilityService;
  let prisma: any;
  let auditService: any;
  let consentService: any;
  let aiService: any;

  const mockPrismaService = {
    patient: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    hospital: {
      findUnique: jest.fn(),
    },
    externalIdentifier: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      upsert: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
    },
    externalConsent: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
  };

  const mockAuditService = {
    log: jest.fn().mockResolvedValue(true),
  };

  const mockConsentService = {
    authorizeExternalAccess: jest.fn(),
    grantExternalConsent: jest.fn(),
  };

  const mockFhirImportService = {};
  const mockFhirExportService = {};
  const mockFhirValidatorService = {};
  const mockIntegrationLifecycleService = {};
  const mockSimulatedAdapter = {};

  beforeEach(async () => {
    jest.clearAllMocks();
    mockPrismaService.externalIdentifier.findUnique.mockReset();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        IdentityMatcherService,
        InteroperabilityService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: AuditService, useValue: mockAuditService },
        { provide: ConsentService, useValue: mockConsentService },
        { provide: FhirImportService, useValue: mockFhirImportService },
        { provide: FhirExportService, useValue: mockFhirExportService },
        { provide: FhirValidatorService, useValue: mockFhirValidatorService },
        { provide: IntegrationLifecycleService, useValue: mockIntegrationLifecycleService },
        { provide: SimulatedHospitalAdapter, useValue: mockSimulatedAdapter },
      ],
    }).compile();

    identityMatcherService = module.get<IdentityMatcherService>(IdentityMatcherService);
    interoperabilityService = module.get<InteroperabilityService>(InteroperabilityService);
    prisma = module.get(PrismaService);
    auditService = module.get(AuditService);
    consentService = module.get(ConsentService);
  });

  // =========================================================================
  // 1. NORMALIZATION HELPERS
  // =========================================================================
  describe('Normalization Helpers', () => {
    it('1. should normalize phone numbers by stripping non-digit characters', () => {
      expect(normalizePhone('+1 (555) 123-4567')).toBe('15551234567');
      expect(normalizePhone('555-1234')).toBe('5551234');
      expect(normalizePhone(undefined)).toBe('');
    });

    it('2. should normalize email addresses by trimming and lowercasing', () => {
      expect(normalizeEmail('  John.Doe@Example.COM  ')).toBe('john.doe@example.com');
      expect(normalizeEmail(undefined)).toBe('');
    });

    it('3. should normalize full names by lowercasing and collapsing whitespace', () => {
      expect(normalizeName('  Jane   M   Doe  ')).toBe('jane m doe');
      expect(normalizeName(undefined)).toBe('');
    });

    it('4. should normalize system identifiers by trimming and uppercasing', () => {
      expect(normalizeId('  epic_emr  ')).toBe('EPIC_EMR');
      expect(normalizeId(undefined)).toBe('');
    });
  });

  // =========================================================================
  // 2. DETERMINISTIC MATCHING & CONFIDENCE CLASSIFICATION
  // =========================================================================
  describe('Candidate Matching & Confidence Classification', () => {
    it('5. should return HIGH confidence match if existing verified ExternalIdentifier exists', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockResolvedValueOnce({
        id: 'link-1',
        internalEntityId: 'pat-1',
        verificationStatus: 'VERIFIED',
      });
      mockPrismaService.patient.findUnique.mockResolvedValueOnce({
        id: 'pat-1',
        fullName: 'Jane Doe',
      });

      const result = await identityMatcherService.evaluateIdentityMatch('hosp-1', {
        externalSystem: 'ST_JUDE_HIS',
        externalPatientId: 'EXT-100',
      });

      expect(result.confidence).toBe('HIGH');
      expect(result.score).toBe(100);
      expect(result.matchedPatientId).toBe('pat-1');
      expect(result.signals).toContain('VERIFIED_EXTERNAL_IDENTIFIER');
    });

    it('6. should return HIGH confidence match for exact phone, DOB, email, and name match', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockResolvedValueOnce(null);
      mockPrismaService.patient.findMany.mockResolvedValueOnce([
        {
          id: 'pat-1',
          fullName: 'Jane Doe',
          phone: '+15551234567',
          dateOfBirth: new Date('1990-05-15'),
          user: { email: 'jane.doe@example.com' },
        },
      ]);

      const result = await identityMatcherService.evaluateIdentityMatch('hosp-1', {
        fullName: 'Jane Doe',
        phone: '15551234567',
        email: 'jane.doe@example.com',
        dateOfBirth: '1990-05-15',
      });

      expect(result.confidence).toBe('HIGH');
      expect(result.score).toBeGreaterThanOrEqual(80);
      expect(result.matchedPatientId).toBe('pat-1');
      expect(result.signals).toContain('VERIFIED_PHONE_AND_DOB');
    });

    it('7. should return MEDIUM confidence match for Phone + DOB match without email/name', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockResolvedValueOnce(null);
      mockPrismaService.patient.findMany.mockResolvedValueOnce([
        {
          id: 'pat-2',
          fullName: 'John Smith',
          phone: '+15559876543',
          dateOfBirth: new Date('1985-10-20'),
          user: { email: 'other@example.com' },
        },
      ]);

      const result = await identityMatcherService.evaluateIdentityMatch('hosp-1', {
        fullName: 'Different Name',
        phone: '5559876543',
        dateOfBirth: '1985-10-20',
      });

      expect(result.confidence).toBe('MEDIUM');
      expect(result.score).toBeGreaterThanOrEqual(50);
      expect(result.matchedPatientId).toBe('pat-2');
    });

    it('8. should return UNMATCHED if no candidates match any criteria', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockResolvedValueOnce(null);
      mockPrismaService.patient.findMany.mockResolvedValueOnce([]);

      const result = await identityMatcherService.evaluateIdentityMatch('hosp-1', {
        fullName: 'Non Existent',
        phone: '9999999999',
      });

      expect(result.confidence).toBe('UNMATCHED');
      expect(result.matchedPatientId).toBeUndefined();
      expect(result.score).toBe(0);
    });
  });

  // =========================================================================
  // 3. CONSERVATIVE ANTI-FALSE-MATCH CAPPING RULES
  // =========================================================================
  describe('Conservative Anti-False-Match Capping Rules', () => {
    it('9. single-attribute Name-only match should NEVER produce HIGH/MEDIUM confidence or VERIFIED status', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockResolvedValueOnce(null);
      mockPrismaService.patient.findMany.mockResolvedValueOnce([
        {
          id: 'pat-1',
          fullName: 'Robert Paulson',
          phone: '+15550001111',
          dateOfBirth: new Date('1975-01-01'),
          user: { email: 'robert@example.com' },
        },
      ]);

      const result = await identityMatcherService.evaluateIdentityMatch('hosp-1', {
        fullName: 'Robert Paulson',
      });

      expect(result.confidence).not.toBe('HIGH');
      expect(result.confidence).not.toBe('MEDIUM');
      expect(result.score).toBeLessThan(50);
    });

    it('10. single-attribute DOB-only match should be capped at score < 50', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockResolvedValueOnce(null);
      mockPrismaService.patient.findMany.mockResolvedValueOnce([
        {
          id: 'pat-1',
          fullName: 'Alice Walker',
          phone: '+15550001111',
          dateOfBirth: new Date('1992-04-10'),
          user: { email: 'alice@example.com' },
        },
      ]);

      const result = await identityMatcherService.evaluateIdentityMatch('hosp-1', {
        dateOfBirth: '1992-04-10',
      });

      expect(result.score).toBeLessThan(50);
      expect(result.confidence).not.toBe('HIGH');
      expect(result.confidence).not.toBe('MEDIUM');
    });

    it('11. single-attribute Phone-only match should be capped at score < 50', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockResolvedValueOnce(null);
      mockPrismaService.patient.findMany.mockResolvedValueOnce([
        {
          id: 'pat-1',
          fullName: 'Bob Marley',
          phone: '+15558889999',
          dateOfBirth: new Date('1980-02-02'),
          user: { email: 'bob@example.com' },
        },
      ]);

      const result = await identityMatcherService.evaluateIdentityMatch('hosp-1', {
        phone: '5558889999',
      });

      expect(result.score).toBeLessThan(50);
      expect(result.confidence).not.toBe('HIGH');
      expect(result.confidence).not.toBe('MEDIUM');
    });

    it('12. single-attribute Email-only match should be capped at score < 50', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockResolvedValueOnce(null);
      mockPrismaService.patient.findMany.mockResolvedValueOnce([
        {
          id: 'pat-1',
          fullName: 'Charlie Brown',
          phone: '+15557776666',
          dateOfBirth: new Date('1988-08-08'),
          user: { email: 'charlie@example.com' },
        },
      ]);

      const result = await identityMatcherService.evaluateIdentityMatch('hosp-1', {
        email: 'charlie@example.com',
      });

      expect(result.score).toBeLessThan(50);
      expect(result.confidence).not.toBe('HIGH');
      expect(result.confidence).not.toBe('MEDIUM');
    });

    it('13. LOW confidence match should NEVER be auto-linked or transitioned to VERIFIED', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockImplementation(async (args: any) => {
        if (args?.where?.id === 'link-low') {
          return {
            id: 'link-low',
            hospitalId: 'hosp-1',
            internalEntityId: 'pat-1',
            confidenceScore: 'LOW',
            verificationStatus: 'CANDIDATE',
          };
        }
        return null;
      });

      await expect(
        identityMatcherService.verifyIdentityLink('hosp-1', 'link-low', 'user-admin', 'HOSPITAL_ADMIN'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // =========================================================================
  // 4. CONFLICT PENALTIES & MISMATCH DETECTION
  // =========================================================================
  describe('Conflict Penalties & Mismatch Detection', () => {
    it('14. conflicting DOB should apply -50 penalty and downgrade confidence', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockResolvedValue(null);
      mockPrismaService.patient.findMany.mockResolvedValueOnce([
        {
          id: 'pat-1',
          fullName: 'Jane Doe',
          phone: '+15551234567',
          dateOfBirth: new Date('1990-01-01'), // Different DOB!
          user: { email: 'jane.doe@example.com' },
        },
      ]);

      const result = await identityMatcherService.evaluateIdentityMatch('hosp-1', {
        fullName: 'Jane Doe',
        phone: '15551234567',
        dateOfBirth: '1999-12-31', // Conflicting DOB
      });

      expect(result.signals).toContain('CONFLICTING_DOB');
      expect(result.confidence).not.toBe('HIGH');
    });

    it('15. conflicting contact info should apply -30 penalty', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockResolvedValue(null);
      mockPrismaService.patient.findMany.mockResolvedValueOnce([
        {
          id: 'pat-1',
          fullName: 'Jane Doe',
          phone: '+15551234567',
          dateOfBirth: new Date('1990-05-15'),
          user: { email: 'jane.doe@example.com' },
        },
      ]);

      const result = await identityMatcherService.evaluateIdentityMatch('hosp-1', {
        fullName: 'Jane Doe',
        phone: '15559999999', // Conflicting phone
        dateOfBirth: '1990-05-15',
      });

      expect(result.signals).toContain('CONFLICTING_CONTACT');
    });

    it('16. multiple conflicting attributes should yield UNMATCHED confidence', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockResolvedValue(null);
      mockPrismaService.patient.findMany.mockResolvedValueOnce([
        {
          id: 'pat-1',
          fullName: 'Jane Doe',
          phone: '+15551234567',
          dateOfBirth: new Date('1990-05-15'),
          user: { email: 'jane.doe@example.com' },
        },
      ]);

      const result = await identityMatcherService.evaluateIdentityMatch('hosp-1', {
        fullName: 'Jane Doe',
        phone: '15559999999',
        dateOfBirth: '1999-01-01',
      });

      expect(result.confidence).toBe('UNMATCHED');
    });
  });

  // =========================================================================
  // 5. IDENTITY LINK LIFECYCLE WORKFLOWS
  // =========================================================================
  describe('Identity Link Lifecycle Workflows', () => {
    it('17. should create identity link candidate with initial PENDING_VERIFICATION for HIGH confidence', async () => {
      mockPrismaService.patient.findUnique.mockResolvedValueOnce({ id: 'pat-1' });
      mockPrismaService.externalIdentifier.upsert.mockResolvedValueOnce({
        id: 'link-100',
        hospitalId: 'hosp-1',
        internalEntityId: 'pat-1',
        externalSystem: 'EPIC_EMR',
        externalId: 'EXT-500',
        confidenceScore: 'HIGH',
        verificationStatus: 'PENDING_VERIFICATION',
      });

      const result = await identityMatcherService.createIdentityLinkCandidate(
        'hosp-1',
        'pat-1',
        'EPIC_EMR',
        'EXT-500',
        'HIGH',
        ['VERIFIED_PHONE_AND_DOB'],
      );

      expect(result.verificationStatus).toBe('PENDING_VERIFICATION');
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'IDENTITY_LINK_CREATED' }),
      );
    });

    it('18. should verify identity link by hospital admin/staff', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockImplementation(async (args: any) => {
        if (args?.where?.id === 'link-100') {
          return {
            id: 'link-100',
            hospitalId: 'hosp-1',
            internalEntityId: 'pat-1',
            confidenceScore: 'HIGH',
            verificationStatus: 'PENDING_VERIFICATION',
          };
        }
        return null;
      });

      mockPrismaService.externalIdentifier.update.mockResolvedValueOnce({
        id: 'link-100',
        verificationStatus: 'VERIFIED',
        verifiedBy: 'admin-1',
      });

      const updated = await identityMatcherService.verifyIdentityLink(
        'hosp-1',
        'link-100',
        'admin-1',
        'HOSPITAL_ADMIN',
      );

      expect(updated.verificationStatus).toBe('VERIFIED');
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'IDENTITY_LINK_VERIFIED' }),
      );
    });

    it('19. should confirm identity link by patient', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockImplementation(async (args: any) => {
        if (args?.where?.id === 'link-200') {
          return {
            id: 'link-200',
            hospitalId: 'hosp-1',
            internalEntityId: 'pat-1',
            confidenceScore: 'HIGH',
            verificationStatus: 'PENDING_VERIFICATION',
          };
        }
        return null;
      });

      mockPrismaService.patient.findUnique.mockResolvedValueOnce({
        id: 'pat-1',
        userId: 'user-patient-1',
      });
      mockPrismaService.externalIdentifier.update.mockResolvedValueOnce({
        id: 'link-200',
        verificationStatus: 'VERIFIED',
        verifiedBy: 'user-patient-1',
      });

      const updated = await identityMatcherService.confirmIdentityLinkByPatient(
        'user-patient-1',
        'link-200',
      );

      expect(updated.verificationStatus).toBe('VERIFIED');
    });

    it('20. should reject identity link with reason', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockImplementation(async (args: any) => {
        if (args?.where?.id === 'link-300') {
          return {
            id: 'link-300',
            hospitalId: 'hosp-1',
            internalEntityId: 'pat-1',
          };
        }
        return null;
      });

      mockPrismaService.patient.findUnique.mockResolvedValueOnce({
        id: 'pat-1',
        userId: 'user-patient-1',
      });
      mockPrismaService.externalIdentifier.update.mockResolvedValueOnce({
        id: 'link-300',
        verificationStatus: 'REJECTED',
        rejectionReason: 'Incorrect patient account',
      });

      const updated = await identityMatcherService.rejectIdentityLink(
        'hosp-1',
        'link-300',
        'Incorrect patient account',
      );

      expect(updated.verificationStatus).toBe('REJECTED');
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'IDENTITY_LINK_REJECTED' }),
      );
    });

    it('21. verifying a REJECTED link should throw BadRequestException', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockImplementation(async (args: any) => {
        if (args?.where?.id === 'link-rej') {
          return {
            id: 'link-rej',
            hospitalId: 'hosp-1',
            confidenceScore: 'HIGH',
            verificationStatus: 'REJECTED',
          };
        }
        return null;
      });

      await expect(
        identityMatcherService.verifyIdentityLink('hosp-1', 'link-rej', 'admin-1', 'HOSPITAL_ADMIN'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // =========================================================================
  // 6. HOSPITAL TENANT ISOLATION
  // =========================================================================
  describe('Hospital Tenant Isolation', () => {
    it('22. Hospital A cannot verify Hospital B identity link (throws ForbiddenException)', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockImplementation(async (args: any) => {
        if (args?.where?.id === 'link-hosp-b') {
          return {
            id: 'link-hosp-b',
            hospitalId: 'hosp-b', // Owned by Hospital B
            confidenceScore: 'HIGH',
            verificationStatus: 'PENDING_VERIFICATION',
          };
        }
        return null;
      });

      await expect(
        identityMatcherService.verifyIdentityLink('hosp-a', 'link-hosp-b', 'admin-a', 'HOSPITAL_ADMIN'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('23. Hospital identity link search is strictly hospital-scoped', async () => {
      mockPrismaService.externalIdentifier.findMany.mockResolvedValueOnce([
        { id: 'link-1', hospitalId: 'hosp-a' },
      ]);

      const links = await identityMatcherService.getHospitalIdentityLinks('hosp-a');
      expect(links).toHaveLength(1);
      expect(mockPrismaService.externalIdentifier.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ hospitalId: 'hosp-a' }),
        }),
      );
    });
  });

  // =========================================================================
  // 7. CROSS-PATIENT OWNERSHIP PROTECTION
  // =========================================================================
  describe('Cross-Patient Ownership Protection', () => {
    it('24. Patient B cannot confirm Patient A identity link (throws ForbiddenException)', async () => {
      mockPrismaService.externalIdentifier.findUnique.mockImplementation(async (args: any) => {
        if (args?.where?.id === 'link-pat-a') {
          return {
            id: 'link-pat-a',
            internalEntityId: 'pat-a',
            confidenceScore: 'HIGH',
          };
        }
        return null;
      });

      mockPrismaService.patient.findUnique.mockResolvedValueOnce({
        id: 'pat-a',
        userId: 'user-pat-a', // Owned by Patient A
      });

      await expect(
        identityMatcherService.confirmIdentityLinkByPatient('user-pat-b', 'link-pat-a'),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  // =========================================================================
  // 8. M11.3 CONSENT INTEGRATION & ACCESS CONTROL
  // =========================================================================
  describe('M11.3 External Consent Integration & Access Control', () => {
    it('25. Verified identity link WITHOUT active consent STILL DENIES clinical access', async () => {
      mockConsentService.authorizeExternalAccess.mockResolvedValueOnce({
        allowed: false,
        reason: 'No active external consent found for patient',
      });

      const auth = await interoperabilityService.authorizeExternalAccess(
        'pat-1',
        'hosp-external',
        'MEDICAL_RECORDS',
      );

      expect(auth.allowed).toBe(false);
    });
  });

  // =========================================================================
  // 9. AI & VOICE SECURITY BOUNDARIES
  // =========================================================================
  describe('AI & Voice Security Boundaries', () => {
    it('26. AI service evaluatePatientIdentity throws ForbiddenException', async () => {
      const ai = new AiService(
        prisma,
        mockAuditService as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
        {} as any,
      );

      await expect(ai.evaluatePatientIdentity()).rejects.toThrow(ForbiddenException);
    });

    it('27. Voice command for identity confirmation requires two-stage token confirmation', async () => {
      const voice = new VoiceService(
        prisma,
        mockAuditService as any,
        {} as any,
        {} as any,
        {} as any,
        mockConsentService as any,
        {} as any,
        { parse: jest.fn().mockReturnValue({ intent: 'CONFIRM_IDENTITY_LINK', requiresConfirmation: true }) } as any,
        {} as any,
        { authorizeVoiceCommand: jest.fn().mockResolvedValue({ authorized: true }) } as any,
      );

      const resp = await voice.processCommand({ id: 'u-1', role: 'PATIENT' }, 'confirm identity link');
      expect(resp.requiresConfirmation).toBe(true);
      expect(resp.confirmationToken).toBeDefined();
    });
  });
});
