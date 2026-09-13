import { Test, TestingModule } from '@nestjs/testing';
import { PatientsService } from './patients.service';
import { PrismaService } from '../prisma/prisma.service';
import { UserRole } from '../common/enums/user-role.enum';
import { ForbiddenException, NotFoundException } from '@nestjs/common';

describe('PatientsService Security & Isolation', () => {
  let patientsService: PatientsService;
  let prismaService: any;

  beforeEach(async () => {
    prismaService = {
      patient: {
        findUnique: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PatientsService,
        { provide: PrismaService, useValue: prismaService },
      ],
    }).compile();

    patientsService = module.get<PatientsService>(PatientsService);
  });

  it('should allow Patient A to view Patient A own record', async () => {
    const mockPatientRecord = {
      id: 'patient-record-a',
      userId: 'user-a-id',
      fullName: 'Patient A',
    };
    prismaService.patient.findUnique.mockResolvedValue(mockPatientRecord);

    const currentUser = { id: 'user-a-id', role: UserRole.PATIENT };
    const result = await patientsService.getPatientById('patient-record-a', currentUser);

    expect(result).toEqual(mockPatientRecord);
  });

  it('CRITICAL SECURITY: Should block Patient A from attempting to access Patient B record', async () => {
    const mockPatientBRecord = {
      id: 'patient-record-b',
      userId: 'user-b-id',
      fullName: 'Patient B',
    };
    prismaService.patient.findUnique.mockResolvedValue(mockPatientBRecord);

    const currentUserPatientA = { id: 'user-a-id', role: UserRole.PATIENT };

    await expect(
      patientsService.getPatientById('patient-record-b', currentUserPatientA),
    ).rejects.toThrow(ForbiddenException);
  });
});
