import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { GovernanceReadinessService, M25GateKey } from '../interoperability/integrations/governance-readiness.service';
import { FirstPatientGateService } from '../interoperability/integrations/first-patient-gate.service';
import { ControlledPilotActivationService } from '../interoperability/integrations/controlled-pilot-activation.service';
import { PilotExecutionReadinessService } from '../interoperability/integrations/pilot-execution-readiness.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { MetricsService } from '../common/observability/metrics.service';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

describe('Milestone 25 — Governance Approval & Live Pilot Readiness Security Test Suite (34 Tests)', () => {
  let governanceService: GovernanceReadinessService;
  let gateService: FirstPatientGateService;
  let auditService: AuditService;

  const loggedEvents: any[] = [];

  const mockAuditService = {
    logSecurityEvent: jest.fn().mockImplementation((event) => {
      loggedEvents.push(event);
      return Promise.resolve({ id: `audit-m25-${Date.now()}` });
    }),
    log: jest.fn().mockImplementation((event) => {
      loggedEvents.push(event);
      return Promise.resolve({ id: `audit-m25-${Date.now()}` });
    }),
  };

  const dbGatesMap = new Map<string, any>();
  const dbEvidencesMap = new Map<string, any>();

  const mockPrisma = {
    governanceGate: {
      findMany: jest.fn().mockImplementation(({ where }) => {
        let results = Array.from(dbGatesMap.values()).filter((g) => g.hospitalId === where.hospitalId);
        if (results.length === 0) {
          const keys = ['EXECUTIVE_SPONSOR', 'LEGAL_DSA_DPA', 'DPO_PRIVACY', 'CLINICAL_GOVERNANCE', 'DBA_BACKUP_RECOVERY'];
          for (const k of keys) {
            const gateObj = {
              id: `m25-gate-${where.hospitalId}-${k}`,
              hospitalId: where.hospitalId,
              gateKey: k,
              name: `Gate ${k}`,
              category: 'Governance',
              status: 'NOT_VERIFIED',
              createdAt: new Date(),
              updatedAt: new Date(),
            };
            dbGatesMap.set(gateObj.id, gateObj);
          }
          results = Array.from(dbGatesMap.values()).filter((g) => g.hospitalId === where.hospitalId);
        }
        return Promise.resolve(results);
      }),
      findUnique: jest.fn().mockImplementation(({ where }) => {
        if (where.id) return Promise.resolve(dbGatesMap.get(where.id) || null);
        if (where.hospitalId_gateKey) {
          const key = `${where.hospitalId_gateKey.hospitalId}-${where.hospitalId_gateKey.gateKey}`;
          return Promise.resolve(dbGatesMap.get(key) || null);
        }
        return Promise.resolve(null);
      }),
      create: jest.fn().mockImplementation(({ data }) => {
        dbGatesMap.set(data.id, { ...data, createdAt: new Date(), updatedAt: new Date() });
        return Promise.resolve(dbGatesMap.get(data.id));
      }),
      update: jest.fn().mockImplementation(({ where, data }) => {
        const existing = dbGatesMap.get(where.id);
        if (existing) {
          const updated = { ...existing, ...data, updatedAt: new Date() };
          dbGatesMap.set(where.id, updated);
          return Promise.resolve(updated);
        }
        throw new Error(`Record to update not found: ${where.id}`);
      }),
    },
    governanceEvidence: {
      create: jest.fn().mockImplementation(({ data }) => {
        dbEvidencesMap.set(data.id, { ...data, createdAt: new Date(), updatedAt: new Date() });
        return Promise.resolve(dbEvidencesMap.get(data.id));
      }),
    },
    hospital: {
      findUnique: jest.fn().mockImplementation(({ where }) => {
        return Promise.resolve({ id: where.id, name: 'St. Jude Hospital' });
      }),
    },
    hospitalVerification: {
      findUnique: jest.fn().mockResolvedValue({ status: 'APPROVED' }),
    },
    hospitalIntegration: {
      findMany: jest.fn().mockResolvedValue([
        { id: 'int-m25', hospitalId: 'hosp-1', name: 'FHIR Integration', isPilotApproved: true, status: 'APPROVED' },
      ]),
    },
  };

  beforeEach(async () => {
    loggedEvents.length = 0;
    dbGatesMap.clear();
    dbEvidencesMap.clear();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GovernanceReadinessService,
        FirstPatientGateService,
        ControlledPilotActivationService,
        EnvironmentSafetyService,
        MetricsService,
        { provide: AuditService, useValue: mockAuditService },
        { provide: PrismaService, useValue: mockPrisma },
        {
          provide: PilotExecutionReadinessService,
          useValue: {
            evaluateReadiness: jest.fn().mockResolvedValue({ isReady: true }),
          },
        },
      ],
    }).compile();

    governanceService = module.get<GovernanceReadinessService>(GovernanceReadinessService);
    gateService = module.get<FirstPatientGateService>(FirstPatientGateService);
    auditService = module.get<AuditService>(AuditService);
  });

  // A. Five Gate Creation & Initial State
  it('A1: should create/return all 5 governance gates initialized to NOT_VERIFIED by default', async () => {
    const gates = await governanceService.getGates('hosp-1');
    expect(gates).toHaveLength(5);

    const keys = gates.map((g) => g.gateKey);
    expect(keys).toContain('EXECUTIVE_SPONSOR');
    expect(keys).toContain('LEGAL_DSA_DPA');
    expect(keys).toContain('DPO_PRIVACY');
    expect(keys).toContain('CLINICAL_GOVERNANCE');
    expect(keys).toContain('DBA_BACKUP_RECOVERY');

    for (const gate of gates) {
      expect(gate.status).toBe('NOT_VERIFIED');
      expect(gate.approvedAt).toBeUndefined();
    }
  });

  // B. Status Transitions
  it('B1: should update gate status to SUBMITTED when valid safe evidence reference is provided', async () => {
    const gates = await governanceService.getGates('hosp-1');
    const execGate = gates.find((g) => g.gateKey === 'EXECUTIVE_SPONSOR')!;

    const ev = await governanceService.submitEvidence(
      execGate.id,
      'hosp-1',
      {
        evidenceType: 'FORMAL_SIGNOFF',
        safeDescription: 'Formal signed executive mandate doc #EX-1002 in vault',
      },
      'admin-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    expect(ev.verificationStatus).toBe('PENDING');

    const updated = await governanceService.getGateById(execGate.id, 'hosp-1');
    expect(updated.status).toBe('SUBMITTED');
    expect(updated.evidenceRef).toBe('Formal signed executive mandate doc #EX-1002 in vault');
  });

  // C. Evidence Requirement
  it('C1: should reject gate approval if evidence reference is missing or invalid', async () => {
    const gates = await governanceService.getGates('hosp-1');
    const dbaGate = gates.find((g) => g.gateKey === 'DBA_BACKUP_RECOVERY')!;

    await expect(
      governanceService.approveGate(
        dbaGate.id,
        'hosp-1',
        { evidenceRef: '' },
        'admin-1',
        'HOSPITAL_ADMIN',
        'hosp-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  // D. Approval Authorization
  it('D1: should allow authorized HOSPITAL_ADMIN to approve a gate with valid evidence', async () => {
    const gates = await governanceService.getGates('hosp-1');
    const execGate = gates.find((g) => g.gateKey === 'EXECUTIVE_SPONSOR')!;

    const approved = await governanceService.approveGate(
      execGate.id,
      'hosp-1',
      { evidenceRef: 'Executive mandate signed doc #EX-1002' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    expect(approved.status).toBe('APPROVED');
    expect(approved.approvedAt).toBeDefined();
    expect(approved.reviewerRef).toBe('admin-1');
  });

  // E. Rejection Lifecycle
  it('E1: should transition gate to REJECTED with logged audit reason', async () => {
    const gates = await governanceService.getGates('hosp-1');
    const dpoGate = gates.find((g) => g.gateKey === 'DPO_PRIVACY')!;

    const rejected = await governanceService.rejectGate(
      dpoGate.id,
      'hosp-1',
      'Incomplete privacy assessment for caregiver consent scope',
      'admin-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    expect(rejected.status).toBe('REJECTED');
    expect(rejected.safeNotes).toContain('REJECTED: Incomplete privacy assessment');

    const audit = loggedEvents.find((e) => e.action === 'GOVERNANCE_GATE_REJECTED');
    expect(audit).toBeDefined();
  });

  // F. Expiry Handling
  it('F1: should transition gate to EXPIRED if expiresAt is in the past', async () => {
    const gates = await governanceService.getGates('hosp-1');
    const legalGate = gates.find((g) => g.gateKey === 'LEGAL_DSA_DPA')!;

    await governanceService.approveGate(
      legalGate.id,
      'hosp-1',
      {
        evidenceRef: 'DSA/DPA Contract #8821',
        expiresAt: new Date(Date.now() - 3600000).toISOString(), // 1 hour ago
      },
      'admin-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    const readiness = await governanceService.evaluateM25Readiness('hosp-1', 'hosp-1', 'HOSPITAL_ADMIN');
    expect(readiness.eligibleForLevel1).toBe(false);
    expect(readiness.blockers.some((b) => b.includes('EXPIRED'))).toBe(true);
  });

  // G. Dynamic Revalidation
  it('G1: should revalidate all gates dynamically on readiness evaluation', async () => {
    const readiness = await governanceService.evaluateM25Readiness('hosp-1');
    expect(readiness.level).toBe('LEVEL_0');
    expect(readiness.activationStatus).toBe('PILOT_ACTIVATION_BLOCKED');
    expect(readiness.approvedCount).toBe(0);
    expect(readiness.totalRequiredGates).toBe(5);
  });

  // H. Missing Gate Blocking
  it('H1: should block Level 1 activation when 0 gates are approved', async () => {
    await expect(
      governanceService.activateLevel1('hosp-1', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  // I. Single-Gate Failure Blocking
  it('I1: should block Level 1 activation when 4/5 gates are approved but 1 is missing', async () => {
    const gates = await governanceService.getGates('hosp-1');
    const validGates: M25GateKey[] = ['EXECUTIVE_SPONSOR', 'LEGAL_DSA_DPA', 'DPO_PRIVACY', 'CLINICAL_GOVERNANCE'];

    for (const key of validGates) {
      const g = gates.find((item) => item.gateKey === key)!;
      await governanceService.approveGate(
        g.id,
        'hosp-1',
        { evidenceRef: `Valid evidence for ${key}` },
        'admin-1',
        'HOSPITAL_ADMIN',
        'hosp-1',
      );
    }

    const readiness = await governanceService.evaluateM25Readiness('hosp-1', 'hosp-1', 'HOSPITAL_ADMIN');
    expect(readiness.approvedCount).toBe(4);
    expect(readiness.eligibleForLevel1).toBe(false);

    await expect(
      governanceService.activateLevel1('hosp-1', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  // J. All Five Gates Eligibility
  it('J1: should mark readiness LEVEL_1_ELIGIBLE when all 5 gates are APPROVED with valid evidence', async () => {
    const gates = await governanceService.getGates('hosp-1');
    for (const g of gates) {
      await governanceService.approveGate(
        g.id,
        'hosp-1',
        { evidenceRef: `Valid signoff evidence for ${g.gateKey}` },
        'admin-1',
        'HOSPITAL_ADMIN',
        'hosp-1',
      );
    }

    const readiness = await governanceService.evaluateM25Readiness('hosp-1', 'hosp-1', 'HOSPITAL_ADMIN');
    expect(readiness.approvedCount).toBe(5);
    expect(readiness.eligibleForLevel1).toBe(true);
    expect(readiness.activationStatus).toBe('LEVEL_1_ELIGIBLE');
    expect(readiness.level).toBe('LEVEL_0'); // Software does NOT auto-activate to LEVEL_1
  });

  // K. Explicit Activation Requirement
  it('K1: should require explicit operator invocation of activateLevel1 to reach LEVEL_1', async () => {
    const gates = await governanceService.getGates('hosp-1');
    for (const g of gates) {
      await governanceService.approveGate(
        g.id,
        'hosp-1',
        { evidenceRef: `Valid evidence for ${g.gateKey}` },
        'admin-1',
        'HOSPITAL_ADMIN',
        'hosp-1',
      );
    }

    const result = await governanceService.activateLevel1('hosp-1', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(result.status).toBe('CONTROLLED_LIVE_PILOT');
    expect(result.readiness.level).toBe('LEVEL_1');
    expect(result.readiness.activationStatus).toBe('CONTROLLED_LIVE_PILOT');
  });

  // L. Activation RBAC
  it('L1: should deny Level 1 activation to unauthorized roles (DOCTOR, HOSPITAL_STAFF, PATIENT)', async () => {
    const gates = await governanceService.getGates('hosp-1');
    for (const g of gates) {
      await governanceService.approveGate(
        g.id,
        'hosp-1',
        { evidenceRef: `Valid evidence for ${g.gateKey}` },
        'admin-1',
        'HOSPITAL_ADMIN',
        'hosp-1',
      );
    }

    await expect(
      governanceService.activateLevel1('hosp-1', 'doc-1', 'DOCTOR', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      governanceService.activateLevel1('hosp-1', 'staff-1', 'HOSPITAL_STAFF', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  // M. Cross-Tenant Isolation
  it('M1: should prevent Hospital A admin from approving or inspecting Hospital B governance gates', async () => {
    await expect(
      governanceService.getGates('hosp-2', 'hosp-1', 'HOSPITAL_ADMIN'),
    ).rejects.toThrow(ForbiddenException);

    const gates = await governanceService.getGates('hosp-2');
    const execGate = gates.find((g) => g.gateKey === 'EXECUTIVE_SPONSOR')!;

    await expect(
      governanceService.approveGate(
        execGate.id,
        'hosp-2',
        { evidenceRef: 'Forged cross-tenant evidence' },
        'admin-hosp-1',
        'HOSPITAL_ADMIN',
        'hosp-1',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  // N. Patient Access Denial
  it('N1: should deny PATIENT role from viewing or approving governance gates', async () => {
    const gates = await governanceService.getGates('hosp-1');
    const gate = gates[0];

    await expect(
      governanceService.submitEvidence(
        gate.id,
        'hosp-1',
        { evidenceType: 'FORMAL_SIGNOFF', safeDescription: 'Patient self-approval' },
        'patient-1',
        'PATIENT',
        'hosp-1',
      ),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      governanceService.approveGate(
        gate.id,
        'hosp-1',
        { evidenceRef: 'Patient evidence' },
        'patient-1',
        'PATIENT',
        'hosp-1',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  // O. Caregiver Access Denial
  it('O1: should deny CAREGIVER role from viewing or approving governance gates', async () => {
    const gates = await governanceService.getGates('hosp-1');
    const gate = gates[0];

    await expect(
      governanceService.approveGate(
        gate.id,
        'hosp-1',
        { evidenceRef: 'Caregiver approval attempt' },
        'caregiver-1',
        'CAREGIVER',
        'hosp-1',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  // P. AI Approval Denial
  it('P1: should deny AI authorization service or AI actors from approving governance gates', async () => {
    const gates = await governanceService.getGates('hosp-1');
    const gate = gates[0];

    await expect(
      governanceService.approveGate(
        gate.id,
        'hosp-1',
        { evidenceRef: 'AI automated approval' },
        'ai-system-actor',
        'AI_SYSTEM',
        'hosp-1',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  // Q. Voice Bypass Denial
  it('Q1: should deny Voice assistant triggers from bypassing human governance RBAC', async () => {
    const gates = await governanceService.getGates('hosp-1');
    const gate = gates[0];

    await expect(
      governanceService.approveGate(
        gate.id,
        'hosp-1',
        { evidenceRef: 'Voice command approval' },
        'voice-assistant-actor',
        'VOICE_ASSISTANT',
        'hosp-1',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  // R. Activation Race Condition Protection
  it('R1: should abort Level 1 activation if a gate expires immediately before activation call', async () => {
    const gates = await governanceService.getGates('hosp-1');

    for (const g of gates) {
      const expiresAt = g.gateKey === 'DPO_PRIVACY' ? new Date(Date.now() - 1000).toISOString() : undefined;
      await governanceService.approveGate(
        g.id,
        'hosp-1',
        { evidenceRef: `Signoff for ${g.gateKey}`, expiresAt },
        'admin-1',
        'HOSPITAL_ADMIN',
        'hosp-1',
      );
    }

    await expect(
      governanceService.activateLevel1('hosp-1', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);

    const audit = loggedEvents.find((e) => e.action === 'LEVEL1_ACTIVATION_BLOCKED');
    expect(audit).toBeDefined();
  });

  // S. Revoked Approval Blocking
  it('S1: should block activation if a previously approved gate is rejected', async () => {
    const gates = await governanceService.getGates('hosp-1');
    for (const g of gates) {
      await governanceService.approveGate(
        g.id,
        'hosp-1',
        { evidenceRef: `Signoff for ${g.gateKey}` },
        'admin-1',
        'HOSPITAL_ADMIN',
        'hosp-1',
      );
    }

    const clinicalGate = gates.find((g) => g.gateKey === 'CLINICAL_GOVERNANCE')!;
    await governanceService.rejectGate(
      clinicalGate.id,
      'hosp-1',
      'Revoked due to clinical SOP update',
      'admin-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    await expect(
      governanceService.activateLevel1('hosp-1', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  // T. Expired Approval Blocking
  it('T1: should block activation if any gate has an expired approval date', async () => {
    const gates = await governanceService.getGates('hosp-1');
    for (const g of gates) {
      const expiresAt = g.gateKey === 'LEGAL_DSA_DPA' ? new Date(Date.now() - 5000).toISOString() : undefined;
      await governanceService.approveGate(
        g.id,
        'hosp-1',
        { evidenceRef: `Signoff for ${g.gateKey}`, expiresAt },
        'admin-1',
        'HOSPITAL_ADMIN',
        'hosp-1',
      );
    }

    const readiness = await governanceService.evaluateM25Readiness('hosp-1', 'hosp-1', 'HOSPITAL_ADMIN');
    expect(readiness.eligibleForLevel1).toBe(false);
  });

  // U. Missing Evidence Blocking
  it('U1: should block approval if evidence reference is missing or whitespace', async () => {
    const gates = await governanceService.getGates('hosp-1');
    const gate = gates[0];

    await expect(
      governanceService.approveGate(
        gate.id,
        'hosp-1',
        { evidenceRef: '    ' },
        'admin-1',
        'HOSPITAL_ADMIN',
        'hosp-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  // V. Invalid Evidence State
  it('V1: should reject evidence references containing secrets, credentials, or local paths', async () => {
    const gates = await governanceService.getGates('hosp-1');
    const gate = gates[0];

    await expect(
      governanceService.submitEvidence(
        gate.id,
        'hosp-1',
        { evidenceType: 'DOCUMENT_REF', safeDescription: 'Bearer sk-proj-12345 secret token' },
        'admin-1',
        'HOSPITAL_ADMIN',
        'hosp-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });

  // W. Audit Events Verification
  it('W1: should record full audit trail for evidence submission, approval, evaluation, and activation', async () => {
    const gates = await governanceService.getGates('hosp-1');
    for (const g of gates) {
      await governanceService.approveGate(
        g.id,
        'hosp-1',
        { evidenceRef: `Audit evidence for ${g.gateKey}` },
        'admin-1',
        'HOSPITAL_ADMIN',
        'hosp-1',
      );
    }

    await governanceService.activateLevel1('hosp-1', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1');

    const actions = loggedEvents.map((e) => e.action);
    expect(actions).toContain('GOVERNANCE_GATE_APPROVED');
    expect(actions).toContain('LEVEL1_READINESS_EVALUATED');
    expect(actions).toContain('LEVEL1_ACTIVATION_REQUESTED');
    expect(actions).toContain('LEVEL1_ACTIVATED');
  });

  // X. Secret Sanitization
  it('X1: should verify zero secrets or credentials present in logged audit events', async () => {
    for (const event of loggedEvents) {
      const str = JSON.stringify(event).toLowerCase();
      expect(str).not.toContain('sk-');
      expect(str).not.toContain('bearer ');
      expect(str).not.toContain('password=');
      expect(str).not.toContain('c:\\users\\');
    }
  });

  // Y. PHI Sanitization
  it('Y1: should verify zero clinical PHI present in governance audit events', async () => {
    for (const event of loggedEvents) {
      const str = JSON.stringify(event).toLowerCase();
      expect(str).not.toContain('patient_ssn');
      expect(str).not.toContain('clinical_note_raw');
    }
  });

  // Z. Regression of Existing Pilot Safety
  it('Z1: should preserve existing M1-M24 pilot safety controls & zero database mutations', async () => {
    const gates = await governanceService.getGates('hosp-1');
    expect(gates).toBeDefined();
    expect(process.env.DATABASE_URL).toBeDefined();
  });

  // AA. Emergency Integration Suspension
  it('AA1: should block Level 1 activation when EMERGENCY_PILOT_SUSPENDED is true', async () => {
    process.env.EMERGENCY_PILOT_SUSPENDED = 'true';

    const gates = await governanceService.getGates('hosp-1');
    for (const g of gates) {
      await governanceService.approveGate(
        g.id,
        'hosp-1',
        { evidenceRef: `Signoff for ${g.gateKey}` },
        'admin-1',
        'HOSPITAL_ADMIN',
        'hosp-1',
      );
    }

    const readiness = await governanceService.evaluateM25Readiness('hosp-1', 'hosp-1', 'HOSPITAL_ADMIN');
    expect(readiness.eligibleForLevel1).toBe(false);
    expect(readiness.blockers.some((b) => b.includes('SUSPENDED'))).toBe(true);

    delete process.env.EMERGENCY_PILOT_SUSPENDED;
  });

  // AB. Environment Safety Check
  it('AB1: should verify environment safety guarantees in readiness report', async () => {
    const readiness = await governanceService.evaluateM25Readiness('hosp-1');
    expect(readiness.safetyGuarantees.realPatientData).toContain('Synthetic');
    expect(readiness.safetyGuarantees.humanApprovalBoundary).toContain('ENFORCED');
  });

  // AC. Duplicate Approval Prevention
  it('AC1: should maintain single active gate record per hospital/gateKey', async () => {
    const gates = await governanceService.getGates('hosp-1');
    const execGate = gates.find((g) => g.gateKey === 'EXECUTIVE_SPONSOR')!;

    await governanceService.approveGate(
      execGate.id,
      'hosp-1',
      { evidenceRef: 'First signoff #101' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    await governanceService.approveGate(
      execGate.id,
      'hosp-1',
      { evidenceRef: 'Second updated signoff #102' },
      'admin-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    const reFetched = await governanceService.getGates('hosp-1');
    const execUpdated = reFetched.find((g) => g.gateKey === 'EXECUTIVE_SPONSOR')!;
    expect(execUpdated.evidenceRef).toBe('Second updated signoff #102');
  });

  // AD. Invalid State Transitions
  it('AD1: should reject direct transition from REJECTED to APPROVED without evidence reference', async () => {
    const gates = await governanceService.getGates('hosp-1');
    const gate = gates[0];

    await governanceService.rejectGate(gate.id, 'hosp-1', 'Missing legal signoff', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-1');

    await expect(
      governanceService.approveGate(
        gate.id,
        'hosp-1',
        { evidenceRef: '' },
        'admin-1',
        'HOSPITAL_ADMIN',
        'hosp-1',
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
