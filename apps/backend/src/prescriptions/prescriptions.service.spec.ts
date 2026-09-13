import { Test, TestingModule } from '@nestjs/testing';
import { PrescriptionsService } from './prescriptions.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { UserRole } from '../common/enums/user-role.enum';
import { ForbiddenException } from '@nestjs/common';

import { ConsentService } from '../consent/consent.service';

describe('PrescriptionsService Security', () => {
  let service: PrescriptionsService;
  let prismaService: any;

  beforeEach(async () => {
    prismaService = {
      doctor: { findUnique: jest.fn() },
      patient: { findUnique: jest.fn() },
      prescription: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PrescriptionsService,
        { provide: PrismaService, useValue: prismaService },
        { provide: AuditService, useValue: { log: jest.fn().mockResolvedValue({}) } },
        { provide: ConsentService, useValue: { authorize: jest.fn().mockResolvedValue(true) } },
      ],
    }).compile();

    service = module.get<PrescriptionsService>(PrescriptionsService);
  });

  it('ROLE ENFORCEMENT: Patients cannot create prescriptions', async () => {
    const patientUser = { id: 'patient-user-1', role: UserRole.PATIENT };

    await expect(
      service.create(patientUser, {
        patientId: 'patient-1',
        medications: [
          { medicineName: 'Test Med', dosage: '500mg', frequency: 'Daily', duration: '5 days' },
        ],
      }),
    ).rejects.toThrow(ForbiddenException);
  });
});
