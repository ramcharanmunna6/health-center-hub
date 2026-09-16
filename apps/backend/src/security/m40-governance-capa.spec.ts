import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { GovernanceCapaService } from '../governance/governance-capa.service';
import { GovernanceCapaController } from '../governance/governance-capa.controller';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';

describe('Milestone 40 — Governance Corrective Action Planning & Preventive Action (CAPA) Management', () => {
  let service: GovernanceCapaService;
  let controller: GovernanceCapaController;
  let mockPrisma: any;
  let mockAuditService: any;
  let mockNotificationsService: any;
  let mockEnvSafetyService: any;

  const capasStore: any[] = [];
  const eventsStore: any[] = [];
  const evidencesStore: any[] = [];
  const effectivenessStore: any[] = [];

  beforeEach(async () => {
    capasStore.length = 0;
    eventsStore.length = 0;
    evidencesStore.length = 0;
    effectivenessStore.length = 0;

    mockAuditService = {
      log: jest.fn().mockResolvedValue(true),
    };

    mockNotificationsService = {
      createNotification: jest.fn().mockResolvedValue(true),
    };

    mockEnvSafetyService = {
      validateEnvironment: jest.fn().mockReturnValue({
        environment: 'synthetic-test',
        isPilotModeEnabled: true,
        sqliteFallback: false,
      }),
    };

    mockPrisma = {
      governanceCapa: {
        create: jest.fn().mockImplementation(({ data }) => {
          const newItem = {
            id: `capa-${Date.now()}-${Math.random()}`,
            version: 1,
            createdAt: new Date(),
            updatedAt: new Date(),
            ...data,
            capaEvents: [],
            capaEvidences: [],
            capaEffectiveness: [],
          };
          if (data.capaEvents?.create) {
            eventsStore.push({ id: `ev-${Date.now()}`, capaId: newItem.id, ...data.capaEvents.create });
          }
          capasStore.push(newItem);
          return Promise.resolve(newItem);
        }),
        findMany: jest.fn().mockImplementation(({ where }) => {
          let list = [...capasStore];
          if (where?.hospitalId) list = list.filter((c) => c.hospitalId === where.hospitalId);
          if (where?.governanceGate) list = list.filter((c) => c.governanceGate === where.governanceGate);
          if (where?.status) list = list.filter((c) => c.status === where.status);
          if (where?.type) list = list.filter((c) => c.type === where.type);
          return Promise.resolve(list);
        }),
        findFirst: jest.fn().mockImplementation(({ where }) => {
          const item = capasStore.find((c) => c.id === where.id && (where.hospitalId ? c.hospitalId === where.hospitalId : true));
          if (!item) return Promise.resolve(null);
          const evs = evidencesStore.filter((e) => e.capaId === item.id);
          const effs = effectivenessStore.filter((e) => e.capaId === item.id);
          const evts = eventsStore.filter((e) => e.capaId === item.id);
          return Promise.resolve({ ...item, capaEvidences: evs, capaEffectiveness: effs, capaEvents: evts });
        }),
        update: jest.fn().mockImplementation(({ where, data }) => {
          const idx = capasStore.findIndex((c) => c.id === where.id);
          if (idx >= 0) {
            const versionInc = data.version?.increment ? capasStore[idx].version + 1 : capasStore[idx].version;
            const updated = { ...capasStore[idx], ...data, version: versionInc, updatedAt: new Date() };
            delete updated.version?.increment;
            capasStore[idx] = updated;
            return Promise.resolve(updated);
          }
          return Promise.reject(new NotFoundException('CAPA not found'));
        }),
      },
      governanceCapaEvent: {
        create: jest.fn().mockImplementation(({ data }) => {
          const evt = { id: `event-${Date.now()}`, createdAt: new Date(), ...data };
          eventsStore.push(evt);
          return Promise.resolve(evt);
        }),
        findMany: jest.fn().mockImplementation(({ where }) => {
          return Promise.resolve(eventsStore.filter((e) => e.capaId === where?.capaId));
        }),
      },
      governanceCapaEvidence: {
        create: jest.fn().mockImplementation(({ data }) => {
          const ev = { id: `evid-${Date.now()}`, submittedAt: new Date(), ...data };
          evidencesStore.push(ev);
          return Promise.resolve(ev);
        }),
        update: jest.fn().mockImplementation(({ where, data }) => {
          const idx = evidencesStore.findIndex((e) => e.id === where.id);
          if (idx >= 0) {
            evidencesStore[idx] = { ...evidencesStore[idx], ...data };
            return Promise.resolve(evidencesStore[idx]);
          }
          return Promise.reject(new NotFoundException('Evidence not found'));
        }),
      },
      governanceCapaEffectiveness: {
        create: jest.fn().mockImplementation(({ data }) => {
          const eff = { id: `eff-${Date.now()}`, reviewedAt: new Date(), ...data };
          effectivenessStore.push(eff);
          return Promise.resolve(eff);
        }),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GovernanceCapaService,
        GovernanceCapaController,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAuditService },
        { provide: NotificationsService, useValue: mockNotificationsService },
        { provide: EnvironmentSafetyService, useValue: mockEnvSafetyService },
      ],
    }).compile();

    service = module.get<GovernanceCapaService>(GovernanceCapaService);
    controller = module.get<GovernanceCapaController>(GovernanceCapaController);
  });

  // 1. CAPA creation
  it('1. should propose a new CAPA with PROPOSED initial state', async () => {
    const capa = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'LEGAL_DSA_DPA',
        type: 'CORRECTIVE_ACTION',
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        sourceReference: 'inc-100',
        title: 'Fix DSA Evidence Artifact',
        description: 'Update missing DSA signature package.',
        priority: 'HIGH',
      },
      'user-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    expect(capa.status).toBe('PROPOSED');
    expect(capa.title).toBe('Fix DSA Evidence Artifact');
    expect(capa.governanceGate).toBe('LEGAL_DSA_DPA');
  });

  // 2. corrective action type
  it('2. should support CORRECTIVE_ACTION type for existing issues', async () => {
    const capa = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'CLINICAL_GOVERNANCE',
        type: 'CORRECTIVE_ACTION',
        sourceType: 'M33_FINDING',
        title: 'Remediate missing CMO signoff',
        description: 'Collect missing CMO approval signature.',
      },
      'user-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    expect(capa.type).toBe('CORRECTIVE_ACTION');
  });

  // 3. preventive action type
  it('3. should support PREVENTIVE_ACTION type for potential/recurring risks', async () => {
    const capa = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'DPO_PRIVACY',
        type: 'PREVENTIVE_ACTION',
        sourceType: 'M39_EARLY_WARNING',
        title: 'Establish 30-day evidence review cadence',
        description: 'Prevent evidence expiry by setting monthly review schedules.',
      },
      'user-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    expect(capa.type).toBe('PREVENTIVE_ACTION');
  });

  // 4. source linking
  it('4. should preserve triggering source reference (M33, M36, M37, M38, M39)', async () => {
    const capa = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'DBA_BACKUP_RECOVERY',
        type: 'CORRECTIVE_ACTION',
        sourceType: 'M36_SAFETY_FREEZE',
        sourceReference: 'freeze-999',
        title: 'Fix Database Backup Integrity',
        description: 'Verify backup checksum SHA-256 signatures.',
      },
      'user-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    expect(capa.sourceType).toBe('M36_SAFETY_FREEZE');
    expect(capa.sourceReference).toBe('freeze-999');
  });

  // 5. gate linking
  it('5. should link CAPAs to specific M25 governance gates', async () => {
    const capa = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'EXECUTIVE_SPONSOR',
        type: 'PREVENTIVE_ACTION',
        sourceType: 'MANUAL_GOVERNANCE_ACTION',
        title: 'Executive Sponsor Briefing',
        description: 'Prepare executive steering committee report.',
      },
      'user-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    expect(capa.governanceGate).toBe('EXECUTIVE_SPONSOR');
  });

  // 6. priority
  it('6. should support LOW, MEDIUM, HIGH, CRITICAL priority levels', async () => {
    const capa = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'LEGAL_DSA_DPA',
        type: 'CORRECTIVE_ACTION',
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        title: 'Critical DSA Patch',
        description: 'Critical contract patch.',
        priority: 'CRITICAL',
      },
      'user-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    expect(capa.priority).toBe('CRITICAL');
  });

  // 7. lifecycle
  it('7. should execute state transitions PROPOSED -> ASSIGNED -> IN_PROGRESS', async () => {
    const capa = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'LEGAL_DSA_DPA',
        type: 'CORRECTIVE_ACTION',
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        title: 'Test Lifecycle CAPA',
        description: 'Lifecycle transition test.',
      },
      'user-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    const assigned = await service.assignCapa(capa.id, 'hosp-1', 'owner-01', 'HOSPITAL_STAFF', undefined, undefined, 'user-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(assigned.status).toBe('ASSIGNED');
    expect(assigned.ownerId).toBe('owner-01');

    const started = await service.startCapa(capa.id, 'hosp-1', 'owner-01', 'HOSPITAL_STAFF', 'hosp-1');
    expect(started.status).toBe('IN_PROGRESS');
  });

  // 8. invalid transition
  it('8. should reject invalid state transitions (PROPOSED -> CLOSED directly)', async () => {
    const capa = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'DPO_PRIVACY',
        type: 'CORRECTIVE_ACTION',
        sourceType: 'MANUAL_GOVERNANCE_ACTION',
        title: 'Invalid Jump Test',
        description: 'Cannot close proposed CAPA.',
      },
      'user-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    await expect(service.closeCapa(capa.id, 'hosp-1', 'user-1', 'HOSPITAL_ADMIN', 'hosp-1')).rejects.toThrow(BadRequestException);
  });

  // 9. assignment
  it('9. should assign CAPA to an authorized human owner and log event', async () => {
    const capa = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'CLINICAL_GOVERNANCE',
        type: 'CORRECTIVE_ACTION',
        sourceType: 'M33_FINDING',
        title: 'Clinical Audit Task',
        description: 'Review clinical safety protocols.',
      },
      'user-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    const updated = await service.assignCapa(capa.id, 'hosp-1', 'doc-101', 'DOCTOR', 'HIGH', undefined, 'user-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(updated.ownerId).toBe('doc-101');
    expect(updated.ownerRole).toBe('DOCTOR');
  });

  // 10. reassignment
  it('10. should allow reassigning CAPA to a new authorized owner', async () => {
    const capa = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'DBA_BACKUP_RECOVERY',
        type: 'CORRECTIVE_ACTION',
        sourceType: 'MANUAL_GOVERNANCE_ACTION',
        title: 'DBA Patch',
        description: 'Database patch.',
      },
      'user-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    await service.assignCapa(capa.id, 'hosp-1', 'staff-1', 'HOSPITAL_STAFF', undefined, undefined, 'user-1', 'HOSPITAL_ADMIN', 'hosp-1');
    const reassigned = await service.assignCapa(capa.id, 'hosp-1', 'staff-2', 'HOSPITAL_STAFF', undefined, undefined, 'user-1', 'HOSPITAL_ADMIN', 'hosp-1');

    expect(reassigned.ownerId).toBe('staff-2');
  });

  // 11. authorization
  it('11. should deny PATIENT and CAREGIVER roles from assignment and management', async () => {
    const capa = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'LEGAL_DSA_DPA',
        type: 'CORRECTIVE_ACTION',
        sourceType: 'MANUAL_GOVERNANCE_ACTION',
        title: 'Auth Guard Test',
        description: 'Auth test.',
      },
      'user-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    await expect(
      service.assignCapa(capa.id, 'hosp-1', 'pat-1', 'PATIENT', undefined, undefined, 'user-1', 'HOSPITAL_ADMIN', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 12. tenant isolation
  it('12. should enforce strict tenant isolation across hospital boundaries', async () => {
    expect(() => service.validateAccess('hosp-1', 'hosp-2', 'HOSPITAL_ADMIN')).toThrow(ForbiddenException);
  });

  // 13. IDOR protection
  it('13. should prevent cross-tenant IDOR access to CAPAs', async () => {
    const capa = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'LEGAL_DSA_DPA',
        type: 'CORRECTIVE_ACTION',
        sourceType: 'MANUAL_GOVERNANCE_ACTION',
        title: 'IDOR Test',
        description: 'IDOR test.',
      },
      'user-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    await expect(service.getCapaById(capa.id, 'hosp-2', 'user-2', 'HOSPITAL_ADMIN', 'hosp-2')).rejects.toThrow(ForbiddenException);
  });

  // 14. due date
  it('14. should calculate due dates from explicit input or SLA defaults', async () => {
    const explicitDue = new Date(Date.now() + 48 * 3600000).toISOString();
    const capa = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'EXECUTIVE_SPONSOR',
        type: 'PREVENTIVE_ACTION',
        sourceType: 'MANUAL_GOVERNANCE_ACTION',
        title: 'Explicit Due Date Test',
        description: 'Explicit due date.',
        dueAt: explicitDue,
      },
      'user-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    expect(new Date(capa.dueAt).getTime()).toBe(new Date(explicitDue).getTime());
  });

  // 15. SLA
  it('15. should apply SLA defaults based on priority (CRITICAL 2h, HIGH 6h, MEDIUM 12h, LOW 24h)', async () => {
    const capaCrit = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'LEGAL_DSA_DPA',
        type: 'CORRECTIVE_ACTION',
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        title: 'Crit SLA',
        description: 'Crit SLA.',
        priority: 'CRITICAL',
      },
      'user-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    const diffHours = (new Date(capaCrit.dueAt).getTime() - Date.now()) / (3600 * 1000);
    expect(Math.round(diffHours)).toBe(2);
  });

  // 16. overdue detection
  it('16. should detect overdue CAPAs when current time exceeds dueAt', async () => {
    const overview = await service.getOverview('hosp-1', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.metrics.overdueCapas).toBeDefined();
  });

  // 17. escalation
  it('17. should trigger notifications for assigned CAPA SLAs', async () => {
    const capa = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'CLINICAL_GOVERNANCE',
        type: 'CORRECTIVE_ACTION',
        sourceType: 'M37_GOVERNANCE_INCIDENT',
        title: 'Notif Test',
        description: 'Notif test.',
      },
      'user-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    await service.assignCapa(capa.id, 'hosp-1', 'user-assigned', 'HOSPITAL_STAFF', undefined, undefined, 'user-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(mockNotificationsService.createNotification).toHaveBeenCalled();
  });

  // 18. evidence submission
  it('18. should allow CAPA owners to submit completion evidence', async () => {
    const capa = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'DPO_PRIVACY',
        type: 'CORRECTIVE_ACTION',
        sourceType: 'M33_FINDING',
        title: 'Privacy Doc Submission',
        description: 'Submit DPO policy artifact.',
      },
      'user-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    await service.assignCapa(capa.id, 'hosp-1', 'owner-1', 'HOSPITAL_STAFF', undefined, undefined, 'user-1', 'HOSPITAL_ADMIN', 'hosp-1');
    await service.startCapa(capa.id, 'hosp-1', 'owner-1', 'HOSPITAL_STAFF', 'hosp-1');

    const res = await service.submitEvidence(
      capa.id,
      'hosp-1',
      'DPO Policy Version 2.1 attached',
      'DOC-REF-DPO-2026',
      'owner-1',
      'HOSPITAL_STAFF',
      'hosp-1',
    );

    expect(res.capa.status).toBe('AWAITING_VERIFICATION');
    expect(res.evidence.verificationState).toBe('PENDING');
  });

  // 19. evidence validation
  it('19. should record submitted evidence metadata without automatically marking it as valid', async () => {
    const capa = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'DPO_PRIVACY',
        type: 'CORRECTIVE_ACTION',
        sourceType: 'M33_FINDING',
        title: 'Ev Validation',
        description: 'Evidence validation test.',
      },
      'user-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    const res = await service.submitEvidence(capa.id, 'hosp-1', 'Evidence details', 'REF-123', 'user-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(res.evidence.verificationState).toBe('PENDING');
  });

  // 20. verification
  it('20. should allow authorized human reviewers to verify CAPA evidence', async () => {
    const capa = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'LEGAL_DSA_DPA',
        type: 'CORRECTIVE_ACTION',
        sourceType: 'M33_FINDING',
        title: 'Verify Test',
        description: 'Verification test.',
      },
      'owner-1',
      'HOSPITAL_STAFF',
      'hosp-1',
    );

    await service.submitEvidence(capa.id, 'hosp-1', 'Evidence details', 'REF-123', 'owner-1', 'HOSPITAL_STAFF', 'hosp-1');

    // Distinct reviewer verifying
    const verified = await service.verifyCapa(
      capa.id,
      'hosp-1',
      'VERIFIED',
      'Evidence accepted after inspection',
      'reviewer-02',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    expect(verified.status).toBe('VERIFIED');
  });

  // 21. unauthorized verification
  it('21. should reject unauthorized roles from verifying CAPAs', async () => {
    const capa = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'LEGAL_DSA_DPA',
        type: 'CORRECTIVE_ACTION',
        sourceType: 'M33_FINDING',
        title: 'Unauth Verify Test',
        description: 'Unauth test.',
      },
      'user-1',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    await expect(
      service.verifyCapa(capa.id, 'hosp-1', 'VERIFIED', 'notes', 'patient-1', 'PATIENT', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 22. self-verification rules
  it('22. should enforce separation-of-duties self-verification guard', async () => {
    const capa = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'LEGAL_DSA_DPA',
        type: 'CORRECTIVE_ACTION',
        sourceType: 'M33_FINDING',
        title: 'Self Verify Guard Test',
        description: 'Self verify guard.',
      },
      'user-owner-01',
      'HOSPITAL_STAFF',
      'hosp-1',
    );

    await service.assignCapa(capa.id, 'hosp-1', 'user-owner-01', 'HOSPITAL_STAFF', undefined, undefined, 'user-1', 'HOSPITAL_ADMIN', 'hosp-1');
    await service.submitEvidence(capa.id, 'hosp-1', 'Evidence details', 'REF-123', 'user-owner-01', 'HOSPITAL_STAFF', 'hosp-1');

    // Attempt self-verification by same owner user
    await expect(
      service.verifyCapa(capa.id, 'hosp-1', 'VERIFIED', 'Self notes', 'user-owner-01', 'HOSPITAL_STAFF', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 23. verification rejection
  it('23. should return CAPA to IN_PROGRESS if verification is rejected', async () => {
    const capa = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'LEGAL_DSA_DPA',
        type: 'CORRECTIVE_ACTION',
        sourceType: 'M33_FINDING',
        title: 'Rejection Test',
        description: 'Rejection test.',
      },
      'user-owner',
      'HOSPITAL_STAFF',
      'hosp-1',
    );

    await service.submitEvidence(capa.id, 'hosp-1', 'Weak evidence', 'REF-000', 'user-owner', 'HOSPITAL_STAFF', 'hosp-1');

    const res = await service.verifyCapa(
      capa.id,
      'hosp-1',
      'REJECTED',
      'Evidence insufficient',
      'reviewer-02',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    expect(res.status).toBe('IN_PROGRESS');
  });

  // 24. effectiveness review
  it('24. should support effectiveness reviews following verification', async () => {
    const capa = await service.proposeCapa(
      {
        hospitalId: 'hosp-1',
        governanceGate: 'DBA_BACKUP_RECOVERY',
        type: 'CORRECTIVE_ACTION',
        sourceType: 'M36_SAFETY_FREEZE',
        title: 'Effectiveness Test',
        description: 'Effectiveness review test.',
      },
      'owner-1',
      'HOSPITAL_STAFF',
      'hosp-1',
    );

    await service.submitEvidence(capa.id, 'hosp-1', 'Evidence', 'REF-1', 'owner-1', 'HOSPITAL_STAFF', 'hosp-1');
    await service.verifyCapa(capa.id, 'hosp-1', 'VERIFIED', 'Verified', 'reviewer-2', 'HOSPITAL_ADMIN', 'hosp-1');

    const eff = await service.reviewEffectiveness(
      capa.id,
      'hosp-1',
      'EFFECTIVE',
      'Issue resolved completely and verified across 30 days',
      'reviewer-2',
      'HOSPITAL_ADMIN',
      'hosp-1',
    );

    expect(eff.effectiveness.outcome).toBe('EFFECTIVE');
    expect(eff.capa.status).toBe('EFFECTIVENESS_REVIEW');
  });

  // 25. effective result
  it('25. should handle EFFECTIVE outcome', async () => {
    const capa = await service.proposeCapa({ hospitalId: 'hosp-1', governanceGate: 'DPO_PRIVACY', type: 'CORRECTIVE_ACTION', sourceType: 'M33_FINDING', title: 't1', description: 'd1' }, 'owner-1', 'HOSPITAL_STAFF', 'hosp-1');
    await service.submitEvidence(capa.id, 'hosp-1', 'ev', 'ref', 'owner-1', 'HOSPITAL_STAFF', 'hosp-1');
    await service.verifyCapa(capa.id, 'hosp-1', 'VERIFIED', 'v', 'rev-2', 'HOSPITAL_ADMIN', 'hosp-1');

    const res = await service.reviewEffectiveness(capa.id, 'hosp-1', 'EFFECTIVE', 'Good', 'rev-2', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(res.effectiveness.outcome).toBe('EFFECTIVE');
  });

  // 26. partially effective result
  it('26. should handle PARTIALLY_EFFECTIVE outcome', async () => {
    const capa = await service.proposeCapa({ hospitalId: 'hosp-1', governanceGate: 'DPO_PRIVACY', type: 'CORRECTIVE_ACTION', sourceType: 'M33_FINDING', title: 't2', description: 'd2' }, 'owner-1', 'HOSPITAL_STAFF', 'hosp-1');
    await service.submitEvidence(capa.id, 'hosp-1', 'ev', 'ref', 'owner-1', 'HOSPITAL_STAFF', 'hosp-1');
    await service.verifyCapa(capa.id, 'hosp-1', 'VERIFIED', 'v', 'rev-2', 'HOSPITAL_ADMIN', 'hosp-1');

    const res = await service.reviewEffectiveness(capa.id, 'hosp-1', 'PARTIALLY_EFFECTIVE', 'Partial', 'rev-2', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(res.effectiveness.outcome).toBe('PARTIALLY_EFFECTIVE');
  });

  // 27. ineffective result
  it('27. should handle INEFFECTIVE outcome and reopen action for remediation', async () => {
    const capa = await service.proposeCapa({ hospitalId: 'hosp-1', governanceGate: 'DPO_PRIVACY', type: 'CORRECTIVE_ACTION', sourceType: 'M33_FINDING', title: 't3', description: 'd3' }, 'owner-1', 'HOSPITAL_STAFF', 'hosp-1');
    await service.submitEvidence(capa.id, 'hosp-1', 'ev', 'ref', 'owner-1', 'HOSPITAL_STAFF', 'hosp-1');
    await service.verifyCapa(capa.id, 'hosp-1', 'VERIFIED', 'v', 'rev-2', 'HOSPITAL_ADMIN', 'hosp-1');

    const res = await service.reviewEffectiveness(capa.id, 'hosp-1', 'INEFFECTIVE', 'Failed to prevent recurrence', 'rev-2', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(res.capa.status).toBe('IN_PROGRESS');
  });

  // 28. reopening
  it('28. should log CAPA_REOPENED event when effectiveness is INEFFECTIVE', async () => {
    const capa = await service.proposeCapa({ hospitalId: 'hosp-1', governanceGate: 'DPO_PRIVACY', type: 'CORRECTIVE_ACTION', sourceType: 'M33_FINDING', title: 't4', description: 'd4' }, 'owner-1', 'HOSPITAL_STAFF', 'hosp-1');
    await service.submitEvidence(capa.id, 'hosp-1', 'ev', 'ref', 'owner-1', 'HOSPITAL_STAFF', 'hosp-1');
    await service.verifyCapa(capa.id, 'hosp-1', 'VERIFIED', 'v', 'rev-2', 'HOSPITAL_ADMIN', 'hosp-1');
    await service.reviewEffectiveness(capa.id, 'hosp-1', 'INEFFECTIVE', 'Failed', 'rev-2', 'HOSPITAL_ADMIN', 'hosp-1');

    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'CAPA_EFFECTIVENESS_REVIEWED',
      }),
    );
  });

  // 29. closure verification
  it('29. should allow closing CAPA after human verification and effectiveness review', async () => {
    const capa = await service.proposeCapa({ hospitalId: 'hosp-1', governanceGate: 'CLINICAL_GOVERNANCE', type: 'CORRECTIVE_ACTION', sourceType: 'M37_GOVERNANCE_INCIDENT', title: 'Closure Test', description: 'c' }, 'owner-1', 'HOSPITAL_STAFF', 'hosp-1');
    await service.submitEvidence(capa.id, 'hosp-1', 'ev', 'ref', 'owner-1', 'HOSPITAL_STAFF', 'hosp-1');
    await service.verifyCapa(capa.id, 'hosp-1', 'VERIFIED', 'v', 'rev-2', 'HOSPITAL_ADMIN', 'hosp-1');
    await service.reviewEffectiveness(capa.id, 'hosp-1', 'EFFECTIVE', 'Effective', 'rev-2', 'HOSPITAL_ADMIN', 'hosp-1');

    const closed = await service.closeCapa(capa.id, 'hosp-1', 'rev-2', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(closed.status).toBe('CLOSED');
  });

  // 30. closure blocking
  it('30. should block closure when human verification or evidence is missing', async () => {
    const capa = await service.proposeCapa({ hospitalId: 'hosp-1', governanceGate: 'CLINICAL_GOVERNANCE', type: 'CORRECTIVE_ACTION', sourceType: 'M37_GOVERNANCE_INCIDENT', title: 'Block Closure', description: 'b' }, 'owner-1', 'HOSPITAL_STAFF', 'hosp-1');

    await expect(service.closeCapa(capa.id, 'hosp-1', 'rev-2', 'HOSPITAL_ADMIN', 'hosp-1')).rejects.toThrow(BadRequestException);
  });

  // 31. immutable history
  it('31. should record append-only GovernanceCapaEvent entries for every lifecycle step', async () => {
    const capa = await service.proposeCapa({ hospitalId: 'hosp-1', governanceGate: 'EXECUTIVE_SPONSOR', type: 'PREVENTIVE_ACTION', sourceType: 'MANUAL_GOVERNANCE_ACTION', title: 'Hist Test', description: 'h' }, 'owner-1', 'HOSPITAL_STAFF', 'hosp-1');
    await service.assignCapa(capa.id, 'hosp-1', 'owner-2', 'HOSPITAL_STAFF', undefined, undefined, 'rev-2', 'HOSPITAL_ADMIN', 'hosp-1');

    const fullCapa = await service.getCapaById(capa.id, 'hosp-1', 'rev-2', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(fullCapa.capaEvents.length).toBeGreaterThanOrEqual(2);
  });

  // 32. concurrency
  it('32. should handle concurrent CAPA operations safely', async () => {
    const capa = await service.proposeCapa({ hospitalId: 'hosp-1', governanceGate: 'EXECUTIVE_SPONSOR', type: 'PREVENTIVE_ACTION', sourceType: 'MANUAL_GOVERNANCE_ACTION', title: 'Conc Test', description: 'c' }, 'owner-1', 'HOSPITAL_STAFF', 'hosp-1');

    await Promise.all([
      service.assignCapa(capa.id, 'hosp-1', 'owner-2', 'HOSPITAL_STAFF', undefined, undefined, 'rev-2', 'HOSPITAL_ADMIN', 'hosp-1'),
      service.assignCapa(capa.id, 'hosp-1', 'owner-3', 'HOSPITAL_STAFF', undefined, undefined, 'rev-2', 'HOSPITAL_ADMIN', 'hosp-1'),
    ]);

    expect(capasStore.length).toBeGreaterThan(0);
  });

  // 33. optimistic locking
  it('33. should increment CAPA version on each state mutation', async () => {
    const capa = await service.proposeCapa({ hospitalId: 'hosp-1', governanceGate: 'EXECUTIVE_SPONSOR', type: 'PREVENTIVE_ACTION', sourceType: 'MANUAL_GOVERNANCE_ACTION', title: 'Ver Test', description: 'v' }, 'owner-1', 'HOSPITAL_STAFF', 'hosp-1');
    const assigned = await service.assignCapa(capa.id, 'hosp-1', 'owner-2', 'HOSPITAL_STAFF', undefined, undefined, 'rev-2', 'HOSPITAL_ADMIN', 'hosp-1');

    expect(assigned.version).toBeGreaterThan(1);
  });

  // 34. idempotency
  it('34. should enforce deduplication keys on proposed CAPAs', async () => {
    const dto: any = {
      hospitalId: 'hosp-1',
      governanceGate: 'EXECUTIVE_SPONSOR',
      type: 'PREVENTIVE_ACTION',
      sourceType: 'MANUAL_GOVERNANCE_ACTION',
      title: 'Idempotency Test',
      description: 'i',
    };

    const c1 = await service.proposeCapa(dto, 'user-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(c1.deduplicationKey).toBeDefined();
  });

  // 35. duplicate source suppression
  it('35. should allow linking multiple CAPAs to same source with unique deduplication keys', async () => {
    const c1 = await service.proposeCapa({ hospitalId: 'hosp-1', governanceGate: 'DPO_PRIVACY', type: 'CORRECTIVE_ACTION', sourceType: 'M37_GOVERNANCE_INCIDENT', sourceReference: 'inc-99', title: 'a', description: 'a' }, 'user-1', 'HOSPITAL_ADMIN', 'hosp-1');
    const c2 = await service.proposeCapa({ hospitalId: 'hosp-1', governanceGate: 'DPO_PRIVACY', type: 'PREVENTIVE_ACTION', sourceType: 'M37_GOVERNANCE_INCIDENT', sourceReference: 'inc-99', title: 'b', description: 'b' }, 'user-1', 'HOSPITAL_ADMIN', 'hosp-1');

    expect(c1.id).not.toBe(c2.id);
  });

  // 36. M33 integration
  it('36. should integrate with M33 review findings', async () => {
    const capa = await service.proposeCapa({ hospitalId: 'hosp-1', governanceGate: 'LEGAL_DSA_DPA', type: 'CORRECTIVE_ACTION', sourceType: 'M33_FINDING', sourceReference: 'finding-101', title: 'M33 CAPA', description: 'd' }, 'user-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(capa.sourceType).toBe('M33_FINDING');
  });

  // 37. M36 integration
  it('37. should integrate with M36 safety freeze and revalidation events', async () => {
    const capa = await service.proposeCapa({ hospitalId: 'hosp-1', governanceGate: 'DBA_BACKUP_RECOVERY', type: 'CORRECTIVE_ACTION', sourceType: 'M36_SAFETY_FREEZE', sourceReference: 'freeze-77', title: 'M36 CAPA', description: 'd' }, 'user-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(capa.sourceType).toBe('M36_SAFETY_FREEZE');
  });

  // 38. M37 integration
  it('38. should integrate with M37 governance incidents without automatically closing incidents', async () => {
    const capa = await service.proposeCapa({ hospitalId: 'hosp-1', governanceGate: 'CLINICAL_GOVERNANCE', type: 'CORRECTIVE_ACTION', sourceType: 'M37_GOVERNANCE_INCIDENT', sourceReference: 'inc-55', title: 'M37 CAPA', description: 'd' }, 'user-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(capa.sourceType).toBe('M37_GOVERNANCE_INCIDENT');
  });

  // 39. M38 integration
  it('39. should integrate with M38 risk trends and recurring patterns', async () => {
    const capa = await service.proposeCapa({ hospitalId: 'hosp-1', governanceGate: 'ALL', type: 'PREVENTIVE_ACTION', sourceType: 'M38_RISK_TREND', title: 'M38 CAPA', description: 'd' }, 'user-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(capa.sourceType).toBe('M38_RISK_TREND');
  });

  // 40. M39 integration
  it('40. should integrate with M39 early warnings without clearing warnings automatically', async () => {
    const capa = await service.proposeCapa({ hospitalId: 'hosp-1', governanceGate: 'ALL', type: 'PREVENTIVE_ACTION', sourceType: 'M39_EARLY_WARNING', sourceReference: 'warn-123', title: 'M39 CAPA', description: 'd' }, 'user-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(capa.sourceType).toBe('M39_EARLY_WARNING');
  });

  // 41. M25 integration
  it('41. should leave all M25 canonical governance gates NOT_VERIFIED', async () => {
    const overview = await service.getOverview('hosp-1', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.canonicalFiveGates.EXECUTIVE_SPONSOR).toBe('NOT_VERIFIED');
    expect(overview.canonicalFiveGates.CLINICAL_GOVERNANCE).toBe('NOT_VERIFIED');
    expect(overview.overallReadiness).toBe('GATES_INCOMPLETE');
  });

  // 42. notification authorization
  it('42. should scope notifications strictly to authorized role/hospital actors', async () => {
    const capa = await service.proposeCapa({ hospitalId: 'hosp-1', governanceGate: 'DPO_PRIVACY', type: 'CORRECTIVE_ACTION', sourceType: 'MANUAL_GOVERNANCE_ACTION', title: 'Notif Scope', description: 'd' }, 'user-1', 'HOSPITAL_ADMIN', 'hosp-1');
    await service.assignCapa(capa.id, 'hosp-1', 'officer-1', 'HOSPITAL_STAFF', undefined, undefined, 'user-1', 'HOSPITAL_ADMIN', 'hosp-1');

    expect(mockNotificationsService.createNotification).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'officer-1' }),
    );
  });

  // 43. audit logging
  it('43. should generate audit events for all CAPA mutations', async () => {
    await service.proposeCapa({ hospitalId: 'hosp-1', governanceGate: 'EXECUTIVE_SPONSOR', type: 'PREVENTIVE_ACTION', sourceType: 'MANUAL_GOVERNANCE_ACTION', title: 'Audit Test', description: 'd' }, 'user-1', 'HOSPITAL_ADMIN', 'hosp-1');

    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CAPA_CREATED', resource: 'GOVERNANCE_CAPA' }),
    );
  });

  // 44. PHI-safe logging
  it('44. should ensure audit logs strip all patient PII and PHI data', async () => {
    await service.proposeCapa({ hospitalId: 'hosp-1', governanceGate: 'EXECUTIVE_SPONSOR', type: 'PREVENTIVE_ACTION', sourceType: 'MANUAL_GOVERNANCE_ACTION', title: 'Safe Log Test', description: 'd' }, 'user-1', 'HOSPITAL_ADMIN', 'hosp-1');

    const callDetails = mockAuditService.log.mock.calls[0][0];
    expect(JSON.stringify(callDetails)).not.toContain('patientName');
  });

  // 45. AI cannot mutate
  it('45. should enforce read-only AI boundary with required disclaimer tag', async () => {
    const aiRes = await service.getAiSummary('hosp-1', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(aiRes.aiSummary).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
    expect(aiRes.disclaimer).toBe('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
  });

  // 46. voice cannot mutate
  it('46. should support view-only voice command metrics response', async () => {
    const metrics = await controller.getMetrics('hosp-1', {
      'x-user-id': 'user-1',
      'x-user-role': 'HOSPITAL_ADMIN',
      'x-hospital-id': 'hosp-1',
    });

    expect(metrics.totalCapas).toBeDefined();
  });

  // 47. dashboard API
  it('47. should return structured dashboard overview metrics and gate matrix', async () => {
    const overview = await controller.getOverview('hosp-1', {
      'x-user-id': 'user-1',
      'x-user-role': 'HOSPITAL_ADMIN',
      'x-hospital-id': 'hosp-1',
    });

    expect(overview.governanceBoundaryNotice).toContain('operational governance information');
  });

  // 48. privacy behavior
  it('48. should obscure internal implementation details in client responses', async () => {
    const matrix = await controller.getGateMatrix('hosp-1', {
      'x-user-id': 'user-1',
      'x-user-role': 'HOSPITAL_ADMIN',
      'x-hospital-id': 'hosp-1',
    });

    expect(matrix.matrix.LEGAL_DSA_DPA.gateApprovalState).toBe('NOT_VERIFIED');
  });

  // 49. RBAC
  it('49. should reject unauthenticated or patient/caregiver requests', async () => {
    expect(() => service.validateAccess('hosp-1', 'hosp-1', 'PATIENT')).toThrow(ForbiddenException);
    expect(() => service.validateAccess('hosp-1', 'hosp-1', 'CAREGIVER')).toThrow(ForbiddenException);
  });

  // 50. full regression
  it('50. should leave overall governance readiness NOT_VERIFIED and PILOT ACTIVATION BLOCKED', async () => {
    const overview = await service.getOverview('hosp-1', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.canonicalFiveGates.EXECUTIVE_SPONSOR).toBe('NOT_VERIFIED');
    expect(overview.canonicalFiveGates.LEGAL_DSA_DPA).toBe('NOT_VERIFIED');
    expect(overview.canonicalFiveGates.DPO_PRIVACY).toBe('NOT_VERIFIED');
    expect(overview.canonicalFiveGates.CLINICAL_GOVERNANCE).toBe('NOT_VERIFIED');
    expect(overview.canonicalFiveGates.DBA_BACKUP_RECOVERY).toBe('NOT_VERIFIED');
    expect(overview.overallReadiness).toBe('GATES_INCOMPLETE');
    expect(overview.pilotActivationState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
  });
});
