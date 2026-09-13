import { Test, TestingModule } from '@nestjs/testing';
import { AppointmentsService } from './appointments.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { UserRole } from '../common/enums/user-role.enum';
import { AppointmentStatus } from '../common/enums/appointment-status.enum';
import { ConflictException, ForbiddenException } from '@nestjs/common';

describe('AppointmentsService & Security', () => {
  let appointmentsService: AppointmentsService;
  let prismaService: any;

  beforeEach(async () => {
    prismaService = {
      patient: { findUnique: jest.fn() },
      appointment: {
        findFirst: jest.fn(),
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AppointmentsService,
        { provide: PrismaService, useValue: prismaService },
        { provide: AuditService, useValue: { log: jest.fn().mockResolvedValue({}) } },
      ],
    }).compile();

    appointmentsService = module.get<AppointmentsService>(AppointmentsService);
  });

  it('should successfully book a valid appointment for a Patient', async () => {
    prismaService.patient.findUnique.mockResolvedValue({ id: 'patient-1' });
    prismaService.appointment.findFirst.mockResolvedValue(null);
    prismaService.appointment.create.mockResolvedValue({
      id: 'appointment-101',
      slotTime: '10:00 AM',
      doctor: { id: 'doctor-1' },
    });

    const user = { id: 'user-patient-1', role: UserRole.PATIENT };
    const result = await appointmentsService.create(user, {
      doctorId: 'doctor-1',
      hospitalId: 'hosp-1',
      department: 'Cardiology',
      appointmentDate: '2026-09-15',
      slotTime: '10:00 AM',
    });

    expect(result.id).toEqual('appointment-101');
    expect(prismaService.appointment.create).toHaveBeenCalled();
  });

  it('PREVENT DOUBLE-BOOKING: Should reject appointment if doctor slot is already booked', async () => {
    prismaService.patient.findUnique.mockResolvedValue({ id: 'patient-1' });
    prismaService.appointment.findFirst.mockResolvedValue({ id: 'existing-appointment' });

    const user = { id: 'user-patient-1', role: UserRole.PATIENT };

    await expect(
      appointmentsService.create(user, {
        doctorId: 'doctor-1',
        hospitalId: 'hosp-1',
        department: 'Cardiology',
        appointmentDate: '2026-09-15',
        slotTime: '10:00 AM',
      }),
    ).rejects.toThrow(ConflictException);
  });
});
