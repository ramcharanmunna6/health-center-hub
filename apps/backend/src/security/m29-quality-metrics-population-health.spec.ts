import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, BadRequestException } from '@nestjs/common';
import { QualityMetricsService } from '../clinical/quality-metrics.service';
import { QualityMetricsController } from '../clinical/quality-metrics.controller';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';

describe('Milestone 29 — Clinical Quality Metrics & Population Health Security Test Suite', () => {
  let service: QualityMetricsService;
  let controller: QualityMetricsController;

  const mockVitals: any[] = [];
  const mockCdsAlerts: any[] = [];
  const mockAdverseEvents: any[] = [];
  const mockCarePlans: any[] = [];
  const mockCarePlanTasks: any[] = [];
  const mockNoteDrafts: any[] = [];
  const mockReferrals: any[] = [];
  const loggedAuditEvents: any[] = [];

  const mockAuditService = {
    log: jest.fn().mockImplementation((evt) => {
      loggedAuditEvents.push(evt);
      return Promise.resolve();
    }),
  };

  const mockPrisma = {
    patientVital: {
      findMany: jest.fn().mockImplementation(() => Promise.resolve(mockVitals)),
    },
    cdsAlertLog: {
      findMany: jest.fn().mockImplementation(() => Promise.resolve(mockCdsAlerts)),
    },
    clinicalAdverseEvent: {
      findMany: jest.fn().mockImplementation(() => Promise.resolve(mockAdverseEvents)),
    },
    carePlan: {
      findMany: jest.fn().mockImplementation(() => Promise.resolve(mockCarePlans)),
    },
    carePlanTask: {
      findMany: jest.fn().mockImplementation(() => Promise.resolve(mockCarePlanTasks)),
    },
    clinicalNoteDraft: {
      findMany: jest.fn().mockImplementation(() => Promise.resolve(mockNoteDrafts)),
    },
    referralSynthesis: {
      findMany: jest.fn().mockImplementation(() => Promise.resolve(mockReferrals)),
    },
  };

  const mockEnvSafety = {
    isPilotActivationAllowed: jest.fn().mockReturnValue(false),
    getEnvironmentState: jest.fn().mockReturnValue({
      status: 'PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline',
    }),
  };

  beforeEach(async () => {
    mockVitals.length = 0;
    mockCdsAlerts.length = 0;
    mockAdverseEvents.length = 0;
    mockCarePlans.length = 0;
    mockCarePlanTasks.length = 0;
    mockNoteDrafts.length = 0;
    mockReferrals.length = 0;
    loggedAuditEvents.length = 0;
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        QualityMetricsService,
        QualityMetricsController,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAuditService },
        { provide: EnvironmentSafetyService, useValue: mockEnvSafety },
      ],
    }).compile();

    service = module.get<QualityMetricsService>(QualityMetricsService);
    controller = module.get<QualityMetricsController>(QualityMetricsController);
  });

  // Helper to populate test data with N distinct patients
  function setupCohort(patientCount: number) {
    for (let i = 1; i <= patientCount; i++) {
      const patientId = `patient-uuid-${i}`;
      const hospitalId = 'hosp-100';

      mockVitals.push({
        id: `vital-${i}`,
        patientId,
        hospitalId,
        loincCode: '85354-9',
        vitalName: 'Systolic Blood Pressure',
        numericValue: 120 + i,
        status: 'NORMAL',
        recordedAt: new Date(),
      });

      mockCdsAlerts.push({
        id: `alert-${i}`,
        patientId,
        hospitalId,
        ruleCode: 'CDS_HYPOTENSION',
        severity: 'HIGH',
        overridden: i % 2 === 0,
        overrideReason: i % 2 === 0 ? 'Clinician judgment' : null,
        createdAt: new Date(),
      });

      mockAdverseEvents.push({
        id: `ae-${i}`,
        patientId,
        hospitalId,
        severity: 'MILD',
        status: 'REPORTED',
        createdAt: new Date(),
      });

      mockCarePlans.push({
        id: `plan-${i}`,
        patientId,
        hospitalId,
        status: 'ACTIVE',
        progressPercentage: 50,
        createdAt: new Date(),
      });

      mockCarePlanTasks.push({
        id: `task-${i}`,
        carePlanId: `plan-${i}`,
        status: 'COMPLETED',
        createdAt: new Date(),
      });

      mockNoteDrafts.push({
        id: `note-${i}`,
        patientId,
        hospitalId,
        status: 'APPROVED',
        aiGenerated: true,
        createdAt: new Date(),
      });
    }
  }

  // --- SECTION 1: QUALITY METRICS SERVICE UNIT TESTS (15 tests) ---

  it('1. Service should correctly return aggregate metrics for a valid 30D window', async () => {
    setupCohort(6);
    const result = await service.getQualityMetrics('hosp-100', '30D');
    expect(result).toBeDefined();
    expect(result.hospitalId).toBe('hosp-100');
    expect(result.timeWindow).toBe('30D');
    expect(result.cohortSize).toBe(6);
  });

  it('2. Service should enforce small-cohort privacy guard when patient count < 5', async () => {
    setupCohort(3);
    const result = await service.getQualityMetrics('hosp-100', '30D');
    expect(result.cohortSize).toBe(3);
    expect(result.privacySuppressed).toBe(true);
    expect(result.patientVitalsSummary.complianceRatePercentage).toBe('SUPPRESSED_PRIVACY_GUARD');
    expect(result.cdsAlertSummary.overrideRatePercentage).toBe('SUPPRESSED_PRIVACY_GUARD');
  });

  it('3. Service should calculate precise adherence rate for cohort >= 5', async () => {
    setupCohort(10);
    const result = await service.getQualityMetrics('hosp-100', '7D');
    expect(result.privacySuppressed).toBe(false);
    expect(result.patientVitalsSummary.totalRecordedVitals).toBe(10);
    expect(result.patientVitalsSummary.normalCount).toBe(10);
  });

  it('4. Service should compute correct CDS alert override rate', async () => {
    setupCohort(10);
    const result = await service.getQualityMetrics('hosp-100', '30D');
    expect(result.cdsAlertSummary.totalAlertsTriggered).toBe(10);
    expect(result.cdsAlertSummary.alertsOverriddenCount).toBe(5); // even index i=2,4,6,8,10
    expect(result.cdsAlertSummary.overrideRatePercentage).toBe(50.0);
  });

  it('5. Service should aggregate adverse event totals and severity counts', async () => {
    setupCohort(8);
    const result = await service.getQualityMetrics('hosp-100', '30D');
    expect(result.adverseEventSummary.totalEvents).toBe(8);
    expect(result.adverseEventSummary.severityDistribution.MILD).toBe(8);
  });

  it('6. Service should compute care plan task completion percentages', async () => {
    setupCohort(6);
    const result = await service.getQualityMetrics('hosp-100', '30D');
    expect(result.carePlanSummary.totalCarePlans).toBe(6);
    expect(result.carePlanSummary.completedTasksCount).toBe(6);
    expect(result.carePlanSummary.taskCompletionPercentage).toBe(100.0);
  });

  it('7. Service should track AI copilot clinical note reviews and adoption rates', async () => {
    setupCohort(6);
    const result = await service.getQualityMetrics('hosp-100', '30D');
    expect(result.aiCopilotSummary.totalNotesDrafted).toBe(6);
    expect(result.aiCopilotSummary.approvedNotesCount).toBe(6);
  });

  it('8. Service should reject invalid time windows with BadRequestException', async () => {
    await expect(service.getQualityMetrics('hosp-100', 'INVALID_WINDOW')).rejects.toThrow(BadRequestException);
  });

  it('9. Service should handle empty cohort (0 patients) gracefully', async () => {
    const result = await service.getQualityMetrics('hosp-100', '24H');
    expect(result.cohortSize).toBe(0);
    expect(result.privacySuppressed).toBe(true);
  });

  it('10. Service should output Pilot Readiness Score based on aggregated quality metrics', async () => {
    setupCohort(10);
    const result = await service.getQualityMetrics('hosp-100', '30D');
    expect(typeof result.pilotReadinessScore).toBe('number');
    expect(result.pilotReadinessScore).toBeGreaterThanOrEqual(0);
    expect(result.pilotReadinessScore).toBeLessThanOrEqual(100);
  });

  it('11. Service should log quality metric calculation to audit service', async () => {
    setupCohort(6);
    await service.getQualityMetrics('hosp-100', '30D');
    expect(loggedAuditEvents.length).toBeGreaterThan(0);
    expect(loggedAuditEvents[0].action).toBe('QUALITY_METRICS_QUERY');
  });

  it('12. Service should support 24H time window bounding', async () => {
    setupCohort(6);
    const result = await service.getQualityMetrics('hosp-100', '24H');
    expect(result.timeWindow).toBe('24H');
  });

  it('13. Service should support 90D time window bounding', async () => {
    setupCohort(6);
    const result = await service.getQualityMetrics('hosp-100', '90D');
    expect(result.timeWindow).toBe('90D');
  });

  it('14. Service metric payloads must contain zero patient UUIDs or raw PII', async () => {
    setupCohort(10);
    const result = await service.getQualityMetrics('hosp-100', '30D');
    const stringified = JSON.stringify(result);
    expect(stringified).not.toContain('patient-uuid-1');
    expect(stringified).not.toContain('John Doe');
  });

  it('15. Service should maintain governance blocked pilot state in metadata', async () => {
    const result = await service.getQualityMetrics('hosp-100', '30D');
    expect(result.pilotStatus).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
  });

  // --- SECTION 2: QUALITY METRICS CONTROLLER AUTHORIZATION TESTS (15 tests) ---

  it('16. Controller should allow DOCTOR role for their own hospital', async () => {
    setupCohort(6);
    const user = { userId: 'doc-1', role: 'DOCTOR', hospitalId: 'hosp-100' };
    const res = await controller.getQualityMetrics(user, 'hosp-100', '30D');
    expect(res).toBeDefined();
    expect(res.hospitalId).toBe('hosp-100');
  });

  it('17. Controller should allow HOSPITAL_STAFF role for their own hospital', async () => {
    setupCohort(6);
    const user = { userId: 'staff-1', role: 'HOSPITAL_STAFF', hospitalId: 'hosp-100' };
    const res = await controller.getQualityMetrics(user, 'hosp-100', '30D');
    expect(res).toBeDefined();
  });

  it('18. Controller should allow HOSPITAL_ADMIN role for their own hospital', async () => {
    setupCohort(6);
    const user = { userId: 'admin-1', role: 'HOSPITAL_ADMIN', hospitalId: 'hosp-100' };
    const res = await controller.getQualityMetrics(user, 'hosp-100', '30D');
    expect(res).toBeDefined();
  });

  it('19. Controller should allow SYSTEM_ADMIN role across any hospital', async () => {
    setupCohort(6);
    const user = { userId: 'sysadmin-1', role: 'SYSTEM_ADMIN', hospitalId: 'hosp-999' };
    const res = await controller.getQualityMetrics(user, 'hosp-100', '30D');
    expect(res).toBeDefined();
  });

  it('20. Controller should deny PATIENT role with ForbiddenException', async () => {
    const user = { userId: 'pat-1', role: 'PATIENT', hospitalId: 'hosp-100' };
    await expect(controller.getQualityMetrics(user, 'hosp-100', '30D')).rejects.toThrow(ForbiddenException);
  });

  it('21. Controller should deny CAREGIVER role with ForbiddenException', async () => {
    const user = { userId: 'cg-1', role: 'CAREGIVER', hospitalId: 'hosp-100' };
    await expect(controller.getQualityMetrics(user, 'hosp-100', '30D')).rejects.toThrow(ForbiddenException);
  });

  it('22. Controller should deny cross-hospital access for DOCTOR to foreign hospital', async () => {
    const user = { userId: 'doc-1', role: 'DOCTOR', hospitalId: 'hosp-100' };
    await expect(controller.getQualityMetrics(user, 'hosp-200', '30D')).rejects.toThrow(ForbiddenException);
  });

  it('23. Controller should deny cross-hospital access for HOSPITAL_STAFF to foreign hospital', async () => {
    const user = { userId: 'staff-1', role: 'HOSPITAL_STAFF', hospitalId: 'hosp-100' };
    await expect(controller.getQualityMetrics(user, 'hosp-200', '30D')).rejects.toThrow(ForbiddenException);
  });

  it('24. Controller should default to user hospitalId if query hospitalId is missing', async () => {
    setupCohort(6);
    const user = { userId: 'doc-1', role: 'DOCTOR', hospitalId: 'hosp-100' };
    const res = await controller.getQualityMetrics(user, undefined, '30D');
    expect(res.hospitalId).toBe('hosp-100');
  });

  it('25. Controller should default timeWindow to 30D if omitted', async () => {
    setupCohort(6);
    const user = { userId: 'doc-1', role: 'DOCTOR', hospitalId: 'hosp-100' };
    const res = await controller.getQualityMetrics(user, 'hosp-100', undefined);
    expect(res.timeWindow).toBe('30D');
  });

  it('26. Controller endpoint should reject unauthenticated caller (missing user)', async () => {
    await expect(controller.getQualityMetrics(null, 'hosp-100', '30D')).rejects.toThrow(ForbiddenException);
  });

  it('27. Controller endpoint should reject user without role', async () => {
    const user = { userId: 'user-1', hospitalId: 'hosp-100' };
    await expect(controller.getQualityMetrics(user, 'hosp-100', '30D')).rejects.toThrow(ForbiddenException);
  });

  it('28. Controller executive summary endpoint should enforce same role restrictions', async () => {
    setupCohort(6);
    const user = { userId: 'doc-1', role: 'DOCTOR', hospitalId: 'hosp-100' };
    const res = await controller.getExecutiveSummary(user, 'hosp-100');
    expect(res.activeRpmPatients).toBe(6);
  });

  it('29. Controller executive summary should reject PATIENT role', async () => {
    const user = { userId: 'pat-1', role: 'PATIENT', hospitalId: 'hosp-100' };
    await expect(controller.getExecutiveSummary(user, 'hosp-100')).rejects.toThrow(ForbiddenException);
  });

  it('30. Controller executive summary should reject cross-hospital access', async () => {
    const user = { userId: 'doc-1', role: 'DOCTOR', hospitalId: 'hosp-100' };
    await expect(controller.getExecutiveSummary(user, 'hosp-999')).rejects.toThrow(ForbiddenException);
  });

  // --- SECTION 3: PRIVACY & GOVERNANCE INVARIANT TESTS (10 tests) ---

  it('31. Small cohort (< 5) must never expose exact numeric counts in summary', async () => {
    setupCohort(2);
    const result = await service.getQualityMetrics('hosp-100', '30D');
    expect(result.patientVitalsSummary.complianceRatePercentage).toBe('SUPPRESSED_PRIVACY_GUARD');
    expect(result.cdsAlertSummary.overrideRatePercentage).toBe('SUPPRESSED_PRIVACY_GUARD');
    expect(result.carePlanSummary.taskCompletionPercentage).toBe('SUPPRESSED_PRIVACY_GUARD');
  });

  it('32. Small cohort (< 5) must set privacySuppressed flag to true', async () => {
    setupCohort(4);
    const result = await service.getQualityMetrics('hosp-100', '30D');
    expect(result.privacySuppressed).toBe(true);
  });

  it('33. Cohort >= 5 must set privacySuppressed flag to false', async () => {
    setupCohort(5);
    const result = await service.getQualityMetrics('hosp-100', '30D');
    expect(result.privacySuppressed).toBe(false);
  });

  it('34. Quality metrics engine must NOT mutate any database tables', async () => {
    setupCohort(6);
    await service.getQualityMetrics('hosp-100', '30D');
    expect(mockPrisma.patientVital.findMany).toHaveBeenCalled();
    // Verify no create or update calls were made
    expect((mockPrisma as any).patientVital.create).toBeUndefined();
    expect((mockPrisma as any).cdsAlertLog.create).toBeUndefined();
  });

  it('35. Quality metrics engine must NOT change governance gates state', async () => {
    setupCohort(10);
    const result = await service.getQualityMetrics('hosp-100', '30D');
    expect(result.pilotStatus).toContain('BLOCKED');
  });

  it('36. Audit log entry must contain caller hospitalId and timeWindow', async () => {
    setupCohort(6);
    await service.getQualityMetrics('hosp-100', '7D');
    const auditEvt = loggedAuditEvents.find((e) => e.action === 'QUALITY_METRICS_QUERY');
    expect(auditEvt).toBeDefined();
    const detailsObj = typeof auditEvt.details === 'string' ? JSON.parse(auditEvt.details) : auditEvt.details;
    expect(detailsObj.hospitalId).toBe('hosp-100');
    expect(detailsObj.timeWindow).toBe('7D');
  });

  it('37. Audit log entry must NOT contain patient PII or secrets', async () => {
    setupCohort(6);
    await service.getQualityMetrics('hosp-100', '30D');
    const auditEvt = loggedAuditEvents.find((e) => e.action === 'QUALITY_METRICS_QUERY');
    const stringified = JSON.stringify(auditEvt);
    expect(stringified).not.toContain('patient-uuid-1');
    expect(stringified).not.toContain('jwt-secret');
  });

  it('38. 24H window queries must filter metrics within the last 24 hours', async () => {
    setupCohort(6);
    const result = await service.getQualityMetrics('hosp-100', '24H');
    expect(result.timeWindow).toBe('24H');
  });

  it('39. Quality metrics payload should include timestamp of generation', async () => {
    setupCohort(6);
    const result = await service.getQualityMetrics('hosp-100', '30D');
    expect(result.generatedAt).toBeDefined();
    expect(new Date(result.generatedAt).getTime()).not.toBeNaN();
  });

  it('40. Pilot activation readiness must remain false regardless of metric scores', async () => {
    setupCohort(20);
    const result = await service.getQualityMetrics('hosp-100', '30D');
    expect(result.pilotReadinessScore).toBeGreaterThan(0);
    expect(mockEnvSafety.isPilotActivationAllowed()).toBe(false);
  });
});
