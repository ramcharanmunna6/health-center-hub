import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { VitalsService } from './integrations/vitals.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { MetricsService } from '../common/observability/metrics.service';
import { AiAuthorizationService } from '../ai/ai-authorization.service';
import { CaregiverScope } from '../common/enums/caregiver-scope.enum';
import { CaregiverStatus } from '../common/enums/caregiver-status.enum';
import { UserRole } from '../common/enums/user-role.enum';

describe('VitalsService Caregiver Authorization (Unit Tests with Mocked Prisma)', () => {
  let vitalsService: VitalsService;
  let mockCaregiverAccess: any;

  const mockPrisma: any = {
    patient: {
      findUnique: jest.fn(({ where }) =>
        where?.id === 'pat-1'
          ? Promise.resolve({ id: 'pat-1', userId: 'pat-owner-1', hospitalId: 'hosp-1' })
          : Promise.resolve(null),
      ),
    },
    caregiverAccess: {
      findFirst: jest.fn(({ where }) => {
        if (!mockCaregiverAccess) return Promise.resolve(null);
        if (where?.patientId && mockCaregiverAccess.patientId !== where.patientId) return Promise.resolve(null);
        if (where?.caregiverUserId && mockCaregiverAccess.caregiverUserId !== where.caregiverUserId) {
          return Promise.resolve(null);
        }
        return Promise.resolve(mockCaregiverAccess);
      }),
    },
    patientVital: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'v-1',
          patientId: 'pat-1',
          hospitalId: 'hosp-1',
          type: 'HEART_RATE',
          valueNumeric: 70,
          unit: 'bpm',
          status: 'NORMAL',
          recordedBy: 'PATIENT',
          recordedAt: new Date(),
          createdAt: new Date(),
        },
      ]),
    },
    consent: { findFirst: jest.fn().mockResolvedValue(null) },
  };

  beforeEach(async () => {
    mockCaregiverAccess = {
      id: 'cg-1',
      patientId: 'pat-1',
      caregiverUserId: 'cg-user-1',
      status: CaregiverStatus.ACTIVE,
      revokedAt: null,
      duration: '7_DAYS',
      expiresAt: new Date(Date.now() + 86400000),
      grantedScopes: CaregiverScope.MEDICAL_RECORDS,
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        VitalsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: { log: jest.fn().mockResolvedValue({}), logSecurityEvent: jest.fn().mockResolvedValue({}) } },
        { provide: EnvironmentSafetyService, useValue: { validateEnvironment: () => ({ isValid: true, environment: 'DEVELOPMENT', missingRequired: [] }) } },
        { provide: AiAuthorizationService, useValue: { validateAiAccess: jest.fn().mockResolvedValue({}) } },
        { provide: MetricsService, useValue: { recordHttpRequest: jest.fn() } },
      ],
    }).compile();

    vitalsService = moduleRef.get(VitalsService);
  });

  it('allows active authorized caregiver with exact MEDICAL_RECORDS scope', async () => {
    const vitals = await vitalsService.getPatientVitals('pat-1', 'hosp-1', 'cg-user-1', UserRole.CAREGIVER);
    expect(vitals).toHaveLength(1);
  });

  it('rejects caregiver missing MEDICAL_RECORDS scope', async () => {
    mockCaregiverAccess.grantedScopes = `${CaregiverScope.APPOINTMENTS},${CaregiverScope.PROFILE}`;
    await expect(vitalsService.getPatientVitals('pat-1', 'hosp-1', 'cg-user-1', UserRole.CAREGIVER)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('rejects substring or unknown scope tokens rather than using includes()', async () => {
    mockCaregiverAccess.grantedScopes = 'MEDICAL_RECORDS_BACKUP,NON_MEDICAL_RECORDS';
    await expect(vitalsService.getPatientVitals('pat-1', 'hosp-1', 'cg-user-1', UserRole.CAREGIVER)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('rejects revoked caregiver relationship even if status is stale ACTIVE', async () => {
    mockCaregiverAccess.revokedAt = new Date();
    await expect(vitalsService.getPatientVitals('pat-1', 'hosp-1', 'cg-user-1', UserRole.CAREGIVER)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('rejects expired caregiver relationship', async () => {
    mockCaregiverAccess.expiresAt = new Date(Date.now() - 5000);
    await expect(vitalsService.getPatientVitals('pat-1', 'hosp-1', 'cg-user-1', UserRole.CAREGIVER)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('rejects null expiresAt when duration is time-bounded (not UNTIL_REVOKED)', async () => {
    mockCaregiverAccess.duration = '24_HOURS';
    mockCaregiverAccess.expiresAt = null;
    await expect(vitalsService.getPatientVitals('pat-1', 'hosp-1', 'cg-user-1', UserRole.CAREGIVER)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('allows null expiresAt when duration is UNTIL_REVOKED and access is active/unrevoked', async () => {
    mockCaregiverAccess.duration = 'UNTIL_REVOKED';
    mockCaregiverAccess.expiresAt = null;
    const vitals = await vitalsService.getPatientVitals('pat-1', 'hosp-1', 'cg-user-1', UserRole.CAREGIVER);
    expect(vitals).toHaveLength(1);
  });

  it('rejects wrong patient with ForbiddenException', async () => {
    await expect(vitalsService.getPatientVitals('pat-other', 'hosp-1', 'cg-user-1', UserRole.CAREGIVER)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('allows linked existing PATIENT user acting via caregiver delegation for another patient', async () => {
    mockCaregiverAccess.caregiverUserId = 'other-patient-user-2';
    const vitals = await vitalsService.getPatientVitals('pat-1', 'hosp-1', 'other-patient-user-2', UserRole.PATIENT);
    expect(vitals).toHaveLength(1);
  });
});
