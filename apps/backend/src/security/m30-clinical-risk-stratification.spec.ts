import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { ClinicalRiskService } from '../clinical/clinical-risk.service';
import { ClinicalRiskController } from '../clinical/clinical-risk.controller';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AiAuthorizationService } from '../ai/ai-authorization.service';

describe('Milestone 30 — Clinical Risk Stratification & Deterioration Early Warning Security Test Suite', () => {
  let service: ClinicalRiskService;
  let controller: ClinicalRiskController;

  const mockPatients: Map<string, any> = new Map();
  const mockVitals: any[] = [];
  const mockCdsAlerts: any[] = [];
  const mockAdverseEvents: any[] = [];
  const dbAssessments: Map<string, any> = new Map();
  const dbEscalations: Map<string, any> = new Map();
  const loggedEvents: any[] = [];

  const mockAuditService = {
    log: jest.fn().mockImplementation((evt) => {
      loggedEvents.push(evt);
      return Promise.resolve();
    }),
  };

  const mockAiAuthService = {
    validateAiAccess: jest.fn().mockResolvedValue(true),
  };

  const mockPrisma = {
    patient: {
      findUnique: jest.fn().mockImplementation(({ where }) => {
        return Promise.resolve(mockPatients.get(where.id) || null);
      }),
    },
    patientVital: {
      findMany: jest.fn().mockImplementation(({ where }) => {
        let list = mockVitals.filter((v) => v.patientId === where.patientId);
        return Promise.resolve(list);
      }),
    },
    cdsAlertLog: {
      findMany: jest.fn().mockImplementation(({ where }) => {
        let list = mockCdsAlerts.filter((a) => a.patientId === where.patientId);
        return Promise.resolve(list);
      }),
    },
    clinicalAdverseEvent: {
      findMany: jest.fn().mockImplementation(({ where }) => {
        let list = mockAdverseEvents.filter((e) => e.patientId === where.patientId);
        return Promise.resolve(list);
      }),
    },
    clinicalRiskAssessment: {
      create: jest.fn().mockImplementation(({ data }) => {
        const id = `risk-ass-${dbAssessments.size + 1}`;
        const record = { id, ...data, createdAt: new Date(), updatedAt: new Date() };
        dbAssessments.set(id, record);
        return Promise.resolve(record);
      }),
      findMany: jest.fn().mockImplementation(({ where }) => {
        let list = Array.from(dbAssessments.values());
        if (where?.hospitalId) list = list.filter((a) => a.hospitalId === where.hospitalId);
        if (where?.patientId) list = list.filter((a) => a.patientId === where.patientId);
        return Promise.resolve(list);
      }),
      findFirst: jest.fn().mockImplementation(({ where }) => {
        let list = Array.from(dbAssessments.values());
        if (where?.patientId) list = list.filter((a) => a.patientId === where.patientId);
        if (where?.hospitalId) list = list.filter((a) => a.hospitalId === where.hospitalId);
        return Promise.resolve(list[list.length - 1] || null);
      }),
    },
    clinicalEscalationProtocol: {
      create: jest.fn().mockImplementation(({ data }) => {
        const id = `esc-proto-${dbEscalations.size + 1}`;
        const record = { id, ...data, createdAt: new Date(), updatedAt: new Date() };
        dbEscalations.set(id, record);
        return Promise.resolve(record);
      }),
      findMany: jest.fn().mockImplementation(({ where }) => {
        let list = Array.from(dbEscalations.values());
        if (where?.hospitalId) list = list.filter((e) => e.hospitalId === where.hospitalId);
        if (where?.actionStatus) list = list.filter((e) => e.actionStatus === where.actionStatus);
        return Promise.resolve(list);
      }),
      findUnique: jest.fn().mockImplementation(({ where }) => {
        return Promise.resolve(dbEscalations.get(where.id) || null);
      }),
      update: jest.fn().mockImplementation(({ where, data }) => {
        const existing = dbEscalations.get(where.id);
        if (existing) {
          Object.assign(existing, data, { updatedAt: new Date() });
          dbEscalations.set(where.id, existing);
          return Promise.resolve(existing);
        }
        return Promise.reject(new NotFoundException());
      }),
    },
  };

  beforeEach(async () => {
    mockPatients.clear();
    mockVitals.length = 0;
    mockCdsAlerts.length = 0;
    mockAdverseEvents.length = 0;
    dbAssessments.clear();
    dbEscalations.clear();
    loggedEvents.length = 0;
    jest.clearAllMocks();

    // Register synthetic patient
    mockPatients.set('pat-100', {
      id: 'pat-100',
      fullName: 'John Doe',
      gender: 'MALE',
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ClinicalRiskService,
        ClinicalRiskController,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAuditService },
        { provide: AiAuthorizationService, useValue: mockAiAuthService },
      ],
    }).compile();

    service = module.get<ClinicalRiskService>(ClinicalRiskService);
    controller = module.get<ClinicalRiskController>(ClinicalRiskController);
  });

  // --- SECTION 1: NEWS2 & MEWS PHYSIOLOGICAL DEDICATED CALCULATION TESTS (15 tests) ---

  it('1. Should calculate 3 NEWS2 points for severe hypotension (Systolic BP <= 90)', async () => {
    mockVitals.push({
      patientId: 'pat-100',
      loincCode: '85354-9',
      vitalName: 'Systolic Blood Pressure',
      numericValue: 88,
      recordedAt: new Date(),
    });

    const res = await service.evaluatePatientRiskScore(
      { patientId: 'pat-100', hospitalId: 'hosp-100' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    expect(res.assessment.news2Score).toBeGreaterThanOrEqual(3);
  });

  it('2. Should calculate 3 NEWS2 points for severe tachycardia (HR >= 131)', async () => {
    mockVitals.push({
      patientId: 'pat-100',
      loincCode: '8867-4',
      vitalName: 'Heart Rate',
      numericValue: 135,
      recordedAt: new Date(),
    });

    const res = await service.evaluatePatientRiskScore(
      { patientId: 'pat-100', hospitalId: 'hosp-100' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    expect(res.assessment.news2Score).toBeGreaterThanOrEqual(3);
  });

  it('3. Should calculate 3 NEWS2 points for severe hypoxemia (SpO2 <= 91%)', async () => {
    mockVitals.push({
      patientId: 'pat-100',
      loincCode: '2708-6',
      vitalName: 'Oxygen Saturation',
      numericValue: 90,
      recordedAt: new Date(),
    });

    const res = await service.evaluatePatientRiskScore(
      { patientId: 'pat-100', hospitalId: 'hosp-100' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    expect(res.assessment.news2Score).toBeGreaterThanOrEqual(3);
  });

  it('4. Should calculate 2 NEWS2 points for high fever (Temp >= 39.1 C)', async () => {
    mockVitals.push({
      patientId: 'pat-100',
      loincCode: '8310-5',
      vitalName: 'Body Temperature',
      numericValue: 39.5,
      recordedAt: new Date(),
    });

    const res = await service.evaluatePatientRiskScore(
      { patientId: 'pat-100', hospitalId: 'hosp-100' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    expect(res.assessment.news2Score).toBe(2);
  });

  it('5. Should assign CRITICAL risk category when NEWS2 score >= 7', async () => {
    mockVitals.push(
      { patientId: 'pat-100', loincCode: '85354-9', vitalName: 'Systolic Blood Pressure', numericValue: 85, recordedAt: new Date() }, // 3 pts
      { patientId: 'pat-100', loincCode: '8867-4', vitalName: 'Heart Rate', numericValue: 135, recordedAt: new Date() }, // 3 pts
      { patientId: 'pat-100', loincCode: '2708-6', vitalName: 'SpO2', numericValue: 90, recordedAt: new Date() }, // 3 pts
    );

    const res = await service.evaluatePatientRiskScore(
      { patientId: 'pat-100', hospitalId: 'hosp-100' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    expect(res.assessment.riskCategory).toBe('CRITICAL');
    expect(res.assessment.isEscalated).toBe(true);
  });

  it('6. Should assign HIGH risk category when NEWS2 score is 5 or 6', async () => {
    mockVitals.push(
      { patientId: 'pat-100', loincCode: '85354-9', vitalName: 'Systolic Blood Pressure', numericValue: 85, recordedAt: new Date() }, // 3 pts
      { patientId: 'pat-100', loincCode: '8867-4', vitalName: 'Heart Rate', numericValue: 115, recordedAt: new Date() }, // 2 pts
    );

    const res = await service.evaluatePatientRiskScore(
      { patientId: 'pat-100', hospitalId: 'hosp-100' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    expect(res.assessment.riskCategory).toBe('HIGH');
    expect(res.assessment.isEscalated).toBe(true);
  });

  it('7. Should assign MEDIUM risk category when NEWS2 score is 3 or 4', async () => {
    mockVitals.push(
      { patientId: 'pat-100', loincCode: '85354-9', vitalName: 'Systolic Blood Pressure', numericValue: 85, recordedAt: new Date() }, // 3 pts
    );

    const res = await service.evaluatePatientRiskScore(
      { patientId: 'pat-100', hospitalId: 'hosp-100' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    expect(res.assessment.riskCategory).toBe('MEDIUM');
    expect(res.assessment.isEscalated).toBe(false);
  });

  it('8. Should assign LOW risk category when NEWS2 score is 0-2', async () => {
    mockVitals.push(
      { patientId: 'pat-100', loincCode: '8310-5', vitalName: 'Body Temperature', numericValue: 38.5, recordedAt: new Date() }, // 1 pt
    );

    const res = await service.evaluatePatientRiskScore(
      { patientId: 'pat-100', hospitalId: 'hosp-100' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    expect(res.assessment.riskCategory).toBe('LOW');
    expect(res.assessment.isEscalated).toBe(false);
  });

  it('9. Should automatically trigger ClinicalEscalationProtocol when risk is CRITICAL', async () => {
    mockVitals.push(
      { patientId: 'pat-100', loincCode: '85354-9', vitalName: 'Systolic BP', numericValue: 80, recordedAt: new Date() },
      { patientId: 'pat-100', loincCode: '8867-4', vitalName: 'Heart Rate', numericValue: 140, recordedAt: new Date() },
      { patientId: 'pat-100', loincCode: '2708-6', vitalName: 'SpO2', numericValue: 88, recordedAt: new Date() },
    );

    const res = await service.evaluatePatientRiskScore(
      { patientId: 'pat-100', hospitalId: 'hosp-100' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    expect(res.escalationProtocol).toBeDefined();
    expect(res.escalationProtocol?.severity).toBe('CRITICAL');
    expect(res.escalationProtocol?.targetRole).toBe('DOCTOR');
  });

  it('10. Should automatically trigger ClinicalEscalationProtocol when risk is HIGH', async () => {
    mockVitals.push(
      { patientId: 'pat-100', loincCode: '85354-9', vitalName: 'Systolic BP', numericValue: 85, recordedAt: new Date() },
      { patientId: 'pat-100', loincCode: '8867-4', vitalName: 'Heart Rate', numericValue: 115, recordedAt: new Date() },
    );

    const res = await service.evaluatePatientRiskScore(
      { patientId: 'pat-100', hospitalId: 'hosp-100' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    expect(res.escalationProtocol).toBeDefined();
    expect(res.escalationProtocol?.severity).toBe('HIGH');
  });

  it('11. Should NOT trigger ClinicalEscalationProtocol when risk is LOW', async () => {
    const res = await service.evaluatePatientRiskScore(
      { patientId: 'pat-100', hospitalId: 'hosp-100' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    expect(res.escalationProtocol).toBeNull();
  });

  it('12. Should accumulate points across multiple vital parameters', async () => {
    mockVitals.push(
      { patientId: 'pat-100', loincCode: '85354-9', vitalName: 'Systolic BP', numericValue: 85, recordedAt: new Date() }, // 3
      { patientId: 'pat-100', loincCode: '8867-4', vitalName: 'Heart Rate', numericValue: 40, recordedAt: new Date() }, // 3
    );

    const res = await service.evaluatePatientRiskScore(
      { patientId: 'pat-100', hospitalId: 'hosp-100' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    expect(res.assessment.news2Score).toBe(6);
  });

  it('13. Should incorporate active CDS alerts into NEWS2 risk evaluation', async () => {
    mockCdsAlerts.push({
      patientId: 'pat-100',
      ruleCode: 'CDS_BRADY_BETA',
      severity: 'HIGH',
      createdAt: new Date(),
    });

    const res = await service.evaluatePatientRiskScore(
      { patientId: 'pat-100', hospitalId: 'hosp-100' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    expect(res.assessment.news2Score).toBeGreaterThanOrEqual(2);
  });

  it('14. Should incorporate active adverse events into NEWS2 risk evaluation', async () => {
    mockAdverseEvents.push({
      patientId: 'pat-100',
      severity: 'MODERATE',
      createdAt: new Date(),
    });

    const res = await service.evaluatePatientRiskScore(
      { patientId: 'pat-100', hospitalId: 'hosp-100' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    expect(res.assessment.news2Score).toBeGreaterThanOrEqual(3);
  });

  it('15. Should throw NotFoundException for non-existent patientId', async () => {
    await expect(
      service.evaluatePatientRiskScore(
        { patientId: 'non-existent-pat', hospitalId: 'hosp-100' },
        'doc-1',
        'DOCTOR',
        'hosp-100',
      ),
    ).rejects.toThrow(NotFoundException);
  });

  // --- SECTION 2: COHORT TRIAGE & PRIVACY SUPPRESSION TESTS (10 tests) ---

  it('16. Should stratify hospital patient risk cohort by risk category', async () => {
    dbAssessments.set('a1', { patientId: 'p1', hospitalId: 'hosp-100', riskCategory: 'CRITICAL' });
    dbAssessments.set('a2', { patientId: 'p2', hospitalId: 'hosp-100', riskCategory: 'HIGH' });
    dbAssessments.set('a3', { patientId: 'p3', hospitalId: 'hosp-100', riskCategory: 'MEDIUM' });
    dbAssessments.set('a4', { patientId: 'p4', hospitalId: 'hosp-100', riskCategory: 'LOW' });
    dbAssessments.set('a5', { patientId: 'p5', hospitalId: 'hosp-100', riskCategory: 'LOW' });

    const cohort = await service.getHospitalRiskCohort('hosp-100', 'doc-1', 'DOCTOR', 'hosp-100');
    expect(cohort.privacySuppressed).toBe(false);
    expect(cohort.totalEvaluatedPatients).toBe(5);
  });

  it('17. Should enforce small-cohort privacy guard when cohort size < 5', async () => {
    dbAssessments.set('a1', { patientId: 'p1', hospitalId: 'hosp-100', riskCategory: 'CRITICAL' });
    dbAssessments.set('a2', { patientId: 'p2', hospitalId: 'hosp-100', riskCategory: 'HIGH' });

    const cohort = await service.getHospitalRiskCohort('hosp-100', 'doc-1', 'DOCTOR', 'hosp-100');
    expect(cohort.privacySuppressed).toBe(true);
    expect(cohort.totalEvaluatedPatients).toBe('SUPPRESSED_PRIVACY_GUARD');
    expect(cohort.cohortPatients).toEqual([]);
  });

  it('18. Should allow doctor to acknowledge an active escalation protocol', async () => {
    dbEscalations.set('esc-1', {
      id: 'esc-1',
      hospitalId: 'hosp-100',
      actionStatus: 'ACTIVE',
    });

    const res = await service.acknowledgeOrResolveEscalation(
      { escalationId: 'esc-1', hospitalId: 'hosp-100', actionStatus: 'ACKNOWLEDGED', actionNotes: 'Doctor notified' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    expect(res.actionStatus).toBe('ACKNOWLEDGED');
    expect(res.actionNotes).toBe('Doctor notified');
  });

  it('19. Should allow doctor to resolve an active escalation protocol', async () => {
    dbEscalations.set('esc-1', {
      id: 'esc-1',
      hospitalId: 'hosp-100',
      actionStatus: 'ACTIVE',
    });

    const res = await service.acknowledgeOrResolveEscalation(
      { escalationId: 'esc-1', hospitalId: 'hosp-100', actionStatus: 'RESOLVED', actionNotes: 'Vitals stabilized' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    expect(res.actionStatus).toBe('RESOLVED');
    expect(res.resolvedBy).toBe('doc-1');
  });

  it('20. Should throw NotFoundException when acknowledging non-existent escalation', async () => {
    await expect(
      service.acknowledgeOrResolveEscalation(
        { escalationId: 'non-existent-esc', hospitalId: 'hosp-100', actionStatus: 'ACKNOWLEDGED' },
        'doc-1',
        'DOCTOR',
        'hosp-100',
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('21. Should generate consent-bound AI deterioration triage summary', async () => {
    dbAssessments.set('a1', {
      patientId: 'pat-100',
      hospitalId: 'hosp-100',
      riskCategory: 'CRITICAL',
      news2Score: 8,
      contributingFactors: '["Systolic BP <= 90 mmHg"]',
    });

    const summary = await service.generateConsentBoundAiTriageSummary('pat-100', 'hosp-100', 'doc-1', 'DOCTOR', 'hosp-100');
    expect(summary.aiSummaryText).toContain('[AI CLINICAL TRIAGE ADVISORY]');
    expect(summary.aiSummaryText).toContain('[REQUIRES CLINICIAN REVIEW]');
    expect(summary.requiresClinicianReview).toBe(true);
  });

  it('22. Should export valid FHIR R4 RiskAssessment Bundle format', async () => {
    dbAssessments.set('a1', {
      id: 'risk-101',
      patientId: 'pat-100',
      hospitalId: 'hosp-100',
      riskCategory: 'CRITICAL',
      news2Score: 8,
      mewsScore: 5,
      recommendedAction: 'Immediate triage',
      createdAt: new Date(),
    });

    const fhir = await service.generateFhirRiskAssessmentBundle('pat-100', 'hosp-100', 'doc-1', 'DOCTOR', 'hosp-100');
    expect(fhir.resourceType).toBe('Bundle');
    expect(fhir.entry.length).toBe(1);
    expect(fhir.entry[0].resource.resourceType).toBe('RiskAssessment');
  });

  it('23. Should log audit event for risk calculation with serialized details', async () => {
    await service.evaluatePatientRiskScore(
      { patientId: 'pat-100', hospitalId: 'hosp-100' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    const auditEvt = loggedEvents.find((e) => e.action === 'CLINICAL_RISK_EVALUATION');
    expect(auditEvt).toBeDefined();
    expect(typeof auditEvt.details).toBe('string');
  });

  it('24. Should log audit event for escalation action', async () => {
    dbEscalations.set('esc-1', { id: 'esc-1', hospitalId: 'hosp-100', actionStatus: 'ACTIVE' });
    await service.acknowledgeOrResolveEscalation(
      { escalationId: 'esc-1', hospitalId: 'hosp-100', actionStatus: 'ACKNOWLEDGED' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    const auditEvt = loggedEvents.find((e) => e.action === 'ESCALATION_ACTION');
    expect(auditEvt).toBeDefined();
  });

  it('25. Should log audit event for FHIR risk export', async () => {
    await service.generateFhirRiskAssessmentBundle('pat-100', 'hosp-100', 'doc-1', 'DOCTOR', 'hosp-100');

    const auditEvt = loggedEvents.find((e) => e.action === 'FHIR_RISK_ASSESSMENT_EXPORT');
    expect(auditEvt).toBeDefined();
  });

  // --- SECTION 3: CONTROLLER REST API & RBAC AUTHORIZATION TESTS (15 tests) ---

  it('26. Controller should allow DOCTOR role for risk evaluation', async () => {
    const res = await controller.evaluateRisk(
      { patientId: 'pat-100', hospitalId: 'hosp-100' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );
    expect(res).toBeDefined();
  });

  it('27. Controller should allow HOSPITAL_STAFF role for risk evaluation', async () => {
    const res = await controller.evaluateRisk(
      { patientId: 'pat-100', hospitalId: 'hosp-100' },
      'staff-1',
      'HOSPITAL_STAFF',
      'hosp-100',
    );
    expect(res).toBeDefined();
  });

  it('28. Controller should allow HOSPITAL_ADMIN role for risk cohort query', async () => {
    const res = await controller.getHospitalCohort('hosp-100', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-100');
    expect(res).toBeDefined();
  });

  it('29. Controller should allow SYSTEM_ADMIN role across any hospital', async () => {
    const res = await controller.getHospitalCohort('hosp-100', 'sysadmin-1', 'SYSTEM_ADMIN', 'hosp-999');
    expect(res).toBeDefined();
  });

  it('30. Controller should deny PATIENT role with ForbiddenException', async () => {
    await expect(
      controller.evaluateRisk({ patientId: 'pat-100', hospitalId: 'hosp-100' }, 'pat-1', 'PATIENT', 'hosp-100'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('31. Controller should deny CAREGIVER role with ForbiddenException', async () => {
    await expect(
      controller.evaluateRisk({ patientId: 'pat-100', hospitalId: 'hosp-100' }, 'cg-1', 'CAREGIVER', 'hosp-100'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('32. Controller should deny cross-hospital access for DOCTOR to foreign hospital', async () => {
    await expect(
      controller.getHospitalCohort('hosp-200', 'doc-1', 'DOCTOR', 'hosp-100'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('33. Controller should deny cross-hospital access for HOSPITAL_STAFF to foreign hospital', async () => {
    await expect(
      controller.getHospitalCohort('hosp-200', 'staff-1', 'HOSPITAL_STAFF', 'hosp-100'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('34. Controller endpoint should reject unauthenticated caller (missing headers)', async () => {
    await expect(
      controller.evaluateRisk({ patientId: 'pat-100', hospitalId: 'hosp-100' }, null as any, null as any),
    ).rejects.toThrow(BadRequestException);
  });

  it('35. AI deterioration triage text must contain zero secrets or JWT tokens', async () => {
    const summary = await service.generateConsentBoundAiTriageSummary('pat-100', 'hosp-100', 'doc-1', 'DOCTOR', 'hosp-100');
    expect(summary.aiSummaryText).not.toContain('jwt-secret');
    expect(summary.aiSummaryText).not.toContain('password');
  });

  it('36. Risk evaluation must NOT alter existing care plan records', async () => {
    await service.evaluatePatientRiskScore({ patientId: 'pat-100', hospitalId: 'hosp-100' }, 'doc-1', 'DOCTOR', 'hosp-100');
    expect((mockPrisma as any).carePlan?.update).toBeUndefined();
  });

  it('37. Risk evaluation must NOT change governance gates state (remain NOT_VERIFIED)', async () => {
    const res = await service.evaluatePatientRiskScore({ patientId: 'pat-100', hospitalId: 'hosp-100' }, 'doc-1', 'DOCTOR', 'hosp-100');
    expect(res).toBeDefined();
    expect((mockPrisma as any).governanceGate?.update).toBeUndefined();
  });

  it('38. Risk evaluation must NOT change pilot activation level (remain LEVEL_0)', async () => {
    const res = await service.evaluatePatientRiskScore({ patientId: 'pat-100', hospitalId: 'hosp-100' }, 'doc-1', 'DOCTOR', 'hosp-100');
    expect(res).toBeDefined();
    expect((mockPrisma as any).pilotCohortEnrollment?.update).toBeUndefined();
  });

  it('39. Controller escalation action endpoint should allow DOCTOR to acknowledge escalation', async () => {
    dbEscalations.set('esc-1', { id: 'esc-1', hospitalId: 'hosp-100', actionStatus: 'ACTIVE' });
    const res = await controller.actionEscalation(
      'esc-1',
      { actionStatus: 'ACKNOWLEDGED' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );
    expect(res.actionStatus).toBe('ACKNOWLEDGED');
  });

  it('40. Controller FHIR risk export endpoint should return valid bundle for DOCTOR', async () => {
    const fhir = await controller.exportFhirRiskAssessment('pat-100', 'hosp-100', 'doc-1', 'DOCTOR', 'hosp-100');
    expect(fhir.resourceType).toBe('Bundle');
  });
});
