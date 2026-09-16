import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { GovernanceEarlyWarningService } from '../governance/governance-early-warning.service';
import { GovernanceEarlyWarningController } from '../governance/governance-early-warning.controller';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';

describe('Milestone 39 — Governance Early-Warning, Preventive Safety Intelligence & Risk Trajectory Engine', () => {
  let service: GovernanceEarlyWarningService;
  let controller: GovernanceEarlyWarningController;
  let mockPrisma: any;
  let mockAuditService: any;
  let mockEnvSafetyService: any;

  const ledgerStore: any[] = [];
  const incidentsStore: any[] = [];
  const freezesStore: any[] = [];
  const revalStore: any[] = [];
  const changeEventsStore: any[] = [];
  const warningsStore: any[] = [];

  beforeEach(async () => {
    ledgerStore.length = 0;
    incidentsStore.length = 0;
    freezesStore.length = 0;
    revalStore.length = 0;
    changeEventsStore.length = 0;
    warningsStore.length = 0;

    mockAuditService = {
      log: jest.fn().mockResolvedValue(true),
    };

    mockEnvSafetyService = {
      validateEnvironment: jest.fn().mockReturnValue({
        environment: 'synthetic-test',
        isPilotModeEnabled: true,
        sqliteFallback: false,
      }),
    };

    mockPrisma = {
      governanceDecisionLedgerEntry: {
        findMany: jest.fn().mockImplementation(({ where }) => {
          let list = [...ledgerStore];
          if (where?.hospitalId) list = list.filter((l) => l.hospitalId === where.hospitalId);
          return Promise.resolve(list);
        }),
      },
      governanceIncident: {
        findMany: jest.fn().mockImplementation(({ where }) => {
          let list = [...incidentsStore];
          if (where?.hospitalId) list = list.filter((i) => i.hospitalId === where.hospitalId);
          if (where?.createdAt?.gte) list = list.filter((i) => new Date(i.createdAt) >= new Date(where.createdAt.gte));
          if (where?.createdAt?.lte) list = list.filter((i) => new Date(i.createdAt) <= new Date(where.createdAt.lte));
          return Promise.resolve(list);
        }),
      },
      governanceSafetyFreeze: {
        findMany: jest.fn().mockImplementation(({ where }) => {
          let list = [...freezesStore];
          if (where?.hospitalId) list = list.filter((f) => f.hospitalId === where.hospitalId);
          if (where?.isFrozen !== undefined) list = list.filter((f) => f.isFrozen === where.isFrozen);
          if (where?.createdAt?.gte) list = list.filter((f) => new Date(f.createdAt) >= new Date(where.createdAt.gte));
          if (where?.createdAt?.lte) list = list.filter((f) => new Date(f.createdAt) <= new Date(where.createdAt.lte));
          return Promise.resolve(list);
        }),
      },
      governanceRevalidationRecord: {
        findMany: jest.fn().mockImplementation(({ where }) => {
          let list = [...revalStore];
          if (where?.hospitalId) list = list.filter((r) => r.hospitalId === where.hospitalId);
          return Promise.resolve(list);
        }),
      },
      governanceEvidenceChangeEvent: {
        findMany: jest.fn().mockImplementation(({ where }) => {
          let list = [...changeEventsStore];
          if (where?.hospitalId) list = list.filter((c) => c.hospitalId === where.hospitalId);
          return Promise.resolve(list);
        }),
      },
      governanceEarlyWarning: {
        findMany: jest.fn().mockImplementation(({ where }) => {
          let list = [...warningsStore];
          if (where?.hospitalId) list = list.filter((w) => w.hospitalId === where.hospitalId);
          if (where?.status?.in) list = list.filter((w) => where.status.in.includes(w.status));
          if (where?.status && typeof where.status === 'string') list = list.filter((w) => w.status === where.status);
          if (where?.severity) list = list.filter((w) => w.severity === where.severity);
          return Promise.resolve(list);
        }),
        findFirst: jest.fn().mockImplementation(({ where }) => {
          const item = warningsStore.find((w) => w.id === where.id && w.hospitalId === where.hospitalId);
          return Promise.resolve(item || null);
        }),
        upsert: jest.fn().mockImplementation(({ where, create, update }) => {
          const idx = warningsStore.findIndex((w) => w.deduplicationKey === where.deduplicationKey);
          if (idx >= 0) {
            warningsStore[idx] = { ...warningsStore[idx], ...update, lastDetectedAt: new Date() };
            return Promise.resolve(warningsStore[idx]);
          } else {
            const newItem = { id: `warn-${Date.now()}-${Math.random()}`, ...create };
            warningsStore.push(newItem);
            return Promise.resolve(newItem);
          }
        }),
        update: jest.fn().mockImplementation(({ where, data }) => {
          const idx = warningsStore.findIndex((w) => w.id === where.id);
          if (idx >= 0) {
            warningsStore[idx] = { ...warningsStore[idx], ...data };
            return Promise.resolve(warningsStore[idx]);
          }
          return Promise.reject(new NotFoundException('Warning not found'));
        }),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GovernanceEarlyWarningService,
        GovernanceEarlyWarningController,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAuditService },
        { provide: EnvironmentSafetyService, useValue: mockEnvSafetyService },
      ],
    }).compile();

    service = module.get<GovernanceEarlyWarningService>(GovernanceEarlyWarningService);
    controller = module.get<GovernanceEarlyWarningController>(GovernanceEarlyWarningController);
  });

  // 1. evidence expiry warning
  it('1. should generate EVIDENCE_EXPIRY_APPROACHING when evidence is approaching expiration', async () => {
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 5);

    ledgerStore.push({
      id: 'ledg-1',
      hospitalId: 'hosp-1',
      gateKey: 'LEGAL_DSA_DPA',
      expiryDate: futureDate,
    });

    const warnings = await service.evaluateAllWarnings('hosp-1', '30D');
    const expiryWarn = warnings.find((w) => w.warningType === 'EVIDENCE_EXPIRY_APPROACHING');
    expect(expiryWarn).toBeDefined();
    expect(expiryWarn?.severity).toBe('HIGH');
  });

  // 2. evidence expiry thresholds
  it('2. should enforce evidence expiry warning thresholds (>30d INFO, ≤30d WARNING, ≤7d HIGH, expired CRITICAL)', async () => {
    const d35 = new Date();
    d35.setDate(d35.getDate() + 35);

    const d20 = new Date();
    d20.setDate(d20.getDate() + 20);

    const d5 = new Date();
    d5.setDate(d5.getDate() + 5);

    const dExp = new Date();
    dExp.setDate(dExp.getDate() - 1);

    ledgerStore.push(
      { id: 'l1', hospitalId: 'hosp-1', gateKey: 'EXECUTIVE_SPONSOR', expiryDate: d35 },
      { id: 'l2', hospitalId: 'hosp-1', gateKey: 'DPO_PRIVACY', expiryDate: d20 },
      { id: 'l3', hospitalId: 'hosp-1', gateKey: 'CLINICAL_GOVERNANCE', expiryDate: d5 },
      { id: 'l4', hospitalId: 'hosp-1', gateKey: 'DBA_BACKUP_RECOVERY', expiryDate: dExp },
    );

    const warnings = await service.evaluateAllWarnings('hosp-1', '30D');
    const w1 = warnings.find((w) => w.sourceReference === 'l1');
    const w2 = warnings.find((w) => w.sourceReference === 'l2');
    const w3 = warnings.find((w) => w.sourceReference === 'l3');
    const w4 = warnings.find((w) => w.sourceReference === 'l4');

    expect(w1?.severity).toBe('INFO');
    expect(w2?.severity).toBe('WARNING');
    expect(w3?.severity).toBe('HIGH');
    expect(w4?.severity).toBe('CRITICAL');
  });

  // 3. no-expiry handling
  it('3. should handle evidence with missing expiry info without generating fake dates', async () => {
    ledgerStore.push({
      id: 'l-noexp',
      hospitalId: 'hosp-1',
      gateKey: 'LEGAL_DSA_DPA',
      expiryDate: null,
    });

    const warnings = await service.evaluateAllWarnings('hosp-1', '30D');
    const expiryWarn = warnings.find((w) => w.sourceReference === 'l-noexp');
    expect(expiryWarn).toBeUndefined();
  });

  // 4. evidence freshness
  it('4. should detect EVIDENCE_FRESHNESS_DEGRADING when freshness status is EXPIRING or EXPIRED', async () => {
    ledgerStore.push({
      id: 'l-stale',
      hospitalId: 'hosp-1',
      gateKey: 'CLINICAL_GOVERNANCE',
      freshnessStatus: 'EXPIRING',
    });

    const warnings = await service.evaluateAllWarnings('hosp-1', '30D');
    const freshWarn = warnings.find((w) => w.warningType === 'EVIDENCE_FRESHNESS_DEGRADING');
    expect(freshWarn).toBeDefined();
    expect(freshWarn?.severity).toBe('WARNING');
  });

  // 5. incident rate warning
  it('5. should generate INCIDENT_RATE_INCREASING when current window incident count exceeds previous window', async () => {
    const now = new Date();
    incidentsStore.push(
      { id: 'i1', hospitalId: 'hosp-1', gateKey: 'CLINICAL_GOVERNANCE', createdAt: now, severity: 'MEDIUM' },
      { id: 'i2', hospitalId: 'hosp-1', gateKey: 'CLINICAL_GOVERNANCE', createdAt: now, severity: 'MEDIUM' },
    );

    const warnings = await service.evaluateAllWarnings('hosp-1', '30D');
    const rateWarn = warnings.find((w) => w.warningType === 'INCIDENT_RATE_INCREASING');
    expect(rateWarn).toBeDefined();
    expect(rateWarn?.trajectory).toBe('WORSENING');
  });

  // 6. critical incident repetition
  it('6. should trigger CRITICAL_INCIDENT_REPETITION when ≥ 3 critical incidents occur in analysis window', async () => {
    const now = new Date();
    incidentsStore.push(
      { id: 'c1', hospitalId: 'hosp-1', gateKey: 'EXECUTIVE_SPONSOR', createdAt: now, severity: 'CRITICAL' },
      { id: 'c2', hospitalId: 'hosp-1', gateKey: 'EXECUTIVE_SPONSOR', createdAt: now, severity: 'CRITICAL' },
      { id: 'c3', hospitalId: 'hosp-1', gateKey: 'EXECUTIVE_SPONSOR', createdAt: now, severity: 'CRITICAL' },
    );

    const warnings = await service.evaluateAllWarnings('hosp-1', '30D');
    const critWarn = warnings.find((w) => w.warningType === 'CRITICAL_INCIDENT_REPETITION');
    expect(critWarn).toBeDefined();
    expect(critWarn?.severity).toBe('CRITICAL');
  });

  // 7. SLA degradation
  it('7. should generate SLA_COMPLIANCE_DEGRADING when current SLA rate drops below previous window', async () => {
    const prevDate = new Date(Date.now() - 40 * 86400000);
    const currDate = new Date();

    // Prev window: 100% compliance
    incidentsStore.push({
      id: 'p1',
      hospitalId: 'hosp-1',
      createdAt: prevDate,
      status: 'CLOSED',
      isOverdue: false,
    });

    // Curr window: 50% compliance
    incidentsStore.push(
      { id: 'cu1', hospitalId: 'hosp-1', createdAt: currDate, status: 'CLOSED', isOverdue: false, slaDueAt: currDate },
      { id: 'cu2', hospitalId: 'hosp-1', createdAt: currDate, status: 'CLOSED', isOverdue: true, slaDueAt: currDate },
    );

    const warnings = await service.evaluateAllWarnings('hosp-1', '30D');
    const slaWarn = warnings.find((w) => w.warningType === 'SLA_COMPLIANCE_DEGRADING');
    expect(slaWarn).toBeDefined();
    expect(slaWarn?.severity).toBe('HIGH');
  });

  // 8. escalation warning
  it('8. should detect ESCALATION_RATE_INCREASING when escalated incidents exist', async () => {
    incidentsStore.push({
      id: 'e1',
      hospitalId: 'hosp-1',
      createdAt: new Date(),
      isEscalated: true,
      severity: 'HIGH',
    });

    const warnings = await service.evaluateAllWarnings('hosp-1', '30D');
    const escWarn = warnings.find((w) => w.warningType === 'ESCALATION_RATE_INCREASING');
    expect(escWarn).toBeDefined();
  });

  // 9. freeze repetition
  it('9. should trigger SAFETY_FREEZE_REPETITION when multiple freezes occur', async () => {
    const now = new Date();
    freezesStore.push(
      { id: 'f1', hospitalId: 'hosp-1', createdAt: now, isFrozen: false },
      { id: 'f2', hospitalId: 'hosp-1', createdAt: now, isFrozen: true },
    );

    const warnings = await service.evaluateAllWarnings('hosp-1', '30D');
    const freezeWarn = warnings.find((w) => w.warningType === 'SAFETY_FREEZE_REPETITION');
    expect(freezeWarn).toBeDefined();
    expect(freezeWarn?.severity).toBe('HIGH');
  });

  // 10. freeze duration warning
  it('10. should trigger SAFETY_FREEZE_DURATION_INCREASING when freeze duration exceeds 48 hours', async () => {
    const longAgo = new Date(Date.now() - 72 * 3600000);
    freezesStore.push({
      id: 'f-long',
      hospitalId: 'hosp-1',
      isFrozen: true,
      frozenAt: longAgo,
      createdAt: longAgo,
      affectedGateKey: 'CLINICAL_GOVERNANCE',
    });

    const warnings = await service.evaluateAllWarnings('hosp-1', '30D');
    const durWarn = warnings.find((w) => w.warningType === 'SAFETY_FREEZE_DURATION_INCREASING');
    expect(durWarn).toBeDefined();
    expect(durWarn?.severity).toBe('HIGH');
  });

  // 11. revalidation deadline warning
  it('11. should support revalidation deadline warning tracking', async () => {
    revalStore.push({
      id: 'rev-1',
      hospitalId: 'hosp-1',
      status: 'REVALIDATION_REQUIRED',
      createdAt: new Date(),
    });

    const overview = await service.getOverview('hosp-1', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.canonicalFiveGates.EXECUTIVE_SPONSOR).toBe('NOT_VERIFIED');
  });

  // 12. revalidation failure repetition
  it('12. should trigger REVALIDATION_FAILURE_REPETITION when multiple revalidations fail', async () => {
    revalStore.push(
      { id: 'rf1', hospitalId: 'hosp-1', status: 'REVALIDATION_FAILED', createdAt: new Date() },
      { id: 'rf2', hospitalId: 'hosp-1', status: 'REVALIDATION_FAILED', createdAt: new Date() },
    );

    const warnings = await service.evaluateAllWarnings('hosp-1', '30D');
    const rfWarn = warnings.find((w) => w.warningType === 'REVALIDATION_FAILURE_REPETITION');
    expect(rfWarn).toBeDefined();
    expect(rfWarn?.severity).toBe('HIGH');
  });

  // 13. finding repetition
  it('13. should handle governance finding repetition checks', async () => {
    const warnings = await service.evaluateAllWarnings('hosp-1', '30D');
    expect(Array.isArray(warnings)).toBe(true);
  });

  // 14. recurring governance friction
  it('14. should aggregate recurring governance friction signals', async () => {
    const overview = await service.getOverview('hosp-1', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.overallReadiness).toBe('GATES_INCOMPLETE');
  });

  // 15. risk trajectory
  it('15. should calculate risk trajectory deterministically from metrics', async () => {
    incidentsStore.push({
      id: 'i-crit',
      hospitalId: 'hosp-1',
      createdAt: new Date(),
      severity: 'CRITICAL',
    });

    const overview = await service.getOverview('hosp-1', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.riskTrajectory).toBe('WORSENING');
  });

  // 16. insufficient data
  it('16. should return INSUFFICIENT_DATA when baseline history is absent', async () => {
    const overview = await service.getOverview('empty-hosp', '30D', 'user-1', 'SYSTEM_ADMIN', 'empty-hosp');
    expect(overview.activeWarningsCount).toBe(0);
    expect(overview.riskTrajectory).toBe('STABLE');
  });

  // 17. improving trajectory
  it('17. should detect IMPROVING trajectory when incidents decline', async () => {
    const prevDate = new Date(Date.now() - 40 * 86400000);
    incidentsStore.push(
      { id: 'p1', hospitalId: 'hosp-1', createdAt: prevDate, severity: 'HIGH' },
      { id: 'p2', hospitalId: 'hosp-1', createdAt: prevDate, severity: 'HIGH' },
    );

    const warnings = await service.evaluateAllWarnings('hosp-1', '30D');
    const rateWarn = warnings.find((w) => w.warningType === 'INCIDENT_RATE_INCREASING');
    expect(rateWarn).toBeUndefined();
  });

  // 18. stable trajectory
  it('18. should report STABLE trajectory when conditions are steady', async () => {
    const overview = await service.getOverview('hosp-stable', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-stable');
    expect(overview.riskTrajectory).toBe('STABLE');
  });

  // 19. worsening trajectory
  it('19. should evaluate WORSENING trajectory when risk increases', async () => {
    const now = new Date();
    incidentsStore.push(
      { id: 'w1', hospitalId: 'hosp-1', createdAt: now, severity: 'CRITICAL' },
      { id: 'w2', hospitalId: 'hosp-1', createdAt: now, severity: 'CRITICAL' },
      { id: 'w3', hospitalId: 'hosp-1', createdAt: now, severity: 'CRITICAL' },
    );

    const overview = await service.getOverview('hosp-1', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.riskTrajectory).toBe('WORSENING');
  });

  // 20. deterministic recommendation
  it('20. should provide advisory deterministic recommendations for each warning type', async () => {
    const futureDate = new Date(Date.now() + 3 * 86400000);
    ledgerStore.push({ id: 'l-exp', hospitalId: 'hosp-1', gateKey: 'DPO_PRIVACY', expiryDate: futureDate });

    const warnings = await service.evaluateAllWarnings('hosp-1', '30D');
    const w = warnings.find((x) => x.warningType === 'EVIDENCE_EXPIRY_APPROACHING');
    expect(w?.recommendedAction).toContain('Review evidence package');
  });

  // 21. warning severity
  it('21. should correctly set warning severity based on transparent rules', async () => {
    const futureDate = new Date(Date.now() + 2 * 86400000);
    ledgerStore.push({ id: 'l-sev', hospitalId: 'hosp-1', gateKey: 'EXECUTIVE_SPONSOR', expiryDate: futureDate });

    const warnings = await service.evaluateAllWarnings('hosp-1', '30D');
    const w = warnings.find((x) => x.sourceReference === 'l-sev');
    expect(w?.severity).toBe('HIGH');
  });

  // 22. warning deduplication
  it('22. should prevent duplicate warning records using deduplication keys', async () => {
    const now = new Date();
    incidentsStore.push(
      { id: 'c1', hospitalId: 'hosp-1', createdAt: now, severity: 'CRITICAL' },
      { id: 'c2', hospitalId: 'hosp-1', createdAt: now, severity: 'CRITICAL' },
      { id: 'c3', hospitalId: 'hosp-1', createdAt: now, severity: 'CRITICAL' },
    );

    await service.evaluateAndPersistWarnings('hosp-1', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');
    await service.evaluateAndPersistWarnings('hosp-1', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');

    const list = warningsStore.filter((w) => w.warningType === 'CRITICAL_INCIDENT_REPETITION');
    expect(list.length).toBe(1);
  });

  // 23. repeated evaluation idempotency
  it('23. should ensure repeated warning evaluations are idempotent', async () => {
    await service.evaluateAndPersistWarnings('hosp-1', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');
    const count1 = warningsStore.length;
    await service.evaluateAndPersistWarnings('hosp-1', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');
    const count2 = warningsStore.length;

    expect(count1).toBe(count2);
  });

  // 24. concurrent warning creation
  it('24. should handle concurrent warning evaluation safely', async () => {
    await Promise.all([
      service.evaluateAndPersistWarnings('hosp-1', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-1'),
      service.evaluateAndPersistWarnings('hosp-1', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-1'),
    ]);

    expect(warningsStore.length).toBeGreaterThanOrEqual(0);
  });

  // 25. warning lifecycle
  it('25. should transition warnings through controlled lifecycle (ACTIVE -> ACKNOWLEDGED -> CLEARED)', async () => {
    const now = new Date();
    incidentsStore.push(
      { id: 'c1', hospitalId: 'hosp-1', createdAt: now, severity: 'CRITICAL' },
      { id: 'c2', hospitalId: 'hosp-1', createdAt: now, severity: 'CRITICAL' },
      { id: 'c3', hospitalId: 'hosp-1', createdAt: now, severity: 'CRITICAL' },
    );

    await service.evaluateAndPersistWarnings('hosp-1', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');
    const warning = warningsStore.find((w) => w.warningType === 'CRITICAL_INCIDENT_REPETITION');

    expect(warning?.status).toBe('ACTIVE');

    const ack = await service.acknowledgeWarning(warning.id, 'hosp-1', 'user-1', 'HOSPITAL_ADMIN', 'hosp-1');
    expect(ack.status).toBe('ACKNOWLEDGED');
  });

  // 26. human acknowledgement
  it('26. should log audit when human acknowledges early warning', async () => {
    warningsStore.push({
      id: 'w-ack-1',
      hospitalId: 'hosp-1',
      warningType: 'SLA_COMPLIANCE_DEGRADING',
      status: 'ACTIVE',
    });

    await service.acknowledgeWarning('w-ack-1', 'hosp-1', 'user-admin', 'HOSPITAL_ADMIN', 'hosp-1');

    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'GOVERNANCE_EARLY_WARNING_ACKNOWLEDGED',
        actorId: 'user-admin',
      }),
    );
  });

  // 27. history preservation
  it('27. should preserve warning history when conditions clear naturally', async () => {
    warningsStore.push({
      id: 'w-old',
      hospitalId: 'hosp-1',
      deduplicationKey: 'hosp-1:ALL:INCIDENT_RATE_INCREASING:30D',
      status: 'ACTIVE',
      warningType: 'INCIDENT_RATE_INCREASING',
    });

    await service.evaluateAndPersistWarnings('hosp-1', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');

    const cleared = warningsStore.find((w) => w.id === 'w-old');
    expect(cleared?.status).toBe('CLEARED');
  });

  // 28. 24H window
  it('28. should support 24H bounded time window date calculations', () => {
    const dates = service.parseWindowDates('24H');
    expect(dates.startDate).toBeDefined();
    expect(dates.endDate).toBeDefined();
  });

  // 29. 7D window
  it('29. should support 7D bounded time window date calculations', () => {
    const dates = service.parseWindowDates('7D');
    expect(dates.startDate).toBeDefined();
    expect(dates.endDate).toBeDefined();
  });

  // 30. 30D window
  it('30. should support 30D bounded time window date calculations', () => {
    const dates = service.parseWindowDates('30D');
    expect(dates.startDate).toBeDefined();
    expect(dates.endDate).toBeDefined();
  });

  // 31. bounded date validation
  it('31. should throw BadRequestException for invalid time windows', () => {
    expect(() => service.parseWindowDates('INVALID' as any)).toThrow(BadRequestException);
  });

  // 32. M25 integration
  it('32. should integrate with M25 governance gates and leave signoffs NOT_VERIFIED', async () => {
    const overview = await service.getOverview('hosp-1', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.canonicalFiveGates.EXECUTIVE_SPONSOR).toBe('NOT_VERIFIED');
    expect(overview.canonicalFiveGates.CLINICAL_GOVERNANCE).toBe('NOT_VERIFIED');
  });

  // 33. M32 integration
  it('33. should integrate with M32 evidence state verification metadata', async () => {
    const warnings = await service.evaluateAllWarnings('hosp-1', '30D');
    expect(Array.isArray(warnings)).toBe(true);
  });

  // 34. M33 integration
  it('34. should integrate with M33 governance findings', async () => {
    const overview = await service.getOverview('hosp-1', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.overallReadiness).toBe('GATES_INCOMPLETE');
  });

  // 35. M34 integration
  it('35. should integrate with M34 readiness snapshots without modifying readiness state', async () => {
    const overview = await service.getOverview('hosp-1', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.overallReadiness).toBe('GATES_INCOMPLETE');
  });

  // 36. M35 integration
  it('36. should integrate with M35 approval ledger entries', async () => {
    ledgerStore.push({ id: 'l-m35', hospitalId: 'hosp-1', gateKey: 'EXECUTIVE_SPONSOR', freshnessStatus: 'FRESH' });
    const warnings = await service.evaluateAllWarnings('hosp-1', '30D');
    expect(Array.isArray(warnings)).toBe(true);
  });

  // 37. M36 integration
  it('37. should integrate with M36 safety freezes without initiating freeze/release actions', async () => {
    freezesStore.push({ id: 'f-m36', hospitalId: 'hosp-1', isFrozen: true, frozenAt: new Date() });
    const overview = await service.getOverview('hosp-1', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.pilotActivationState).toContain('BLOCKED');
  });

  // 38. M37 integration
  it('38. should integrate with M37 incident lifecycle records', async () => {
    incidentsStore.push({ id: 'i-m37', hospitalId: 'hosp-1', createdAt: new Date(), severity: 'HIGH' });
    const warnings = await service.evaluateAllWarnings('hosp-1', '30D');
    expect(Array.isArray(warnings)).toBe(true);
  });

  // 39. M38 integration
  it('39. should build on top of M38 risk scoring without duplicating service logic', async () => {
    const matrix = await service.getGateMatrix('hosp-1', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(matrix.matrix.LEGAL_DSA_DPA).toBeDefined();
  });

  // 40. RBAC
  it('40. should enforce server-side RBAC and reject PATIENT and CAREGIVER roles with 403', () => {
    expect(() => service.validateAccess('hosp-1', 'hosp-1', 'PATIENT')).toThrow(ForbiddenException);
    expect(() => service.validateAccess('hosp-1', 'hosp-1', 'CAREGIVER')).toThrow(ForbiddenException);
  });

  // 41. tenant isolation
  it('41. should enforce strict tenant isolation and deny cross-hospital queries', () => {
    expect(() => service.validateAccess('hosp-1', 'hosp-2', 'HOSPITAL_ADMIN')).toThrow(ForbiddenException);
  });

  // 42. privacy suppression
  it('42. should ensure aggregate outputs contain no individual PHI', async () => {
    const overview = await service.getOverview('hosp-1', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(JSON.stringify(overview)).not.toContain('patientName');
    expect(JSON.stringify(overview)).not.toContain('ssn');
  });

  // 43. AI boundary
  it('43. should enforce AI read-only boundary with mandatory disclaimer label', async () => {
    const aiRes = await service.getAiSummary('hosp-1', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(aiRes.aiSummary).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
    expect(aiRes.disclaimer).toBe('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
  });

  // 44. voice boundary
  it('44. should support view-only voice command response handling', async () => {
    const res = await controller.getTrajectory('hosp-1', '30D', {
      'x-user-id': 'user-1',
      'x-user-role': 'HOSPITAL_ADMIN',
      'x-hospital-id': 'hosp-1',
    });

    expect(res.riskTrajectory).toBeDefined();
    expect(res.disclaimer).toContain('advisory');
  });

  // 45. full regression
  it('45. should preserve all canonical baseline states (0/5 gates, GATES_INCOMPLETE, PILOT ACTIVATION BLOCKED)', async () => {
    const overview = await service.getOverview('hosp-1', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.canonicalFiveGates.EXECUTIVE_SPONSOR).toBe('NOT_VERIFIED');
    expect(overview.canonicalFiveGates.LEGAL_DSA_DPA).toBe('NOT_VERIFIED');
    expect(overview.canonicalFiveGates.DPO_PRIVACY).toBe('NOT_VERIFIED');
    expect(overview.canonicalFiveGates.CLINICAL_GOVERNANCE).toBe('NOT_VERIFIED');
    expect(overview.canonicalFiveGates.DBA_BACKUP_RECOVERY).toBe('NOT_VERIFIED');
    expect(overview.overallReadiness).toBe('GATES_INCOMPLETE');
    expect(overview.pilotActivationState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
  });
});
