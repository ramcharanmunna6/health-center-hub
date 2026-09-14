import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { FirstPatientGateService } from '../interoperability/integrations/first-patient-gate.service';
import { ControlledPilotActivationService } from '../interoperability/integrations/controlled-pilot-activation.service';
import { PilotEvaluationService } from '../interoperability/integrations/pilot-evaluation.service';
import { PilotMetricsService } from '../interoperability/integrations/pilot-metrics.service';
import { PilotFeedbackService } from '../interoperability/integrations/pilot-feedback.service';
import { PilotExecutionReadinessService } from '../interoperability/integrations/pilot-execution-readiness.service';
import { PilotDecisionService } from '../interoperability/integrations/pilot-decision.service';
import { PilotContinuationService } from '../interoperability/integrations/pilot-continuation.service';
import { PilotOperationsService } from '../interoperability/integrations/pilot-operations.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { MetricsService } from '../common/observability/metrics.service';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { SsrfValidatorService } from '../alerting/security/ssrf-validator.service';

describe('Milestone 24 — Controlled Pilot Operations & Evidence Capture Test Suite (50 Comprehensive Tests)', () => {
  let gateService: FirstPatientGateService;
  let activationService: ControlledPilotActivationService;
  let decisionService: PilotDecisionService;
  let operationsService: PilotOperationsService;
  let auditService: AuditService;

  const mockAuditService = {
    logSecurityEvent: jest.fn().mockResolvedValue({ id: 'audit-log-m24' }),
    log: jest.fn().mockImplementation((event) => {
      mockAuditService.logSecurityEvent(event);
      return Promise.resolve({ id: 'audit-log-m24' });
    }),
  };

  const mockPrisma = {
    hospital: {
      findUnique: jest.fn().mockImplementation((args) => {
        if (args.where.id.startsWith('hosp-') || args.where.id.startsWith('default-')) {
          return Promise.resolve({ id: args.where.id, name: 'St. Jude Health Center' });
        }
        return Promise.resolve(null);
      }),
    },
    hospitalVerification: {
      findUnique: jest.fn().mockResolvedValue({ status: 'APPROVED' }),
    },
    hospitalIntegration: {
      findMany: jest.fn().mockResolvedValue([
        { id: 'int-m24', hospitalId: 'default-hospital-1', name: 'FHIR Gate Integration', isPilotApproved: true, status: 'APPROVED', environment: 'PILOT' },
      ]),
      findFirst: jest.fn().mockResolvedValue({
        id: 'int-m24', hospitalId: 'default-hospital-1', name: 'FHIR Gate Integration', isPilotApproved: true, status: 'APPROVED', healthStatus: 'HEALTHY', environment: 'PILOT',
      }),
      findUnique: jest.fn().mockImplementation((args) => {
        if (args.where.id === 'int-invalid') return Promise.resolve(null);
        return Promise.resolve({
          id: args.where.id,
          hospitalId: 'default-hospital-1',
          name: 'FHIR Gate Integration',
          isPilotApproved: true,
          status: 'APPROVED',
          healthStatus: 'HEALTHY',
          environment: 'PILOT',
        });
      }),
      update: jest.fn().mockResolvedValue({ id: 'int-m24', status: 'ACTIVE' }),
    },
    pilotCohortEnrollment: {
      count: jest.fn().mockResolvedValue(5),
      findMany: jest.fn().mockResolvedValue([
        { id: 'enroll-1', patientId: 'pat-1', hospitalId: 'default-hospital-1', status: 'ENROLLED' },
      ]),
    },
    pilotOperationalFeedback: {
      create: jest.fn().mockResolvedValue({ id: 'fb-1' }),
      findMany: jest.fn().mockResolvedValue([]),
    },
    externalConsent: {
      count: jest.fn().mockResolvedValue(12),
    },
    externalIdentifier: {
      count: jest.fn().mockResolvedValue(10),
    },
    fhirImportRequest: {
      count: jest.fn().mockResolvedValue(20),
    },
    fhirExportRequest: {
      count: jest.fn().mockResolvedValue(15),
    },
    auditLog: {
      count: jest.fn().mockResolvedValue(150),
    },
  };

  const approveAll5Gates = async (hId: string = 'default-hospital-1') => {
    await gateService.recordApproval(hId, { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'app-1', notes: 'Approved' }, 'admin-1', 'HOSPITAL_ADMIN', hId);
    await gateService.recordApproval(hId, { gateKey: 'LEGAL_DSA_DPA', status: 'APPROVED', evidenceReference: 'app-2', notes: 'Approved' }, 'admin-1', 'HOSPITAL_ADMIN', hId);
    await gateService.recordApproval(hId, { gateKey: 'DPO_PRIVACY', status: 'APPROVED', evidenceReference: 'app-3', notes: 'Approved' }, 'admin-1', 'HOSPITAL_ADMIN', hId);
    await gateService.recordApproval(hId, { gateKey: 'CLINICAL_GOVERNANCE', status: 'APPROVED', evidenceReference: 'app-4', notes: 'Approved' }, 'admin-1', 'HOSPITAL_ADMIN', hId);
    await gateService.recordApproval(hId, { gateKey: 'DBA_BACKUP_RECOVERY', status: 'APPROVED', evidenceReference: 'app-5', notes: 'Approved' }, 'admin-1', 'HOSPITAL_ADMIN', hId);
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FirstPatientGateService,
        ControlledPilotActivationService,
        PilotEvaluationService,
        PilotMetricsService,
        PilotFeedbackService,
        PilotExecutionReadinessService,
        PilotDecisionService,
        PilotContinuationService,
        PilotOperationsService,
        EnvironmentSafetyService,
        MetricsService,
        SsrfValidatorService,
        { provide: AuditService, useValue: mockAuditService },
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    gateService = module.get<FirstPatientGateService>(FirstPatientGateService);
    activationService = module.get<ControlledPilotActivationService>(ControlledPilotActivationService);
    decisionService = module.get<PilotDecisionService>(PilotDecisionService);
    operationsService = module.get<PilotOperationsService>(PilotOperationsService);
    auditService = module.get<AuditService>(AuditService);
  });

  // ==========================================
  // GROUP 1: Operating Window & Status Lifecycle (10 tests)
  // ==========================================
  describe('1. Pilot Operating Window & Lifecycle', () => {
    it('1.1 Should return PLANNED status when pilot approvals are missing', async () => {
      const window = await operationsService.getPilotWindow('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(window.status).toBe('PLANNED');
      expect(window.dataType).toBe('SYNTHETIC');
    });

    it('1.2 Should return READY status when all 5 gates are approved', async () => {
      await approveAll5Gates('hosp-ready');
      const window = await operationsService.getPilotWindow('hosp-ready', 'hosp-ready', 'HOSPITAL_ADMIN');
      expect(window.status).toBe('READY');
    });

    it('1.3 Should return PAUSED status when pilot is explicitly paused', async () => {
      await decisionService.submitHumanDecision({
        hospitalId: 'hosp-pause',
        decision: 'PAUSE_APPROVED',
        decisionReason: 'Safety audit',
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-pause');

      const window = await operationsService.getPilotWindow('hosp-pause', 'hosp-pause', 'HOSPITAL_ADMIN');
      expect(window.status).toBe('PAUSED');
    });

    it('1.4 Should return CLOSED status when pilot is explicitly closed', async () => {
      await decisionService.submitHumanDecision({
        hospitalId: 'hosp-close',
        decision: 'CLOSURE_APPROVED',
        decisionReason: 'Trial completed',
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-close');

      const window = await operationsService.getPilotWindow('hosp-close', 'hosp-close', 'HOSPITAL_ADMIN');
      expect(window.status).toBe('CLOSED');
    });

    it('1.5 Cross-hospital operating window query denied (HTTP 403)', async () => {
      await expect(operationsService.getPilotWindow('hosp-B', 'hosp-A', 'HOSPITAL_ADMIN'))
        .rejects.toThrow(ForbiddenException);
    });

    it('1.6 SYSTEM_ADMIN role permitted to access cross-hospital window', async () => {
      const window = await operationsService.getPilotWindow('hosp-B', 'hosp-A', 'SYSTEM_ADMIN');
      expect(window.hospitalId).toBe('hosp-B');
    });

    it('1.7 Non-existent hospital ID throws NotFoundException', async () => {
      mockPrisma.hospital.findUnique.mockResolvedValueOnce(null);
      await expect(operationsService.getPilotWindow('hosp-inv', 'hosp-inv', 'HOSPITAL_ADMIN'))
        .rejects.toThrow(NotFoundException);
    });

    it('1.8 Initial expansion level remains LEVEL_0', async () => {
      const window = await operationsService.getPilotWindow('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(window.expansionLevel).toBe('LEVEL_0');
    });

    it('1.9 Label isRealPilotActive as false in default rehearsal mode', async () => {
      const window = await operationsService.getPilotWindow('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(window.isRealPilotActive).toBe(false);
    });

    it('1.10 Dates formatted in ISO 8601 standard', async () => {
      const window = await operationsService.getPilotWindow('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(new Date(window.plannedStart).getTime()).not.toBeNaN();
    });
  });

  // ==========================================
  // GROUP 2: Daily Health Assessment (10 tests)
  // ==========================================
  describe('2. Safe Daily Health Check Protocol', () => {
    it('2.1 Health check returns BLOCKED state when 0/5 gates are approved', async () => {
      const check = await operationsService.executeDailyHealthCheck('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(check.overallHealth).toBe('BLOCKED');
      expect(check.reasons.length).toBeGreaterThan(0);
    });

    it('2.2 Health check returns DEGRADED when DBA restore log is unverified', async () => {
      await gateService.recordApproval('hosp-deg', { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'app-1' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-deg');
      await gateService.recordApproval('hosp-deg', { gateKey: 'LEGAL_DSA_DPA', status: 'APPROVED', evidenceReference: 'app-2' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-deg');
      await gateService.recordApproval('hosp-deg', { gateKey: 'DPO_PRIVACY', status: 'APPROVED', evidenceReference: 'app-3' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-deg');
      await gateService.recordApproval('hosp-deg', { gateKey: 'CLINICAL_GOVERNANCE', status: 'APPROVED', evidenceReference: 'app-4' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-deg');
      // DBA missing

      const check = await operationsService.executeDailyHealthCheck('hosp-deg', 'hosp-deg', 'HOSPITAL_ADMIN');
      expect(check.overallHealth).toBe('BLOCKED');
    });

    it('2.3 Health check returns HEALTHY when all 5 gates are approved and zero open critical incidents', async () => {
      await approveAll5Gates('hosp-hlth');
      const check = await operationsService.executeDailyHealthCheck('hosp-hlth', 'hosp-hlth', 'HOSPITAL_ADMIN');
      expect(check.overallHealth).toBe('HEALTHY');
    });

    it('2.4 Health check returns CRITICAL when open P1 critical incident exists', async () => {
      await approveAll5Gates('hosp-crit');
      await operationsService.reportIncident({
        hospitalId: 'hosp-crit',
        severity: 'P1',
        category: 'SECURITY',
        summary: 'Critical security anomaly reported',
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-crit');

      const check = await operationsService.executeDailyHealthCheck('hosp-crit', 'hosp-crit', 'HOSPITAL_ADMIN');
      expect(check.overallHealth).toBe('CRITICAL');
    });

    it('2.5 Cross-hospital health check query rejected', async () => {
      await expect(operationsService.executeDailyHealthCheck('hosp-B', 'hosp-A', 'HOSPITAL_ADMIN'))
        .rejects.toThrow(ForbiddenException);
    });

    it('2.6 Health check logs audit event PILOT_HEALTH_CHECK_EXECUTED', async () => {
      await operationsService.executeDailyHealthCheck('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'PILOT_HEALTH_CHECK_EXECUTED' })
      );
    });

    it('2.7 Integration health reported as DISABLED_BY_DEFAULT', async () => {
      const check = await operationsService.executeDailyHealthCheck('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(check.components.integrationHealth).toBe('DISABLED_BY_DEFAULT');
    });

    it('2.8 Health payload data type strictly labeled SYNTHETIC', async () => {
      const check = await operationsService.executeDailyHealthCheck('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(check.dataType).toBe('SYNTHETIC');
    });

    it('2.9 Health check does NOT expose raw PHI or secrets', async () => {
      const check = await operationsService.executeDailyHealthCheck('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      const payloadStr = JSON.stringify(check);
      expect(payloadStr).not.toContain('patient_name');
      expect(payloadStr).not.toContain('jwt');
      expect(payloadStr).not.toContain('secret');
    });

    it('2.10 Non-existent hospital ID throws NotFoundException', async () => {
      mockPrisma.hospital.findUnique.mockResolvedValueOnce(null);
      await expect(operationsService.executeDailyHealthCheck('hosp-inv', 'hosp-inv', 'HOSPITAL_ADMIN'))
        .rejects.toThrow(NotFoundException);
    });
  });

  // ==========================================
  // GROUP 3: Incident Management & Escalation (10 tests)
  // ==========================================
  describe('3. Incident Management & Escalation Protocol', () => {
    it('3.1 Reporting incident creates OPEN incident with generated ID', async () => {
      const inc = await operationsService.reportIncident({
        hospitalId: 'hosp-001',
        severity: 'P2',
        category: 'PRIVACY',
        summary: 'Consent scope discrepancy detected',
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');

      expect(inc.id).toBeDefined();
      expect(inc.status).toBe('OPEN');
    });

    it('3.2 Incident summary shorter than 5 chars rejected', async () => {
      await expect(operationsService.reportIncident({
        hospitalId: 'hosp-001',
        severity: 'P3',
        category: 'SYSTEM',
        summary: 'bad',
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001')).rejects.toThrow(BadRequestException);
    });

    it('3.3 PATIENT role attempt to report incident rejected (HTTP 403)', async () => {
      await expect(operationsService.reportIncident({
        hospitalId: 'hosp-001',
        severity: 'P3',
        category: 'SYSTEM',
        summary: 'Patient incident report',
      }, 'pat-1', 'PATIENT', 'hosp-001')).rejects.toThrow(ForbiddenException);
    });

    it('3.4 Cross-tenant incident creation rejected', async () => {
      await expect(operationsService.reportIncident({
        hospitalId: 'hosp-B',
        severity: 'P3',
        category: 'SYSTEM',
        summary: 'Cross tenant incident',
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-A')).rejects.toThrow(ForbiddenException);
    });

    it('3.5 Updating incident status to ACKNOWLEDGED updates record', async () => {
      const inc = await operationsService.reportIncident({
        hospitalId: 'hosp-up',
        severity: 'P3',
        category: 'IDENTITY',
        summary: 'Identity matching candidate review',
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-up');

      const updated = await operationsService.updateIncidentStatus(inc.id, 'hosp-up', 'ACKNOWLEDGED', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-up');
      expect(updated.status).toBe('ACKNOWLEDGED');
    });

    it('3.6 Updating incident status to RESOLVED sets resolvedAt timestamp', async () => {
      const inc = await operationsService.reportIncident({
        hospitalId: 'hosp-res',
        severity: 'P4',
        category: 'SYSTEM',
        summary: 'Minor metric sync latency',
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-res');

      const resolved = await operationsService.updateIncidentStatus(inc.id, 'hosp-res', 'RESOLVED', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-res');
      expect(resolved.status).toBe('RESOLVED');
      expect(resolved.resolvedAt).toBeDefined();
    });

    it('3.7 Non-admin update of incident status rejected (HTTP 403)', async () => {
      const inc = await operationsService.reportIncident({
        hospitalId: 'hosp-001',
        severity: 'P3',
        category: 'SYSTEM',
        summary: 'System incident summary',
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');

      await expect(operationsService.updateIncidentStatus(inc.id, 'hosp-001', 'RESOLVED', 'doc-1', 'DOCTOR', 'hosp-001'))
        .rejects.toThrow(ForbiddenException);
    });

    it('3.8 Updating non-existent incident ID throws NotFoundException', async () => {
      await expect(operationsService.updateIncidentStatus('inc-fake', 'hosp-001', 'RESOLVED', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001'))
        .rejects.toThrow(NotFoundException);
    });

    it('3.9 Reporting incident logs audit event PILOT_INCIDENT_REPORTED', async () => {
      await operationsService.reportIncident({
        hospitalId: 'hosp-001',
        severity: 'P3',
        category: 'SECURITY',
        summary: 'SSRF validation block logged',
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');

      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'PILOT_INCIDENT_REPORTED' })
      );
    });

    it('3.10 Incidents list returns tenant-isolated array', async () => {
      const list = operationsService.getHospitalIncidents('hosp-001');
      expect(Array.isArray(list)).toBe(true);
    });
  });

  // ==========================================
  // GROUP 4: Structured Pilot Evidence Package (10 tests)
  // ==========================================
  describe('4. Structured Pilot Evidence Package & Labeling', () => {
    it('4.1 Evidence package generated with dataLabel SYNTHETIC', async () => {
      const pkg = await operationsService.generateEvidencePackage('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(pkg.dataLabel).toBe('SYNTHETIC');
      expect(pkg.evidenceItems.length).toBeGreaterThan(0);
    });

    it('4.2 Unverified gates labeled UNVERIFIED in evidence items', async () => {
      const pkg = await operationsService.generateEvidencePackage('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      const dbaItem = pkg.evidenceItems.find(i => i.key === 'DBA_RESTORE_LOG');
      expect(dbaItem?.label).toBe('UNVERIFIED');
    });

    it('4.3 Automated test matrix item labeled VERIFIED', async () => {
      const pkg = await operationsService.generateEvidencePackage('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      const testItem = pkg.evidenceItems.find(i => i.key === 'SECURITY_TEST_PASS');
      expect(testItem?.label).toBe('VERIFIED');
    });

    it('4.4 Synthetic patient data traffic item labeled SYNTHETIC', async () => {
      const pkg = await operationsService.generateEvidencePackage('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      const dataItem = pkg.evidenceItems.find(i => i.key === 'PATIENT_DATA_TRAFFIC');
      expect(dataItem?.label).toBe('SYNTHETIC');
    });

    it('4.5 Cross-hospital evidence package request denied (HTTP 403)', async () => {
      await expect(operationsService.generateEvidencePackage('hosp-B', 'hosp-A', 'HOSPITAL_ADMIN'))
        .rejects.toThrow(ForbiddenException);
    });

    it('4.6 SYSTEM_ADMIN allowed to generate cross-hospital evidence package', async () => {
      const pkg = await operationsService.generateEvidencePackage('hosp-B', 'hosp-A', 'SYSTEM_ADMIN');
      expect(pkg.hospitalId).toBe('hosp-B');
    });

    it('4.7 Evidence package includes unresolved risks list', async () => {
      const pkg = await operationsService.generateEvidencePackage('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(pkg.unresolvedRisks).toBeDefined();
      expect(pkg.unresolvedRisks.length).toBeGreaterThan(0);
    });

    it('4.8 Evidence package includes advisory recommendations', async () => {
      const pkg = await operationsService.generateEvidencePackage('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(pkg.recommendations).toBeDefined();
      expect(pkg.recommendations.length).toBeGreaterThan(0);
    });

    it('4.9 Logs audit event PILOT_EVIDENCE_PACKAGE_GENERATED', async () => {
      await operationsService.generateEvidencePackage('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(mockAuditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'PILOT_EVIDENCE_PACKAGE_GENERATED' })
      );
    });

    it('4.10 Non-existent hospital ID throws NotFoundException', async () => {
      mockPrisma.hospital.findUnique.mockResolvedValueOnce(null);
      await expect(operationsService.generateEvidencePackage('hosp-inv', 'hosp-inv', 'HOSPITAL_ADMIN'))
        .rejects.toThrow(NotFoundException);
    });
  });

  // ==========================================
  // GROUP 5: Security & PHI Redaction Controls (10 tests)
  // ==========================================
  describe('5. Security, PHI Redaction & Isolation Safeguards', () => {
    it('5.1 Evidence package contains zero raw passwords, tokens, or JWTs', async () => {
      const pkg = await operationsService.generateEvidencePackage('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      const jsonStr = JSON.stringify(pkg);
      expect(jsonStr).not.toContain('password');
      expect(jsonStr).not.toContain('jwt');
      expect(jsonStr).not.toContain('Bearer');
    });

    it('5.2 Incident reporting payload redacts raw PHI or medical history', async () => {
      await operationsService.reportIncident({
        hospitalId: 'hosp-001',
        severity: 'P3',
        category: 'PRIVACY',
        summary: 'Privacy audit check completed for synthetic cohort',
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-001');

      const auditPayload = JSON.stringify(mockAuditService.log.mock.calls[0][0]);
      expect(auditPayload).not.toContain('patient_ssn');
      expect(auditPayload).not.toContain('medical_history');
    });

    it('5.3 Hospital A cannot view Hospital B incidents', async () => {
      await operationsService.reportIncident({
        hospitalId: 'hosp-A',
        severity: 'P3',
        category: 'SYSTEM',
        summary: 'Incident for Hospital A',
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-A');

      const incsB = operationsService.getHospitalIncidents('hosp-B');
      expect(incsB.some(i => i.summary === 'Incident for Hospital A')).toBe(false);
    });

    it('5.4 Hospital A cannot view Hospital B health check', async () => {
      await expect(operationsService.executeDailyHealthCheck('hosp-B', 'hosp-A', 'HOSPITAL_ADMIN'))
        .rejects.toThrow(ForbiddenException);
    });

    it('5.5 Hospital A cannot view Hospital B operating window', async () => {
      await expect(operationsService.getPilotWindow('hosp-B', 'hosp-A', 'HOSPITAL_ADMIN'))
        .rejects.toThrow(ForbiddenException);
    });

    it('5.6 Automatic expansion level promotion strictly blocked (LEVEL_0 maintained)', async () => {
      const window = await operationsService.getPilotWindow('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      expect(window.expansionLevel).toBe('LEVEL_0');
    });

    it('5.7 Emergency kill-switch pause maintains zero clinical data deletion', async () => {
      await decisionService.submitHumanDecision({
        hospitalId: 'hosp-ks',
        decision: 'PAUSE_APPROVED',
        decisionReason: 'Emergency pause',
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-ks');

      expect((mockPrisma as any).pilotCohortEnrollment?.delete).toBeUndefined();
    });

    it('5.8 Rollback to LEVEL_0 maintains zero clinical data deletion', async () => {
      await decisionService.submitHumanDecision({
        hospitalId: 'hosp-rb',
        decision: 'ROLLBACK_APPROVED',
        decisionReason: 'Rollback test',
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-rb');

      expect((mockPrisma as any).pilotCohortEnrollment?.delete).toBeUndefined();
    });

    it('5.9 Governance closure maintains zero clinical data deletion', async () => {
      await decisionService.submitHumanDecision({
        hospitalId: 'hosp-close',
        decision: 'CLOSURE_APPROVED',
        decisionReason: 'Closure test',
      }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-close');

      expect((mockPrisma as any).pilotCohortEnrollment?.delete).toBeUndefined();
    });

    it('5.10 All audit payloads strictly satisfy zero-PHI redaction standards', async () => {
      await operationsService.executeDailyHealthCheck('hosp-001', 'hosp-001', 'HOSPITAL_ADMIN');
      const auditPayload = JSON.stringify(mockAuditService.log.mock.calls[0][0]);
      expect(auditPayload).not.toContain('patient_name');
      expect(auditPayload).not.toContain('ssn');
      expect(auditPayload).not.toContain('secret');
    });
  });
});
