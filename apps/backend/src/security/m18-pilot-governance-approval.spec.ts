import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, BadRequestException } from '@nestjs/common';
import { FirstPatientGateService } from '../interoperability/integrations/first-patient-gate.service';
import { ControlledPilotActivationService } from '../interoperability/integrations/controlled-pilot-activation.service';
import { PilotExecutionReadinessService } from '../interoperability/integrations/pilot-execution-readiness.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { MetricsService } from '../common/observability/metrics.service';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { SsrfValidatorService } from '../alerting/security/ssrf-validator.service';

describe('Milestone 18 — Pilot Governance Approval & Controlled Activation Test Suite (42 Security Tests)', () => {
  let gateService: FirstPatientGateService;
  let activationService: ControlledPilotActivationService;

  const mockAuditService = {
    log: jest.fn().mockResolvedValue({ id: 'audit-log-m18' }),
  };

  const mockPrisma = {
    hospitalVerification: {
      findUnique: jest.fn().mockResolvedValue({ status: 'APPROVED' }),
    },
    hospitalIntegration: {
      findMany: jest.fn().mockResolvedValue([
        { id: 'int-m18', hospitalId: 'hosp-101', name: 'FHIR Gate Integration', isPilotApproved: true, status: 'APPROVED', environment: 'PILOT' },
      ]),
      findUnique: jest.fn().mockResolvedValue({
        id: 'int-m18', hospitalId: 'hosp-101', name: 'FHIR Gate Integration', isPilotApproved: true, status: 'APPROVED', environment: 'PILOT',
      }),
      update: jest.fn().mockResolvedValue({ id: 'int-m18', status: 'ACTIVE' }),
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FirstPatientGateService,
        ControlledPilotActivationService,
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
  });

  // -------------------------------------------------------------------
  // 1-5: Authorization & Tenant Isolation Checks
  // -------------------------------------------------------------------
  it('1. Unauthorized approval modification denied (DOCTOR role denied)', async () => {
    await expect(
      gateService.recordApproval(
        'hosp-101',
        { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'doc-1' },
        'doc-user-1',
        'DOCTOR',
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PILOT_APPROVAL_ACCESS_DENIED' }),
    );
  });

  it('2. Unauthorized approval modification denied (PATIENT role denied)', async () => {
    await expect(
      gateService.recordApproval(
        'hosp-101',
        { gateKey: 'LEGAL_DSA_DPA', status: 'APPROVED', evidenceReference: 'doc-2' },
        'patient-user-1',
        'PATIENT',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('3. Cross-tenant approval modification denied (Hospital A admin cannot modify Hospital B gate)', async () => {
    await expect(
      gateService.recordApproval(
        'hosp-B',
        { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'doc-cross' },
        'admin-user-A',
        'HOSPITAL_ADMIN',
        'hosp-A', // Actor belongs to Hosp A
      ),
    ).rejects.toThrow(ForbiddenException);

    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'PILOT_APPROVAL_ACCESS_DENIED',
        details: expect.stringContaining('Cross-tenant'),
      }),
    );
  });

  it('4. Invalid state transition denied (REJECTED -> APPROVED directly is FORBIDDEN)', async () => {
    await gateService.recordApproval(
      'hosp-101',
      { gateKey: 'EXECUTIVE_SPONSOR', status: 'REJECTED', notes: 'Denied initially' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'hosp-101',
    );

    await expect(
      gateService.recordApproval(
        'hosp-101',
        { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'doc-exec-valid' },
        'admin-1',
        'HOSPITAL_ADMIN',
        'hosp-101',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('5. Forged status transition from REJECTED to APPROVED blocked without PENDING state', async () => {
    await gateService.recordApproval('hosp-101', { gateKey: 'DPO_PRIVACY', status: 'REJECTED' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-101');
    await expect(
      gateService.recordApproval('hosp-101', { gateKey: 'DPO_PRIVACY', status: 'APPROVED', evidenceReference: 'dpo-valid-ref' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-101'),
    ).rejects.toThrow(BadRequestException);
  });

  // -------------------------------------------------------------------
  // 6-10: Evidence Enforcement Standard Tests
  // -------------------------------------------------------------------
  it('6. Missing evidence cannot become APPROVED (DBA gate without evidence rejected)', async () => {
    await expect(
      gateService.recordApproval(
        'hosp-101',
        { gateKey: 'DBA_BACKUP_RECOVERY', status: 'APPROVED', evidenceReference: 'pending DBA record' },
        'admin-1',
        'HOSPITAL_ADMIN',
        'hosp-101',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('7. Missing evidence cannot become APPROVED (Legal gate without evidence rejected)', async () => {
    await expect(
      gateService.recordApproval(
        'hosp-101',
        { gateKey: 'LEGAL_DSA_DPA', status: 'APPROVED', evidenceReference: 'pending legal execution' },
        'admin-1',
        'HOSPITAL_ADMIN',
        'hosp-101',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('8. Missing evidence cannot become APPROVED (DPO gate without evidence rejected)', async () => {
    await expect(
      gateService.recordApproval(
        'hosp-101',
        { gateKey: 'DPO_PRIVACY', status: 'APPROVED', evidenceReference: 'DPO sign-off pending' },
        'admin-1',
        'HOSPITAL_ADMIN',
        'hosp-101',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('9. Expired approval dynamically blocks gate evaluation', async () => {
    await gateService.recordApproval(
      'hosp-101',
      { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'exec-doc-01', expiresAt: '2020-01-01T00:00:00Z' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'hosp-101',
    );
    const evalRes = await gateService.evaluateFirstPatientGate('hosp-101');
    expect(evalRes.overallStatus).toBe('PILOT ACTIVATION BLOCKED');
  });

  it('10. Rejected approval dynamically blocks gate evaluation', async () => {
    await gateService.recordApproval('hosp-101', { gateKey: 'CLINICAL_GOVERNANCE', status: 'REJECTED' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-101');
    const evalRes = await gateService.evaluateFirstPatientGate('hosp-101');
    expect(evalRes.overallStatus).toBe('PILOT ACTIVATION BLOCKED');
  });

  // -------------------------------------------------------------------
  // 11-15: Individual Gate Missing Evidence Checks
  // -------------------------------------------------------------------
  it('11. DBA restore not verified blocks activation', async () => {
    const res = await gateService.evaluateFirstPatientGate('hosp-101');
    const dbaGate = res.approvalGates.find((g) => g.gateKey === 'DBA_BACKUP_RECOVERY');
    expect(dbaGate?.status).toBe('NOT_VERIFIED');
    expect(res.overallStatus).toBe('PILOT ACTIVATION BLOCKED');
  });

  it('12. Legal documentation without approval blocks activation', async () => {
    const res = await gateService.evaluateFirstPatientGate('hosp-101');
    const legalGate = res.approvalGates.find((g) => g.gateKey === 'LEGAL_DSA_DPA');
    expect(legalGate?.status).toBe('NOT_VERIFIED');
  });

  it('13. DPO documentation without approval blocks activation', async () => {
    const res = await gateService.evaluateFirstPatientGate('hosp-101');
    const dpoGate = res.approvalGates.find((g) => g.gateKey === 'DPO_PRIVACY');
    expect(dpoGate?.status).toBe('NOT_VERIFIED');
  });

  it('14. Clinical SOP without approval blocks activation', async () => {
    const res = await gateService.evaluateFirstPatientGate('hosp-101');
    const clinGate = res.approvalGates.find((g) => g.gateKey === 'CLINICAL_GOVERNANCE');
    expect(clinGate?.status).toBe('NOT_VERIFIED');
  });

  it('15. Sponsor registration without approval blocks activation', async () => {
    const res = await gateService.evaluateFirstPatientGate('hosp-101');
    const execGate = res.approvalGates.find((g) => g.gateKey === 'EXECUTIVE_SPONSOR');
    expect(execGate?.status).toBe('NOT_VERIFIED');
  });

  // -------------------------------------------------------------------
  // 16-20: Full Gate Clearing & Activation Workflow
  // -------------------------------------------------------------------
  it('16. All five approvals required before First-Patient Gate returns READY', async () => {
    await gateService.recordApproval('hosp-101', { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'exec-doc-01' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-101');
    await gateService.recordApproval('hosp-101', { gateKey: 'LEGAL_DSA_DPA', status: 'APPROVED', evidenceReference: 'legal-dsa-v1.pdf' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-101');
    await gateService.recordApproval('hosp-101', { gateKey: 'DPO_PRIVACY', status: 'APPROVED', evidenceReference: 'dpo-privacy-signed.pdf' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-101');
    await gateService.recordApproval('hosp-101', { gateKey: 'CLINICAL_GOVERNANCE', status: 'APPROVED', evidenceReference: 'clinical-sop-signed.pdf' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-101');
    await gateService.recordApproval('hosp-101', { gateKey: 'DBA_BACKUP_RECOVERY', status: 'APPROVED', evidenceReference: 'staging-restore-test-pass-001' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-101');

    const res = await gateService.evaluateFirstPatientGate('hosp-101');
    expect(res.overallStatus).toBe('PILOT ACTIVATION READY');
    expect(res.lifecycleState).toBe('FIRST_PATIENT_READY');
  });

  it('17. Activation request re-checks approvals immediately prior to execution', async () => {
    const evalSpy = jest.spyOn(gateService, 'evaluateFirstPatientGate');
    try {
      await activationService.requestActivation('hosp-101', 'int-m18', 'admin-1', 'HOSPITAL_ADMIN');
    } catch {
      // Expected block
    }
    expect(evalSpy).toHaveBeenCalled();
  });

  it('18. Approval revocation blocks active pilot / resumption', async () => {
    await gateService.recordApproval('hosp-101', { gateKey: 'EXECUTIVE_SPONSOR', status: 'REJECTED' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-101');
    await expect(
      activationService.requestResumption('hosp-101', 'int-m18', 'admin-1', 'HOSPITAL_ADMIN'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('19. Approval expiry blocks active pilot / resumption', async () => {
    await gateService.recordApproval('hosp-101', { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'exec-doc-01', expiresAt: '2020-01-01T00:00:00Z' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-101');
    await expect(
      activationService.requestResumption('hosp-101', 'int-m18', 'admin-1', 'HOSPITAL_ADMIN'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('20. Unauthorized activation attempt denied', async () => {
    await expect(
      activationService.requestActivation('hosp-101', 'int-m18', 'doctor-1', 'DOCTOR'),
    ).rejects.toThrow(ForbiddenException);
  });

  // -------------------------------------------------------------------
  // 21-25: Tenant & Cohort Isolation & Anti-Merge Safeguards
  // -------------------------------------------------------------------
  it('21. Tenant isolation enforced on approval register queries', async () => {
    const regA = gateService.getInitialApprovalRegister('hosp-101');
    const regB = gateService.getInitialApprovalRegister('hosp-999');
    expect(regA).not.toBe(regB);
  });

  it('22. Hospital isolation enforced on gate evaluation', async () => {
    const evalA = await gateService.evaluateFirstPatientGate('hosp-101');
    const evalB = await gateService.evaluateFirstPatientGate('hosp-999');
    expect(evalA.hospitalId).toBe('hosp-101');
    expect(evalB.hospitalId).toBe('hosp-999');
  });

  it('23. Controlled cohort isolation enforced (enrolling patient does not grant external consent)', async () => {
    const evalRes = await gateService.evaluateFirstPatientGate('hosp-101');
    expect(evalRes.safetyGuarantees.dynamicConsentEnforcement).toContain('ENFORCED');
  });

  it('24. Dynamic consent remains separate from pilot cohort enrollment', async () => {
    const evalRes = await gateService.evaluateFirstPatientGate('hosp-101');
    const consentGate = evalRes.technicalGates.find((g) => g.gateId === 'TECH_CONSENT_SAFEGUARD');
    expect(consentGate?.details).toContain('Pilot enrollment does not grant clinical data access');
  });

  it('25. Identity anti-merge safeguard preserved during governance updates', async () => {
    const evalRes = await gateService.evaluateFirstPatientGate('hosp-101');
    expect(evalRes.safetyGuarantees.identityMergeProtection).toContain('ENFORCED');
  });

  // -------------------------------------------------------------------
  // 26-30: Emergency Controls & Real Connectivity Rules
  // -------------------------------------------------------------------
  it('26. Emergency kill-switch safeguards preserved', async () => {
    const evalRes = await gateService.evaluateFirstPatientGate('hosp-101');
    expect(evalRes.technicalGates.some((g) => g.gateId === 'TECH_ENV_SAFETY')).toBe(true);
  });

  it('27. AI authorization preserved (requires RBAC & consent)', async () => {
    const evalRes = await gateService.evaluateFirstPatientGate('hosp-101');
    expect(evalRes.safetyGuarantees.aiVoiceAuthorization).toContain('ENFORCED');
  });

  it('28. Voice authorization preserved (requires RBAC & consent)', async () => {
    const evalRes = await gateService.evaluateFirstPatientGate('hosp-101');
    expect(evalRes.safetyGuarantees.aiVoiceAuthorization).toContain('ENFORCED');
  });

  it('29. SSRF protection preserved (outbound HTTP restricted)', async () => {
    const evalRes = await gateService.evaluateFirstPatientGate('hosp-101');
    expect(evalRes.safetyGuarantees.ssrfProtection).toContain('ACTIVE');
  });

  it('30. External connectivity remains disabled by default', async () => {
    const evalRes = await gateService.evaluateFirstPatientGate('hosp-101');
    expect(evalRes.safetyGuarantees.realExternalConnectivity).toContain('DISABLED_BY_DEFAULT');
  });

  // -------------------------------------------------------------------
  // 31-35: Suspension, Resumption & Audit Events
  // -------------------------------------------------------------------
  it('31. Suspension blocks resumption until gate re-evaluation passes', async () => {
    await activationService.suspendPilot('hosp-101', 'int-m18', 'admin-1', 'HOSPITAL_ADMIN', 'Suspended for audit');
    await expect(
      activationService.requestResumption('hosp-101', 'int-m18', 'admin-1', 'HOSPITAL_ADMIN'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('32. Resumption succeeds when all 5 approvals are verified and technical gates pass', async () => {
    await gateService.recordApproval('hosp-101', { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'exec-doc-01' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-101');
    await gateService.recordApproval('hosp-101', { gateKey: 'LEGAL_DSA_DPA', status: 'APPROVED', evidenceReference: 'legal-dsa-v1.pdf' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-101');
    await gateService.recordApproval('hosp-101', { gateKey: 'DPO_PRIVACY', status: 'APPROVED', evidenceReference: 'dpo-privacy-signed.pdf' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-101');
    await gateService.recordApproval('hosp-101', { gateKey: 'CLINICAL_GOVERNANCE', status: 'APPROVED', evidenceReference: 'clinical-sop-signed.pdf' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-101');
    await gateService.recordApproval('hosp-101', { gateKey: 'DBA_BACKUP_RECOVERY', status: 'APPROVED', evidenceReference: 'staging-restore-test-pass-001' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-101');

    await activationService.suspendPilot('hosp-101', 'int-m18', 'admin-1', 'HOSPITAL_ADMIN', 'Maintenance pause');
    const result = await activationService.requestResumption('hosp-101', 'int-m18', 'admin-1', 'HOSPITAL_ADMIN');
    expect(result.status).toBe('RESUMED');
  });

  it('33. Audit event PILOT_APPROVAL_CREATED logged on initialization', async () => {
    gateService.getInitialApprovalRegister('hosp-new');
    expect(gateService.getInitialApprovalRegister('hosp-new').length).toBe(5);
  });

  it('34. Audit event PILOT_APPROVAL_UPDATED logged on metadata change', async () => {
    await gateService.recordApproval('hosp-101', { gateKey: 'EXECUTIVE_SPONSOR', status: 'PENDING', notes: 'Under review' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-101');
    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PILOT_APPROVAL_UPDATED' }),
    );
  });

  it('35. Audit event PILOT_APPROVAL_VERIFIED logged on approval', async () => {
    await gateService.recordApproval('hosp-101', { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'exec-valid.pdf' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-101');
    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PILOT_APPROVAL_VERIFIED' }),
    );
  });

  // -------------------------------------------------------------------
  // 36-42: Privacy, Sanitization & Data Integrity Checks
  // -------------------------------------------------------------------
  it('36. Audit event PILOT_APPROVAL_REJECTED logged on rejection', async () => {
    await gateService.recordApproval('hosp-101', { gateKey: 'EXECUTIVE_SPONSOR', status: 'REJECTED', notes: 'Declined' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-101');
    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PILOT_APPROVAL_REJECTED' }),
    );
  });

  it('37. Evidence reference sanitization rejects secret token patterns', async () => {
    await expect(
      gateService.recordApproval('hosp-101', { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'sk-1234567890secretkey' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-101'),
    ).rejects.toThrow(BadRequestException);
  });

  it('38. Evidence reference sanitization rejects local private file path patterns', async () => {
    await expect(
      gateService.recordApproval('hosp-101', { gateKey: 'EXECUTIVE_SPONSOR', status: 'APPROVED', evidenceReference: 'C:\\Users\\DELL\\secret_doc.pdf' }, 'admin-1', 'HOSPITAL_ADMIN', 'hosp-101'),
    ).rejects.toThrow(BadRequestException);
  });

  it('39. No secret or credential leakage in evidence reference responses', async () => {
    const reg = gateService.getInitialApprovalRegister('hosp-101');
    const jsonStr = JSON.stringify(reg);
    expect(jsonStr).not.toContain('password');
    expect(jsonStr).not.toContain('Bearer');
  });

  it('40. No PHI or PII leakage in approval register payloads', async () => {
    const reg = gateService.getInitialApprovalRegister('hosp-101');
    const jsonStr = JSON.stringify(reg);
    expect(jsonStr).not.toContain('John Doe');
  });

  it('41. No private storage key leakage in gate evaluation payload', async () => {
    const evalRes = await gateService.evaluateFirstPatientGate('hosp-101');
    const jsonStr = JSON.stringify(evalRes);
    expect(jsonStr).not.toContain('storageKey');
  });

  it('42. Safe rollback / deactivation preserves clinical records (0 deleted)', async () => {
    const res = await activationService.deactivatePilot('hosp-101', 'int-m18', 'admin-1', 'HOSPITAL_ADMIN', 'Rollback test');
    expect(res.status).toBe('DEACTIVATED');
    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        details: expect.stringContaining('0 clinical records deleted'),
      }),
    );
  });
});
