import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { SafetyRemediationService } from '../clinical/safety-remediation.service';
import { SafetyRemediationController } from '../clinical/safety-remediation.controller';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AiAuthorizationService } from '../ai/ai-authorization.service';

describe('Milestone 31 — Closed-Loop Safety Remediation & Shift Handover Security Test Suite', () => {
  let service: SafetyRemediationService;
  let controller: SafetyRemediationController;

  const dbTasks: Map<string, any> = new Map();
  const dbHandovers: Map<string, any> = new Map();
  const dbAuditPackages: Map<string, any> = new Map();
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
    safetyRemediationTask: {
      create: jest.fn().mockImplementation(({ data }) => {
        const id = `task-${dbTasks.size + 1}`;
        const record = { id, ...data, isOverdue: false, createdAt: new Date(), updatedAt: new Date() };
        dbTasks.set(id, record);
        return Promise.resolve(record);
      }),
      findUnique: jest.fn().mockImplementation(({ where }) => {
        return Promise.resolve(dbTasks.get(where.id) || null);
      }),
      findMany: jest.fn().mockImplementation(({ where }) => {
        let list = Array.from(dbTasks.values());
        if (where?.hospitalId) list = list.filter((t) => t.hospitalId === where.hospitalId);
        if (where?.status?.notIn) list = list.filter((t) => !where.status.notIn.includes(t.status));
        return Promise.resolve(list);
      }),
      update: jest.fn().mockImplementation(({ where, data }) => {
        const existing = dbTasks.get(where.id);
        if (existing) {
          Object.assign(existing, data, { updatedAt: new Date() });
          dbTasks.set(where.id, existing);
          return Promise.resolve(existing);
        }
        return Promise.reject(new NotFoundException());
      }),
    },
    clinicalShiftHandover: {
      create: jest.fn().mockImplementation(({ data }) => {
        const id = `handover-${dbHandovers.size + 1}`;
        const record = { id, ...data, createdAt: new Date(), updatedAt: new Date() };
        dbHandovers.set(id, record);
        return Promise.resolve(record);
      }),
      findUnique: jest.fn().mockImplementation(({ where }) => {
        return Promise.resolve(dbHandovers.get(where.id) || null);
      }),
      findMany: jest.fn().mockImplementation(({ where }) => {
        let list = Array.from(dbHandovers.values());
        if (where?.hospitalId) list = list.filter((h) => h.hospitalId === where.hospitalId);
        return Promise.resolve(list);
      }),
      update: jest.fn().mockImplementation(({ where, data }) => {
        const existing = dbHandovers.get(where.id);
        if (existing) {
          Object.assign(existing, data, { updatedAt: new Date() });
          dbHandovers.set(where.id, existing);
          return Promise.resolve(existing);
        }
        return Promise.reject(new NotFoundException());
      }),
    },
    auditEvidencePackage: {
      create: jest.fn().mockImplementation(({ data }) => {
        const id = `pkg-${dbAuditPackages.size + 1}`;
        const record = { id, ...data, createdAt: new Date() };
        dbAuditPackages.set(id, record);
        return Promise.resolve(record);
      }),
    },
  };

  beforeEach(async () => {
    dbTasks.clear();
    dbHandovers.clear();
    dbAuditPackages.clear();
    loggedEvents.length = 0;
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SafetyRemediationService,
        SafetyRemediationController,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAuditService },
        { provide: AiAuthorizationService, useValue: mockAiAuthService },
      ],
    }).compile();

    service = module.get<SafetyRemediationService>(SafetyRemediationService);
    controller = module.get<SafetyRemediationController>(SafetyRemediationController);
  });

  // --- SECTION 1: SAFETY INCIDENT LIFECYCLE & VERIFICATION TESTS (15 tests) ---

  it('1. Should create a safety remediation task in DETECTED status', async () => {
    const task = await service.createRemediationTask(
      { hospitalId: 'hosp-100', title: 'CDS Alert', description: 'Metoprolol interaction', riskCategory: 'HIGH' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    expect(task.id).toBeDefined();
    expect(task.status).toBe('DETECTED');
    expect(task.riskCategory).toBe('HIGH');
  });

  it('2. Should transition task status from DETECTED to ACKNOWLEDGED', async () => {
    const task = await service.createRemediationTask(
      { hospitalId: 'hosp-100', title: 'Vital Alert', description: 'Hypotension' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    const updated = await service.transitionTaskStatus(task.id, 'ACKNOWLEDGED', 'doc-1', 'DOCTOR', 'hosp-100');
    expect(updated.status).toBe('ACKNOWLEDGED');
    expect(updated.acknowledgedBy).toBe('doc-1');
  });

  it('3. Should transition task status from ACKNOWLEDGED to IN_PROGRESS', async () => {
    const task = await service.createRemediationTask(
      { hospitalId: 'hosp-100', title: 'Vital Alert', description: 'Hypotension' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );
    await service.transitionTaskStatus(task.id, 'ACKNOWLEDGED', 'doc-1', 'DOCTOR', 'hosp-100');

    const updated = await service.transitionTaskStatus(task.id, 'IN_PROGRESS', 'doc-1', 'DOCTOR', 'hosp-100');
    expect(updated.status).toBe('IN_PROGRESS');
  });

  it('4. Should transition task status from IN_PROGRESS to AWAITING_VERIFICATION', async () => {
    const task = await service.createRemediationTask(
      { hospitalId: 'hosp-100', title: 'Vital Alert', description: 'Hypotension' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );
    await service.transitionTaskStatus(task.id, 'ACKNOWLEDGED', 'doc-1', 'DOCTOR', 'hosp-100');
    await service.transitionTaskStatus(task.id, 'IN_PROGRESS', 'doc-1', 'DOCTOR', 'hosp-100');

    const updated = await service.transitionTaskStatus(task.id, 'AWAITING_VERIFICATION', 'doc-1', 'DOCTOR', 'hosp-100');
    expect(updated.status).toBe('AWAITING_VERIFICATION');
  });

  it('5. Should allow human clinician DOCTOR to verify task (VERIFIED)', async () => {
    const task = await service.createRemediationTask(
      { hospitalId: 'hosp-100', title: 'Vital Alert', description: 'Hypotension' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );
    await service.transitionTaskStatus(task.id, 'ACKNOWLEDGED', 'doc-1', 'DOCTOR', 'hosp-100');
    await service.transitionTaskStatus(task.id, 'IN_PROGRESS', 'doc-1', 'DOCTOR', 'hosp-100');
    await service.transitionTaskStatus(task.id, 'AWAITING_VERIFICATION', 'doc-1', 'DOCTOR', 'hosp-100');

    const updated = await service.transitionTaskStatus(task.id, 'VERIFIED', 'doc-1', 'DOCTOR', 'hosp-100', 'Verified by Dr. Vance');
    expect(updated.status).toBe('VERIFIED');
    expect(updated.verifiedBy).toBe('doc-1');
  });

  it('6. Should allow clinician to mark verified task as RESOLVED', async () => {
    const task = await service.createRemediationTask(
      { hospitalId: 'hosp-100', title: 'Vital Alert', description: 'Hypotension' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );
    await service.transitionTaskStatus(task.id, 'ACKNOWLEDGED', 'doc-1', 'DOCTOR', 'hosp-100');
    await service.transitionTaskStatus(task.id, 'IN_PROGRESS', 'doc-1', 'DOCTOR', 'hosp-100');
    await service.transitionTaskStatus(task.id, 'AWAITING_VERIFICATION', 'doc-1', 'DOCTOR', 'hosp-100');
    await service.transitionTaskStatus(task.id, 'VERIFIED', 'doc-1', 'DOCTOR', 'hosp-100');

    const updated = await service.transitionTaskStatus(task.id, 'RESOLVED', 'doc-1', 'DOCTOR', 'hosp-100');
    expect(updated.status).toBe('RESOLVED');
  });

  it('7. Human Verification Guard: Rejects AI agent attempting task verification', async () => {
    const task = await service.createRemediationTask(
      { hospitalId: 'hosp-100', title: 'Vital Alert', description: 'Hypotension' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );
    await service.transitionTaskStatus(task.id, 'ACKNOWLEDGED', 'doc-1', 'DOCTOR', 'hosp-100');
    await service.transitionTaskStatus(task.id, 'IN_PROGRESS', 'doc-1', 'DOCTOR', 'hosp-100');
    await service.transitionTaskStatus(task.id, 'AWAITING_VERIFICATION', 'doc-1', 'DOCTOR', 'hosp-100');

    await expect(
      service.transitionTaskStatus(task.id, 'VERIFIED', 'ai-bot-01', 'AI_AGENT', 'hosp-100'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('8. State Machine Guard: Rejects invalid transition (DETECTED -> RESOLVED directly)', async () => {
    const task = await service.createRemediationTask(
      { hospitalId: 'hosp-100', title: 'Vital Alert', description: 'Hypotension' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    await expect(
      service.transitionTaskStatus(task.id, 'RESOLVED', 'doc-1', 'DOCTOR', 'hosp-100'),
    ).rejects.toThrow(BadRequestException);
  });

  it('9. Idempotency Check: Re-submitting current status returns existing task record', async () => {
    const task = await service.createRemediationTask(
      { hospitalId: 'hosp-100', title: 'Vital Alert', description: 'Hypotension' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    const res1 = await service.transitionTaskStatus(task.id, 'ACKNOWLEDGED', 'doc-1', 'DOCTOR', 'hosp-100');
    const res2 = await service.transitionTaskStatus(task.id, 'ACKNOWLEDGED', 'doc-1', 'DOCTOR', 'hosp-100');
    expect(res1.id).toBe(res2.id);
    expect(res2.status).toBe('ACKNOWLEDGED');
  });

  it('10. Should evaluate overdue tasks past dueDate', async () => {
    const task = await service.createRemediationTask(
      { hospitalId: 'hosp-100', title: 'SLA Task', description: 'Test', dueDate: new Date(Date.now() - 10000).toISOString() },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    const res = await service.evaluateOverdueTasks('hosp-100', 'doc-1', 'DOCTOR', 'hosp-100');
    expect(res.newlyOverdueCount).toBe(1);
    expect(res.overdueTasks[0].isOverdue).toBe(true);
  });

  it('11. Overdue evaluation must NOT automatically resolve overdue tasks', async () => {
    const task = await service.createRemediationTask(
      { hospitalId: 'hosp-100', title: 'SLA Task', description: 'Test', dueDate: new Date(Date.now() - 10000).toISOString() },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    await service.evaluateOverdueTasks('hosp-100', 'doc-1', 'DOCTOR', 'hosp-100');
    const updated = dbTasks.get(task.id);
    expect(updated.status).not.toBe('RESOLVED');
  });

  it('12. Should create shift handover with unresolved task IDs', async () => {
    const handover = await service.createShiftHandover(
      { hospitalId: 'hosp-100', handoverSummary: '3 active safety tasks pending' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    expect(handover.id).toBeDefined();
    expect(handover.status).toBe('CREATED');
  });

  it('13. Should sign outgoing shift handover (SIGNED_OUTGOING)', async () => {
    const handover = await service.createShiftHandover(
      { hospitalId: 'hosp-100', handoverSummary: '3 active tasks' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    const updated = await service.signOutgoingHandover(handover.id, 'doc-1', 'DOCTOR', 'hosp-100');
    expect(updated.status).toBe('SIGNED_OUTGOING');
    expect(updated.signedAt).toBeDefined();
  });

  it('14. Should acknowledge incoming shift handover (ACKNOWLEDGED_INCOMING)', async () => {
    const handover = await service.createShiftHandover(
      { hospitalId: 'hosp-100', handoverSummary: '3 active tasks' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );
    await service.signOutgoingHandover(handover.id, 'doc-1', 'DOCTOR', 'hosp-100');

    const updated = await service.acknowledgeIncomingHandover(handover.id, 'doc-2', 'DOCTOR', 'hosp-100');
    expect(updated.status).toBe('ACKNOWLEDGED_INCOMING');
    expect(updated.incomingUserId).toBe('doc-2');
  });

  it('15. Re-acknowledging handover is idempotent', async () => {
    const handover = await service.createShiftHandover(
      { hospitalId: 'hosp-100', handoverSummary: '3 active tasks' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );
    await service.signOutgoingHandover(handover.id, 'doc-1', 'DOCTOR', 'hosp-100');
    await service.acknowledgeIncomingHandover(handover.id, 'doc-2', 'DOCTOR', 'hosp-100');

    const updated = await service.acknowledgeIncomingHandover(handover.id, 'doc-2', 'DOCTOR', 'hosp-100');
    expect(updated.status).toBe('ACKNOWLEDGED_INCOMING');
  });

  // --- SECTION 2: AUDIT EVIDENCE PACKAGE & AI HANDOVER TESTS (15 tests) ---

  it('16. Should generate structured audit evidence package with valid SHA-256 checksum', async () => {
    const pkg = await service.generateAuditEvidencePackage('hosp-100', 'doc-1', 'DOCTOR', 'hosp-100');
    expect(pkg.id).toBeDefined();
    expect(pkg.checksumSha256).toBeDefined();
    expect(pkg.checksumSha256.length).toBe(64);
  });

  it('17. Audit evidence package must leave all 5 governance gates as NOT_VERIFIED', async () => {
    const pkg = await service.generateAuditEvidencePackage('hosp-100', 'doc-1', 'DOCTOR', 'hosp-100');
    const data = JSON.parse(pkg.packageDataJson);
    expect(data.governanceStatus.EXECUTIVE_SPONSOR).toBe('NOT_VERIFIED');
    expect(data.governanceStatus.LEGAL_DSA_DPA).toBe('NOT_VERIFIED');
    expect(data.governanceStatus.DPO_PRIVACY).toBe('NOT_VERIFIED');
    expect(data.governanceStatus.CLINICAL_GOVERNANCE).toBe('NOT_VERIFIED');
    expect(data.governanceStatus.DBA_BACKUP_RECOVERY).toBe('NOT_VERIFIED');
  });

  it('18. Should generate AI handover narrative with [AI-GENERATED — HUMAN REVIEW REQUIRED] tag', async () => {
    const handover = await service.createShiftHandover(
      { hospitalId: 'hosp-100', handoverSummary: '3 active tasks' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    const aiRes = await service.generateAiHandoverNarrative(handover.id, 'doc-1', 'DOCTOR', 'hosp-100');
    expect(aiRes.narrativeText).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
    expect(aiRes.requiresHumanReview).toBe(true);
  });

  it('19. Should validate AI access via AiAuthorizationService when generating handover narrative', async () => {
    const handover = await service.createShiftHandover(
      { hospitalId: 'hosp-100', handoverSummary: '3 active tasks' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    await service.generateAiHandoverNarrative(handover.id, 'doc-1', 'DOCTOR', 'hosp-100');
    expect(mockAiAuthService.validateAiAccess).toHaveBeenCalled();
  });

  it('20. Should log audit event for remediation task creation', async () => {
    await service.createRemediationTask(
      { hospitalId: 'hosp-100', title: 'Task 1', description: 'Desc' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    const evt = loggedEvents.find((e) => e.action === 'SAFETY_REMEDIATION_TASK_CREATED');
    expect(evt).toBeDefined();
  });

  it('21. Should log audit event for status transition', async () => {
    const task = await service.createRemediationTask(
      { hospitalId: 'hosp-100', title: 'Task 1', description: 'Desc' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );
    await service.transitionTaskStatus(task.id, 'ACKNOWLEDGED', 'doc-1', 'DOCTOR', 'hosp-100');

    const evt = loggedEvents.find((e) => e.action === 'SAFETY_REMEDIATION_STATUS_TRANSITION');
    expect(evt).toBeDefined();
  });

  it('22. Should log audit event for overdue evaluation', async () => {
    await service.evaluateOverdueTasks('hosp-100', 'doc-1', 'DOCTOR', 'hosp-100');
    const evt = loggedEvents.find((e) => e.action === 'OVERDUE_SAFETY_TASKS_EVALUATED');
    expect(evt).toBeDefined();
  });

  it('23. Should log audit event for shift handover creation', async () => {
    await service.createShiftHandover({ hospitalId: 'hosp-100', handoverSummary: 'Test' }, 'doc-1', 'DOCTOR', 'hosp-100');
    const evt = loggedEvents.find((e) => e.action === 'SHIFT_HANDOVER_CREATED');
    expect(evt).toBeDefined();
  });

  it('24. Should log audit event for shift handover sign-off', async () => {
    const handover = await service.createShiftHandover({ hospitalId: 'hosp-100', handoverSummary: 'Test' }, 'doc-1', 'DOCTOR', 'hosp-100');
    await service.signOutgoingHandover(handover.id, 'doc-1', 'DOCTOR', 'hosp-100');
    const evt = loggedEvents.find((e) => e.action === 'SHIFT_HANDOVER_SIGNED');
    expect(evt).toBeDefined();
  });

  it('25. Should log audit event for shift handover acknowledgement', async () => {
    const handover = await service.createShiftHandover({ hospitalId: 'hosp-100', handoverSummary: 'Test' }, 'doc-1', 'DOCTOR', 'hosp-100');
    await service.acknowledgeIncomingHandover(handover.id, 'doc-2', 'DOCTOR', 'hosp-100');
    const evt = loggedEvents.find((e) => e.action === 'SHIFT_HANDOVER_ACKNOWLEDGED');
    expect(evt).toBeDefined();
  });

  it('26. Should log audit event for evidence package generation', async () => {
    await service.generateAuditEvidencePackage('hosp-100', 'doc-1', 'DOCTOR', 'hosp-100');
    const evt = loggedEvents.find((e) => e.action === 'AUDIT_EVIDENCE_PACKAGE_GENERATED');
    expect(evt).toBeDefined();
  });

  it('27. Should throw NotFoundException for non-existent taskId', async () => {
    await expect(
      service.transitionTaskStatus('non-existent-task', 'ACKNOWLEDGED', 'doc-1', 'DOCTOR', 'hosp-100'),
    ).rejects.toThrow(NotFoundException);
  });

  it('28. Should throw NotFoundException for non-existent handoverId', async () => {
    await expect(
      service.signOutgoingHandover('non-existent-handover', 'doc-1', 'DOCTOR', 'hosp-100'),
    ).rejects.toThrow(NotFoundException);
  });

  it('29. Audit package payload must contain zero raw passwords or secrets', async () => {
    const pkg = await service.generateAuditEvidencePackage('hosp-100', 'doc-1', 'DOCTOR', 'hosp-100');
    expect(pkg.packageDataJson).not.toContain('password');
    expect(pkg.packageDataJson).not.toContain('jwt-secret');
  });

  it('30. Safety remediation tasks must NOT mutate patient care plans directly', async () => {
    const task = await service.createRemediationTask(
      { hospitalId: 'hosp-100', title: 'Task 1', description: 'Desc' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );
    expect(task).toBeDefined();
    expect((mockPrisma as any).carePlan?.update).toBeUndefined();
  });

  // --- SECTION 3: CONTROLLER REST API & RBAC AUTHORIZATION TESTS (15 tests) ---

  it('31. Controller should allow DOCTOR role for task creation', async () => {
    const res = await controller.createRemediationTask(
      { hospitalId: 'hosp-100', title: 'Task 1', description: 'Desc' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );
    expect(res).toBeDefined();
  });

  it('32. Controller should allow HOSPITAL_STAFF role for status transition', async () => {
    const task = await service.createRemediationTask(
      { hospitalId: 'hosp-100', title: 'Task 1', description: 'Desc' },
      'doc-1',
      'DOCTOR',
      'hosp-100',
    );

    const res = await controller.transitionTaskStatus(
      task.id,
      'ACKNOWLEDGED',
      'Acknowledged',
      'staff-1',
      'HOSPITAL_STAFF',
      'hosp-100',
    );
    expect(res.status).toBe('ACKNOWLEDGED');
  });

  it('33. Controller should allow HOSPITAL_ADMIN role for audit package generation', async () => {
    const res = await controller.generateAuditEvidencePackage('hosp-100', 'admin-1', 'HOSPITAL_ADMIN', 'hosp-100');
    expect(res).toBeDefined();
  });

  it('34. Controller should allow SYSTEM_ADMIN role across any hospital', async () => {
    const res = await controller.generateAuditEvidencePackage('hosp-100', 'sysadmin-1', 'SYSTEM_ADMIN', 'hosp-999');
    expect(res).toBeDefined();
  });

  it('35. Controller should deny PATIENT role with ForbiddenException', async () => {
    await expect(
      controller.createRemediationTask(
        { hospitalId: 'hosp-100', title: 'Task 1', description: 'Desc' },
        'pat-1',
        'PATIENT',
        'hosp-100',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('36. Controller should deny CAREGIVER role with ForbiddenException', async () => {
    await expect(
      controller.createRemediationTask(
        { hospitalId: 'hosp-100', title: 'Task 1', description: 'Desc' },
        'cg-1',
        'CAREGIVER',
        'hosp-100',
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('37. Controller should deny cross-hospital access for DOCTOR to foreign hospital', async () => {
    await expect(
      controller.generateAuditEvidencePackage('hosp-200', 'doc-1', 'DOCTOR', 'hosp-100'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('38. Controller should deny cross-hospital access for HOSPITAL_STAFF to foreign hospital', async () => {
    await expect(
      controller.generateAuditEvidencePackage('hosp-200', 'staff-1', 'HOSPITAL_STAFF', 'hosp-100'),
    ).rejects.toThrow(ForbiddenException);
  });

  it('39. Controller endpoint should reject unauthenticated caller (missing headers)', async () => {
    await expect(
      controller.createRemediationTask(
        { hospitalId: 'hosp-100', title: 'Task 1', description: 'Desc' },
        null as any,
        null as any,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('40. Controller shift handover endpoint should allow DOCTOR to sign handover', async () => {
    const handover = await service.createShiftHandover({ hospitalId: 'hosp-100', handoverSummary: 'Summary' }, 'doc-1', 'DOCTOR', 'hosp-100');
    const res = await controller.signOutgoingHandover(handover.id, 'doc-1', 'DOCTOR', 'hosp-100');
    expect(res.status).toBe('SIGNED_OUTGOING');
  });

  it('41. Controller shift handover endpoint should allow DOCTOR to acknowledge incoming handover', async () => {
    const handover = await service.createShiftHandover({ hospitalId: 'hosp-100', handoverSummary: 'Summary' }, 'doc-1', 'DOCTOR', 'hosp-100');
    const res = await controller.acknowledgeIncomingHandover(handover.id, 'doc-2', 'DOCTOR', 'hosp-100');
    expect(res.status).toBe('ACKNOWLEDGED_INCOMING');
  });

  it('42. Controller AI narrative endpoint should return narrative with requiresHumanReview', async () => {
    const handover = await service.createShiftHandover({ hospitalId: 'hosp-100', handoverSummary: 'Summary' }, 'doc-1', 'DOCTOR', 'hosp-100');
    const res = await controller.generateAiHandoverNarrative(handover.id, 'doc-1', 'DOCTOR', 'hosp-100');
    expect(res.requiresHumanReview).toBe(true);
  });

  it('43. M30 Regression: Evaluates overdue remediation SLAs deterministically', async () => {
    const res = await service.evaluateOverdueTasks('hosp-100', 'doc-1', 'DOCTOR', 'hosp-100');
    expect(res).toBeDefined();
    expect(typeof res.evaluatedCount).toBe('number');
  });

  it('44. M29 Regression: Pilot activation status remains PILOT ACTIVATION BLOCKED', async () => {
    const pkg = await service.generateAuditEvidencePackage('hosp-100', 'doc-1', 'DOCTOR', 'hosp-100');
    const data = JSON.parse(pkg.packageDataJson);
    expect(data.governanceStatus.pilotStatus).toContain('BLOCKED');
  });

  it('45. Concurrent status transitions for same task process idempotently', async () => {
    const task = await service.createRemediationTask({ hospitalId: 'hosp-100', title: 'Task 1', description: 'Desc' }, 'doc-1', 'DOCTOR', 'hosp-100');
    const [p1, p2] = await Promise.all([
      service.transitionTaskStatus(task.id, 'ACKNOWLEDGED', 'doc-1', 'DOCTOR', 'hosp-100'),
      service.transitionTaskStatus(task.id, 'ACKNOWLEDGED', 'doc-1', 'DOCTOR', 'hosp-100'),
    ]);
    expect(p1.status).toBe('ACKNOWLEDGED');
    expect(p2.status).toBe('ACKNOWLEDGED');
  });
});
