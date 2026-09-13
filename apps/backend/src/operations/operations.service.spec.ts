import { Test, TestingModule } from '@nestjs/testing';
import { OperationsService } from './operations.service';
import { PrismaService } from '../prisma/prisma.service';
import { UserRole } from '../common/enums/user-role.enum';
import { ForbiddenException } from '@nestjs/common';

describe('OperationsService & Operational Metrics (Milestone 8)', () => {
  let operationsService: OperationsService;
  let prisma: PrismaService;

  const mockHospitalAdminA = { id: 'admin-user-1', role: UserRole.HOSPITAL_ADMIN };
  const mockPatientUser = { id: 'patient-user-1', role: UserRole.PATIENT };

  const mockPrisma = {
    hospitalStaff: {
      findUnique: jest.fn(),
    },
    appointment: {
      count: jest.fn(),
    },
    queueEntry: {
      count: jest.fn(),
      findMany: jest.fn(),
    },
    department: {
      findMany: jest.fn(),
    },
    hospitalResource: {
      findMany: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OperationsService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    operationsService = module.get<OperationsService>(OperationsService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  describe('1. Operational Dashboard Metrics Aggregation', () => {
    it('should aggregate real-time hospital operational metrics and bed occupancy', async () => {
      mockPrisma.hospitalStaff.findUnique.mockResolvedValue({ hospitalId: 'hospital-A' });
      mockPrisma.appointment.count.mockResolvedValue(126);
      mockPrisma.queueEntry.count.mockResolvedValue(21);
      mockPrisma.queueEntry.findMany.mockResolvedValue([
        { estimatedWaitMinutes: 30 },
        { estimatedWaitMinutes: 40 },
      ]);
      mockPrisma.department.findMany.mockResolvedValue([
        { id: 'dept-1', name: 'Cardiology', code: 'CARD', isActive: true },
      ]);
      mockPrisma.hospitalResource.findMany.mockResolvedValue([
        { capacity: 30, availableCount: 8, type: 'BED' },
      ]);

      const res = await operationsService.getDashboardMetrics(mockHospitalAdminA);

      expect(res.hospitalId).toBe('hospital-A');
      expect(res.todayMetrics.totalAppointmentsToday).toBe(126);
      expect(res.resourceMetrics.totalBeds).toBe(30);
      expect(res.resourceMetrics.occupiedBeds).toBe(22);
      expect(res.resourceMetrics.bedOccupancyRate).toBe(73);
    });

    it('should deny Patient from viewing hospital administrative operations metrics', async () => {
      mockPrisma.hospitalStaff.findUnique.mockResolvedValue(null);

      await expect(operationsService.getDashboardMetrics(mockPatientUser)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });
});
