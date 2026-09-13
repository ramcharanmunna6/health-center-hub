import { Test, TestingModule } from '@nestjs/testing';
import { ResourcesService } from './resources.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { UserRole } from '../common/enums/user-role.enum';
import { ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';

describe('ResourcesService & Capacity Invariants (Milestone 8)', () => {
  let resourcesService: ResourcesService;
  let prisma: PrismaService;
  let auditService: AuditService;

  const mockHospitalAdminA = { id: 'admin-user-1', role: UserRole.HOSPITAL_ADMIN };
  const mockHospitalStaffA = { id: 'staff-user-1', role: UserRole.HOSPITAL_STAFF };
  const mockHospitalStaffB = { id: 'staff-user-2', role: UserRole.HOSPITAL_STAFF };

  const mockPrisma = {
    hospitalStaff: {
      findUnique: jest.fn(),
    },
    hospitalResource: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };

  const mockAuditService = {
    log: jest.fn().mockResolvedValue(true),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ResourcesService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAuditService },
      ],
    }).compile();

    resourcesService = module.get<ResourcesService>(ResourcesService);
    prisma = module.get<PrismaService>(PrismaService);
    auditService = module.get<AuditService>(AuditService);
  });

  describe('1. Resource Creation & Capacity Validation', () => {
    it('should create hospital resource with valid capacity and availability', async () => {
      mockPrisma.hospitalStaff.findUnique.mockResolvedValue({ hospitalId: 'hospital-A' });
      mockPrisma.hospitalResource.create.mockResolvedValue({
        id: 'res-1',
        name: 'ICU Bed 12',
        type: 'BED',
        capacity: 10,
        availableCount: 8,
      });

      const res = await resourcesService.create(mockHospitalAdminA, {
        name: 'ICU Bed 12',
        type: 'BED',
        capacity: 10,
        availableCount: 8,
      });

      expect(res.name).toBe('ICU Bed 12');
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'RESOURCE_CREATED' }),
      );
    });

    it('should reject resource creation when availableCount is negative', async () => {
      mockPrisma.hospitalStaff.findUnique.mockResolvedValue({ hospitalId: 'hospital-A' });

      await expect(
        resourcesService.create(mockHospitalAdminA, {
          name: 'General Bed 01',
          capacity: 10,
          availableCount: -1,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject resource creation when availableCount exceeds total capacity', async () => {
      mockPrisma.hospitalStaff.findUnique.mockResolvedValue({ hospitalId: 'hospital-A' });

      await expect(
        resourcesService.create(mockHospitalAdminA, {
          name: 'General Bed 01',
          capacity: 5,
          availableCount: 8,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('2. Hospital Isolation & Update Invariants', () => {
    it('should allow Hospital A staff to update Bed status to MAINTENANCE', async () => {
      mockPrisma.hospitalStaff.findUnique.mockResolvedValue({ hospitalId: 'hospital-A' });
      mockPrisma.hospitalResource.findUnique.mockResolvedValue({
        id: 'res-1',
        hospitalId: 'hospital-A',
        capacity: 10,
        availableCount: 8,
      });
      mockPrisma.hospitalResource.update.mockResolvedValue({
        id: 'res-1',
        status: 'MAINTENANCE',
        capacity: 10,
        availableCount: 7,
      });

      const updated = await resourcesService.update(mockHospitalStaffA, 'res-1', {
        status: 'MAINTENANCE',
        availableCount: 7,
      });

      expect(updated.status).toBe('MAINTENANCE');
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'RESOURCE_STATUS_CHANGED' }),
      );
    });

    it('should block Hospital B staff from modifying Hospital A resource (Cross-Hospital Attack)', async () => {
      mockPrisma.hospitalStaff.findUnique.mockResolvedValue({ hospitalId: 'hospital-B' }); // Staff from Hospital B
      mockPrisma.hospitalResource.findUnique.mockResolvedValue({
        id: 'res-1',
        hospitalId: 'hospital-A', // Resource in Hospital A
      });

      await expect(
        resourcesService.update(mockHospitalStaffB, 'res-1', { status: 'MAINTENANCE' }),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
