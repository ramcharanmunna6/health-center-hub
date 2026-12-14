import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { PatientHealthIntelligenceService } from './patient-health-intelligence.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AiService } from '../ai/ai.service';
import { AiAuthorizationService } from '../ai/ai-authorization.service';
import { CaregiverScope } from '../common/enums/caregiver-scope.enum';
import { CaregiverStatus } from '../common/enums/caregiver-status.enum';
import { UserRole } from '../common/enums/user-role.enum';

describe('PatientHealthIntelligenceService Caregiver Scope Enforcement (Unit Tests with Mocked Prisma)', () => {
  let service: PatientHealthIntelligenceService;
  let activeAccessRecord: any;

  const caregiverUser = { id: 'u-cg-1', email: 'cg@example.com', role: UserRole.CAREGIVER };
  const linkedPatientCaregiverUser = { id: 'u-pat-cg-2', email: 'patcg@example.com', role: UserRole.PATIENT };
  const targetPatient = {
    id: 'pat-target-1',
    userId: 'u-pat-target-1',
    fullName: 'Alice Patient',
    dateOfBirth: new Date('1985-04-12'),
    bloodGroup: 'O+',
    emergencyContactName: 'Bob Emergency',
    emergencyContactPhone: '555-0199',
  };

  const mockPrisma: any = {
    patient: {
      findUnique: jest.fn(({ where }) => {
        if (where?.id === targetPatient.id || where?.userId === targetPatient.userId) {
          return Promise.resolve(targetPatient);
        }
        return Promise.resolve(null);
      }),
    },
    caregiverAccess: {
      findFirst: jest.fn(({ where }) => {
        if (!activeAccessRecord) return Promise.resolve(null);
        if (where?.patientId && activeAccessRecord.patientId !== where.patientId) return Promise.resolve(null);
        if (where?.caregiverUserId && activeAccessRecord.caregiverUserId !== where.caregiverUserId) {
          return Promise.resolve(null);
        }
        return Promise.resolve({ ...activeAccessRecord, patient: targetPatient });
      }),
    },
    consent: { findMany: jest.fn().mockResolvedValue([]) },
    appointment: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'apt-1',
          appointmentDate: new Date(Date.now() + 86400000),
          status: 'SCHEDULED',
          reason: 'Follow-up',
          doctor: { specialization: 'Internal Medicine', user: { email: 'dr@example.com' } },
          hospital: { name: 'General Hospital' },
        },
      ]),
    },
    medicalRecord: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'rec-1',
          diagnosis: 'Mild Asthma',
          chiefComplaint: 'Wheezing',
          createdAt: new Date(),
          doctor: { specialization: 'Pulmonology', user: { email: 'dr@example.com' } },
          hospital: { name: 'General Hospital' },
        },
      ]),
    },
    prescription: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'rx-1',
          prescriptionDate: new Date(),
          followUpDate: new Date(Date.now() + 86400000 * 14),
          doctor: { specialization: 'Pulmonology', user: { email: 'dr@example.com' } },
          hospital: { name: 'General Hospital' },
          medications: [{ id: 'med-1', medicineName: 'Albuterol', dosage: '90mcg', frequency: 'PRN' }],
        },
      ]),
    },
    patientVital: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'vit-1',
          vitalType: 'HEART_RATE',
          value: '72',
          unit: 'bpm',
          status: 'NORMAL',
          recordedAt: new Date(),
        },
      ]),
    },
    carePlanTask: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'task-1',
          title: 'Daily Peak Flow',
          status: 'PENDING',
          dueDate: new Date(Date.now() + 86400000),
          createdAt: new Date(),
        },
      ]),
    },
    carePlan: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'cp-1',
          title: 'Asthma Control Plan',
          status: 'ACTIVE',
          startDate: new Date(),
          carePlanTasks: [{ id: 'task-1', title: 'Daily Peak Flow', status: 'PENDING', dueDate: new Date() }],
        },
      ]),
    },
    referral: { findMany: jest.fn().mockResolvedValue([]) },
    document: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'doc-1',
          title: 'Pulmonary Function Test',
          category: 'LAB_REPORT',
          fileName: 'pft.pdf',
          createdAt: new Date(),
        },
      ]),
    },
    cdsAlertLog: { findMany: jest.fn().mockResolvedValue([]) },
    accessRequest: { findMany: jest.fn().mockResolvedValue([]) },
    medicationAdherenceLog: { findMany: jest.fn().mockResolvedValue([]) },
  };

  beforeEach(async () => {
    activeAccessRecord = {
      id: 'cg-acc-1',
      patientId: targetPatient.id,
      caregiverUserId: caregiverUser.id,
      status: CaregiverStatus.ACTIVE,
      revokedAt: null,
      duration: 'UNTIL_REVOKED',
      expiresAt: null,
      grantedScopes: CaregiverScope.APPOINTMENTS,
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        PatientHealthIntelligenceService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: { log: jest.fn().mockResolvedValue({}) } },
        {
          provide: AiService,
          useValue: {
            summarizeTimeline: jest.fn().mockResolvedValue({ summary: 'Summary' }),
            explainMedicalTerm: jest.fn().mockResolvedValue({ explanation: 'Explanation' }),
          },
        },
        { provide: AiAuthorizationService, useValue: { validateAiAccess: jest.fn().mockResolvedValue({}) } },
      ],
    }).compile();

    service = moduleRef.get(PatientHealthIntelligenceService);
    jest.clearAllMocks();
  });

  it('denies APPOINTMENTS-only caregiver from vitals, medications, documents, care-plan, and AI endpoints, and scopes timeline strictly', async () => {
    await expect(service.getVitalTrends(caregiverUser, targetPatient.id)).rejects.toThrow(ForbiddenException);
    await expect(service.getMedicationOverview(caregiverUser, targetPatient.id)).rejects.toThrow(ForbiddenException);
    await expect(service.getOrganizedDocuments(caregiverUser, undefined, targetPatient.id)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.getCarePlanProgress(caregiverUser, targetPatient.id)).rejects.toThrow(ForbiddenException);
    const timeline: any = await service.getTimeline(caregiverUser, { targetPatientId: targetPatient.id });
    expect(timeline.items.length).toBeGreaterThan(0);
    expect(timeline.items.every((item: any) => item.eventType === 'APPOINTMENT')).toBe(true);
    await expect(service.generateAiTimelineSummary(caregiverUser, targetPatient.id)).rejects.toThrow(ForbiddenException);
    await expect(
      service.explainHealthTerm(caregiverUser, { targetPatientId: targetPatient.id, termOrQuestion: 'Asthma' }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('scopes action-center and personal-reminders so APPOINTMENTS-only caregiver only receives permitted items', async () => {
    const actions: any = await service.getActionCenter(caregiverUser, targetPatient.id);
    expect(actions).toBeDefined();
    expect(actions.overdueCarePlanTasks || []).toHaveLength(0);
    expect(actions.pendingFollowUps || []).toHaveLength(0);

    const reminders: any = await service.getPersonalReminders(caregiverUser, targetPatient.id);
    expect(reminders).toBeDefined();
    const types = (reminders.reminders || reminders || []).map((r: any) => r.type);
    expect(types).not.toContain('MEDICATION_REFILL');
    expect(types).not.toContain('CARE_PLAN_TASK');
  });

  it('prevents overview from exposing ungranted categories or bypassing scope restrictions', async () => {
    // APPOINTMENTS-only should either reject overview (if strict scopes required) or strictly omit vitals/medications/records/documents
    try {
      const overview: any = await service.getOverview(caregiverUser, targetPatient.id);
      expect(overview.recentVitals || []).toHaveLength(0);
      expect(overview.medications || overview.activePrescriptions || []).toHaveLength(0);
      expect(overview.recentRecords || []).toHaveLength(0);
      expect(overview.documents || []).toHaveLength(0);
    } catch (err) {
      expect(err).toBeInstanceOf(ForbiddenException);
    }
  });

  it('removes legacy PROFILE->vitals and APPOINTMENTS->carePlanTasks leaks in caregiver-view', async () => {
    activeAccessRecord.grantedScopes = `${CaregiverScope.PROFILE},${CaregiverScope.APPOINTMENTS}`;
    const view: any = await service.getCaregiverPatientView(caregiverUser, targetPatient.id);

    expect(view.appointments).toHaveLength(1);
    expect(view.patientProfile?.bloodGroup).toBe('O+');
    expect(view.vitals).toBeNull();
    expect(view.carePlanTasks).toBeNull();
    expect(view.prescriptions).toBeNull();
    expect(view.documents).toBeNull();
  });

  it('denies clinical data to PROFILE-only caregiver across vitals, medications, timeline, and caregiver-view vitals', async () => {
    activeAccessRecord.grantedScopes = CaregiverScope.PROFILE;
    await expect(service.getVitalTrends(caregiverUser, targetPatient.id)).rejects.toThrow(ForbiddenException);
    await expect(service.getMedicationOverview(caregiverUser, targetPatient.id)).rejects.toThrow(ForbiddenException);
    await expect(service.getCarePlanProgress(caregiverUser, targetPatient.id)).rejects.toThrow(ForbiddenException);
    await expect(service.getOrganizedDocuments(caregiverUser, undefined, targetPatient.id)).rejects.toThrow(
      ForbiddenException,
    );

    const view: any = await service.getCaregiverPatientView(caregiverUser, targetPatient.id);
    expect(view.vitals).toBeNull();
    expect(view.appointments).toBeNull();
    expect(view.prescriptions).toBeNull();
    expect(view.carePlanTasks).toBeNull();
    expect(view.documents).toBeNull();
  });

  it('allows MEDICAL_RECORDS caregiver to access vitals & carePlanTasks in caregiver-view without exposing prescriptions/documents', async () => {
    activeAccessRecord.grantedScopes = CaregiverScope.MEDICAL_RECORDS;
    const view: any = await service.getCaregiverPatientView(caregiverUser, targetPatient.id);

    expect(view.vitals.length).toBeGreaterThan(0);
    expect(view.carePlanTasks.length).toBeGreaterThan(0);
    expect(view.prescriptions).toBeNull();
    expect(view.documents).toBeNull();
    expect(view.appointments).toBeNull();
    expect(view.patientProfile?.bloodGroup).toBeUndefined();
  });

  it('rejects revoked, expired, unknown-scope, and wrong-patient relationships with ForbiddenException', async () => {
    // Revoked relationship
    activeAccessRecord.revokedAt = new Date();
    activeAccessRecord.grantedScopes = CaregiverScope.MEDICAL_RECORDS;
    await expect(service.getCaregiverPatientView(caregiverUser, targetPatient.id)).rejects.toThrow(ForbiddenException);

    // Expired relationship
    activeAccessRecord.revokedAt = null;
    activeAccessRecord.expiresAt = new Date(Date.now() - 1000);
    await expect(service.getVitalTrends(caregiverUser, targetPatient.id)).rejects.toThrow(ForbiddenException);

    // Unknown/substring scope fails closed
    activeAccessRecord.expiresAt = null;
    activeAccessRecord.grantedScopes = 'MEDICAL_RECORDS_FAKE,UNKNOWN_SCOPE';
    await expect(service.getVitalTrends(caregiverUser, targetPatient.id)).rejects.toThrow(ForbiddenException);

    // Wrong patient
    await expect(service.getCaregiverPatientView(caregiverUser, 'pat-unrelated-999')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('supports delegated access for an existing PATIENT user holding an active caregiver relationship without changing primary role', async () => {
    activeAccessRecord = {
      id: 'cg-acc-multi',
      patientId: targetPatient.id,
      caregiverUserId: linkedPatientCaregiverUser.id,
      status: CaregiverStatus.ACTIVE,
      revokedAt: null,
      duration: '7_DAYS',
      expiresAt: new Date(Date.now() + 86400000),
      grantedScopes: `${CaregiverScope.APPOINTMENTS},${CaregiverScope.MEDICAL_RECORDS}`,
    };

    const vitals = await service.getVitalTrends(linkedPatientCaregiverUser, targetPatient.id);
    expect(vitals).toBeDefined();
  });
});
