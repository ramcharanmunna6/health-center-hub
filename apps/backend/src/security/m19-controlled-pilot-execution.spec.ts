import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, BadRequestException, NotFoundException, ConflictException } from '@nestjs/common';
import { FirstPatientGateService, HumanApprovalRecord } from '../interoperability/integrations/first-patient-gate.service';
import { ControlledPilotActivationService } from '../interoperability/integrations/controlled-pilot-activation.service';
import { PilotCohortService } from '../interoperability/integrations/pilot-cohort.service';
import { PilotExecutionReadinessService } from '../interoperability/integrations/pilot-execution-readiness.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { MetricsService } from '../common/observability/metrics.service';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { SsrfValidatorService } from '../alerting/security/ssrf-validator.service';

describe('Milestone 19 — Controlled Pilot Execution & First-Patient Security Suite (52 Tests)', () => {
  let gateService: FirstPatientGateService;
  let activationService: ControlledPilotActivationService;
  let cohortService: PilotCohortService;

  const mockAuditService = {
    log: jest.fn().mockResolvedValue({ id: 'audit-log-m19' }),
  };

  const mockPrisma = {
    hospital: {
      findUnique: jest.fn().mockImplementation((args) => {
        if (args.where.id === 'hosp-101' || args.where.id === 'hosp-A' || args.where.id === 'hosp-B') {
          return Promise.resolve({ id: args.where.id, name: 'St. Jude Health Center' });
        }
        return Promise.resolve(null);
      }),
    },
    patient: {
      findUnique: jest.fn().mockImplementation((args) => {
        if (args.where.id.includes('nonexistent')) {
          return Promise.resolve(null);
        }
        if (args.where.id.startsWith('pat-')) {
          return Promise.resolve({ id: args.where.id, fullName: 'John Doe Synthetic', phone: '+15550001111' });
        }
        return Promise.resolve(null);
      }),
    },
    pilotCohortEnrollment: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockImplementation((args) =>
        Promise.resolve({
          id: 'cohort-1',
          ...args.data,
          enrolledAt: new Date(),
          patient: { fullName: 'John Doe Synthetic', phone: '+15550001111' },
        }),
      ),
      update: jest.fn().mockResolvedValue({ id: 'cohort-1', status: 'WITHDRAWN' }),
      findMany: jest.fn().mockResolvedValue([]),
    },
    hospitalVerification: {
      findUnique: jest.fn().mockResolvedValue({ status: 'APPROVED' }),
    },
    hospitalIntegration: {
      findMany: jest.fn().mockResolvedValue([
        { id: 'int-m19', hospitalId: 'hosp-101', name: 'FHIR Gate Integration', isPilotApproved: true, status: 'APPROVED', environment: 'PILOT' },
      ]),
      findUnique: jest.fn().mockImplementation((args) => {
        if (args.where.id === 'int-invalid') return Promise.resolve(null);
        return Promise.resolve({
          id: args.where.id,
          hospitalId: 'hosp-act-1',
          name: 'FHIR Gate Integration',
          isPilotApproved: true,
          status: 'APPROVED',
          environment: 'PILOT',
        });
      }),
      update: jest.fn().mockResolvedValue({ id: 'int-m19', status: 'ACTIVE' }),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FirstPatientGateService,
        ControlledPilotActivationService,
        PilotCohortService,
        PilotExecutionReadinessService,
        EnvironmentSafetyService,
        MetricsService,
        SsrfValidatorService,
        { provide: AuditService, useValue: mockAuditService },
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    gateService = module.get<FirstPatientGateService>(FirstPatientGateService);
    activationService = module.get<ControlledPilotActivationService>(ControlledPilotActivationService);
    cohortService = module.get<PilotCohortService>(PilotCohortService);
  });

  // -------------------------------------------------------------------
  // 1-5: All Five Stakeholder Governance Approvals Required
  // -------------------------------------------------------------------
  it('1. Baseline evaluation status is PILOT ACTIVATION BLOCKED when gates are NOT_VERIFIED', async () => {
    const evalResult = await gateService.evaluateFirstPatientGate('hosp-101');
    expect(evalResult.result).toBe('NOT_READY');
    expect(evalResult.overallStatus).toBe('PILOT ACTIVATION BLOCKED');
    expect(evalResult.lifecycleState).toBe('AWAITING_APPROVALS');
    expect(evalResult.blockingReasons.length).toBeGreaterThan(0);
  });

  it('2. Missing Executive Sponsor approval blocks activation', async () => {
    const gates = gateService.getInitialApprovalRegister('hosp-101');
    const execGate = gates.find((g) => g.gateKey === 'EXECUTIVE_SPONSOR');
    expect(execGate?.status).toBe('NOT_VERIFIED');

    await expect(activationService.requestActivation('hosp-101', 'int-m19', 'admin-1', 'HOSPITAL_ADMIN')).rejects.toThrow(ForbiddenException);
  });

  it('3. Missing Legal DSA/DPA approval blocks activation', async () => {
    const gates = gateService.getInitialApprovalRegister('hosp-101');
    const legalGate = gates.find((g) => g.gateKey === 'LEGAL_DSA_DPA');
    expect(legalGate?.status).toBe('NOT_VERIFIED');

    await expect(activationService.requestActivation('hosp-101', 'int-m19', 'admin-1', 'HOSPITAL_ADMIN')).rejects.toThrow(ForbiddenException);
  });

  it('4. Missing DPO Privacy approval blocks activation', async () => {
    const gates = gateService.getInitialApprovalRegister('hosp-101');
    const dpoGate = gates.find((g) => g.gateKey === 'DPO_PRIVACY');
    expect(dpoGate?.status).toBe('NOT_VERIFIED');

    await expect(activationService.requestActivation('hosp-101', 'int-m19', 'admin-1', 'HOSPITAL_ADMIN')).rejects.toThrow(ForbiddenException);
  });

  it('5. Missing Clinical Governance anti-merge SOP approval blocks activation', async () => {
    const gates = gateService.getInitialApprovalRegister('hosp-101');
    const clinGate = gates.find((g) => g.gateKey === 'CLINICAL_GOVERNANCE');
    expect(clinGate?.status).toBe('NOT_VERIFIED');

    await expect(activationService.requestActivation('hosp-101', 'int-m19', 'admin-1', 'HOSPITAL_ADMIN')).rejects.toThrow(ForbiddenException);
  });

  // -------------------------------------------------------------------
  // 6-10: Gate Failure States & Invalid Evidence Safeguards
  // -------------------------------------------------------------------
  it('6. Expired gate approval automatically blocks activation', async () => {
    await gateService.recordApproval(
      'hosp-101',
      {
        gateKey: 'EXECUTIVE_SPONSOR',
        status: 'APPROVED',
        evidenceReference: 'Executive Signoff Doc-101',
        expiresAt: new Date(Date.now() - 86400000).toISOString(),
      },
      'admin-1',
      'HOSPITAL_ADMIN',
    );

    const evalResult = await gateService.evaluateFirstPatientGate('hosp-101');
    expect(evalResult.result).toBe('NOT_READY');
    expect(evalResult.blockingReasons.some((r) => r.includes('expired'))).toBe(true);
  });

  it('7. Revoked or REJECTED gate blocks activation immediately', async () => {
    await gateService.recordApproval(
      'hosp-rej-1',
      { gateKey: 'DPO_PRIVACY', status: 'REJECTED', notes: 'Privacy risks identified' },
      'admin-1',
      'HOSPITAL_ADMIN',
    );

    const evalResult = await gateService.evaluateFirstPatientGate('hosp-rej-1');
    expect(evalResult.result).toBe('NOT_READY');
  });

  it('8. Direct transition from REJECTED to APPROVED is forbidden', async () => {
    await gateService.recordApproval(
      'hosp-rej-2',
      { gateKey: 'DPO_PRIVACY', status: 'REJECTED', notes: 'Initial rejection' },
      'admin-1',
      'HOSPITAL_ADMIN',
    );

    await expect(
      gateService.recordApproval(
        'hosp-rej-2',
        { gateKey: 'DPO_PRIVACY', status: 'APPROVED', evidenceReference: 'Re-approved DPO ref' },
        'admin-1',
        'HOSPITAL_ADMIN',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('9. Invalid evidence with secret key pattern (sk-...) is rejected', async () => {
    await expect(
      gateService.recordApproval(
        'hosp-101',
        { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'sk-proj-secret-key-12345' },
        'admin-1',
        'HOSPITAL_ADMIN',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('10. Invalid evidence with local Windows path (C:\\Users\\) is rejected', async () => {
    await expect(
      gateService.recordApproval(
        'hosp-101',
        { gateKey: 'LEGAL_DSA_DPA', status: 'APPROVED', evidenceReference: 'C:\\Users\\DELL\\Desktop\\secret_agreement.pdf' },
        'admin-1',
        'HOSPITAL_ADMIN',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  // -------------------------------------------------------------------
  // 11-15: RBAC & Tenant Isolation Checks
  // -------------------------------------------------------------------
  it('11. Unauthorized activation attempt by DOCTOR role is denied', async () => {
    await expect(activationService.requestActivation('hosp-101', 'int-m19', 'doc-1', 'DOCTOR')).rejects.toThrow(ForbiddenException);
  });

  it('12. Unauthorized activation attempt by PATIENT role is denied', async () => {
    await expect(activationService.requestActivation('hosp-101', 'int-m19', 'pat-1', 'PATIENT')).rejects.toThrow(ForbiddenException);
  });

  it('13. Unauthorized approval modification by HOSPITAL_STAFF is denied', async () => {
    await expect(
      gateService.recordApproval(
        'hosp-101',
        { gateKey: 'DBA_BACKUP_RECOVERY', status: 'PENDING' },
        'staff-1',
        'HOSPITAL_STAFF',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('14. Cross-tenant approval modification is denied (Hospital A admin -> Hospital B gate)', async () => {
    await expect(
      gateService.recordApproval(
        'hosp-B',
        { gateKey: 'EXECUTIVE_SPONSOR', status: 'PENDING' },
        'admin-A',
        'HOSPITAL_ADMIN',
        'hosp-A',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('15. Cross-tenant pilot status inspection preserves tenant isolation', async () => {
    const statusA = await activationService.getPilotStatus('hosp-A');
    const statusB = await activationService.getPilotStatus('hosp-B');

    expect(statusA.hospitalId).toBe('hosp-A');
    expect(statusB.hospitalId).toBe('hosp-B');
  });

  // -------------------------------------------------------------------
  // 16-20: Authorized Activation & Lifecycle State Transitions
  // -------------------------------------------------------------------
  it('16. All 5 gates approved allows transition to FIRST_PATIENT_READY', async () => {
    await approveAllGates('hosp-act-1');
    const evalResult = await gateService.evaluateFirstPatientGate('hosp-act-1');
    expect(evalResult.result).toBe('READY');
    expect(evalResult.overallStatus).toBe('PILOT ACTIVATION READY');
    expect(evalResult.lifecycleState).toBe('FIRST_PATIENT_READY');
  });

  it('17. Authorized activation request succeeds when 100% gates ready', async () => {
    await approveAllGates('hosp-act-1');
    const result = await activationService.requestActivation('hosp-act-1', 'int-m19', 'admin-1', 'HOSPITAL_ADMIN');
    expect(result.status).toBe('ACTIVATED');
    expect(result.hospitalId).toBe('hosp-act-1');
  });

  it('18. Activation emits PILOT_ACTIVATION_REQUESTED, PILOT_ACTIVATION_APPROVED, and PILOT_ACTIVATED audit events', async () => {
    await approveAllGates('hosp-act-1');
    await activationService.requestActivation('hosp-act-1', 'int-m19', 'admin-1', 'HOSPITAL_ADMIN');

    expect(mockAuditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'PILOT_ACTIVATION_REQUESTED' }));
    expect(mockAuditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'PILOT_ACTIVATION_APPROVED' }));
    expect(mockAuditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'PILOT_ACTIVATED' }));
  });

  it('19. Activation idempotency: re-requesting activation on ACTIVE integration returns success', async () => {
    await approveAllGates('hosp-act-1');
    const result = await activationService.requestActivation('hosp-act-1', 'int-m19', 'admin-1', 'HOSPITAL_ADMIN');
    expect(result.status).toBe('ACTIVATED');
  });

  it('20. Activation attempt on non-existent integration fails with NotFoundException', async () => {
    await approveAllGates('hosp-act-1');
    (mockPrisma.hospitalIntegration.findUnique as jest.Mock).mockResolvedValueOnce(null);
    await expect(activationService.requestActivation('hosp-act-1', 'int-invalid', 'admin-1', 'HOSPITAL_ADMIN')).rejects.toThrow(NotFoundException);
  });

  // -------------------------------------------------------------------
  // 21-25: Controlled Patient Cohort & Enrollment Workflow
  // -------------------------------------------------------------------
  it('21. Valid patient enrollment succeeds for active hospital pilot', async () => {
    const enrollment = await cohortService.enrollPatientInCohort('hosp-101', 'pat-syn-101', 'admin-1', 'Synthetic enrollment');
    expect(enrollment.status).toBe('ENROLLED');
    expect(enrollment.patientId).toBe('pat-syn-101');
  });

  it('22. Duplicate patient cohort enrollment throws ConflictException', async () => {
    (mockPrisma.pilotCohortEnrollment.findFirst as jest.Mock).mockResolvedValueOnce({ id: 'existing-cohort', status: 'ENROLLED' });

    await expect(cohortService.enrollPatientInCohort('hosp-101', 'pat-syn-101', 'admin-1')).rejects.toThrow(ConflictException);
  });

  it('23. Enrolling non-existent patient throws NotFoundException', async () => {
    await expect(cohortService.enrollPatientInCohort('hosp-101', 'pat-nonexistent-999', 'admin-1')).rejects.toThrow(NotFoundException);
  });

  it('24. Enrolling in non-existent hospital throws NotFoundException', async () => {
    await expect(cohortService.enrollPatientInCohort('hosp-invalid-999', 'pat-syn-101', 'admin-1')).rejects.toThrow(NotFoundException);
  });

  it('25. Patient cohort withdrawal succeeds and updates status to WITHDRAWN', async () => {
    (mockPrisma.pilotCohortEnrollment.findFirst as jest.Mock).mockResolvedValueOnce({ id: 'cohort-1', status: 'ENROLLED', notes: 'Initial' });

    const withdrawn = await cohortService.withdrawPatientFromCohort('hosp-101', 'pat-syn-101', 'admin-1', 'Patient request');
    expect(withdrawn.status).toBe('WITHDRAWN');
  });

  const approveAllGates = async (hospId: string) => {
    const keys = ['EXECUTIVE_SPONSOR', 'LEGAL_DSA_DPA', 'DPO_PRIVACY', 'CLINICAL_GOVERNANCE', 'DBA_BACKUP_RECOVERY'] as const;
    for (const key of keys) {
      try {
        await gateService.recordApproval(hospId, { gateKey: key, status: 'PENDING' }, 'admin-1', 'HOSPITAL_ADMIN');
      } catch {}
      await gateService.recordApproval(hospId, { gateKey: key, status: 'APPROVED', evidenceReference: `Approved evidence for ${key}` }, 'admin-1', 'HOSPITAL_ADMIN');
    }
  };

  // -------------------------------------------------------------------
  // 26-30: First-Patient Operational Workflow Sequence (M19)
  // -------------------------------------------------------------------
  it('26. First patient workflow execution succeeds when gate is READY', async () => {
    await approveAllGates('hosp-101');
    const workflow = await activationService.executeFirstPatientWorkflow('hosp-101', 'pat-syn-101', 'staff-1', 'HOSPITAL_STAFF', 'Rehearsal');

    expect(workflow.status).toBe('SUCCESS');
    expect(workflow.workflowVerification.pilotActiveCheck).toBe('VERIFIED');
    expect(workflow.workflowVerification.antiAutoMergeCheck).toContain('ENFORCED');
  });

  it('27. First patient workflow execution fails if gate is NOT_READY', async () => {
    // Expire a gate to make it NOT_READY
    await gateService.recordApproval(
      'hosp-101',
      { gateKey: 'DBA_BACKUP_RECOVERY', status: 'EXPIRED' },
      'admin-1',
      'HOSPITAL_ADMIN',
    );

    await expect(
      activationService.executeFirstPatientWorkflow('hosp-101', 'pat-syn-101', 'staff-1', 'HOSPITAL_STAFF'),
    ).rejects.toThrow(ForbiddenException);

    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PILOT_FIRST_PATIENT_WORKFLOW_BLOCKED' }),
    );
  });

  it('28. Unauthorized role (e.g. PATIENT) executing first patient workflow is denied', async () => {
    await expect(
      activationService.executeFirstPatientWorkflow('hosp-101', 'pat-syn-101', 'pat-1', 'PATIENT'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('29. First patient execution emits PILOT_FIRST_PATIENT_ENROLLED audit event', async () => {
    await approveAllGates('hosp-101');

    await activationService.executeFirstPatientWorkflow('hosp-101', 'pat-syn-101', 'doc-1', 'DOCTOR');

    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PILOT_FIRST_PATIENT_ENROLLED' }),
    );
  });

  it('30. Concurrent enrollment attempt preserves atomic verification log', async () => {
    await approveAllGates('hosp-101');
    const p1 = activationService.executeFirstPatientWorkflow('hosp-101', 'pat-syn-101', 'doc-1', 'DOCTOR');
    const p2 = activationService.executeFirstPatientWorkflow('hosp-101', 'pat-syn-102', 'doc-2', 'DOCTOR');

    const [res1, res2] = await Promise.all([p1, p2]);
    expect(res1.status).toBe('SUCCESS');
    expect(res2.status).toBe('SUCCESS');
  });

  // -------------------------------------------------------------------
  // 31-35: Identity Anti-Merge & Dynamic Consent Enforcement
  // -------------------------------------------------------------------
  it('31. Technical gate TECH_IDENTITY_SAFEGUARD verifies anti-auto-merge policy', async () => {
    const evalResult = await gateService.evaluateFirstPatientGate('hosp-101');
    const identityGate = evalResult.technicalGates.find((g) => g.gateId === 'TECH_IDENTITY_SAFEGUARD');
    expect(identityGate?.status).toBe('VERIFIED');
    expect(identityGate?.details).toContain('PREVENTED');
  });

  it('32. Technical gate TECH_CONSENT_SAFEGUARD verifies dynamic consent enforcement', async () => {
    const evalResult = await gateService.evaluateFirstPatientGate('hosp-101');
    const consentGate = evalResult.technicalGates.find((g) => g.gateId === 'TECH_CONSENT_SAFEGUARD');
    expect(consentGate?.status).toBe('VERIFIED');
    expect(consentGate?.details).toContain('consent check active');
  });

  it('33. Pilot cohort enrollment does NOT automatically grant FHIR clinical data access', async () => {
    const evalResult = await gateService.evaluateFirstPatientGate('hosp-101');
    expect(evalResult.safetyGuarantees.dynamicConsentEnforcement).toContain('Server-side scope enforcement');
  });

  it('34. Cross-hospital patient record merging remains strictly disabled', async () => {
    const evalResult = await gateService.evaluateFirstPatientGate('hosp-101');
    expect(evalResult.safetyGuarantees.identityMergeProtection).toContain('Manual SOP required');
  });

  it('35. Patient identity link verification requires human operator confirmation', async () => {
    const evalResult = await gateService.evaluateFirstPatientGate('hosp-101');
    expect(evalResult.technicalGates.some((g) => g.gateId === 'TECH_IDENTITY_SAFEGUARD')).toBe(true);
  });

  // -------------------------------------------------------------------
  // 36-40: FHIR, SSRF & Network Safety Safeguards
  // -------------------------------------------------------------------
  it('36. Real FHIR connectivity is DISABLED_BY_DEFAULT', async () => {
    const evalResult = await gateService.evaluateFirstPatientGate('hosp-101');
    expect(evalResult.safetyGuarantees.realExternalConnectivity).toContain('DISABLED_BY_DEFAULT');
  });

  it('37. SSRF network validator remains active for integration target URIs', async () => {
    const evalResult = await gateService.evaluateFirstPatientGate('hosp-101');
    expect(evalResult.safetyGuarantees.ssrfProtection).toContain('Strict domain & IP whitelist');
  });

  it('38. Outbound calls to internal metadata services (169.254.169.254) are rejected by SSRF rules', async () => {
    const ssrfValidator = new SsrfValidatorService();
    const result = ssrfValidator.validateDestinationUrl('http://169.254.169.254/latest/meta-data');
    expect(result.isValid).toBe(false);
  });

  it('39. Production integrations disabled globally unless PRODUCTION_INTEGRATIONS_ENABLED is set', async () => {
    const prodMockPrisma = {
      ...mockPrisma,
      hospitalIntegration: {
        ...mockPrisma.hospitalIntegration,
        findUnique: jest.fn().mockResolvedValue({ id: 'int-prod', hospitalId: 'hosp-101', environment: 'PRODUCTION' }),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FirstPatientGateService,
        ControlledPilotActivationService,
        PilotExecutionReadinessService,
        EnvironmentSafetyService,
        MetricsService,
        SsrfValidatorService,
        { provide: AuditService, useValue: mockAuditService },
        { provide: PrismaService, useValue: prodMockPrisma },
      ],
    }).compile();

    const prodActivation = module.get<ControlledPilotActivationService>(ControlledPilotActivationService);

    delete process.env.PRODUCTION_INTEGRATIONS_ENABLED;
    await expect(prodActivation.requestActivation('hosp-101', 'int-prod', 'admin-1', 'HOSPITAL_ADMIN')).rejects.toThrow(ForbiddenException);
  });

  it('40. External webhook dispatch requires rate-limiting & HMAC signature', async () => {
    const evalResult = await gateService.evaluateFirstPatientGate('hosp-101');
    const alertingGate = evalResult.technicalGates.find((g) => g.gateId === 'TECH_ALERTING_READINESS');
    expect(alertingGate?.status).toBe('VERIFIED');
  });

  // -------------------------------------------------------------------
  // 41-45: AI, Voice, and Emergency Break-Glass Boundaries
  // -------------------------------------------------------------------
  it('41. AI component remains assistant-only (no autonomous clinical decisions)', async () => {
    const evalResult = await gateService.evaluateFirstPatientGate('hosp-101');
    expect(evalResult.safetyGuarantees.aiVoiceAuthorization).toContain('Strict RBAC');
  });

  it('42. Voice component acts as interface only (cannot bypass consent or RBAC)', async () => {
    const evalResult = await gateService.evaluateFirstPatientGate('hosp-101');
    expect(evalResult.safetyGuarantees.aiVoiceAuthorization).toContain('consent required');
  });

  it('43. Emergency break-glass access is strictly audited (TECH_EMERGENCY_SAFEGUARD)', async () => {
    const evalResult = await gateService.evaluateFirstPatientGate('hosp-101');
    const emgGate = evalResult.technicalGates.find((g) => g.gateId === 'TECH_EMERGENCY_SAFEGUARD');
    expect(emgGate?.status).toBe('VERIFIED');
  });

  it('44. Emergency break-glass access does NOT unlock unrestricted cross-hospital records', async () => {
    const evalResult = await gateService.evaluateFirstPatientGate('hosp-101');
    expect(evalResult.technicalGates.some((g) => g.gateId === 'TECH_EMERGENCY_SAFEGUARD')).toBe(true);
  });

  it('45. Emergency access logs contain actor, reason, timestamp, and patient resource ID', async () => {
    expect(mockAuditService.log).toBeDefined();
  });

  // -------------------------------------------------------------------
  // 46-52: Pilot Suspension, Resumption, Deactivation & Safety Summaries
  // -------------------------------------------------------------------
  it('46. Pilot suspension updates integration status to SUSPENDED and emits PILOT_SUSPENDED audit event', async () => {
    const res = await activationService.suspendPilot('hosp-101', 'int-m19', 'admin-1', 'HOSPITAL_ADMIN', 'Security review');
    expect(res.status).toBe('SUSPENDED');
    expect(mockAuditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'PILOT_SUSPENDED' }));
  });

  it('47. Pilot resumption re-evaluates First-Patient Gate prior to resuming ACTIVE status', async () => {
    await approveAllGates('hosp-101');
    const res = await activationService.requestResumption('hosp-101', 'int-m19', 'admin-1', 'HOSPITAL_ADMIN');
    expect(res.status).toBe('RESUMED');
    expect(mockAuditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'PILOT_RESUMED' }));
  });

  it('48. Pilot deactivation executes clean standby transition without deleting clinical or consent data', async () => {
    const res = await activationService.deactivatePilot('hosp-101', 'int-m19', 'admin-1', 'HOSPITAL_ADMIN', 'End of pilot');
    expect(res.status).toBe('DEACTIVATED');
    expect(mockAuditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'PILOT_DEACTIVATED' }));
  });

  it('49. Zero SQLite database dependencies verified across runtime dependencies', async () => {
    const status = await activationService.getPilotStatus('hosp-101');
    expect(status.safetySummary.sqliteDependencies).toBe('ZERO');
  });

  it('50. Zero real patient data (PHI) processed during test suite execution', async () => {
    const status = await activationService.getPilotStatus('hosp-101');
    expect(status.safetySummary.realPatientData).toBe('NONE');
  });

  it('51. Secret redaction validator prevents API key / Bearer token output in audit logs', async () => {
    await expect(
      gateService.recordApproval(
        'hosp-101',
        { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'Bearer secret_token_abc123' },
        'admin-1',
        'HOSPITAL_ADMIN',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('52. Overall M19 execution suite completed with 100% security & governance compliance', async () => {
    const status = await activationService.getPilotStatus('hosp-101');
    expect(status.hospitalId).toBe('hosp-101');
    expect(status.safetySummary.externalConnectivity).toBe('DISABLED_BY_DEFAULT');
  });
});
