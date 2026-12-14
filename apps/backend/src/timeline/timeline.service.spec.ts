import { Test, TestingModule } from '@nestjs/testing';
import { TimelineService } from './timeline.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConsentService } from '../consent/consent.service';
import { CaregiversService } from '../caregivers/caregivers.service';
import { UserRole } from '../common/enums/user-role.enum';
import { ConsentScope } from '../common/enums/consent-scope.enum';
import { ForbiddenException, NotFoundException } from '@nestjs/common';

describe('TimelineService (Smart Patient Timeline Read Model)', () => {
  let timelineService: TimelineService;
  let prisma: PrismaService;

  const mockPatientUser = { id: 'patient-user-1', role: UserRole.PATIENT };
  const mockOtherPatientUser = { id: 'patient-user-2', role: UserRole.PATIENT };
  const mockDoctorUser = { id: 'doctor-user-1', role: UserRole.DOCTOR };
  const mockUnauthorizedDoctorUser = { id: 'doctor-user-99', role: UserRole.DOCTOR };
  const mockCaregiverUser = { id: 'caregiver-user-1', role: UserRole.CAREGIVER };

  const mockPatient = { id: 'patient-id-1', userId: 'patient-user-1', fullName: 'John Doe' };
  const mockDoctor = { id: 'doctor-id-1', userId: 'doctor-user-1', hospitalId: 'hospital-id-1', licenseNumber: 'DOC-101', specialization: 'Cardiology' };
  const mockUnauthorizedDoctor = { id: 'doctor-id-99', userId: 'doctor-user-99', hospitalId: 'hospital-id-1', licenseNumber: 'DOC-999', specialization: 'General' };

  const mockAppointment = {
    id: 'appt-1',
    patientId: 'patient-id-1',
    doctorId: 'doctor-id-1',
    hospitalId: 'hospital-id-1',
    department: 'Cardiology',
    appointmentDate: new Date('2026-09-10T10:00:00Z'),
    slotTime: '10:00 AM',
    status: 'SCHEDULED',
    doctor: { specialization: 'Cardiology' },
    hospital: { name: 'City Hospital' },
  };

  const mockPrescription = {
    id: 'rx-1',
    patientId: 'patient-id-1',
    doctorId: 'doctor-id-1',
    hospitalId: 'hospital-id-1',
    prescriptionDate: new Date('2026-09-11T11:00:00Z'),
    doctor: { licenseNumber: 'DOC-101' },
    hospital: { name: 'City Hospital' },
    medications: [
      { id: 'med-1', medicineName: 'Amoxicillin', dosage: '500mg', frequency: 'TDS', duration: '5 days' },
    ],
  };

  const mockMedicalRecord = {
    id: 'rec-1',
    patientId: 'patient-id-1',
    doctorId: 'doctor-id-1',
    hospitalId: 'hospital-id-1',
    type: 'CONSULTATION',
    title: 'Routine Checkup',
    summary: 'Patient evaluated in good health.',
    clinicalNotes: 'Normal vitals',
    recordDate: new Date('2026-09-08T09:00:00Z'),
    doctor: { licenseNumber: 'DOC-101' },
    hospital: { name: 'City Hospital' },
  };

  const mockDocument = {
    id: 'doc-1',
    patientId: 'patient-id-1',
    category: 'LAB_REPORT',
    title: 'Blood Panel Test',
    fileName: 'blood_panel.pdf',
    mimeType: 'application/pdf',
    size: 2048,
    createdAt: new Date('2026-09-09T14:00:00Z'),
    hospital: { name: 'City Hospital' },
  };

  const mockReferral = {
    id: 'ref-1',
    patientId: 'patient-id-1',
    referringDoctorId: 'doctor-id-1',
    sendingHospitalId: 'hospital-id-1',
    receivingHospitalId: 'hospital-id-2',
    receivingDepartment: 'Neurology',
    priority: 'URGENT',
    clinicalReason: 'Specialized evaluation needed',
    approvedScopes: 'MEDICAL_RECORDS,PRESCRIPTIONS',
    status: 'APPROVED',
    createdAt: new Date('2026-09-12T08:00:00Z'),
    sendingHospital: { name: 'City Hospital' },
    receivingHospital: { name: 'Specialty Medical Center' },
    referringDoctor: { licenseNumber: 'DOC-101' },
  };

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
    appointment: {
      findMany: jest.fn(),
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
      findMany: jest.fn(),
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
    mockPrisma.caregiverAccess.findFirst.mockResolvedValue(null);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TimelineService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAuditService },
        { provide: ConsentService, useValue: mockConsentService },
        { provide: CaregiversService, useValue: mockCaregiversService },
      ],
    }).compile();

    timelineService = module.get<TimelineService>(TimelineService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should return all authorized events for patient self-access sorted chronologically descending', async () => {
    mockPrisma.patient.findUnique.mockResolvedValue(mockPatient);
    mockPrisma.appointment.findMany.mockResolvedValue([mockAppointment]);
    mockPrisma.prescription.findMany.mockResolvedValue([mockPrescription]);
    mockPrisma.medicalRecord.findMany.mockResolvedValue([mockMedicalRecord]);
    mockPrisma.document.findMany.mockResolvedValue([mockDocument]);
    mockPrisma.referral.findMany.mockResolvedValue([mockReferral]);

    const events = await timelineService.getPatientTimeline(mockPatientUser, {});

    expect(events.length).toBe(5);
    // Referral date is newest (2026-09-12)
    expect(events[0].sourceType).toBe('Referral');
    // Prescription date is second newest (2026-09-11)
    expect(events[1].sourceType).toBe('Prescription');
    // Appointment date is third (2026-09-10)
    expect(events[2].sourceType).toBe('Appointment');
  });

  it('should restrict events for doctor according to granted consent scopes', async () => {
    mockPrisma.doctor.findUnique.mockResolvedValue(mockDoctor);
    mockPrisma.consent.findFirst.mockResolvedValue({
      id: 'consent-1',
      status: 'ACTIVE',
      grantedScopes: 'PRESCRIPTIONS',
      expiresAt: new Date(Date.now() + 86400000),
      revokedAt: null,
    });
    mockPrisma.prescription.findMany.mockResolvedValue([mockPrescription]);

    const events = await timelineService.getPatientTimeline(mockDoctorUser, { patientId: 'patient-id-1' });

    expect(events.length).toBe(1);
    expect(events[0].sourceType).toBe('Prescription');
    expect(mockPrisma.medicalRecord.findMany).not.toHaveBeenCalled();
    expect(mockPrisma.document.findMany).not.toHaveBeenCalled();
  });

  it('should throw ForbiddenException if doctor has no active consent or referral', async () => {
    mockPrisma.doctor.findUnique.mockResolvedValue(mockUnauthorizedDoctor);
    mockPrisma.consent.findFirst.mockResolvedValue(null);
    mockPrisma.referral.findFirst.mockResolvedValue(null);

    await expect(
      timelineService.getPatientTimeline(mockUnauthorizedDoctorUser, { patientId: 'patient-id-1' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should restrict events for caregiver based on granted caregiver access scopes', async () => {
    mockPrisma.caregiverAccess.findFirst.mockResolvedValue({
      id: 'caregiver-access-1',
      grantedScopes: 'APPOINTMENTS,PRESCRIPTIONS',
      status: 'ACTIVE',
    });
    mockPrisma.appointment.findMany.mockResolvedValue([mockAppointment]);
    mockPrisma.prescription.findMany.mockResolvedValue([mockPrescription]);

    const events = await timelineService.getPatientTimeline(mockCaregiverUser, { patientId: 'patient-id-1' });

    expect(events.length).toBe(2);
    expect(mockPrisma.medicalRecord.findMany).not.toHaveBeenCalled();
  });

  it('should throw ForbiddenException if patient tries to view another patient timeline', async () => {
    mockPrisma.patient.findUnique.mockResolvedValue({ id: 'patient-id-2', userId: 'patient-user-2' });

    await expect(
      timelineService.getPatientTimeline(mockOtherPatientUser, { patientId: 'patient-id-1' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('should filter events when filterType query parameter is specified', async () => {
    mockPrisma.patient.findUnique.mockResolvedValue(mockPatient);
    mockPrisma.appointment.findMany.mockResolvedValue([mockAppointment]);
    mockPrisma.prescription.findMany.mockResolvedValue([mockPrescription]);
    mockPrisma.medicalRecord.findMany.mockResolvedValue([mockMedicalRecord]);
    mockPrisma.document.findMany.mockResolvedValue([mockDocument]);
    mockPrisma.referral.findMany.mockResolvedValue([mockReferral]);

    const events = await timelineService.getPatientTimeline(mockPatientUser, { filterType: 'PRESCRIPTION' });

    expect(events.length).toBe(1);
    expect(events[0].sourceType).toBe('Prescription');
  });
});
