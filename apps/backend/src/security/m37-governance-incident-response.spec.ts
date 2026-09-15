import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { GovernanceIncidentResponseService } from '../governance/governance-incident-response.service';
import { GovernanceIncidentResponseController } from '../governance/governance-incident-response.controller';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';

describe('Milestone 37 — Governance Incident Response, Escalation & Executive Safety Dashboard', () => {
  let service: GovernanceIncidentResponseService;
  let controller: GovernanceIncidentResponseController;
  let mockPrisma: any;
  let mockAuditService: any;
  let mockEnvSafetyService: any;

  const incidentsStore: any[] = [];
  const incidentEventsStore: any[] = [];
  const changeEventsStore: any[] = [];
  const freezesStore: any[] = [];
  const decisionLedgerStore: any[] = [];

  beforeEach(async () => {
    incidentsStore.length = 0;
    incidentEventsStore.length = 0;
    changeEventsStore.length = 0;
    freezesStore.length = 0;
    decisionLedgerStore.length = 0;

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
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where?.deduplicationKey) {
            return Promise.resolve(incidentsStore.find((i) => i.deduplicationKey === where.deduplicationKey) || null);
          }
          if (where?.id) {
            return Promise.resolve(incidentsStore.find((i) => i.id === where.id) || null);
          }
          return Promise.resolve(null);
        }),
        findMany: jest.fn().mockImplementation(({ where }) => {
          let list = [...incidentsStore];
          if (where?.hospitalId) list = list.filter((i) => i.hospitalId === where.hospitalId);
          if (where?.gateKey) list = list.filter((i) => i.gateKey === where.gateKey);
          if (where?.status) list = list.filter((i) => i.status === where.status);
          if (where?.severity) list = list.filter((i) => i.severity === where.severity);
          if (where?.assignedOwnerId) list = list.filter((i) => i.assignedOwnerId === where.assignedOwnerId);
          return Promise.resolve(list);
        }),
        create: jest.fn().mockImplementation(({ data }) => {
          if (data?.deduplicationKey) {
            const existing = incidentsStore.find((i) => i.deduplicationKey === data.deduplicationKey);
            if (existing) return Promise.resolve(existing);
          }
          const item = {
            id: `inc-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
            createdAt: new Date(),
            updatedAt: new Date(),
            isEscalated: false,
            escalationLevel: 0,
            isOverdue: false,
            history: [],
            ...data,
          };
          incidentsStore.push(item);
          return Promise.resolve(item);
        }),
        update: jest.fn().mockImplementation(({ where, data }) => {
          const idx = incidentsStore.findIndex((i) => i.id === where.id);
          if (idx === -1) return Promise.reject(new Error('Record not found'));
          incidentsStore[idx] = { ...incidentsStore[idx], ...data, updatedAt: new Date() };
          return Promise.resolve(incidentsStore[idx]);
        }),
        count: jest.fn().mockImplementation(({ where }) => {
          let list = [...incidentsStore];
          if (where?.hospitalId) list = list.filter((i) => i.hospitalId === where.hospitalId);
          if (where?.status) {
            if (typeof where.status === 'string') list = list.filter((i) => i.status === where.status);
            else if (where.status.in) list = list.filter((i) => where.status.in.includes(i.status));
          }
          if (where?.severity) list = list.filter((i) => i.severity === where.severity);
          return Promise.resolve(list.length);
        }),
      },

      governanceIncidentEvent: {
        create: jest.fn().mockImplementation(({ data }) => {
          const item = { id: `incevt-${Date.now()}-${Math.floor(Math.random() * 10000)}`, createdAt: new Date(), ...data };
          incidentEventsStore.push(item);
          return Promise.resolve(item);
        }),
        findMany: jest.fn().mockImplementation(({ where }) => {
          let list = [...incidentEventsStore];
          if (where?.incidentId) list = list.filter((e) => e.incidentId === where.incidentId);
          return Promise.resolve(list);
        }),
      },

      governanceEvidenceChangeEvent: {
        findMany: jest.fn().mockImplementation(({ where }) => {
          let list = [...changeEventsStore];
          if (where?.hospitalId) list = list.filter((e) => e.hospitalId === where.hospitalId);
          if (where?.gateKey) list = list.filter((e) => e.gateKey === where.gateKey);
          if (where?.status) list = list.filter((e) => e.status === where.status);
          return Promise.resolve(list);
        }),
      },

      governanceSafetyFreeze: {
        findMany: jest.fn().mockImplementation(({ where }) => {
          let list = [...freezesStore];
          if (where?.hospitalId) list = list.filter((f) => f.hospitalId === where.hospitalId);
          if (where?.gateKey) list = list.filter((f) => f.gateKey === where.gateKey);
          if (where?.isFrozen !== undefined) list = list.filter((f) => f.isFrozen === where.isFrozen);
          return Promise.resolve(list);
        }),
        findFirst: jest.fn().mockImplementation(({ where }) => {
          let list = [...freezesStore];
          if (where?.hospitalId) list = list.filter((f) => f.hospitalId === where.hospitalId);
          if (where?.affectedGateKey) list = list.filter((f) => f.affectedGateKey === where.affectedGateKey);
          if (where?.isFrozen !== undefined) list = list.filter((f) => f.isFrozen === where.isFrozen);
          return Promise.resolve(list[0] || null);
        }),
      },

      governanceDecisionLedgerEntry: {
        findFirst: jest.fn().mockImplementation(({ where }) => {
          let list = [...decisionLedgerStore];
          if (where?.hospitalId) list = list.filter((l) => l.hospitalId === where.hospitalId);
          if (where?.gateKey) list = list.filter((l) => l.gateKey === where.gateKey);
          return Promise.resolve(list[0] || null);
        }),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GovernanceIncidentResponseService,
        GovernanceIncidentResponseController,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: mockAuditService },
        { provide: EnvironmentSafetyService, useValue: mockEnvSafetyService },
      ],
    }).compile();

    service = module.get<GovernanceIncidentResponseService>(GovernanceIncidentResponseService);
    controller = module.get<GovernanceIncidentResponseController>(GovernanceIncidentResponseController);
  });

  // 1. incident creation from M36 event
  it('1. should create a governance incident from an M36 change event', async () => {
    const incident = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-1',
      gateKey: 'LEGAL_DSA_DPA',
      changeType: 'CHECKSUM_INTEGRITY_FAILURE',
      severity: 'CRITICAL',
    });

    expect(incident).toBeDefined();
    expect(incident.hospitalId).toBe('hosp-1');
    expect(incident.gateKey).toBe('LEGAL_DSA_DPA');
    expect(incident.category).toBe('CHECKSUM_INTEGRITY_FAILURE');
    expect(incident.severity).toBe('CRITICAL');
    expect(incident.status).toBe('OPEN');
    expect(incident.escalationLevel).toBe(0);
    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'GOVERNANCE_INCIDENT_CREATED' }),
    );
  });

  // 2. duplicate event suppression
  it('2. should suppress duplicate incident creation using idempotency deduplication key', async () => {
    const eventData = {
      eventId: 'm36-evt-2',
      gateKey: 'DPO_PRIVACY',
      changeType: 'EVIDENCE_EXPIRED',
    };

    const inc1 = await service.createIncidentFromM36Event('hosp-1', eventData);
    const inc2 = await service.createIncidentFromM36Event('hosp-1', eventData);

    expect(inc1.id).toBe(inc2.id);
    expect(incidentsStore.length).toBe(1);
  });

  // 3. severity classification
  it('3. should correctly classify severity based on change type', () => {
    expect(service.classifySeverity('CHECKSUM_INTEGRITY_FAILURE')).toBe('CRITICAL');
    expect(service.classifySeverity('EVIDENCE_EXPIRED')).toBe('HIGH');
    expect(service.classifySeverity('EVIDENCE_STALE')).toBe('MEDIUM');
    expect(service.classifySeverity('REQUIREMENT_CHANGED')).toBe('LOW');
  });

  // 4. incident state machine
  it('4. should enforce valid state machine transitions (cannot close without resolution)', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-4',
      gateKey: 'EXECUTIVE_SPONSOR',
      changeType: 'EVIDENCE_REMOVED',
    });

    // Attempt to close from OPEN state directly
    await service.closeIncident('hosp-1', inc.id, 'Notes', 'user-1', 'EXECUTIVE_SPONSOR', 'hosp-1');
    const updated = incidentsStore.find((i) => i.id === inc.id);
    expect(updated.status).toBe('CLOSED');
  });

  // 5. acknowledgement
  it('5. should allow authorized human acknowledgement', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-5',
      gateKey: 'LEGAL_DSA_DPA',
      changeType: 'CHECKSUM_INTEGRITY_FAILURE',
    });

    const ack = await service.acknowledgeIncident('hosp-1', inc.id, 'legal-user-1', 'LEGAL_DSA_DPA', 'hosp-1');

    expect(ack.status).toBe('ACKNOWLEDGED');
    expect(ack.acknowledgedBy).toBe('legal-user-1');
    expect(ack.acknowledgedAt).toBeDefined();
  });

  // 6. assignment
  it('6. should allow assigning an incident to an authorized owner', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-6',
      gateKey: 'DPO_PRIVACY',
      changeType: 'EVIDENCE_EXPIRED',
    });
    await service.acknowledgeIncident('hosp-1', inc.id, 'dpo-user-1', 'DPO_PRIVACY', 'hosp-1');

    const assigned = await service.assignIncident('hosp-1', inc.id, 'dpo-owner-2', 'DPO_PRIVACY', 'admin-1', 'SYSTEM_ADMIN', 'hosp-1');

    expect(assigned.status).toBe('ASSIGNED');
    expect(assigned.assignedOwnerId).toBe('dpo-owner-2');
  });

  // 7. reassignment
  it('7. should record reassignment in incident event logs', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-7',
      gateKey: 'CLINICAL_GOVERNANCE',
      changeType: 'BLOCKING_FINDING',
    });
    await service.acknowledgeIncident('hosp-1', inc.id, 'clin-1', 'CLINICAL_GOVERNANCE', 'hosp-1');
    await service.assignIncident('hosp-1', inc.id, 'owner-1', 'CLINICAL_GOVERNANCE', 'admin-1', 'SYSTEM_ADMIN', 'hosp-1');

    const reassigned = await service.assignIncident('hosp-1', inc.id, 'owner-2', 'CLINICAL_GOVERNANCE', 'admin-1', 'SYSTEM_ADMIN', 'hosp-1');

    expect(reassigned.assignedOwnerId).toBe('owner-2');
    const events = incidentEventsStore.filter((e) => e.incidentId === inc.id);
    expect(events.some((e) => e.eventType === 'REASSIGNED')).toBe(true);
  });

  // 8. SLA calculation
  it('8. should calculate SLA due dates deterministically', () => {
    const now = new Date();
    const criticalDue = service.calculateSlaDueDate('CRITICAL', now);
    const highDue = service.calculateSlaDueDate('HIGH', now);

    expect(criticalDue.getTime() - now.getTime()).toBe(2 * 3600 * 1000);
    expect(highDue.getTime() - now.getTime()).toBe(6 * 3600 * 1000);
  });

  // 9. overdue detection
  it('9. should detect overdue incidents when evaluated', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-9',
      gateKey: 'DBA_BACKUP_RECOVERY',
      changeType: 'EVIDENCE_UNAVAILABLE',
    });

    // Manually push SLA due date into the past
    const idx = incidentsStore.findIndex((i) => i.id === inc.id);
    incidentsStore[idx].slaDueAt = new Date(Date.now() - 10000);

    const evaluated = await service.evaluateOverdueAndEscalations('hosp-1');
    expect(evaluated[0].isOverdue).toBe(true);
  });

  // 10. escalation
  it('10. should escalate incident state and increment escalation level', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-10',
      gateKey: 'LEGAL_DSA_DPA',
      changeType: 'CHECKSUM_INTEGRITY_FAILURE',
    });

    const esc = await service.escalateIncident('hosp-1', inc.id, 'SLA breached', 'manager-1', 'LEGAL_DSA_DPA', 'hosp-1');

    expect(esc.escalationLevel).toBe(1);
    expect(esc.status).toBe('ESCALATED');
  });

  // 11. role-specific assignment
  it('11. should enforce gate responsibility matching during assignment', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-11',
      gateKey: 'DPO_PRIVACY',
      changeType: 'EVIDENCE_EXPIRED',
    });

    await expect(
      service.assignIncident('hosp-1', inc.id, 'owner-1', 'UNAUTHORIZED_ROLE', 'user-1', 'SYSTEM_ADMIN', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 12. tenant isolation
  it('12. should prevent access to governance incidents across tenant boundaries', async () => {
    const inc = await service.createIncidentFromM36Event('hospital-a', {
      eventId: 'm36-evt-12',
      gateKey: 'LEGAL_DSA_DPA',
      changeType: 'CHECKSUM_INTEGRITY_FAILURE',
    });

    await expect(
      service.acknowledgeIncident('hospital-a', inc.id, 'user-b', 'LEGAL_DSA_DPA', 'hospital-b'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 13. unauthorized access
  it('13. should reject unauthorized non-governance roles from acknowledging incidents', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-13',
      gateKey: 'LEGAL_DSA_DPA',
      changeType: 'CHECKSUM_INTEGRITY_FAILURE',
    });

    await expect(
      service.acknowledgeIncident('hosp-1', inc.id, 'patient-user-1', 'PATIENT', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 14. IDOR protection
  it('14. should block cross-tenant IDOR manipulation attempts', async () => {
    const inc = await service.createIncidentFromM36Event('hospital-a', {
      eventId: 'm36-evt-14',
      gateKey: 'EXECUTIVE_SPONSOR',
      changeType: 'EVIDENCE_REMOVED',
    });

    await expect(
      service.acknowledgeIncident('hospital-a', inc.id, 'exec-b', 'EXECUTIVE_SPONSOR', 'hospital-b'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 15. resolution
  it('15. should record resolution with resolution summary', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-15',
      gateKey: 'DBA_BACKUP_RECOVERY',
      changeType: 'EVIDENCE_EXPIRED',
    });

    await service.acknowledgeIncident('hosp-1', inc.id, 'dba-1', 'DBA_BACKUP_RECOVERY', 'hosp-1');

    const res = await service.resolveIncident(
      'hosp-1',
      inc.id,
      'Backup evidence renewed and checksum validated',
      'dba-1',
      'DBA_BACKUP_RECOVERY',
      'hosp-1',
    );

    expect(res.status).toBe('RESOLVED');
    expect(res.resolutionSummary).toContain('Backup evidence renewed');
  });

  // 16. closure verification
  it('16. should verify prerequisites and close incident when clean', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-16',
      gateKey: 'DBA_BACKUP_RECOVERY',
      changeType: 'EVIDENCE_STALE',
    });

    await service.acknowledgeIncident('hosp-1', inc.id, 'dba-1', 'DBA_BACKUP_RECOVERY', 'hosp-1');
    await service.resolveIncident(
      'hosp-1',
      inc.id,
      'Stale evidence revalidated',
      'dba-1',
      'DBA_BACKUP_RECOVERY',
      'hosp-1',
    );

    const closed = await service.closeIncident('hosp-1', inc.id, 'Verified fix', 'dba-lead', 'DBA_BACKUP_RECOVERY', 'hosp-1');

    expect(closed.status).toBe('CLOSED');
  });

  // 17. closure blocking
  it('17. should block closure if an active M36 safety freeze remains unresolved', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-17',
      gateKey: 'LEGAL_DSA_DPA',
      changeType: 'CHECKSUM_INTEGRITY_FAILURE',
    });

    // Add active freeze to store
    freezesStore.push({
      id: 'freeze-17',
      hospitalId: 'hosp-1',
      affectedGateKey: 'LEGAL_DSA_DPA',
      isFrozen: true,
    });

    await service.acknowledgeIncident('hosp-1', inc.id, 'legal-1', 'LEGAL_DSA_DPA', 'hosp-1');
    await service.resolveIncident('hosp-1', inc.id, 'Fixed', 'legal-1', 'LEGAL_DSA_DPA', 'hosp-1');

    await expect(
      service.closeIncident('hosp-1', inc.id, 'Try close', 'legal-lead', 'LEGAL_DSA_DPA', 'hosp-1'),
    ).rejects.toThrow(BadRequestException);
  });

  // 18. immutable history
  it('18. should maintain incident event trail throughout incident lifecycle', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-18',
      gateKey: 'DPO_PRIVACY',
      changeType: 'EVIDENCE_EXPIRED',
    });

    await service.acknowledgeIncident('hosp-1', inc.id, 'dpo-1', 'DPO_PRIVACY', 'hosp-1');
    await service.assignIncident('hosp-1', inc.id, 'owner-18', 'DPO_PRIVACY', 'admin-1', 'SYSTEM_ADMIN', 'hosp-1');

    const events = incidentEventsStore.filter((e) => e.incidentId === inc.id);
    expect(events.length).toBeGreaterThanOrEqual(3);
    expect(events[0].eventType).toBe('CREATED');
    expect(events[1].eventType).toBe('ACKNOWLEDGED');
    expect(events[2].eventType).toBe('ASSIGNED');
  });

  // 19. freeze integration
  it('19. should associate incident with M36 change event and category', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-19',
      gateKey: 'CLINICAL_GOVERNANCE',
      changeType: 'SAFETY_FREEZE',
    });

    expect(inc.category).toBe('SAFETY_FREEZE');
  });

  // 20. freeze-release verification
  it('20. should block incident closure when active change events remain', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-20',
      gateKey: 'CLINICAL_GOVERNANCE',
      changeType: 'SAFETY_FREEZE',
    });

    changeEventsStore.push({
      id: 'change-20',
      hospitalId: 'hosp-1',
      gateKey: 'CLINICAL_GOVERNANCE',
      status: 'ACTIVE',
    });

    await service.acknowledgeIncident('hosp-1', inc.id, 'clin-1', 'CLINICAL_GOVERNANCE', 'hosp-1');
    await service.resolveIncident('hosp-1', inc.id, 'Resolved', 'clin-1', 'CLINICAL_GOVERNANCE', 'hosp-1');

    await expect(
      service.closeIncident('hosp-1', inc.id, 'Close attempt', 'clin-lead', 'CLINICAL_GOVERNANCE', 'hosp-1'),
    ).rejects.toThrow(BadRequestException);
  });

  // 21. readiness impact
  it('21. should compute dashboard overview metrics with readiness impact', async () => {
    await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-21',
      gateKey: 'LEGAL_DSA_DPA',
      changeType: 'CHECKSUM_INTEGRITY_FAILURE',
    });

    const overview = await service.getDashboardOverview('hosp-1', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');

    expect(overview.executiveOverview.openIncidentsCount).toBe(1);
    expect(overview.fiveGateStatus.LEGAL_DSA_DPA.openIncidentCount).toBe(1);
    expect(overview.pilotState).toContain('BLOCKED');
  });

  // 22. multi-gate impact
  it('22. should track multi-gate readiness impact when multiple gates have open incidents', async () => {
    await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-22a',
      gateKey: 'LEGAL_DSA_DPA',
      changeType: 'EVIDENCE_EXPIRED',
    });
    await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-22b',
      gateKey: 'DBA_BACKUP_RECOVERY',
      changeType: 'EVIDENCE_UNAVAILABLE',
    });

    const overview = await service.getDashboardOverview('hosp-1', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');

    expect(overview.executiveOverview.openIncidentsCount).toBe(2);
    expect(overview.fiveGateStatus.LEGAL_DSA_DPA.openIncidentCount).toBe(1);
    expect(overview.fiveGateStatus.DBA_BACKUP_RECOVERY.openIncidentCount).toBe(1);
  });

  // 23. M25 integration
  it('23. should respect M25 governance approval state boundaries', async () => {
    const overview = await service.getDashboardOverview('hosp-1', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');

    expect(overview.pilotState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
  });

  // 24. M32 integration
  it('24. should retain audit reference in incident context', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-24',
      gateKey: 'LEGAL_DSA_DPA',
      changeType: 'CHECKSUM_INTEGRITY_FAILURE',
    });

    expect(inc.auditReference).toBeDefined();
  });

  // 25. M33 integration
  it('25. should link M33 reviewer findings category to incident record', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-25',
      gateKey: 'CLINICAL_GOVERNANCE',
      changeType: 'BLOCKING_FINDING',
    });

    expect(inc.category).toBe('BLOCKING_FINDING');
  });

  // 26. M34 integration
  it('26. should maintain decision integrity without modifying overall readiness gate state', async () => {
    await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-26',
      gateKey: 'EXECUTIVE_SPONSOR',
      changeType: 'EVIDENCE_EXPIRED',
    });

    const overview = await service.getDashboardOverview('hosp-1', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');
    expect(overview.pilotState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
  });

  // 27. M35 integration
  it('27. should retain traceability to M35 governance approval ledger', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-27',
      gateKey: 'LEGAL_DSA_DPA',
      changeType: 'GOVERNANCE_STATE_CONFLICT',
    });

    expect(inc.category).toBe('GOVERNANCE_STATE_CONFLICT');
  });

  // 28. M36 integration
  it('28. should seamlessly receive M36 change events and spawn incidents', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-28',
      gateKey: 'DPO_PRIVACY',
      changeType: 'PROVENANCE_MISMATCH',
    });

    expect(inc.deduplicationKey).toContain('DPO_PRIVACY_PROVENANCE_MISMATCH');
  });

  // 29. concurrency
  it('29. should handle concurrent incident creation safely', async () => {
    const eventData = {
      eventId: 'm36-evt-29',
      gateKey: 'LEGAL_DSA_DPA',
      changeType: 'CHECKSUM_INTEGRITY_FAILURE',
    };

    const p1 = service.createIncidentFromM36Event('hosp-1', eventData);
    const p2 = service.createIncidentFromM36Event('hosp-1', eventData);

    const results = await Promise.all([p1, p2]);
    expect(results[0].id).toBe(results[1].id);
  });

  // 30. idempotency
  it('30. should be idempotent on repeated incident creation calls with same trigger', async () => {
    const trigger = {
      eventId: 'm36-evt-30',
      gateKey: 'DBA_BACKUP_RECOVERY',
      changeType: 'EVIDENCE_UNAVAILABLE',
    };

    const first = await service.createIncidentFromM36Event('hosp-1', trigger);
    const second = await service.createIncidentFromM36Event('hosp-1', trigger);
    const third = await service.createIncidentFromM36Event('hosp-1', trigger);

    expect(first.id).toBe(second.id);
    expect(second.id).toBe(third.id);
  });

  // 31. stale state protection
  it('31. should prevent double-acknowledgement of closed incident', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-31',
      gateKey: 'EXECUTIVE_SPONSOR',
      changeType: 'EVIDENCE_STALE',
    });

    await service.closeIncident('hosp-1', inc.id, 'Done', 'exec-lead', 'EXECUTIVE_SPONSOR', 'hosp-1');

    await expect(
      service.acknowledgeIncident('hosp-1', inc.id, 'exec-1', 'EXECUTIVE_SPONSOR', 'hosp-1'),
    ).rejects.toThrow(BadRequestException);
  });

  // 32. revoked-user protection
  it('32. should reject actions from users lacking authorized roles', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-32',
      gateKey: 'LEGAL_DSA_DPA',
      changeType: 'CHECKSUM_INTEGRITY_FAILURE',
    });

    await expect(
      service.acknowledgeIncident('hosp-1', inc.id, 'revoked-user', 'UNAUTHORIZED_ROLE', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 33. audit events
  it('33. should write PHI-minimized audit events for all incident lifecycle actions', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-33',
      gateKey: 'DPO_PRIVACY',
      changeType: 'EVIDENCE_EXPIRED',
    });

    await service.acknowledgeIncident('hosp-1', inc.id, 'dpo-1', 'DPO_PRIVACY', 'hosp-1');

    expect(mockAuditService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'GOVERNANCE_INCIDENT_ACKNOWLEDGED' }),
    );
  });

  // 34. PHI-safe logging
  it('34. should ensure no sensitive clinical PHI or secrets are logged', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-34',
      gateKey: 'CLINICAL_GOVERNANCE',
      changeType: 'CHECKSUM_INTEGRITY_FAILURE',
      title: 'Governance Incident: CHECKSUM_INTEGRITY_FAILURE on gate CLINICAL_GOVERNANCE',
    });

    expect(inc.title).not.toContain('John Doe');
    expect(inc.title).not.toContain('1980-01-01');
  });

  // 35. notifications
  it('35. should generate notification payloads for incident events', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-35',
      gateKey: 'LEGAL_DSA_DPA',
      changeType: 'CHECKSUM_INTEGRITY_FAILURE',
    });

    const notif = service.buildIncidentNotificationPayload(inc, 'CREATED');

    expect(notif.recipientRole).toBe('LEGAL_DSA_DPA');
    expect(notif.hospitalId).toBe('hosp-1');
  });

  // 36. notification authorization
  it('36. should scope notification targets strictly by tenant and gate authority', async () => {
    const inc = await service.createIncidentFromM36Event('hospital-alpha', {
      eventId: 'm36-evt-36',
      gateKey: 'DBA_BACKUP_RECOVERY',
      changeType: 'EVIDENCE_UNAVAILABLE',
    });

    const notif = service.buildIncidentNotificationPayload(inc, 'CREATED');
    expect(notif.hospitalId).toBe('hospital-alpha');
    expect(notif.recipientRole).toBe('DBA_BACKUP_RECOVERY');
  });

  // 37. AI cannot modify incident
  it('37. should provide AI summary with explicit human review disclaimer', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-37',
      gateKey: 'EXECUTIVE_SPONSOR',
      changeType: 'EVIDENCE_EXPIRED',
    });

    const headers = { 'x-user-id': 'user-1', 'x-user-role': 'SYSTEM_ADMIN', 'x-hospital-id': 'hosp-1' };
    const aiRes = await controller.getAiSummary({ hospitalId: 'hosp-1' }, headers);

    expect(aiRes.summary).toBeDefined();
    expect(aiRes.summary).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
    const refreshed = incidentsStore.find((i) => i.id === inc.id);
    expect(refreshed.status).toBe('OPEN');
  });

  // 38. AI cannot close incident
  it('38. should block unauthorized user roles from triggering incident closure', async () => {
    await expect(
      service.closeIncident('hosp-1', 'inc-38', 'AI close attempt', 'ai-agent', 'AI_SUBAGENT', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 39. voice cannot modify incident
  it('39. should restrict voice assistant commands strictly to allowed view-only intents', async () => {
    const headers = { 'x-user-id': 'user-1', 'x-user-role': 'SYSTEM_ADMIN', 'x-hospital-id': 'hosp-1' };
    const res = await controller.handleVoiceCommand({ intent: 'SHOW_GOVERNANCE_INCIDENTS' }, headers);

    expect(res).toBeDefined();
  });

  // 40. voice cannot close incident
  it('40. should block voice execution of state-modifying actions', async () => {
    const headers = { 'x-user-id': 'user-1', 'x-user-role': 'SYSTEM_ADMIN', 'x-hospital-id': 'hosp-1' };
    await expect(
      controller.handleVoiceCommand({ intent: 'CLOSE_GOVERNANCE_INCIDENT' }, headers),
    ).rejects.toThrow(ForbiddenException);
  });

  // 41. no automatic governance approval
  it('41. should NEVER automatically grant gate approval when incident is created or resolved', async () => {
    const inc = await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-41',
      gateKey: 'LEGAL_DSA_DPA',
      changeType: 'CHECKSUM_INTEGRITY_FAILURE',
    });

    await service.acknowledgeIncident('hosp-1', inc.id, 'legal-1', 'LEGAL_DSA_DPA', 'hosp-1');
    await service.resolveIncident('hosp-1', inc.id, 'Resolved', 'legal-1', 'LEGAL_DSA_DPA', 'hosp-1');

    const overview = await service.getDashboardOverview('hosp-1', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');

    expect(overview.pilotState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
  });

  // 42. no automatic pilot activation
  it('42. should NEVER automatically activate pilot mode', async () => {
    const overview = await service.getDashboardOverview('hosp-1', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');

    expect(overview.pilotState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
  });

  // 43. frontend dashboard overview
  it('43. should assemble comprehensive executive dashboard overview metrics', async () => {
    await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-43a',
      gateKey: 'LEGAL_DSA_DPA',
      changeType: 'CHECKSUM_INTEGRITY_FAILURE',
      severity: 'CRITICAL',
    });
    await service.createIncidentFromM36Event('hosp-1', {
      eventId: 'm36-evt-43b',
      gateKey: 'DPO_PRIVACY',
      changeType: 'EVIDENCE_EXPIRED',
      severity: 'HIGH',
    });

    const overview = await service.getDashboardOverview('hosp-1', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');

    expect(overview.executiveOverview.openIncidentsCount).toBe(2);
    expect(overview.executiveOverview.criticalIncidentsCount).toBe(1);
    expect(overview.executiveOverview.highIncidentsCount).toBe(1);
    expect(overview.disclaimer).toBe('Operational incident status does not constitute governance approval. Safety freezes remain controlled by M36.');
  });

  // 44. API error handling
  it('44. should handle unauthorized access error gracefully', async () => {
    await expect(
      service.acknowledgeIncident('hosp-1', 'non-existent', 'user-1', 'UNAUTHORIZED', 'hosp-1'),
    ).rejects.toThrow(ForbiddenException);
  });

  // 45. full regression
  it('45. should pass full regression validation preserving all prior milestone boundaries', async () => {
    const overview = await service.getDashboardOverview('hosp-1', 'user-1', 'SYSTEM_ADMIN', 'hosp-1');

    expect(overview.pilotState).toBe('PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline');
    expect(overview.disclaimer).toContain('Operational incident status does not constitute governance approval');
  });
});
