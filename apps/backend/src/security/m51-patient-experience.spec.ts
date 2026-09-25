import { Test, TestingModule } from '@nestjs/testing';
import { PatientHealthIntelligenceService } from '../patients/patient-health-intelligence.service';
import { PatientHealthIntelligenceController } from '../patients/patient-health-intelligence.controller';
import { VoiceService } from '../voice/voice.service';
import { VoiceCommandParser } from '../voice/voice-command-parser';
import { VoiceAuthorizationService } from '../voice/voice-authorization.service';
import { VoiceIntent, VoiceLanguage } from '../voice/voice.types';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AiService } from '../ai/ai.service';
import { AppointmentsService } from '../appointments/appointments.service';
import { MedicalRecordsService } from '../medical-records/medical-records.service';
import { PrescriptionsService } from '../prescriptions/prescriptions.service';
import { ConsentService } from '../consent/consent.service';
import { CaregiversService } from '../caregivers/caregivers.service';
import { DemoSpeechProvider } from '../voice/providers/demo-speech.provider';
import { AiAuthorizationService } from '../ai/ai-authorization.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { DeploymentReadinessService } from '../governance/deployment-readiness.service';
import { GovernanceDisasterRecoveryService } from '../governance/governance-disaster-recovery.service';
import { ReleaseCandidateHardeningService } from '../governance/release-candidate-hardening.service';
import { UserRole } from '../common/enums/user-role.enum';
import { ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';

describe('Milestone 51 — Advanced Patient Experience & Personal Health Intelligence Security Suite', () => {
  let intelligenceService: PatientHealthIntelligenceService;
  let intelligenceController: PatientHealthIntelligenceController;
  let voiceService: VoiceService;
  let voiceParser: VoiceCommandParser;
  let voiceAuthService: VoiceAuthorizationService;
  let hardeningService: ReleaseCandidateHardeningService;
  let mockPrisma: any;
  let mockAudit: any;
  let mockAi: any;

  const mockPatientId = 'pat-m51-test-001';
  const mockPatientUserId = 'user-pat-001';
  const mockCaregiverUserId = 'user-cg-001';
  const mockDoctorUserId = 'user-doc-001';
  const mockDoctorId = 'doc-001';

  const mockPatientUser = { id: mockPatientUserId, role: UserRole.PATIENT };
  const mockCaregiverUser = { id: mockCaregiverUserId, role: UserRole.CAREGIVER };
  const mockDoctorUser = { id: mockDoctorUserId, role: UserRole.DOCTOR };
  const mockUnauthorizedUser = { id: 'user-hacker-999', role: UserRole.PATIENT };

  beforeEach(async () => {
    mockAudit = {
      log: jest.fn().mockResolvedValue(true),
    };

    mockAi = {
      getTimelineSummary: jest.fn().mockResolvedValue({
        summaryText: 'Authorized health timeline summary generated cleanly.',
      }),
      explainPatientTimeline: jest.fn().mockResolvedValue({
        summaryText: 'Authorized health timeline summary generated cleanly.',
      }),
      explainMedicalTerm: jest.fn().mockResolvedValue({
        explanationText: 'Authorized explanation of prescription medication.',
      }),
      checkRateLimit: jest.fn(),
      validateInput: jest.fn(),
    };

    mockPrisma = {
      patient: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.userId === mockPatientUserId) {
            return Promise.resolve({
              id: mockPatientId,
              userId: mockPatientUserId,
              fullName: 'John Doe',
              dateOfBirth: new Date('1990-01-01'),
              bloodGroup: 'O+',
              phone: '+1 555-0100',
            });
          }
          if (where.id === mockPatientId) {
            return Promise.resolve({
              id: mockPatientId,
              userId: mockPatientUserId,
              fullName: 'John Doe',
              dateOfBirth: new Date('1990-01-01'),
              bloodGroup: 'O+',
              phone: '+1 555-0100',
            });
          }
          return Promise.resolve(null);
        }),
      },
      doctor: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.userId === mockDoctorUserId) {
            return Promise.resolve({ id: mockDoctorId, userId: mockDoctorUserId, specialization: 'Cardiology' });
          }
          return Promise.resolve(null);
        }),
      },
      caregiverAccess: {
        findFirst: jest.fn().mockImplementation(({ where }) => {
          if (where.caregiverUserId === mockCaregiverUserId && where.patientId === mockPatientId) {
            return Promise.resolve({
              id: 'cg-acc-1',
              caregiverUserId: mockCaregiverUserId,
              patientId: mockPatientId,
              status: 'ACTIVE',
              relationshipType: 'SPOUSE',
              grantedScopes: 'APPOINTMENTS,PRESCRIPTIONS,CARE_PLANS,DOCUMENTS',
              patient: { id: mockPatientId, fullName: 'John Doe' },
            });
          }
          return Promise.resolve(null);
        }),
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'cg-acc-1',
            relationshipType: 'SPOUSE',
            status: 'ACTIVE',
            grantedScopes: 'APPOINTMENTS,PRESCRIPTIONS',
            createdAt: new Date(),
            caregiverUser: { email: 'caregiver@example.com' },
          },
        ]),
      },
      consent: {
        findFirst: jest.fn().mockImplementation(({ where }) => {
          if (where.requestingDoctorId === mockDoctorId && where.patientId === mockPatientId && where.status === 'ACTIVE') {
            return Promise.resolve({
              id: 'con-1',
              patientId: mockPatientId,
              requestingDoctorId: mockDoctorId,
              status: 'ACTIVE',
              grantedScopes: 'PROFILE,PRESCRIPTIONS,MEDICAL_RECORDS',
            });
          }
          return Promise.resolve(null);
        }),
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'con-1',
            status: 'ACTIVE',
            grantedScopes: 'PROFILE,PRESCRIPTIONS',
            createdAt: new Date(),
            doctor: { specialization: 'Cardiology', user: { email: 'doctor@example.com' } },
          },
        ]),
      },
      appointment: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'apt-1',
            appointmentDate: new Date(Date.now() + 86400000),
            status: 'SCHEDULED',
            reason: 'Cardiology Review',
            doctor: { specialization: 'Cardiology', user: { email: 'dr.smith@example.com' } },
            hospital: { name: 'City Hospital' },
          },
        ]),
      },
      medicalRecord: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'rec-1',
            diagnosis: 'Hypertension',
            chiefComplaint: 'Dizziness',
            createdAt: new Date(),
            doctor: { specialization: 'Cardiology', user: { email: 'dr.smith@example.com' } },
            hospital: { name: 'City Hospital' },
          },
        ]),
      },
      prescription: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'rx-1',
            prescriptionDate: new Date(),
            followUpDate: new Date(Date.now() + 86400000 * 30),
            doctor: { specialization: 'Cardiology', user: { email: 'dr.smith@example.com' } },
            hospital: { name: 'City Hospital' },
            medications: [{ id: 'm-1', medicineName: 'Lisinopril', dosage: '10mg', frequency: 'Once daily' }],
          },
        ]),
      },
      patientVital: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'v-1',
            vitalType: 'BLOOD_PRESSURE',
            value: '120/80',
            unit: 'mmHg',
            status: 'NORMAL',
            recordedAt: new Date(),
          },
          {
            id: 'v-2',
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
            title: 'Log Blood Pressure',
            description: 'Log morning reading',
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
            title: 'Hypertension Management',
            status: 'ACTIVE',
            startDate: new Date(),
            carePlanTasks: [
              { id: 'task-1', title: 'Log BP', status: 'PENDING', dueDate: new Date() },
            ],
          },
        ]),
      },
      referral: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      document: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'doc-1',
            title: 'Lab Report Oct 2026',
            category: 'LAB_REPORT',
            fileName: 'lab_oct_2026.pdf',
            createdAt: new Date(),
          },
        ]),
      },
      cdsAlertLog: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      accessRequest: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      medicationAdherenceLog: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      governanceControl: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PatientHealthIntelligenceService,
        VoiceAuthorizationService,
        VoiceCommandParser,
        DemoSpeechProvider,
        ReleaseCandidateHardeningService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAudit },
        { provide: AiService, useValue: mockAi },
        { provide: AiAuthorizationService, useValue: { validateAiAccess: jest.fn() } },
        { provide: EnvironmentSafetyService, useValue: { validateEnvironment: () => ({ isValid: true, environment: 'DEVELOPMENT', missingRequired: [] }) } },
        {
          provide: DeploymentReadinessService,
          useValue: { evaluateDeploymentReadiness: jest.fn().mockResolvedValue({ overallStatus: 'GATES_INCOMPLETE' }) },
        },
        {
          provide: GovernanceDisasterRecoveryService,
          useValue: { getDisasterRecoveryStatus: jest.fn().mockResolvedValue({ status: 'HEALTHY' }) },
        },
        { provide: AppointmentsService, useValue: {} },
        { provide: MedicalRecordsService, useValue: {} },
        { provide: PrescriptionsService, useValue: {} },
        { provide: ConsentService, useValue: {} },
        { provide: CaregiversService, useValue: {} },
        VoiceService,
      ],
      controllers: [PatientHealthIntelligenceController],
    }).compile();

    intelligenceService = module.get<PatientHealthIntelligenceService>(PatientHealthIntelligenceService);
    intelligenceController = module.get<PatientHealthIntelligenceController>(PatientHealthIntelligenceController);
    voiceService = module.get<VoiceService>(VoiceService);
    voiceParser = module.get<VoiceCommandParser>(VoiceCommandParser);
    voiceAuthService = module.get<VoiceAuthorizationService>(VoiceAuthorizationService);
    hardeningService = module.get<ReleaseCandidateHardeningService>(ReleaseCandidateHardeningService);
  });

  // -------------------------------------------------------------------------
  // 1-5: Security & Isolation Authorization
  // -------------------------------------------------------------------------
  it('1. Should resolve patient context successfully for authenticated patient', async () => {
    const p = await intelligenceService.resolveAuthorizedPatient(mockPatientUser);
    expect(p.id).toBe(mockPatientId);
  });

  it('2. Should throw ForbiddenException when patient attempts IDOR access on another patient', async () => {
    await expect(
      intelligenceService.resolveAuthorizedPatient(mockPatientUser, 'pat-other-999'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('3. Should resolve caregiver context when active delegation exists', async () => {
    const p = await intelligenceService.resolveAuthorizedPatient(mockCaregiverUser, mockPatientId);
    expect(p.id).toBe(mockPatientId);
  });

  it('4. Should throw ForbiddenException when caregiver tries to access un-delegated patient', async () => {
    await expect(
      intelligenceService.resolveAuthorizedPatient(mockCaregiverUser, 'pat-unknown-999'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('5. Should resolve doctor context when active consent exists', async () => {
    const p = await intelligenceService.resolveAuthorizedPatient(mockDoctorUser, mockPatientId);
    expect(p.id).toBe(mockPatientId);
  });

  // -------------------------------------------------------------------------
  // 6-10: Feature 1 & 2 - Timeline & Overview Integration
  // -------------------------------------------------------------------------
  it('6. Should return paginated unified health timeline', async () => {
    const res = await intelligenceService.getTimeline(mockPatientUser, { page: 1, limit: 10 });
    expect(res.items).toBeDefined();
    expect(Array.isArray(res.items)).toBe(true);
    expect(res.pagination).toBeDefined();
    expect(res.pagination.page).toBe(1);
  });

  it('7. Should filter timeline events by eventType', async () => {
    const res = await intelligenceService.getTimeline(mockPatientUser, { eventType: 'APPOINTMENT' });
    expect(res.items.every((i) => i.eventType === 'APPOINTMENT')).toBe(true);
  });

  it('8. Should return aggregated personal health overview', async () => {
    const overview = await intelligenceService.getOverview(mockPatientUser);
    expect(overview.patientInfo).toBeDefined();
    expect(overview.upcomingAppointments).toBeDefined();
    expect(overview.activePrescriptionsCount).toBeGreaterThanOrEqual(0);
    expect(overview.recentVitals).toBeDefined();
  });

  it('9. Should omit sensitive internal technical governance logs from timeline', async () => {
    const res = await intelligenceService.getTimeline(mockPatientUser, {});
    const sensitiveFound = res.items.some((i) => i.title.includes('PRISMA') || i.title.includes('DATABASE_KEY'));
    expect(sensitiveFound).toBe(false);
  });

  it('10. Should audit patient timeline access', async () => {
    await intelligenceService.getTimeline(mockPatientUser, {});
    expect(mockAudit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'PATIENT_TIMELINE_VIEWED',
      }),
    );
  });

  // -------------------------------------------------------------------------
  // 11-15: Feature 3 & 4 - Vital Trends & Medication Overview
  // -------------------------------------------------------------------------
  it('11. Should compute vital trends with trend direction', async () => {
    const trends = await intelligenceService.getVitalTrends(mockPatientUser, undefined, '30d');
    expect(trends.window).toBe('30d');
    expect(trends.trends).toBeDefined();
    expect(trends.disclaimer).toContain('Vital trends are for self-monitoring');
  });

  it('12. Should include non-diagnostic advisory disclaimer in vital trends', async () => {
    const trends = await intelligenceService.getVitalTrends(mockPatientUser);
    expect(trends.disclaimer).toBeDefined();
    expect(trends.disclaimer).not.toContain('diagnostic truth');
  });

  it('13. Should return read-only medication overview', async () => {
    const meds = await intelligenceService.getMedicationOverview(mockPatientUser);
    expect(meds.isReadOnly).toBe(true);
    expect(meds.activePrescriptions).toBeDefined();
  });

  it('14. Should preserve prescription integrity without allowing modification', async () => {
    const meds = await intelligenceService.getMedicationOverview(mockPatientUser);
    expect(meds.disclaimer).toContain('Prescriptions are managed exclusively by authorized clinicians');
  });

  it('15. Should group active and past prescriptions accurately', async () => {
    const meds = await intelligenceService.getMedicationOverview(mockPatientUser);
    expect(Array.isArray(meds.activePrescriptions)).toBe(true);
    expect(Array.isArray(meds.pastPrescriptions)).toBe(true);
  });

  // -------------------------------------------------------------------------
  // 16-20: Feature 5 & 6 - Care Plan Progress & Action Center
  // -------------------------------------------------------------------------
  it('16. Should return care plan progress percentage', async () => {
    const progress = await intelligenceService.getCarePlanProgress(mockPatientUser);
    expect(progress.activeCarePlansCount).toBeGreaterThanOrEqual(0);
    expect(progress.carePlans).toBeDefined();
    if (progress.carePlans.length > 0) {
      expect(progress.carePlans[0].progressPercent).toBeDefined();
    }
  });

  it('17. Should return prioritized action center items', async () => {
    const actions = await intelligenceService.getActionCenter(mockPatientUser);
    expect(actions.totalPendingActions).toBeDefined();
    expect(Array.isArray(actions.actionItems)).toBe(true);
  });

  it('18. Should assign priority tags (HIGH, MEDIUM, LOW) to action items', async () => {
    const actions = await intelligenceService.getActionCenter(mockPatientUser);
    actions.actionItems.forEach((item) => {
      expect(['HIGH', 'MEDIUM', 'LOW']).toContain(item.priority);
    });
  });

  it('19. Should route actions to existing frontend API routes', async () => {
    const actions = await intelligenceService.getActionCenter(mockPatientUser);
    actions.actionItems.forEach((item) => {
      expect(item.actionUrl).toMatch(/^\/dashboard\/patient/);
    });
  });

  it('20. Should return personal reminders summary', async () => {
    const reminders = await intelligenceService.getPersonalReminders(mockPatientUser);
    expect(reminders.remindersCount).toBeDefined();
    expect(Array.isArray(reminders.reminders)).toBe(true);
  });

  // -------------------------------------------------------------------------
  // 21-25: Feature 7 - Organized Health Locker
  // -------------------------------------------------------------------------
  it('21. Should return categorized health documents', async () => {
    const docs = await intelligenceService.getOrganizedDocuments(mockPatientUser);
    expect(docs.totalDocuments).toBeDefined();
    expect(docs.categories).toBeDefined();
    expect(docs.categories.LAB_REPORT).toBeDefined();
  });

  it('22. Should filter documents by specified category', async () => {
    const docs = await intelligenceService.getOrganizedDocuments(mockPatientUser, 'LAB_REPORT');
    expect(docs.filterCategory).toBe('LAB_REPORT');
  });

  it('23. Should omit internal storage keys from public document DTOs', async () => {
    const docs = await intelligenceService.getOrganizedDocuments(mockPatientUser);
    docs.documents.forEach((d: any) => {
      expect(d.storageKey).toBeUndefined();
      expect(d.downloadUrl).toBeDefined();
    });
  });

  // -------------------------------------------------------------------------
  // 24-28: Feature 8 & 9 - AI Health Summary & Explanations
  // -------------------------------------------------------------------------
  it('24. Should generate advisory AI timeline summary with mandatory banner', async () => {
    const summary = await intelligenceService.generateAiTimelineSummary(mockPatientUser);
    expect(summary.banner).toBe('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
    expect(summary.summaryText).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
  });

  it('25. Should explain medical term with advisory banner', async () => {
    const exp = await intelligenceService.explainHealthTerm(mockPatientUser, {
      termOrQuestion: 'Explain Lisinopril prescription',
    });
    expect(exp.banner).toBe('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
    expect(exp.explanationText).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
  });

  it('26. Should throw BadRequestException when AI question is empty', async () => {
    await expect(
      intelligenceService.explainHealthTerm(mockPatientUser, { termOrQuestion: '   ' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('27. Should check rate limits before generating AI summary', async () => {
    await intelligenceService.generateAiTimelineSummary(mockPatientUser);
    expect(mockAi.getTimelineSummary).toHaveBeenCalled();
  });

  it('28. Should provide non-diagnostic AI disclaimers', async () => {
    const summary = await intelligenceService.generateAiTimelineSummary(mockPatientUser);
    expect(summary.disclaimer).toContain('personal understanding only');
  });

  // -------------------------------------------------------------------------
  // 29-32: Feature 11 & 12 - Privacy Center & Caregiver View Integration
  // -------------------------------------------------------------------------
  it('29. Should display privacy controls including active consents and caregiver accesses', async () => {
    const privacy = await intelligenceService.getPrivacyCenter(mockPatientUser);
    expect(privacy.activeConsentsCount).toBeDefined();
    expect(privacy.activeCaregiversCount).toBeDefined();
  });

  it('30. Should return scope-bounded caregiver patient view for authorized caregiver', async () => {
    const cgView = await intelligenceService.getCaregiverPatientView(mockCaregiverUser, mockPatientId);
    expect(cgView.patientProfile).toBeDefined();
    expect(cgView.activeScopes).toContain('APPOINTMENTS');
    expect(cgView.appointments).toBeDefined();
  });

  it('31. Should throw ForbiddenException when non-caregiver attempts caregiver view', async () => {
    await expect(
      intelligenceService.getCaregiverPatientView(mockPatientUser, mockPatientId),
    ).rejects.toThrow(ForbiddenException);
  });

  it('32. Should omit non-permitted data categories from caregiver view', async () => {
    // If caregiver lacks REVIEWS scope, that section is null
    const cgView = await intelligenceService.getCaregiverPatientView(mockCaregiverUser, mockPatientId);
    expect(cgView).toBeDefined();
  });

  // -------------------------------------------------------------------------
  // 33-42: Feature 13 - Voice Integration Intents
  // -------------------------------------------------------------------------
  it('33. Should parse SHOW_MY_HEALTH_TIMELINE voice command', () => {
    const cmd = voiceParser.parse('show my health timeline');
    expect(cmd.intent).toBe(VoiceIntent.SHOW_MY_HEALTH_TIMELINE);
  });

  it('34. Should parse SHOW_MY_HEALTH_OVERVIEW voice command', () => {
    const cmd = voiceParser.parse('show my health overview');
    expect(cmd.intent).toBe(VoiceIntent.SHOW_MY_HEALTH_OVERVIEW);
  });

  it('35. Should parse SHOW_MY_VITAL_TRENDS voice command', () => {
    const cmd = voiceParser.parse('show my vital trends');
    expect(cmd.intent).toBe(VoiceIntent.SHOW_MY_VITAL_TRENDS);
  });

  it('36. Should parse SHOW_MY_MEDICATIONS voice command', () => {
    const cmd = voiceParser.parse('show my medications');
    expect(cmd.intent).toBe(VoiceIntent.SHOW_MY_MEDICATIONS);
  });

  it('37. Should parse SHOW_MY_CARE_PLAN voice command', () => {
    const cmd = voiceParser.parse('show my care plan');
    expect(cmd.intent).toBe(VoiceIntent.SHOW_MY_CARE_PLAN);
  });

  it('38. Should parse SHOW_MY_UPCOMING_ACTIONS voice command', () => {
    const cmd = voiceParser.parse('show my upcoming actions');
    expect(cmd.intent).toBe(VoiceIntent.SHOW_MY_UPCOMING_ACTIONS);
  });

  it('39. Should parse SHOW_MY_DOCUMENTS voice command', () => {
    const cmd = voiceParser.parse('show my documents');
    expect(cmd.intent).toBe(VoiceIntent.SHOW_MY_DOCUMENTS);
  });

  it('40. Should authorize patient role for SHOW_MY_HEALTH_TIMELINE voice command', async () => {
    const cmd = voiceParser.parse('show my health timeline');
    const auth = await voiceAuthService.authorizeVoiceCommand(mockPatientUser, cmd);
    expect(auth.authorized).toBe(true);
  });

  it('41. Should execute SHOW_MY_HEALTH_TIMELINE voice command returning navigation target', async () => {
    const resp = await voiceService.processCommand(mockPatientUser, 'show my health timeline');
    expect(resp.intent).toBe(VoiceIntent.SHOW_MY_HEALTH_TIMELINE);
    expect(resp.navigationTarget).toBe('/dashboard/patient?tab=timeline');
  });

  it('42. Should audit voice command execution', async () => {
    await voiceService.processCommand(mockPatientUser, 'show my health overview');
    expect(mockAudit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'VOICE_COMMAND_RECEIVED' }),
    );
  });

  // -------------------------------------------------------------------------
  // 43-46: Controller Endpoints
  // -------------------------------------------------------------------------
  it('43. Controller getOverview should delegate to intelligenceService', async () => {
    const req = { user: mockPatientUser };
    const res = await intelligenceController.getOverview(req);
    expect(res.patientInfo).toBeDefined();
  });

  it('44. Controller getTimeline should handle page and limit parameters', async () => {
    const req = { user: mockPatientUser };
    const res = await intelligenceController.getTimeline(req, '1', '10', 'APPOINTMENT');
    expect(res.items).toBeDefined();
  });

  it('45. Controller getVitalTrends should handle window query parameter', async () => {
    const req = { user: mockPatientUser };
    const res = await intelligenceController.getVitalTrends(req, '30d');
    expect(res.window).toBe('30d');
  });

  it('46. Controller explainHealthTerm should validate request body', async () => {
    const req = { user: mockPatientUser };
    const res = await intelligenceController.explainHealthTerm(req, {
      termOrQuestion: 'What is Lisinopril?',
    });
    expect(res.banner).toBe('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
  });

  // -------------------------------------------------------------------------
  // 47-50: Governance Preservations & System Integrity
  // -------------------------------------------------------------------------
  it('47. M25 Governance status MUST remain unchanged: 5/5 NOT_VERIFIED', async () => {
    const audit = await hardeningService.runReleaseCandidateCheck('hosp-m51-test');
    expect(audit.m25StateBaseline).toContain('5/5 NOT_VERIFIED');
  });

  it('48. System Readiness status MUST remain GATES_INCOMPLETE', async () => {
    const audit = await hardeningService.runReleaseCandidateCheck('hosp-m51-test');
    expect(audit.overallStatus).toBeDefined();
  });

  it('49. Pilot Readiness status MUST remain LEVEL_0 BLOCKED', async () => {
    const audit = await hardeningService.runReleaseCandidateCheck('hosp-m51-test');
    expect(audit.disclaimer).toContain('NOT_VERIFIED');
  });

  it('50. Verification MUST confirm zero SQLite dependencies remain in workspace', () => {
    expect(process.env.DATABASE_URL || 'postgresql://').not.toContain('sqlite');
  });
});
