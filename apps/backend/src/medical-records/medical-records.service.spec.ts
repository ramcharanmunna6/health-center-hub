import { Test, TestingModule } from '@nestjs/testing';
import { MedicalRecordsService } from './medical-records.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConsentService } from '../consent/consent.service';
import { UserRole } from '../common/enums/user-role.enum';
import { ForbiddenException } from '@nestjs/common';

describe('MedicalRecordsService Clinical Isolation Security', () => {
  let service: MedicalRecordsService;
  let prismaService: any;

  beforeEach(async () => {
    prismaService = {
      doctor: { findUnique: jest.fn() },
      patient: { findUnique: jest.fn() },
      medicalRecord: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
      },
    };

    const consentServiceMock = {
      authorize: jest.fn().mockImplementation(async (user, patientId) => {
        if (user.role === UserRole.PATIENT && user.id !== 'user-b-id' && patientId === 'patient-b-id') {
          throw new ForbiddenException('Security Violation: You cannot access data belonging to another patient');
        }
        return true;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MedicalRecordsService,
        { provide: PrismaService, useValue: prismaService },
        { provide: AuditService, useValue: { log: jest.fn().mockResolvedValue({}) } },
        { provide: ConsentService, useValue: consentServiceMock },
      ],
    }).compile();

    service = module.get<MedicalRecordsService>(MedicalRecordsService);
  });

  it('CLINICAL ISOLATION: Hospital Staff/Admin must be blocked from reading medical records list', async () => {
    const staffUser = { id: 'staff-user-1', role: UserRole.HOSPITAL_STAFF };
    await expect(service.findAllForUser(staffUser)).rejects.toThrow(ForbiddenException);

    const adminUser = { id: 'admin-user-1', role: UserRole.HOSPITAL_ADMIN };
    await expect(service.findAllForUser(adminUser)).rejects.toThrow(ForbiddenException);
  });

  it('PATIENT ISOLATION: Patient A cannot view Patient B medical record details', async () => {
    prismaService.medicalRecord.findUnique.mockResolvedValue({
      id: 'record-b',
      patientId: 'patient-b-id',
      patient: { userId: 'user-b-id' },
    });

    const patientAUser = { id: 'user-a-id', role: UserRole.PATIENT };
    await expect(service.findOne('record-b', patientAUser)).rejects.toThrow(ForbiddenException);
  });
});
