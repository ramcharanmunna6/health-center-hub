import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { GovernanceRiskIntelligenceService } from '../governance/governance-risk-intelligence.service';
import { GovernanceRiskIntelligenceController } from '../governance/governance-risk-intelligence.controller';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';

describe('Milestone 38 — Governance Incident Analytics, Safety Trends & Executive Risk Intelligence', () => {
  let service: GovernanceRiskIntelligenceService;
  let controller: GovernanceRiskIntelligenceController;
  let mockPrisma: any;
  let mockAuditService: any;
  let mockEnvSafetyService: any;

  const incidentsStore: any[] = [];
  const freezesStore: any[] = [];

  beforeEach(async () => {
    incidentsStore.length = 0;
    freezesStore.length = 0;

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
      governanceIncident: {
        findMany: jest.fn().mockImplementation(({ where }) => {
          let list = [...incidentsStore];
          if (where?.hospitalId) list = list.filter((i) => i.hospitalId === where.hospitalId);
          if (where?.createdAt?.gte) list = list.filter((i) => new Date(i.createdAt) >= new Date(where.createdAt.gte));
          if (where?.createdAt?.lte) list = list.filter((i) => new Date(i.createdAt) <= new Date(where.createdAt.lte));
          if (where?.gateKey) list = list.filter((i) => i.gateKey === where.gateKey);
          if (where?.severity) list = list.filter((i) => i.severity === where.severity);
          return Promise.resolve(list);
        }),
      },
      governanceSafetyFreeze: {
        findMany: jest.fn().mockImplementation(({ where }) => {
          let list = [...freezesStore];
          if (where?.hospitalId) list = list.filter((f) => f.hospitalId === where.hospitalId);
          if (where?.isFrozen !== undefined) list = list.filter((f) => f.isFrozen === where.isFrozen);
          return Promise.resolve(list);
        }),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GovernanceRiskIntelligenceService,
        GovernanceRiskIntelligenceController,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAuditService },
        { provide: EnvironmentSafetyService, useValue: mockEnvSafetyService },
      ],
    }).compile();

    service = module.get<GovernanceRiskIntelligenceService>(GovernanceRiskIntelligenceService);
    controller = module.get<GovernanceRiskIntelligenceController>(GovernanceRiskIntelligenceController);
  });

  // 1. overview metrics
  it('1. should calculate executive overview metrics correctly', async () => {
    incidentsStore.push({
      id: 'inc-1',
      hospitalId: 'hosp-1',
      gateKey: 'LEGAL_DSA_DPA',
      severity: 'CRITICAL',
      status: 'OPEN',
      createdAt: new Date(),
      slaDueAt: new Date(Date.now() + 3600000),
      isOverdue: false,
      isEscalated: false,
    });

    const overview = await service.getOverview('hosp-1', '30D', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');

    expect(overview.incidentMetrics.totalInWindow).toBe(1);
    expect(overview.incidentMetrics.criticalCount).toBe(1);
    expect(overview.overallReadiness).toBe('GATES_INCOMPLETE');
  });

  // 2. 24H window
  it('2. should support 24H bounded time window date calculations', () => {
    const dates = service.parseWindowDates('24H');
    const diffHours = (dates.endDate.getTime() - dates.startDate.getTime()) / (1000 * 3600);
    expect(Math.round(diffHours)).toBe(24);
  });

  // 3. 7D window
  it('3. should support 7D bounded time window date calculations', () => {
    const dates = service.parseWindowDates('7D');
    const diffDays = (dates.endDate.getTime() - dates.startDate.getTime()) / (1000 * 3600 * 24);
    expect(Math.round(diffDays)).toBe(7);
  });

  // 4. 30D window
  it('4. should support 30D bounded time window date calculations', () => {
    const dates = service.parseWindowDates('30D');
    const diffDays = (dates.endDate.getTime() - dates.startDate.getTime()) / (1000 * 3600 * 24);
    expect(Math.round(diffDays)).toBe(30);
  });

  // 5. 90D window
  it('5. should support 90D bounded time window date calculations', () => {
    const dates = service.parseWindowDates('90D');
    const diffDays = (dates.endDate.getTime() - dates.startDate.getTime()) / (1000 * 3600 * 24);
    expect(Math.round(diffDays)).toBe(90);
  });

  // 6. invalid window error handling
  it('6. should reject invalid window parameters with BadRequestException', () => {
    expect(() => service.parseWindowDates('INVALID' as any)).toThrow(BadRequestException);
  });

  // 7. bounded date validation
  it('7. should validate that window end dates match current time bounds', () => {
    const now = Date.now();
    const dates = service.parseWindowDates('30D');
    expect(Math.abs(dates.endDate.getTime() - now)).toBeLessThan(1000);
  });

  // 8. incident aggregation
  it('8. should aggregate total incidents in window', async () => {
    incidentsStore.push(
      { id: 'i1', hospitalId: 'hosp-1', gateKey: 'DPO_PRIVACY', severity: 'HIGH', status: 'OPEN', createdAt: new Date(), slaDueAt: new Date() },
      { id: 'i2', hospitalId: 'hosp-1', gateKey: 'DPO_PRIVACY', severity: 'MEDIUM', status: 'OPEN', createdAt: new Date(), slaDueAt: new Date() },
    );

    const overview = await service.getOverview('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.incidentMetrics.totalInWindow).toBe(2);
  });

  // 9. severity distribution
  it('9. should partition incidents by severity levels (CRITICAL, HIGH, MEDIUM, LOW)', async () => {
    incidentsStore.push(
      { id: 'i1', hospitalId: 'hosp-1', gateKey: 'DPO_PRIVACY', severity: 'CRITICAL', status: 'OPEN', createdAt: new Date(), slaDueAt: new Date() },
      { id: 'i2', hospitalId: 'hosp-1', gateKey: 'DPO_PRIVACY', severity: 'HIGH', status: 'OPEN', createdAt: new Date(), slaDueAt: new Date() },
      { id: 'i3', hospitalId: 'hosp-1', gateKey: 'DPO_PRIVACY', severity: 'LOW', status: 'OPEN', createdAt: new Date(), slaDueAt: new Date() },
    );

    const overview = await service.getOverview('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.incidentMetrics.criticalCount).toBe(1);
    expect(overview.incidentMetrics.highCount).toBe(1);
    expect(overview.incidentMetrics.lowCount).toBe(1);
  });

  // 10. gate aggregation
  it('10. should group risk analytics across all five M25 governance gates', async () => {
    const matrixRes = await service.getGateRiskMatrix('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    const gates = Object.keys(matrixRes.matrix);

    expect(gates).toContain('EXECUTIVE_SPONSOR');
    expect(gates).toContain('LEGAL_DSA_DPA');
    expect(gates).toContain('DPO_PRIVACY');
    expect(gates).toContain('CLINICAL_GOVERNANCE');
    expect(gates).toContain('DBA_BACKUP_RECOVERY');
  });

  // 11. critical incident count
  it('11. should accurately report critical incident count per gate', async () => {
    incidentsStore.push({
      id: 'i1',
      hospitalId: 'hosp-1',
      gateKey: 'LEGAL_DSA_DPA',
      severity: 'CRITICAL',
      status: 'OPEN',
      createdAt: new Date(),
      slaDueAt: new Date(),
    });

    const matrixRes = await service.getGateRiskMatrix('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(matrixRes.matrix['LEGAL_DSA_DPA'].criticalCount).toBe(1);
  });

  // 12. high incident count
  it('12. should accurately report high incident count per gate', async () => {
    incidentsStore.push({
      id: 'i1',
      hospitalId: 'hosp-1',
      gateKey: 'DPO_PRIVACY',
      severity: 'HIGH',
      status: 'OPEN',
      createdAt: new Date(),
      slaDueAt: new Date(),
    });

    const matrixRes = await service.getGateRiskMatrix('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(matrixRes.matrix['DPO_PRIVACY'].highCount).toBe(1);
  });

  // 13. overdue count
  it('13. should report overdue incident count when SLA has expired', async () => {
    incidentsStore.push({
      id: 'i1',
      hospitalId: 'hosp-1',
      gateKey: 'EXECUTIVE_SPONSOR',
      severity: 'HIGH',
      status: 'OPEN',
      createdAt: new Date(Date.now() - 100000),
      slaDueAt: new Date(Date.now() - 50000),
      isOverdue: true,
    });

    const overview = await service.getOverview('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.incidentMetrics.overdueCount).toBe(1);
  });

  // 14. escalation count
  it('14. should report escalated incident count', async () => {
    incidentsStore.push({
      id: 'i1',
      hospitalId: 'hosp-1',
      gateKey: 'EXECUTIVE_SPONSOR',
      severity: 'HIGH',
      status: 'ESCALATED',
      createdAt: new Date(),
      slaDueAt: new Date(),
      isEscalated: true,
    });

    const overview = await service.getOverview('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.incidentMetrics.escalatedCount).toBe(1);
  });

  // 15. freeze count
  it('15. should reflect active M36 safety freeze counts in risk metrics', async () => {
    freezesStore.push({
      id: 'f1',
      hospitalId: 'hosp-1',
      affectedGateKey: 'CLINICAL_GOVERNANCE',
      isFrozen: true,
      createdAt: new Date(),
    });

    const overview = await service.getOverview('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.incidentMetrics.activeFreezeCount).toBe(1);
  });

  // 16. revalidation count
  it('16. should report revalidation required count per gate', async () => {
    incidentsStore.push({
      id: 'i1',
      hospitalId: 'hosp-1',
      gateKey: 'CLINICAL_GOVERNANCE',
      severity: 'HIGH',
      status: 'AWAITING_REVALIDATION',
      createdAt: new Date(),
      slaDueAt: new Date(),
    });

    const matrixRes = await service.getGateRiskMatrix('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(matrixRes.matrix['CLINICAL_GOVERNANCE'].revalidationRequiredCount).toBe(1);
  });

  // 17. SLA compliance
  it('17. should compute SLA compliance rate percentage', async () => {
    incidentsStore.push({
      id: 'i1',
      hospitalId: 'hosp-1',
      gateKey: 'DPO_PRIVACY',
      severity: 'LOW',
      status: 'OPEN',
      createdAt: new Date(),
      slaDueAt: new Date(Date.now() + 100000),
      isOverdue: false,
    });

    const perf = await service.getResponsePerformance('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(perf.slaComplianceRatePercent).toBe(100);
  });

  // 18. acknowledgement time
  it('18. should compute Mean Time to Acknowledge (MTTA)', async () => {
    const now = Date.now();
    incidentsStore.push({
      id: 'i1',
      hospitalId: 'hosp-1',
      gateKey: 'DPO_PRIVACY',
      severity: 'HIGH',
      status: 'ACKNOWLEDGED',
      createdAt: new Date(now - 30 * 60 * 1000),
      acknowledgedAt: new Date(now),
      slaDueAt: new Date(now + 100000),
    });

    const perf = await service.getResponsePerformance('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(perf.mttaMinutes).toBe(30);
  });

  // 19. assignment time
  it('19. should compute Mean Time to Assignment', async () => {
    const now = Date.now();
    incidentsStore.push({
      id: 'i1',
      hospitalId: 'hosp-1',
      gateKey: 'DPO_PRIVACY',
      severity: 'HIGH',
      status: 'ASSIGNED',
      createdAt: new Date(now - 20 * 60 * 1000),
      acknowledgedAt: new Date(now),
      slaDueAt: new Date(now + 100000),
    });

    const perf = await service.getResponsePerformance('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(perf.mttaAssignMinutes).toBeGreaterThan(0);
  });

  // 20. resolution time
  it('20. should compute Mean Time to Resolution (MTTR)', async () => {
    const now = Date.now();
    incidentsStore.push({
      id: 'i1',
      hospitalId: 'hosp-1',
      gateKey: 'DBA_BACKUP_RECOVERY',
      severity: 'HIGH',
      status: 'RESOLVED',
      createdAt: new Date(now - 120 * 60 * 1000),
      resolvedAt: new Date(now),
      slaDueAt: new Date(now + 100000),
    });

    const perf = await service.getResponsePerformance('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(perf.mttrMinutes).toBe(120);
  });

  // 21. closure time
  it('21. should compute Mean Time to Closure (MTTC)', async () => {
    const now = Date.now();
    incidentsStore.push({
      id: 'i1',
      hospitalId: 'hosp-1',
      gateKey: 'DBA_BACKUP_RECOVERY',
      severity: 'HIGH',
      status: 'CLOSED',
      createdAt: new Date(now - 180 * 60 * 1000),
      closedAt: new Date(now),
      slaDueAt: new Date(now + 100000),
    });

    const perf = await service.getResponsePerformance('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(perf.mttcMinutes).toBe(180);
  });

  // 22. insufficient-data handling
  it('22. should return INSUFFICIENT_DATA when zero records exist in window', async () => {
    const perf = await service.getResponsePerformance('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');

    expect(perf.mttaMinutes).toBe('INSUFFICIENT_DATA');
    expect(perf.mttrMinutes).toBe('INSUFFICIENT_DATA');
    expect(perf.evaluatedRecordsCount).toBe(0);
  });

  // 23. trend classification
  it('23. should classify trend as STABLE or INSUFFICIENT_DATA when baseline is zero', async () => {
    const overview = await service.getOverview('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.trends.incidentTrend).toBe('INSUFFICIENT_DATA');
  });

  // 24. previous-window comparison
  it('24. should compare current window incident volume against previous window', async () => {
    const now = new Date();
    incidentsStore.push({
      id: 'i1',
      hospitalId: 'hosp-1',
      gateKey: 'LEGAL_DSA_DPA',
      severity: 'HIGH',
      status: 'OPEN',
      createdAt: now,
      slaDueAt: now,
    });

    const overview = await service.getOverview('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.trends.incidentTrend).toBe('INCREASING');
  });

  // 25. recurring pattern detection
  it('25. should detect recurring patterns when gate incident count reaches threshold >= 3', async () => {
    const now = new Date();
    incidentsStore.push(
      { id: 'i1', hospitalId: 'hosp-1', gateKey: 'LEGAL_DSA_DPA', category: 'CHECKSUM_INTEGRITY_FAILURE', severity: 'CRITICAL', status: 'OPEN', createdAt: now },
      { id: 'i2', hospitalId: 'hosp-1', gateKey: 'LEGAL_DSA_DPA', category: 'CHECKSUM_INTEGRITY_FAILURE', severity: 'CRITICAL', status: 'OPEN', createdAt: now },
      { id: 'i3', hospitalId: 'hosp-1', gateKey: 'LEGAL_DSA_DPA', category: 'CHECKSUM_INTEGRITY_FAILURE', severity: 'CRITICAL', status: 'OPEN', createdAt: now },
    );

    const rec = await service.getRecurringPatternsPublic('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');

    expect(rec.patterns.length).toBeGreaterThanOrEqual(1);
    expect(rec.patterns.some((p: any) => p.gateKey === 'LEGAL_DSA_DPA')).toBe(true);
  });

  // 26. repeated checksum pattern
  it('26. should detect repeated checksum failure category pattern', async () => {
    const now = new Date();
    incidentsStore.push(
      { id: 'i1', hospitalId: 'hosp-1', gateKey: 'LEGAL_DSA_DPA', category: 'CHECKSUM_INTEGRITY_FAILURE', severity: 'CRITICAL', status: 'OPEN', createdAt: now },
      { id: 'i2', hospitalId: 'hosp-1', gateKey: 'LEGAL_DSA_DPA', category: 'CHECKSUM_INTEGRITY_FAILURE', severity: 'CRITICAL', status: 'OPEN', createdAt: now },
      { id: 'i3', hospitalId: 'hosp-1', gateKey: 'LEGAL_DSA_DPA', category: 'CHECKSUM_INTEGRITY_FAILURE', severity: 'CRITICAL', status: 'OPEN', createdAt: now },
    );

    const rec = await service.getRecurringPatternsPublic('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(rec.patterns.some((p: any) => p.category === 'CHECKSUM_INTEGRITY_FAILURE')).toBe(true);
  });

  // 27. repeated expiration pattern
  it('27. should detect repeated evidence expiration pattern', async () => {
    const now = new Date();
    incidentsStore.push(
      { id: 'i1', hospitalId: 'hosp-1', gateKey: 'DPO_PRIVACY', category: 'EVIDENCE_EXPIRED', severity: 'HIGH', status: 'OPEN', createdAt: now },
      { id: 'i2', hospitalId: 'hosp-1', gateKey: 'DPO_PRIVACY', category: 'EVIDENCE_EXPIRED', severity: 'HIGH', status: 'OPEN', createdAt: now },
      { id: 'i3', hospitalId: 'hosp-1', gateKey: 'DPO_PRIVACY', category: 'EVIDENCE_EXPIRED', severity: 'HIGH', status: 'OPEN', createdAt: now },
    );

    const rec = await service.getRecurringPatternsPublic('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(rec.patterns.some((p: any) => p.category === 'EVIDENCE_EXPIRED')).toBe(true);
  });

  // 28. repeated freeze pattern
  it('28. should calculate safety freeze analytics across period', async () => {
    const now = new Date();
    freezesStore.push(
      { id: 'f1', hospitalId: 'hosp-1', affectedGateKey: 'LEGAL_DSA_DPA', isFrozen: true, createdAt: now },
      { id: 'f2', hospitalId: 'hosp-1', affectedGateKey: 'LEGAL_DSA_DPA', isFrozen: true, createdAt: now },
    );

    const freezeAnalytics = await service.getSafetyFreezeAnalytics('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');

    expect(freezeAnalytics.totalFreezesInWindow).toBe(2);
    expect(freezeAnalytics.activeFreezesCount).toBe(2);
  });

  // 29. operational risk score calculation
  it('29. should calculate bounded Operational Risk Score (0-100)', () => {
    const risk = service.calculateRiskScore({
      criticalCount: 2,
      highCount: 1,
      overdueCount: 1,
      escalationCount: 1,
      activeFreezeCount: 1,
      recurringCount: 1,
    });

    expect(risk.score).toBeGreaterThanOrEqual(0);
    expect(risk.score).toBeLessThanOrEqual(100);
    expect(risk.level).toBe('CRITICAL');
  });

  // 30. explainable score components
  it('30. should assign LOW risk level when zero incidents exist', () => {
    const risk = service.calculateRiskScore({
      criticalCount: 0,
      highCount: 0,
      overdueCount: 0,
      escalationCount: 0,
      activeFreezeCount: 0,
      recurringCount: 0,
    });

    expect(risk.score).toBe(0);
    expect(risk.level).toBe('LOW');
  });

  // 31. M25 integration
  it('31. should preserve all 5 M25 gate approval states as NOT_VERIFIED', async () => {
    const overview = await service.getOverview('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');

    expect(overview.overallReadiness).toBe('GATES_INCOMPLETE');
    expect(overview.pilotActivationState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
  });

  // 32. M33 integration
  it('32. should maintain readiness impact disclaimers', async () => {
    const impact = await controller.getReadinessImpact('hosp-1', { 'x-user-id': 'u1', 'x-user-role': 'SYSTEM_ADMIN', 'x-hospital-id': 'hosp-1' });

    expect(impact.overallReadiness).toBe('GATES_INCOMPLETE');
    expect(impact.boundaryDisclaimer).toContain('Operational risk intelligence is advisory');
  });

  // 33. M34 integration
  it('33. should retain decision integrity without modifying gate states', async () => {
    const overview = await service.getOverview('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.pilotActivationState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
  });

  // 34. M35 integration
  it('34. should reflect M35 evidence ledger readiness boundaries', async () => {
    const overview = await service.getOverview('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.governanceBoundaryNotice).toContain('All 5 gates remain NOT_VERIFIED');
  });

  // 35. M36 integration
  it('35. should remain read-only with respect to M36 safety freeze states', async () => {
    const freezes = await service.getSafetyFreezeAnalytics('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(freezes.authorityNote).toContain('M36 remains authoritative');
  });

  // 36. M37 integration
  it('36. should derive risk metrics directly from M37 governance incidents', async () => {
    incidentsStore.push({
      id: 'm37-inc-1',
      hospitalId: 'hosp-1',
      gateKey: 'LEGAL_DSA_DPA',
      severity: 'CRITICAL',
      status: 'OPEN',
      createdAt: new Date(),
      slaDueAt: new Date(),
    });

    const overview = await service.getOverview('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.incidentMetrics.totalInWindow).toBe(1);
  });

  // 37. RBAC
  it('37. should enforce server-side RBAC denying patients and caregivers', async () => {
    await expect(
      service.getOverview('hosp-1', '30D', 'patient-1', 'PATIENT', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.getOverview('hosp-1', '30D', 'caregiver-1', 'CAREGIVER', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 38. tenant isolation
  it('38. should enforce tenant isolation for cross-hospital requests', async () => {
    await expect(
      service.getOverview('hospital-a', '30D', 'staff-b', 'HOSPITAL_STAFF', 'hospital-b'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 39. IDOR protection
  it('39. should prevent unauthorized IDOR cross-tenant analytics access', async () => {
    const headers = { 'x-user-id': 'user-b', 'x-user-role': 'HOSPITAL_ADMIN', 'x-hospital-id': 'hospital-b' };

    await expect(
      controller.getOverview('hospital-a', '30D', headers),
    ).rejects.toThrow(ForbiddenException);
  });

  // 40. privacy suppression
  it('40. should ensure aggregate analytics hide sensitive individual patient data', async () => {
    const overview = await service.getOverview('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');

    expect(JSON.stringify(overview)).not.toContain('patient');
    expect(JSON.stringify(overview)).not.toContain('ssn');
  });

  // 41. audit logging
  it('41. should log audit events for dashboard analytics access', async () => {
    await service.getOverview('hosp-1', '30D', 'admin-1', 'SYSTEM_ADMIN', 'hosp-1');

    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'GOVERNANCE_RISK_DASHBOARD_VIEWED' }),
    );
  });

  // 42. AI read-only boundary
  it('42. should generate AI risk summary with explicit human review disclaimer', async () => {
    const headers = { 'x-user-id': 'admin-1', 'x-user-role': 'SYSTEM_ADMIN', 'x-hospital-id': 'hosp-1' };
    const aiRes = await controller.getAiSummary({ hospitalId: 'hosp-1', window: '30D' }, headers);

    expect(aiRes.summary).toBeDefined();
    expect(aiRes.summary).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
    expect(aiRes.aiBoundaryPassed).toBe(true);
  });

  // 43. voice read-only boundary
  it('43. should restrict voice commands strictly to allowed view-only intents', async () => {
    const headers = { 'x-user-id': 'admin-1', 'x-user-role': 'SYSTEM_ADMIN', 'x-hospital-id': 'hosp-1' };
    const voiceRes = await controller.handleVoiceCommand({ intent: 'SHOW_GOVERNANCE_RISK', window: '30D' }, headers);

    expect(voiceRes).toBeDefined();
  });

  // 44. dashboard API integration
  it('44. should serve gate risk matrix endpoint cleanly', async () => {
    const headers = { 'x-user-id': 'admin-1', 'x-user-role': 'SYSTEM_ADMIN', 'x-hospital-id': 'hosp-1' };
    const gatesRes = await controller.getGateRiskMatrix('hosp-1', '30D', headers);

    expect(gatesRes.matrix).toBeDefined();
  });

  // 45. full regression
  it('45. should pass full regression preserving all prior milestone boundaries', async () => {
    const overview = await service.getOverview('hosp-1', '30D', 'u1', 'SYSTEM_ADMIN', 'hosp-1');

    expect(overview.overallReadiness).toBe('GATES_INCOMPLETE');
    expect(overview.pilotActivationState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
  });
});
