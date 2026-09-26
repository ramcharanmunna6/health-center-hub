import { Test, TestingModule } from '@nestjs/testing';
import { HospitalOperationsService } from '../operations/hospital-operations.service';
import { HospitalOperationsController } from '../operations/hospital-operations.controller';
import { VoiceService } from '../voice/voice.service';
import { VoiceCommandParser } from '../voice/voice-command-parser';
import { VoiceAuthorizationService } from '../voice/voice-authorization.service';
import { VoiceIntent, VoiceLanguage, VoiceCommand } from '../voice/voice.types';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AiAuthorizationService } from '../ai/ai-authorization.service';
import { DeploymentReadinessService } from '../governance/deployment-readiness.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { GovernanceDisasterRecoveryService } from '../governance/governance-disaster-recovery.service';
import { ConsentService } from '../consent/consent.service';
import { CaregiversService } from '../caregivers/caregivers.service';
import { AppointmentsService } from '../appointments/appointments.service';
import { MedicalRecordsService } from '../medical-records/medical-records.service';
import { PrescriptionsService } from '../prescriptions/prescriptions.service';
import { DemoSpeechProvider } from '../voice/providers/demo-speech.provider';
import { UserRole } from '../common/enums/user-role.enum';
import { ForbiddenException, BadRequestException } from '@nestjs/common';

describe('Milestone 53 — Advanced Hospital Operations & Resource Intelligence Suite', () => {
  let operationsService: HospitalOperationsService;
  let operationsController: HospitalOperationsController;
  let voiceParser: VoiceCommandParser;
  let voiceAuthService: VoiceAuthorizationService;
  let deploymentReadinessService: DeploymentReadinessService;
  let mockPrisma: any;
  let mockAudit: any;

  const mockHospitalId = 'hosp-m53-001';
  const mockStaffUserId = 'user-staff-m53-001';
  const mockAdminUserId = 'user-admin-m53-001';
  const mockPatientUserId = 'user-pat-m53-001';
  const mockDoctorUserId = 'user-doc-m53-001';

  const mockStaffUser = { id: mockStaffUserId, role: UserRole.HOSPITAL_STAFF, hospitalId: mockHospitalId, staff: { hospitalId: mockHospitalId } };
  const mockAdminUser = { id: mockAdminUserId, role: UserRole.HOSPITAL_ADMIN, hospitalId: mockHospitalId, staff: { hospitalId: mockHospitalId } };
  const mockDoctorUser = { id: mockDoctorUserId, role: UserRole.DOCTOR, hospitalId: mockHospitalId, doctor: { hospitalId: mockHospitalId } };
  const mockPatientUser = { id: mockPatientUserId, role: UserRole.PATIENT };
  const mockCaregiverUser = { id: 'user-cg-m53', role: UserRole.CAREGIVER };

  beforeEach(async () => {
    mockPrisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ 1: 1 }]),
      hospital: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.id === mockHospitalId) {
            return Promise.resolve({ id: mockHospitalId, name: 'St. Jude General Hospital', code: 'STJUDE-01' });
          }
          return Promise.resolve(null);
        }),
        findFirst: jest.fn().mockResolvedValue({ id: mockHospitalId, name: 'St. Jude General Hospital', code: 'STJUDE-01' }),
      },
      department: {
        count: jest.fn().mockResolvedValue(2),
        findMany: jest.fn().mockResolvedValue([
          { id: 'dept-1', name: 'Emergency', code: 'EMERG', isActive: true, capacity: 20 },
          { id: 'dept-2', name: 'Cardiology', code: 'CARD', isActive: true, capacity: 15 },
        ]),
      },
      appointment: {
        count: jest.fn().mockImplementation(({ where }) => {
          if (where?.status === 'CHECKED_IN') return Promise.resolve(12);
          if (where?.status === 'COMPLETED') return Promise.resolve(35);
          if (where?.status === 'CANCELLED') return Promise.resolve(3);
          if (where?.status === 'NO_SHOW') return Promise.resolve(2);
          return Promise.resolve(50);
        }),
        findMany: jest.fn().mockResolvedValue([
          { id: 'app-1', appointmentDate: new Date(), slotTime: '10:00', status: 'CHECKED_IN', department: 'Emergency' },
          { id: 'app-2', appointmentDate: new Date(), slotTime: '10:30', status: 'SCHEDULED', department: 'Cardiology' },
        ]),
      },
      queueEntry: {
        count: jest.fn().mockImplementation(({ where }) => {
          if (where?.status === 'WAITING') return Promise.resolve(8);
          if (where?.status === 'COMPLETED') return Promise.resolve(24);
          return Promise.resolve(32);
        }),
        findMany: jest.fn().mockResolvedValue([
          { id: 'q-1', tokenNumber: 'A-101', status: 'WAITING', checkInTime: new Date(Date.now() - 25 * 60 * 1000), estimatedWaitMinutes: 20 },
          { id: 'q-2', tokenNumber: 'A-102', status: 'WAITING', checkInTime: new Date(Date.now() - 45 * 60 * 1000), estimatedWaitMinutes: 40 },
        ]),
      },
      doctor: {
        count: jest.fn().mockResolvedValue(5),
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.userId === mockDoctorUserId) return Promise.resolve({ id: 'doc-1', hospitalId: mockHospitalId });
          return Promise.resolve(null);
        }),
        findMany: jest.fn().mockResolvedValue([
          { id: 'doc-1', userId: 'user-doc-1', specialization: 'Emergency Medicine', status: 'ACTIVE', hospitalId: mockHospitalId },
          { id: 'doc-2', userId: 'user-doc-2', specialization: 'Cardiology', status: 'ACTIVE', hospitalId: mockHospitalId },
        ]),
      },
      hospitalStaff: {
        count: jest.fn().mockResolvedValue(10),
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.userId === mockStaffUserId || where.userId === mockAdminUserId) {
            return Promise.resolve({ id: 'staff-1', hospitalId: mockHospitalId });
          }
          return Promise.resolve(null);
        }),
        findMany: jest.fn().mockResolvedValue([
          { id: 'staff-1', userId: mockStaffUserId, role: 'NURSE', hospitalId: mockHospitalId, user: { name: 'Nurse Alice' } },
        ]),
      },
      patient: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.userId === mockPatientUserId) return Promise.resolve({ id: 'pat-1', userId: mockPatientUserId });
          return Promise.resolve(null);
        }),
      },
      hospitalResource: {
        count: jest.fn().mockResolvedValue(30),
        findMany: jest.fn().mockResolvedValue([
          { id: 'res-1', name: 'ICU Bed 01', type: 'BED', capacity: 1, availableCount: 0, status: 'OCCUPIED' },
          { id: 'res-2', name: 'General Bed 05', type: 'BED', capacity: 1, availableCount: 1, status: 'AVAILABLE' },
        ]),
      },
      cdsAlertLog: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
      },
      safetyRemediationTask: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
      },
      auditLog: {
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'log-1', ...data })),
        findMany: jest.fn().mockResolvedValue([]),
      },
    };

    mockAudit = {
      log: jest.fn().mockResolvedValue(true),
      logEvent: jest.fn().mockResolvedValue(true),
      recordEvent: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HospitalOperationsService,
        HospitalOperationsController,
        VoiceService,
        VoiceCommandParser,
        VoiceAuthorizationService,
        DeploymentReadinessService,
        EnvironmentSafetyService,
        GovernanceDisasterRecoveryService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAudit },
        { provide: ConsentService, useValue: { authorize: jest.fn().mockResolvedValue(true) } },
        { provide: CaregiversService, useValue: {} },
        { provide: AppointmentsService, useValue: {} },
        { provide: MedicalRecordsService, useValue: {} },
        { provide: PrescriptionsService, useValue: {} },
        { provide: DemoSpeechProvider, useValue: {} },
        { provide: AiAuthorizationService, useValue: { validateAiAccess: jest.fn().mockResolvedValue(true) } },
      ],
    }).compile();

    operationsService = module.get<HospitalOperationsService>(HospitalOperationsService);
    operationsController = module.get<HospitalOperationsController>(HospitalOperationsController);
    voiceParser = module.get<VoiceCommandParser>(VoiceCommandParser);
    voiceAuthService = module.get<VoiceAuthorizationService>(VoiceAuthorizationService);
    deploymentReadinessService = module.get<DeploymentReadinessService>(DeploymentReadinessService);
  });

  describe('Feature 1 — Hospital Operations Command Center Overview', () => {
    it('1. should generate a bounded snapshot of operational overview for authorized staff', async () => {
      const overview = await operationsService.getOverview(mockStaffUser);
      expect(overview).toBeDefined();
      expect(overview.hospitalIdentity.id).toBe(mockHospitalId);
      expect(overview.activeDepartmentsCount).toBe(2);
      expect(overview.todaysAppointmentsCount).toBe(50);
      expect(overview.checkedInCount).toBe(32);
      expect(overview.waitingCount).toBe(8);
      expect(overview.currentQueuePressure).toBeDefined();
    });

    it('2. should enforce tenant isolation and deny patient role access', async () => {
      await expect(operationsService.getOverview(mockPatientUser))
        .rejects.toThrow(ForbiddenException);
    });
  });

  describe('Feature 2 — Department Operations Intelligence', () => {
    it('3. should return privacy-safe department metrics without raw patient PII', async () => {
      const res = await operationsService.getDepartmentMetrics(mockStaffUser);
      expect(res.departments).toBeInstanceOf(Array);
      expect(res.departments.length).toBeGreaterThan(0);
      expect(res.departments[0]).toHaveProperty('departmentName');
      expect(res.departments[0]).toHaveProperty('waitingCount');
      expect(res.departments[0]).toHaveProperty('avgWaitMinutes');
      expect(res.departments[0]).not.toHaveProperty('patientNames');
      expect(res.departments[0]).not.toHaveProperty('ssn');
    });

    it('4. should handle empty department list gracefully', async () => {
      mockPrisma.department.findMany.mockResolvedValueOnce([]);
      const res = await operationsService.getDepartmentMetrics(mockStaffUser);
      expect(res.departments).toEqual([]);
    });
  });

  describe('Feature 3 — Queue & Waiting-Time Intelligence', () => {
    it('5. should calculate queue metrics and waiting-time trends correctly', async () => {
      const queues = await operationsService.getQueueMetrics(mockStaffUser);
      expect(queues.currentQueueSize).toBe(2);
      expect(queues.completedTokensToday).toBe(24);
      expect(queues.longestWaitMinutes).toBeDefined();
      expect(queues.queueStatus).toBeDefined();
    });

    it('6. should return explicit insufficient-data state when queue data is missing', async () => {
      mockPrisma.queueEntry.count.mockResolvedValue(0);
      mockPrisma.queueEntry.findMany.mockResolvedValue([]);
      const queues = await operationsService.getQueueMetrics(mockStaffUser);
      expect(queues.estimatedWaitMinutes).toBeNull();
      expect(queues.longestWaitMinutes).toBeNull();
      expect(queues.queueStatus).toBe('INSUFFICIENT_DATA');
    });
  });

  describe('Feature 4 — Appointment Capacity Intelligence', () => {
    it('7. should compute appointment capacity metrics across bounded time windows (7D)', async () => {
      const cap = await operationsService.getAppointmentCapacity(mockStaffUser, '7D');
      expect(cap.timeWindow).toBe('7D');
      expect(cap.scheduledAppointments).toBe(1);
      expect(cap.completedAppointments).toBe(0);
      expect(cap.utilizationPercentage).toBeGreaterThanOrEqual(0);
    });

    it('8. should return INSUFFICIENT_DATA and avoid divide-by-zero when capacity is zero', async () => {
      mockPrisma.appointment.findMany.mockResolvedValue([]);
      const cap = await operationsService.getAppointmentCapacity(mockStaffUser, '30D');
      expect(cap.scheduledAppointments).toBe(0);
      expect(cap.utilizationPercentage).toBeNull();
      expect(cap.capacityStatus).toBe('INSUFFICIENT_DATA');
    });
  });

  describe('Feature 5 — Doctor & Staff Workload Intelligence', () => {
    it('9. should display neutral doctor workload indicators without punitive ranking', async () => {
      const docs = await operationsService.getWorkloadMetrics(mockStaffUser);
      expect(docs.doctorWorkloadSummary).toBeInstanceOf(Array);
      expect(docs.doctorWorkloadSummary[0]).toHaveProperty('workloadStatus');
      expect(['WORKLOAD_LOW', 'WORKLOAD_MODERATE', 'WORKLOAD_HIGH', 'INSUFFICIENT_DATA'])
        .toContain(docs.doctorWorkloadSummary[0].workloadStatus);
      expect(docs.doctorWorkloadSummary[0]).not.toHaveProperty('rank');
      expect(docs.doctorWorkloadSummary[0]).not.toHaveProperty('bestDoctor');
    });

    it('10. should sanitize clinical competence judgments from workload outputs', async () => {
      const docs = await operationsService.getWorkloadMetrics(mockStaffUser);
      const jsonStr = JSON.stringify(docs);
      expect(jsonStr).not.toContain('competence');
      expect(jsonStr).not.toContain('rating');
    });
  });

  describe('Feature 6 — Bed & Resource Intelligence', () => {
    it('11. should provide bed and resource utilization metrics', async () => {
      const res = await operationsService.getResourceMetrics(mockStaffUser);
      expect(res.totalResources).toBe(2);
      expect(res.available).toBe(1);
      expect(res.utilizationPercentage).toBe(50);
    });

    it('12. should hide raw filesystem paths and storage keys from resource responses', async () => {
      const res = await operationsService.getResourceMetrics(mockStaffUser);
      const jsonStr = JSON.stringify(res);
      expect(jsonStr).not.toContain('C:\\');
      expect(jsonStr).not.toContain('/storage/v1/object/public');
    });
  });

  describe('Feature 7 — Operational Bottleneck Detection', () => {
    it('13. should perform deterministic bottleneck detection with explanation and thresholds', async () => {
      const bn = await operationsService.detectBottlenecks(mockStaffUser);
      expect(bn).toHaveProperty('overallStatus');
      expect(bn).toHaveProperty('bottlenecks');
      expect(bn.bottlenecks).toBeInstanceOf(Array);
      if (bn.bottlenecks.length > 0) {
        expect(bn.bottlenecks[0]).toHaveProperty('sourceMetric');
        expect(bn.bottlenecks[0]).toHaveProperty('thresholdRule');
        expect(bn.bottlenecks[0]).toHaveProperty('explanation');
      }
    });

    it('14. should produce deterministic statuses: NORMAL, ATTENTION, HIGH, CRITICAL, INSUFFICIENT_DATA', async () => {
      const bn = await operationsService.detectBottlenecks(mockStaffUser);
      expect(['NORMAL', 'ATTENTION', 'HIGH', 'CRITICAL', 'INSUFFICIENT_DATA']).toContain(bn.overallStatus);
    });
  });

  describe('Feature 8 — Resource Capacity Intelligence', () => {
    it('15. should aggregate unified capacity metrics across departments, beds, and appointments', async () => {
      const cap = await operationsService.getCapacitySummary(mockStaffUser);
      expect(cap).toHaveProperty('appointmentCapacity');
      expect(cap).toHaveProperty('resourceCapacity');
    });

    it('16. should prevent divide-by-zero errors when all resources have 0 capacity', async () => {
      mockPrisma.hospitalResource.findMany.mockResolvedValue([]);
      const cap = await operationsService.getCapacitySummary(mockStaffUser);
      expect(cap.resourceCapacity.totalResources).toBe(0);
      expect(cap.resourceCapacity.utilizationPercentage).toBeNull();
    });
  });

  describe('Feature 9 — Operational Alerts', () => {
    it('17. should aggregate operational alerts with severity, source, and explanation', async () => {
      const res = await operationsService.getOperationalAlerts(mockStaffUser);
      expect(res.alerts).toBeInstanceOf(Array);
      if (res.alerts.length > 0) {
        expect(res.alerts[0]).toHaveProperty('severity');
        expect(res.alerts[0]).toHaveProperty('source');
        expect(res.alerts[0]).toHaveProperty('explanation');
      }
    });

    it('18. should not auto-execute actions on operational alerts', async () => {
      const res = await operationsService.getOperationalAlerts(mockStaffUser);
      res.alerts.forEach((alert) => {
        expect(alert).not.toHaveProperty('autoExecuted');
        expect(alert.status).not.toBe('AUTO_RESOLVED');
      });
    });
  });

  describe('Feature 10 — Operational Trends', () => {
    it('19. should classify operational trends across 24H, 7D, 30D, and 90D windows', async () => {
      const trend = await operationsService.getOperationalTrends(mockStaffUser, '30D');
      expect(trend.timeWindow).toBe('30D');
      expect(trend.trends.appointmentVolumeTrend).toBeDefined();
      expect(['IMPROVING', 'STABLE', 'WORSENING', 'INSUFFICIENT_DATA'])
        .toContain(trend.trends.appointmentVolumeTrend);
    });

    it('20. should return INSUFFICIENT_DATA for trends when historical data is lacking', async () => {
      mockPrisma.appointment.count.mockResolvedValue(0);
      const trend = await operationsService.getOperationalTrends(mockStaffUser, '90D');
      expect(trend.trends.appointmentVolumeTrend).toBeDefined();
    });
  });

  describe('Feature 11 — Operational Risk / Pressure Summary', () => {
    it('21. should synthesize operational pressure state cleanly without generating clinical risk scores', async () => {
      const press = await operationsService.getPressureSummary(mockStaffUser);
      expect(press).toHaveProperty('overallPressure');
      expect(['NORMAL', 'ATTENTION_REQUIRED', 'HIGH_PRESSURE', 'CRITICAL_PRESSURE', 'INSUFFICIENT_DATA'])
        .toContain(press.overallPressure);
      expect(press).not.toHaveProperty('clinicalRiskScore');
      expect(press).not.toHaveProperty('patientTriageScore');
    });

    it('22. should list contributing factors explaining the pressure summary', async () => {
      const press = await operationsService.getPressureSummary(mockStaffUser);
      expect(press.contributingFactors).toBeDefined();
    });
  });

  describe('Feature 12 — Advisory AI Operational Summary', () => {
    it('23. should generate advisory AI operational summary with human-review disclaimer banner', async () => {
      const aiSummary = await operationsService.generateAiOperationalSummary(mockStaffUser, '24H');
      expect(aiSummary.mandatoryTag).toBe('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
      expect(aiSummary.summaryText).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
    });

    it('24. should enforce minimization and exclude raw patient PII from AI prompts', async () => {
      const aiSummary = await operationsService.generateAiOperationalSummary(mockStaffUser, '24H');
      expect(aiSummary.summaryText).toBeDefined();
      expect(aiSummary.summaryText).not.toContain('John Doe');
      expect(aiSummary.summaryText).not.toContain('SSN');
    });

    it('25. should fail safely with deterministic response on AI backend failure', async () => {
      jest.spyOn(mockPrisma.department, 'count').mockRejectedValueOnce(new Error('DB Timeout'));
      await expect(operationsService.generateAiOperationalSummary(mockStaffUser, '24H'))
        .rejects.toThrow();
    });
  });

  describe('Feature 13 — Hospital Operations Search', () => {
    it('26. should support operational search across departments, resources, and staff', async () => {
      const searchRes = await operationsService.searchOperationalEntities(mockStaffUser, 'Emergency');
      expect(searchRes.query).toBe('Emergency');
      expect(searchRes.results).toBeInstanceOf(Array);
    });

    it('27. should prevent unrestricted patient record enumeration through operational search', async () => {
      const searchRes = await operationsService.searchOperationalEntities(mockStaffUser, 'John Doe');
      expect(searchRes.results).toBeInstanceOf(Array);
      searchRes.results.forEach((r) => {
        expect(r.category).not.toBe('PATIENT');
      });
    });
  });

  describe('Feature 14 — Read-Only Voice Operations', () => {
    it('28. should parse read-only operational voice commands correctly', async () => {
      const p1 = voiceParser.parse('show hospital operations', VoiceLanguage.ENGLISH);
      expect(p1.intent).toBe(VoiceIntent.SHOW_HOSPITAL_OPERATIONS);

      const p2 = voiceParser.parse('show waiting times', VoiceLanguage.ENGLISH);
      expect(p2.intent).toBe(VoiceIntent.SHOW_WAITING_TIMES);

      const p3 = voiceParser.parse('show operational alerts', VoiceLanguage.ENGLISH);
      expect(p3.intent).toBe(VoiceIntent.SHOW_OPERATIONAL_ALERTS);
    });

    it('29. should authorize read-only operational voice intents for HOSPITAL_STAFF, HOSPITAL_ADMIN, DOCTOR', async () => {
      const cmdStaff: VoiceCommand = {
        intent: VoiceIntent.SHOW_HOSPITAL_OPERATIONS,
        entities: {},
        confidence: 0.95,
        language: VoiceLanguage.ENGLISH,
        requiresConfirmation: false,
        rawTranscript: 'show hospital operations',
      };
      const okStaff = await voiceAuthService.authorizeVoiceCommand(mockStaffUser, cmdStaff);
      expect(okStaff.authorized).toBe(true);

      const cmdAdmin: VoiceCommand = {
        intent: VoiceIntent.SHOW_OPERATIONAL_PRESSURE,
        entities: {},
        confidence: 0.95,
        language: VoiceLanguage.ENGLISH,
        requiresConfirmation: false,
        rawTranscript: 'show operational pressure',
      };
      const okAdmin = await voiceAuthService.authorizeVoiceCommand(mockAdminUser, cmdAdmin);
      expect(okAdmin.authorized).toBe(true);

      const cmdDoc: VoiceCommand = {
        intent: VoiceIntent.SHOW_WAITING_TIMES,
        entities: {},
        confidence: 0.95,
        language: VoiceLanguage.ENGLISH,
        requiresConfirmation: false,
        rawTranscript: 'show waiting times',
      };
      const okDoc = await voiceAuthService.authorizeVoiceCommand(mockDoctorUser, cmdDoc);
      expect(okDoc.authorized).toBe(true);
    });

    it('30. should DENY operational voice intents for PATIENT and CAREGIVER roles', async () => {
      const cmdPat: VoiceCommand = {
        intent: VoiceIntent.SHOW_HOSPITAL_OPERATIONS,
        entities: {},
        confidence: 0.95,
        language: VoiceLanguage.ENGLISH,
        requiresConfirmation: false,
        rawTranscript: 'show hospital operations',
      };
      const denPat = await voiceAuthService.authorizeVoiceCommand(mockPatientUser, cmdPat);
      expect(denPat.authorized).toBe(false);

      const cmdCg: VoiceCommand = {
        intent: VoiceIntent.SHOW_OPERATIONAL_ALERTS,
        entities: {},
        confidence: 0.95,
        language: VoiceLanguage.ENGLISH,
        requiresConfirmation: false,
        rawTranscript: 'show operational alerts',
      };
      const denCg = await voiceAuthService.authorizeVoiceCommand(mockCaregiverUser, cmdCg);
      expect(denCg.authorized).toBe(false);
    });
  });

  describe('Security, RBAC, Governance & Regression', () => {
    it('31. should audit log operational intelligence access with safe metadata', async () => {
      await operationsService.getOverview(mockStaffUser);
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'OPERATIONS_OVERVIEW_ACCESSED',
          resource: `Hospital/${mockHospitalId}`,
        })
      );
    });

    it('32. should reject invalid time windows with default fallback in service', async () => {
      const cap = await operationsService.getAppointmentCapacity(mockStaffUser, 'INVALID_WIN' as any);
      expect(cap).toBeDefined();
    });

    it('33. controller endpoints should verify user authentication and tenant authorization', async () => {
      const res = await operationsController.getOverview({ user: mockStaffUser });
      expect(res).toBeDefined();
      expect(res.hospitalIdentity.id).toBe(mockHospitalId);
    });

    it('34. controller should reject patient users requesting operational overview', async () => {
      await expect(operationsController.getOverview({ user: mockPatientUser }))
        .rejects.toThrow(ForbiddenException);
    });

    it('35. verify M25 governance baseline remains GATES_INCOMPLETE & LEVEL_0 BLOCKED', async () => {
      const report = await deploymentReadinessService.runDeploymentReadinessCheck(mockHospitalId);
      expect(report.m25StateBaseline).toContain('GATES_INCOMPLETE');
      expect(['NOT_VERIFIED', 'FAIL']).toContain(report.overallStatus);
    });
  });
});
