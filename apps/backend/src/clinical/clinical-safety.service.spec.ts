import { Test, TestingModule } from '@nestjs/testing';
import { MedicationSafetyService } from './medication-safety.service';
import { DuplicateTestService } from './duplicate-test.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConsentService } from '../consent/consent.service';
import { CaregiversService } from '../caregivers/caregivers.service';
import { UserRole } from '../common/enums/user-role.enum';
import { ForbiddenException } from '@nestjs/common';

describe('Clinical Safety Rules Engine (Milestone 9)', () => {
  let medSafetyService: MedicationSafetyService;
  let duplicateTestService: DuplicateTestService;

  const mockPatientUser = { id: 'patient-user-1', role: UserRole.PATIENT };
  const mockDoctorUser = { id: 'doctor-user-1', role: UserRole.DOCTOR };
  const mockCaregiverUser = { id: 'caregiver-user-1', role: UserRole.CAREGIVER };

  const mockPatient = { id: 'patient-id-1', userId: 'patient-user-1' };
  const mockDoctor = { id: 'doctor-id-1', userId: 'doctor-user-1', hospitalId: 'hospital-id-1', licenseNumber: 'DOC-101' };

  const mockPrescriptionsWithDuplicates = [
    {
      id: 'rx-1',
      patientId: 'patient-id-1',
      prescriptionDate: new Date('2026-09-10T10:00:00Z'),
      doctor: { licenseNumber: 'DOC-101' },
      hospital: { name: 'City Hospital' },
      medications: [
        { id: 'm-1', medicineName: 'Atorvastatin', dosage: '20mg', frequency: 'OD', duration: '30 days' },
        { id: 'm-2', medicineName: 'Aspirin', dosage: '75mg', frequency: 'OD', duration: '30 days' },
      ],
    },
    {
      id: 'rx-2',
      patientId: 'patient-id-1',
      prescriptionDate: new Date('2026-09-12T10:00:00Z'),
      doctor: { licenseNumber: 'DOC-102' },
      hospital: { name: 'Metro Clinic' },
      medications: [
        { id: 'm-3', medicineName: 'Atorvastatin', dosage: '20mg', frequency: 'OD', duration: '30 days' }, // Duplicate
        { id: 'm-4', medicineName: 'Warfarin', dosage: '5mg', frequency: 'OD', duration: '30 days' }, // Drug interaction with Aspirin
        { id: 'm-5', medicineName: 'Metformin', dosage: '', frequency: 'BD', duration: '' }, // Missing dosage & duration
      ],
    },
  ];

  const now = new Date();
  const threeDaysAgo = new Date();
  threeDaysAgo.setDate(now.getDate() - 3);

  const tenDaysAgo = new Date();
  tenDaysAgo.setDate(now.getDate() - 10);

  const mockLabRecords = [
    {
      id: 'lab-rec-1',
      patientId: 'patient-id-1',
      type: 'LAB_RESULT',
      title: 'Complete Blood Count (CBC)',
      summary: 'Normal CBC',
      recordDate: now,
      hospital: { name: 'City Hospital' },
    },
    {
      id: 'lab-rec-2',
      patientId: 'patient-id-1',
      type: 'LAB_RESULT',
      title: 'Complete Blood Count (CBC)', // Duplicate within 3 days
      summary: 'Repeated CBC',
      recordDate: threeDaysAgo,
      hospital: { name: 'City Hospital' },
    },
    {
      id: 'lab-rec-3',
      patientId: 'patient-id-1',
      type: 'LAB_RESULT',
      title: 'Complete Blood Count (CBC)', // > 7 days ago
      summary: 'Past CBC',
      recordDate: tenDaysAgo,
      hospital: { name: 'City Hospital' },
    },
  ];

  const mockPrisma = {
    patient: {
      findUnique: jest.fn(),
    },
    doctor: {
      findUnique: jest.fn(),
    },
    consent: {
      findFirst: jest.fn(),
    },
    caregiverAccess: {
      findFirst: jest.fn(),
    },
    prescription: {
      findMany: jest.fn(),
    },
    medicalRecord: {
      findMany: jest.fn(),
    },
    document: {
      findMany: jest.fn(),
    },
    referral: {
      findFirst: jest.fn(),
    },
  };

  const mockAuditService = {
    log: jest.fn().mockResolvedValue(true),
  };

  const mockConsentService = {};
  const mockCaregiversService = {};

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MedicationSafetyService,
        DuplicateTestService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAuditService },
        { provide: ConsentService, useValue: mockConsentService },
        { provide: CaregiversService, useValue: mockCaregiversService },
      ],
    }).compile();

    medSafetyService = module.get<MedicationSafetyService>(MedicationSafetyService);
    duplicateTestService = module.get<DuplicateTestService>(DuplicateTestService);
  });

  describe('MedicationSafetyService', () => {
    it('should detect duplicate active medications, missing dosage instructions, and drug interactions', async () => {
      mockPrisma.patient.findUnique.mockResolvedValue(mockPatient);
      mockPrisma.prescription.findMany.mockResolvedValue(mockPrescriptionsWithDuplicates);

      const alerts = await medSafetyService.checkMedicationSafety(mockPatientUser, 'patient-id-1');

      expect(alerts.length).toBeGreaterThanOrEqual(3);

      const duplicateAlert = alerts.find((a) => a.title.includes('Duplicate Active Medication'));
      expect(duplicateAlert).toBeDefined();
      expect(duplicateAlert?.affectedMedication).toBe('Atorvastatin');

      const incompleteAlert = alerts.find((a) => a.title.includes('Incomplete Medication Order'));
      expect(incompleteAlert).toBeDefined();

      const interactionAlert = alerts.find((a) => a.title.includes('Interaction Warning'));
      expect(interactionAlert).toBeDefined();
    });

    it('should deny medication safety check if doctor lacks PRESCRIPTIONS consent scope', async () => {
      mockPrisma.doctor.findUnique.mockResolvedValue(mockDoctor);
      mockPrisma.consent.findFirst.mockResolvedValue({
        id: 'consent-1',
        grantedScopes: 'MEDICAL_RECORDS', // Lacks PRESCRIPTIONS
      });
      mockPrisma.referral.findFirst.mockResolvedValue(null);

      await expect(
        medSafetyService.checkMedicationSafety(mockDoctorUser, 'patient-id-1'),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('DuplicateTestService', () => {
    it('should flag duplicate lab tests conducted within 7 days', async () => {
      mockPrisma.patient.findUnique.mockResolvedValue(mockPatient);
      mockPrisma.medicalRecord.findMany.mockResolvedValue([mockLabRecords[0], mockLabRecords[1]]);
      mockPrisma.document.findMany.mockResolvedValue([]);

      const alerts = await duplicateTestService.checkDuplicateTests(mockPatientUser, 'patient-id-1', 7);

      expect(alerts.length).toBe(1);
      expect(alerts[0].title).toContain('Duplicate Lab Test Detected');
    });

    it('should deny duplicate test check if caregiver lacks MEDICAL_RECORDS or DOCUMENTS scope', async () => {
      mockPrisma.caregiverAccess.findFirst.mockResolvedValue({
        id: 'caregiver-1',
        status: 'ACTIVE',
        grantedScopes: 'APPOINTMENTS', // Lacks MEDICAL_RECORDS or DOCUMENTS
      });

      await expect(
        duplicateTestService.checkDuplicateTests(mockCaregiverUser, 'patient-id-1', 7),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
