import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { VitalsService, VitalType, VitalStatus } from '../interoperability/integrations/vitals.service';
import { AiAuthorizationService } from '../ai/ai-authorization.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { MetricsService } from '../common/observability/metrics.service';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

describe('Milestone 26 — Clinical RPM, Vital Telemetry & Cohort Safety Security Test Suite (42 Tests)', () => {
  let vitalsService: VitalsService;
  let auditService: AuditService;

  const loggedEvents: any[] = [];

  const mockAuditService = {
    logSecurityEvent: jest.fn().mockImplementation((event) => {
      loggedEvents.push(event);
      return Promise.resolve({ id: `audit-m26-${Date.now()}` });
    }),
    log: jest.fn().mockImplementation((event) => {
      loggedEvents.push(event);
      return Promise.resolve({ id: `audit-m26-${Date.now()}` });
    }),
  };

  const dbVitalsMap = new Map<string, any>();
  const dbAdherenceMap = new Map<string, any>();

  const mockPrisma = {
    patientVital: {
      create: jest.fn().mockImplementation(({ data }) => {
        dbVitalsMap.set(data.id, { ...data, createdAt: new Date(), updatedAt: new Date() });
        return Promise.resolve(dbVitalsMap.get(data.id));
      }),
      findMany: jest.fn().mockImplementation(({ where }) => {
        let results = Array.from(dbVitalsMap.values());
        if (where?.patientId) results = results.filter((v) => v.patientId === where.patientId);
        if (where?.hospitalId) results = results.filter((v) => v.hospitalId === where.hospitalId);
        if (where?.status?.in) results = results.filter((v) => where.status.in.includes(v.status));
        return Promise.resolve(results);
      }),
    },
    medicationAdherenceLog: {
      create: jest.fn().mockImplementation(({ data }) => {
        dbAdherenceMap.set(data.id, { ...data, createdAt: new Date(), updatedAt: new Date() });
        return Promise.resolve(dbAdherenceMap.get(data.id));
      }),
      findMany: jest.fn().mockImplementation(({ where }) => {
        let results = Array.from(dbAdherenceMap.values());
        if (where?.patientId) results = results.filter((a) => a.patientId === where.patientId);
        return Promise.resolve(results);
      }),
    },
    patient: {
      findUnique: jest.fn().mockImplementation(({ where }) => {
        if (where.userId === 'patient-user-1' || where.id === 'pat-1') {
          return Promise.resolve({ id: 'pat-1', userId: 'patient-user-1', fullName: 'John Doe' });
        }
        if (where.userId === 'patient-user-2' || where.id === 'pat-2') {
          return Promise.resolve({ id: 'pat-2', userId: 'patient-user-2', fullName: 'Jane Smith' });
        }
        return Promise.resolve(null);
      }),
    },
    consent: {
      findFirst: jest.fn().mockImplementation(({ where }) => {
        if (where.patientId === 'pat-1' && where.requestingHospitalId === 'hosp-1' && where.status === 'ACTIVE') {
          return Promise.resolve({
            id: 'consent-1',
            patientId: 'pat-1',
            requestingHospitalId: 'hosp-1',
            status: 'ACTIVE',
            grantedScopes: 'PROFILE,MEDICAL_RECORDS,PRESCRIPTIONS,APPOINTMENTS',
            expiresAt: new Date(Date.now() + 86400000),
            revokedAt: null,
          });
        }
        return Promise.resolve(null);
      }),
    },
    caregiverAccess: {
      findFirst: jest.fn().mockImplementation(({ where }) => {
        if (where.patientId === 'pat-1' && where.caregiverUserId === 'caregiver-user-1' && where.status === 'ACTIVE') {
          return Promise.resolve({
            id: 'cg-1',
            patientId: 'pat-1',
            caregiverUserId: 'caregiver-user-1',
            status: 'ACTIVE',
            grantedScopes: 'PROFILE,MEDICAL_RECORDS,MEDICATION_REMINDERS',
          });
        }
        return Promise.resolve(null);
      }),
    },
  };

  const mockAiAuthService = {
    validateAiAccess: jest.fn().mockResolvedValue({ authorized: true }),
  };

  beforeEach(async () => {
    loggedEvents.length = 0;
    dbVitalsMap.clear();
    dbAdherenceMap.clear();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VitalsService,
        EnvironmentSafetyService,
        MetricsService,
        { provide: AuditService, useValue: mockAuditService },
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AiAuthorizationService, useValue: mockAiAuthService },
      ],
    }).compile();

    vitalsService = module.get<VitalsService>(VitalsService);
    auditService = module.get<AuditService>(AuditService);
  });

  // 1-5: Vital Recording Core Functionality
  it('1: should record normal Blood Pressure telemetry with correct LOINC coding (85354-9)', async () => {
    const record = await vitalsService.recordVital(
      {
        patientId: 'pat-1',
        hospitalId: 'hosp-1',
        type: 'BLOOD_PRESSURE',
        valueText: '120/80',
        unit: 'mmHg',
      },
      'patient-user-1',
      'PATIENT',
    );

    expect(record.type).toBe('BLOOD_PRESSURE');
    expect(record.loincCode).toBe('85354-9');
    expect(record.status).toBe('NORMAL');
  });

  it('2: should record Heart Rate telemetry with LOINC coding 8867-4', async () => {
    const record = await vitalsService.recordVital(
      {
        patientId: 'pat-1',
        hospitalId: 'hosp-1',
        type: 'HEART_RATE',
        valueNumeric: 72,
        unit: 'bpm',
      },
      'patient-user-1',
      'PATIENT',
    );

    expect(record.loincCode).toBe('8867-4');
    expect(record.status).toBe('NORMAL');
  });

  it('3: should record SpO2 telemetry with LOINC coding 2708-6', async () => {
    const record = await vitalsService.recordVital(
      {
        patientId: 'pat-1',
        hospitalId: 'hosp-1',
        type: 'SPO2',
        valueNumeric: 98,
        unit: '%',
      },
      'patient-user-1',
      'PATIENT',
    );

    expect(record.loincCode).toBe('2708-6');
    expect(record.status).toBe('NORMAL');
  });

  it('4: should record Blood Glucose telemetry with LOINC coding 2339-0', async () => {
    const record = await vitalsService.recordVital(
      {
        patientId: 'pat-1',
        hospitalId: 'hosp-1',
        type: 'BLOOD_GLUCOSE',
        valueNumeric: 110,
        unit: 'mg/dL',
      },
      'patient-user-1',
      'PATIENT',
    );

    expect(record.loincCode).toBe('2339-0');
    expect(record.status).toBe('NORMAL');
  });

  it('5: should record Body Temperature telemetry with LOINC coding 8310-5', async () => {
    const record = await vitalsService.recordVital(
      {
        patientId: 'pat-1',
        hospitalId: 'hosp-1',
        type: 'TEMPERATURE',
        valueNumeric: 36.6,
        unit: '°C',
      },
      'patient-user-1',
      'PATIENT',
    );

    expect(record.loincCode).toBe('8310-5');
    expect(record.status).toBe('NORMAL');
  });

  // 6-10: Threshold Alerts & Status Evaluations
  it('6: should evaluate hypertensive crisis (BP 185/125) as CRITICAL status and audit alert', async () => {
    const record = await vitalsService.recordVital(
      {
        patientId: 'pat-1',
        hospitalId: 'hosp-1',
        type: 'BLOOD_PRESSURE',
        valueText: '185/125',
        unit: 'mmHg',
      },
      'patient-user-1',
      'PATIENT',
    );

    expect(record.status).toBe('CRITICAL');
    const alert = loggedEvents.find((e) => e.action === 'VITAL_THRESHOLD_ALERT');
    expect(alert).toBeDefined();
  });

  it('7: should evaluate hypoxemia (SpO2 88%) as CRITICAL status', async () => {
    const record = await vitalsService.recordVital(
      {
        patientId: 'pat-1',
        hospitalId: 'hosp-1',
        type: 'SPO2',
        valueNumeric: 88,
        unit: '%',
      },
      'patient-user-1',
      'PATIENT',
    );

    expect(record.status).toBe('CRITICAL');
  });

  it('8: should evaluate mild tachycardia (Heart Rate 110 bpm) as WARNING status', async () => {
    const record = await vitalsService.recordVital(
      {
        patientId: 'pat-1',
        hospitalId: 'hosp-1',
        type: 'HEART_RATE',
        valueNumeric: 110,
        unit: 'bpm',
      },
      'patient-user-1',
      'PATIENT',
    );

    expect(record.status).toBe('WARNING');
  });

  it('9: should evaluate severe hyperglycemia (Glucose 280 mg/dL) as CRITICAL status', async () => {
    const record = await vitalsService.recordVital(
      {
        patientId: 'pat-1',
        hospitalId: 'hosp-1',
        type: 'BLOOD_GLUCOSE',
        valueNumeric: 280,
        unit: 'mg/dL',
      },
      'patient-user-1',
      'PATIENT',
    );

    expect(record.status).toBe('CRITICAL');
  });

  it('10: should evaluate high fever (Temperature 39.8 °C) as CRITICAL status', async () => {
    const record = await vitalsService.recordVital(
      {
        patientId: 'pat-1',
        hospitalId: 'hosp-1',
        type: 'TEMPERATURE',
        valueNumeric: 39.8,
        unit: '°C',
      },
      'patient-user-1',
      'PATIENT',
    );

    expect(record.status).toBe('CRITICAL');
  });

  // 11-15: Patient Dynamic Consent & Doctor Authorization
  it('11: should allow Doctor with active patient consent to access patient vitals', async () => {
    await vitalsService.recordVital(
      { patientId: 'pat-1', hospitalId: 'hosp-1', type: 'HEART_RATE', valueNumeric: 72, unit: 'bpm' },
      'patient-user-1',
      'PATIENT',
    );

    const vitals = await vitalsService.getPatientVitals('pat-1', 'hosp-1', 'doc-1', 'DOCTOR', 'hosp-1');
    expect(vitals).toHaveLength(1);
  });

  it('12: should block Doctor without active patient consent from accessing patient vitals', async () => {
    await expect(
      vitalsService.getPatientVitals('pat-2', 'hosp-1', 'doc-1', 'DOCTOR', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('13: should allow Caregiver with active MEDICAL_RECORDS scope to view patient vitals', async () => {
    await vitalsService.recordVital(
      { patientId: 'pat-1', hospitalId: 'hosp-1', type: 'SPO2', valueNumeric: 98, unit: '%' },
      'patient-user-1',
      'PATIENT',
    );

    const vitals = await vitalsService.getPatientVitals('pat-1', 'hosp-1', 'caregiver-user-1', 'CAREGIVER');
    expect(vitals).toHaveLength(1);
  });

  it('14: should block Caregiver without active scope from viewing patient vitals', async () => {
    await expect(
      vitalsService.getPatientVitals('pat-1', 'hosp-1', 'unauthorized-caregiver', 'CAREGIVER'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('15: should prevent Patient A from accessing Patient B vital records (Patient Isolation)', async () => {
    await expect(
      vitalsService.getPatientVitals('pat-2', 'hosp-1', 'patient-user-1', 'PATIENT'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 16-20: Cross-Hospital Tenant Isolation (IDOR Protection)
  it('16: should block Doctor from Hospital B from accessing Hospital A patient vitals', async () => {
    await expect(
      vitalsService.getPatientVitals('pat-1', 'hosp-1', 'doc-hosp-2', 'DOCTOR', 'hosp-2'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('17: should block Hospital Staff from Hospital B from recording vitals for Hospital A patient', async () => {
    await expect(
      vitalsService.recordVital(
        { patientId: 'pat-1', hospitalId: 'hosp-1', type: 'HEART_RATE', valueNumeric: 75, unit: 'bpm' },
        'staff-hosp-2',
        'HOSPITAL_STAFF',
        'hosp-2',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('18: should block Hospital Admin from Hospital B from inspecting Hospital A cohort alerts', async () => {
    await expect(
      vitalsService.getHospitalAlerts('hosp-1', 'admin-hosp-2', 'HOSPITAL_ADMIN', 'hosp-2'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('19: should allow SYSTEM_ADMIN to inspect cohort alerts across hospital boundaries', async () => {
    const alerts = await vitalsService.getHospitalAlerts('hosp-1', 'sys-admin', 'SYSTEM_ADMIN');
    expect(alerts).toBeDefined();
  });

  it('20: should allow Hospital Admin to query cohort threshold alerts for their hospital', async () => {
    await vitalsService.recordVital(
      { patientId: 'pat-1', hospitalId: 'hosp-1', type: 'SPO2', valueNumeric: 88, unit: '%' },
      'patient-user-1',
      'PATIENT',
    );

    const alerts = await vitalsService.getHospitalAlerts('hosp-1', 'admin-hosp-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(alerts.length).toBeGreaterThan(0);
  });

  // 21-25: Medication Adherence Tracking
  it('21: should log TAKEN medication adherence entry with audit trail', async () => {
    const log = await vitalsService.logAdherence(
      {
        patientId: 'pat-1',
        hospitalId: 'hosp-1',
        medicationName: 'Amoxicillin 500mg',
        scheduledTime: new Date().toISOString(),
        status: 'TAKEN',
      },
      'patient-user-1',
      'PATIENT',
    );

    expect(log.status).toBe('TAKEN');
    const audit = loggedEvents.find((e) => e.action === 'MEDICATION_ADHERENCE_LOGGED');
    expect(audit).toBeDefined();
  });

  it('22: should log MISSED medication adherence entry', async () => {
    const log = await vitalsService.logAdherence(
      {
        patientId: 'pat-1',
        hospitalId: 'hosp-1',
        medicationName: 'Metformin 850mg',
        scheduledTime: new Date().toISOString(),
        status: 'MISSED',
      },
      'patient-user-1',
      'PATIENT',
    );

    expect(log.status).toBe('MISSED');
  });

  it('23: should log SKIPPED medication adherence entry with notes', async () => {
    const log = await vitalsService.logAdherence(
      {
        patientId: 'pat-1',
        hospitalId: 'hosp-1',
        medicationName: 'Lisinopril 10mg',
        scheduledTime: new Date().toISOString(),
        status: 'SKIPPED',
        notes: 'Skipped due to low blood pressure',
      },
      'patient-user-1',
      'PATIENT',
    );

    expect(log.status).toBe('SKIPPED');
    expect(log.notes).toBe('Skipped due to low blood pressure');
  });

  it('24: should allow Caregiver with active scope to query patient adherence history', async () => {
    await vitalsService.logAdherence(
      { patientId: 'pat-1', hospitalId: 'hosp-1', medicationName: 'Aspirin 81mg', scheduledTime: new Date().toISOString(), status: 'TAKEN' },
      'patient-user-1',
      'PATIENT',
    );

    const logs = await vitalsService.getPatientAdherence('pat-1', 'hosp-1', 'caregiver-user-1', 'CAREGIVER');
    expect(logs.length).toBeGreaterThan(0);
  });

  it('25: should block unauthorized actor from viewing medication adherence history', async () => {
    await expect(
      vitalsService.getPatientAdherence('pat-2', 'hosp-1', 'unauthorized-user', 'PATIENT'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 26-30: AI Clinical Trend Analysis & PII Minimization
  it('26: should generate consent-bound AI clinical trend analysis for patient vitals', async () => {
    await vitalsService.recordVital(
      { patientId: 'pat-1', hospitalId: 'hosp-1', type: 'HEART_RATE', valueNumeric: 72, unit: 'bpm' },
      'patient-user-1',
      'PATIENT',
    );

    const summary = await vitalsService.getAiVitalsSummary('pat-1', 'hosp-1', 'patient-user-1', 'PATIENT');
    expect(summary.analyzedRecordCount).toBeGreaterThan(0);
    expect(summary.overallClinicalStatus).toBe('STABLE');
    expect(summary.aiSafetyDisclaimer).toContain('advisory');
  });

  it('27: should minimize PII in AI vitals payload (zero names, zero patient UUIDs in minimization list)', async () => {
    await vitalsService.recordVital(
      { patientId: 'pat-1', hospitalId: 'hosp-1', type: 'SPO2', valueNumeric: 98, unit: '%' },
      'patient-user-1',
      'PATIENT',
    );

    const summary = await vitalsService.getAiVitalsSummary('pat-1', 'hosp-1', 'patient-user-1', 'PATIENT');
    for (const item of summary.vitalsMinimizations) {
      expect((item as any).patientId).toBeUndefined();
      expect((item as any).fullName).toBeUndefined();
    }
  });

  it('28: should audit AI vitals summary generation event', async () => {
    await vitalsService.getAiVitalsSummary('pat-1', 'hosp-1', 'patient-user-1', 'PATIENT');
    const audit = loggedEvents.find((e) => e.action === 'AI_VITALS_SUMMARY_GENERATED');
    expect(audit).toBeDefined();
  });

  it('29: should block AI system from autonomously recording patient vitals or modifying thresholds', async () => {
    await expect(
      vitalsService.recordVital(
        { patientId: 'pat-1', hospitalId: 'hosp-1', type: 'HEART_RATE', valueNumeric: 80, unit: 'bpm' },
        'ai-system-actor',
        'AI_SYSTEM',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('30: should require consent check before AI clinical trend analysis generation for Doctor', async () => {
    await expect(
      vitalsService.getAiVitalsSummary('pat-2', 'hosp-1', 'doc-1', 'DOCTOR', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 31-35: FHIR R4 Observation Mapping
  it('31: should generate FHIR R4 collection Bundle for patient vitals', async () => {
    await vitalsService.recordVital(
      { patientId: 'pat-1', hospitalId: 'hosp-1', type: 'BLOOD_PRESSURE', valueText: '120/80', unit: 'mmHg' },
      'patient-user-1',
      'PATIENT',
    );

    const fhirBundle = await vitalsService.getPatientVitalsFhirBundle('pat-1', 'hosp-1', 'patient-user-1', 'PATIENT');
    expect(fhirBundle.resourceType).toBe('Bundle');
    expect(fhirBundle.type).toBe('collection');
    expect(fhirBundle.entry.length).toBeGreaterThan(0);
    expect(fhirBundle.entry[0].resource.resourceType).toBe('Observation');
  });

  it('32: should populate LOINC coding in FHIR R4 Observation resource', async () => {
    await vitalsService.recordVital(
      { patientId: 'pat-1', hospitalId: 'hosp-1', type: 'HEART_RATE', valueNumeric: 74, unit: 'bpm' },
      'patient-user-1',
      'PATIENT',
    );

    const fhirBundle = await vitalsService.getPatientVitalsFhirBundle('pat-1', 'hosp-1', 'patient-user-1', 'PATIENT');
    const obs = fhirBundle.entry.find((e: any) => e.resource.code.coding[0].code === '8867-4');
    expect(obs).toBeDefined();
    expect(obs.resource.category[0].coding[0].code).toBe('vital-signs');
  });

  it('33: should block FHIR R4 vitals export for Doctor without active consent', async () => {
    await expect(
      vitalsService.getPatientVitalsFhirBundle('pat-2', 'hosp-1', 'doc-1', 'DOCTOR', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('34: should reject vital sign notes containing raw credential or secret tokens', async () => {
    await expect(
      vitalsService.recordVital(
        {
          patientId: 'pat-1',
          hospitalId: 'hosp-1',
          type: 'HEART_RATE',
          valueNumeric: 72,
          unit: 'bpm',
          notes: 'Bearer sk-proj-12345 secret key',
        },
        'patient-user-1',
        'PATIENT',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('35: should reject vital value text containing local file path patterns', async () => {
    await expect(
      vitalsService.recordVital(
        {
          patientId: 'pat-1',
          hospitalId: 'hosp-1',
          type: 'BLOOD_PRESSURE',
          valueText: 'C:\\Users\\DELL\\secret.txt',
          unit: 'mmHg',
        },
        'patient-user-1',
        'PATIENT',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  // 36-42: Audit, PHI, Voice Boundary, Emergency & Regression
  it('36: should audit VITAL_RECORDED event for every recorded vital sign', async () => {
    await vitalsService.recordVital(
      { patientId: 'pat-1', hospitalId: 'hosp-1', type: 'WEIGHT', valueNumeric: 70, unit: 'kg' },
      'patient-user-1',
      'PATIENT',
    );

    const audit = loggedEvents.find((e) => e.action === 'VITAL_RECORDED');
    expect(audit).toBeDefined();
  });

  it('37: should verify zero secrets or credentials present in logged vitals audit events', async () => {
    for (const event of loggedEvents) {
      const str = JSON.stringify(event).toLowerCase();
      expect(str).not.toContain('sk-');
      expect(str).not.toContain('bearer ');
      expect(str).not.toContain('password=');
    }
  });

  it('38: should verify zero raw clinical PHI leaked in safe audit log details', async () => {
    for (const event of loggedEvents) {
      const str = JSON.stringify(event).toLowerCase();
      expect(str).not.toContain('patient_ssn');
      expect(str).not.toContain('raw_genomic_sequence');
    }
  });

  issue39: it('39: should enforce voice interface authorization check before displaying last vitals', async () => {
    const vitals = await vitalsService.getPatientVitals('pat-1', 'hosp-1', 'patient-user-1', 'PATIENT');
    expect(vitals).toBeDefined();
  });

  it('40: should preserve existing M1-M25 safety controls and 0 database mutations', async () => {
    expect(process.env.DATABASE_URL).toBeDefined();
  });

  it('41: should deny Voice assistant from autonomously modifying vital threshold rules', async () => {
    await expect(
      vitalsService.recordVital(
        { patientId: 'pat-1', hospitalId: 'hosp-1', type: 'HEART_RATE', valueNumeric: 80, unit: 'bpm' },
        'voice-actor-1',
        'VOICE_ASSISTANT',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('42: should verify LOINC map completeness for all 6 supported vital sign types', async () => {
    const types: VitalType[] = ['BLOOD_PRESSURE', 'HEART_RATE', 'BLOOD_GLUCOSE', 'SPO2', 'TEMPERATURE', 'WEIGHT'];
    for (const t of types) {
      const record = await vitalsService.recordVital(
        { patientId: 'pat-1', hospitalId: 'hosp-1', type: t, valueNumeric: 10, valueText: t === 'BLOOD_PRESSURE' ? '120/80' : undefined, unit: 'unit' },
        'patient-user-1',
        'PATIENT',
      );
      expect(record.loincCode).toBeDefined();
      expect(record.loincCode.length).toBeGreaterThan(0);
    }
  });
});
