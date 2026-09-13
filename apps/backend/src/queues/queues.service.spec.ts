import { Test, TestingModule } from '@nestjs/testing';
import { QueuesService } from './queues.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { UserRole } from '../common/enums/user-role.enum';
import { ForbiddenException, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';

describe('QueuesService & Hospital Isolation (Milestone 8)', () => {
  let queuesService: QueuesService;
  let prisma: PrismaService;
  let auditService: AuditService;

  const mockPatientUser = { id: 'patient-user-1', role: UserRole.PATIENT };
  const mockOtherPatientUser = { id: 'patient-user-2', role: UserRole.PATIENT };
  const mockHospitalAStaff = { id: 'staff-user-1', role: UserRole.HOSPITAL_STAFF };
  const mockHospitalBStaff = { id: 'staff-user-2', role: UserRole.HOSPITAL_STAFF };
  const mockDoctorAUser = { id: 'doctor-user-1', role: UserRole.DOCTOR };

  const mockPrisma = {
    appointment: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    patient: {
      findUnique: jest.fn(),
    },
    hospitalStaff: {
      findUnique: jest.fn(),
    },
    doctor: {
      findUnique: jest.fn(),
    },
    queueEntry: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      count: jest.fn(),
    },
    $transaction: jest.fn((cb) => cb(mockPrisma)),
  };

  const mockAuditService = {
    log: jest.fn().mockResolvedValue(true),
  };

  const mockNotificationsService = {
    createNotification: jest.fn().mockResolvedValue(true),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QueuesService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAuditService },
        { provide: NotificationsService, useValue: mockNotificationsService },
      ],
    }).compile();

    queuesService = module.get<QueuesService>(QueuesService);
    prisma = module.get<PrismaService>(PrismaService);
    auditService = module.get<AuditService>(AuditService);
  });

  describe('1. Patient Check-In & Token Generation', () => {
    it('should check in patient appointment and return queue token', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue({
        id: 'appt-101',
        patientId: 'patient-1',
        doctorId: 'doctor-1',
        hospitalId: 'hospital-A',
        department: 'Cardiology',
        patient: { userId: mockPatientUser.id },
      });
      mockPrisma.patient.findUnique.mockResolvedValue({ id: 'patient-1', userId: mockPatientUser.id });
      mockPrisma.queueEntry.findUnique.mockResolvedValue(null);
      mockPrisma.queueEntry.count.mockResolvedValue(2);
      mockPrisma.queueEntry.create.mockResolvedValue({
        id: 'queue-1',
        tokenNumber: 'C-003',
        priority: 'NORMAL',
        status: 'WAITING',
        estimatedWaitMinutes: 45,
      });

      const res = await queuesService.checkIn(mockPatientUser, { appointmentId: 'appt-101' });
      expect(res.tokenNumber).toBe('C-003');
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'QUEUE_PATIENT_CHECKED_IN' }),
      );
    });

    it('should reject duplicate check-in on the same appointment', async () => {
      mockPrisma.appointment.findUnique.mockResolvedValue({
        id: 'appt-101',
        patientId: 'patient-1',
        hospitalId: 'hospital-A',
        patient: { userId: mockPatientUser.id },
      });
      mockPrisma.patient.findUnique.mockResolvedValue({ id: 'patient-1', userId: mockPatientUser.id });
      mockPrisma.queueEntry.findUnique.mockResolvedValue({ id: 'queue-1', tokenNumber: 'C-001' });

      await expect(queuesService.checkIn(mockPatientUser, { appointmentId: 'appt-101' })).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('2. Patient Queue Privacy & Token Isolation', () => {
    it('should return token details and estimated wait time for patient own appointment', async () => {
      mockPrisma.patient.findUnique.mockResolvedValue({ id: 'patient-1', userId: mockPatientUser.id });
      mockPrisma.queueEntry.findUnique.mockResolvedValue({
        id: 'queue-1',
        patientId: 'patient-1',
        tokenNumber: 'C-027',
        status: 'WAITING',
        hospitalId: 'hospital-A',
        doctorId: 'doctor-1',
        createdAt: new Date(),
        appointment: { department: 'Cardiology' },
      });
      mockPrisma.queueEntry.count.mockResolvedValue(4); // 4 people ahead

      const token = await queuesService.getPatientQueueToken(mockPatientUser, 'appt-101');
      expect(token.tokenNumber).toBe('C-027');
      expect(token.peopleAhead).toBe(4);
      expect(token.estimatedWaitMinutes).toBe(75);
    });

    it('should deny patient from querying another patient queue token', async () => {
      mockPrisma.patient.findUnique.mockResolvedValue({ id: 'patient-2', userId: mockOtherPatientUser.id });
      mockPrisma.queueEntry.findUnique.mockResolvedValue({
        id: 'queue-1',
        patientId: 'patient-1', // Belongs to patient-1
        tokenNumber: 'C-027',
      });

      await expect(queuesService.getPatientQueueToken(mockOtherPatientUser, 'appt-101')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('3. Hospital Isolation & Security Boundaries', () => {
    it('should allow Hospital A staff to view Hospital A queue', async () => {
      mockPrisma.hospitalStaff.findUnique.mockResolvedValue({ hospitalId: 'hospital-A' });
      mockPrisma.queueEntry.findMany.mockResolvedValue([
        { id: 'q-1', tokenNumber: 'C-001', hospitalId: 'hospital-A' },
      ]);

      const queue = await queuesService.getHospitalQueue(mockHospitalAStaff);
      expect(queue.length).toBe(1);
    });

    it('should deny Hospital B staff from modifying status of Hospital A queue entry (Cross-Hospital Attack)', async () => {
      mockPrisma.queueEntry.findUnique.mockResolvedValue({
        id: 'q-1',
        tokenNumber: 'C-001',
        hospitalId: 'hospital-A', // Hospital A entry
      });
      mockPrisma.hospitalStaff.findUnique.mockResolvedValue({ hospitalId: 'hospital-B' }); // Hospital B staff

      await expect(
        queuesService.updateStatus(mockHospitalBStaff, 'q-1', { status: 'CALLED' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('4. State Transition & Priority Guards', () => {
    it('should reject invalid status transition from COMPLETED to WAITING', async () => {
      mockPrisma.queueEntry.findUnique.mockResolvedValue({
        id: 'q-1',
        status: 'COMPLETED',
        hospitalId: 'hospital-A',
      });
      mockPrisma.hospitalStaff.findUnique.mockResolvedValue({ hospitalId: 'hospital-A' });

      await expect(
        queuesService.updateStatus(mockHospitalAStaff, 'q-1', { status: 'WAITING' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should allow Hospital Staff to update queue priority to EMERGENCY', async () => {
      mockPrisma.queueEntry.findUnique.mockResolvedValue({
        id: 'q-1',
        tokenNumber: 'C-001',
        hospitalId: 'hospital-A',
      });
      mockPrisma.hospitalStaff.findUnique.mockResolvedValue({ hospitalId: 'hospital-A' });
      mockPrisma.queueEntry.update.mockResolvedValue({ id: 'q-1', priority: 'EMERGENCY' });

      const updated = await queuesService.updatePriority(mockHospitalAStaff, 'q-1', { priority: 'EMERGENCY' });
      expect(updated.priority).toBe('EMERGENCY');
    });
  });
});
