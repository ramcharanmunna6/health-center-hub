import { Test, TestingModule } from '@nestjs/testing';
import { GovernanceTraceGraphService } from '../governance/governance-trace-graph.service';
import { GovernanceTraceGraphController } from '../governance/governance-trace-graph.controller';
import { PrismaService } from '../prisma/prisma.service';
import { VoiceCommandParser } from '../voice/voice-command-parser';
import { VoiceIntent, VoiceLanguage } from '../voice/voice.types';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';

describe('Milestone 45 — Governance Evidence Intelligence, Audit Trail Reconstruction & Explainable Assurance Graph Engine', () => {
  let service: GovernanceTraceGraphService;
  let controller: GovernanceTraceGraphController;
  let mockPrisma: any;
  let voiceParser: VoiceCommandParser;

  const mockHospitalId = 'hosp-m45-test-001';
  const mockControlId = 'ctrl-m45-test-101';
  const mockEvidenceId = 'evd-m45-test-201';
  const mockSnapshotId = 'snap-m45-test-301';

  beforeEach(async () => {
    mockPrisma = {
      governanceControl: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
      },
      governanceEvidenceItem: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
      },
      governanceIncident: {
        findMany: jest.fn(),
      },
      governanceCapa: {
        findMany: jest.fn(),
      },
      governanceImprovementOpportunity: {
        findMany: jest.fn(),
      },
      governanceTraceGraph: {
        create: jest.fn(),
        findFirst: jest.fn(),
      },
      governanceAssuranceGap: {
        findMany: jest.fn(),
      },
      governanceSafetyFreeze: {
        findMany: jest.fn(),
      },
      auditLog: {
        findMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GovernanceTraceGraphService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
      controllers: [GovernanceTraceGraphController],
    }).compile();

    service = module.get<GovernanceTraceGraphService>(GovernanceTraceGraphService);
    controller = module.get<GovernanceTraceGraphController>(GovernanceTraceGraphController);
    voiceParser = new VoiceCommandParser();

    // Default mock returns
    mockPrisma.governanceControl.findMany.mockResolvedValue([
      {
        id: mockControlId,
        hospitalId: mockHospitalId,
        code: 'CTRL-101',
        title: 'Executive Sponsor Oversight',
        gateKey: 'EXECUTIVE_SPONSOR',
        currentHealth: 'HEALTHY',
        targetMaturityLevel: 4,
        criticality: 'HIGH',
        evidenceFreshness: 'CURRENT',
        evidenceLinks: [
          {
            evidence: {
              id: mockEvidenceId,
              evidenceCode: 'EVD-101',
              title: 'Charter Evidence',
              status: 'VERIFIED',
              verificationStatus: 'VERIFIED',
              freshnessStatus: 'CURRENT',
              sensitivity: 'RESTRICTED',
              versions: [
                { id: 'ver-1', version: 1, checksum: 'sha256-mock-1', fileSize: 1024, createdAt: new Date(), createdBy: 'admin' },
              ],
            },
          },
        ],
        assessments: [
          { id: 'ass-1', maturityLevel: 4, healthState: 'HEALTHY', assuranceScore: 90, assessedAt: new Date() },
        ],
      },
    ]);

    mockPrisma.governanceEvidenceItem.findMany.mockResolvedValue([
      {
        id: mockEvidenceId,
        evidenceCode: 'EVD-101',
        title: 'Charter Evidence',
        status: 'VERIFIED',
        verificationStatus: 'VERIFIED',
        freshnessStatus: 'CURRENT',
        controlLinks: [{ control: { id: mockControlId, code: 'CTRL-101', title: 'Executive Sponsor Oversight', gateKey: 'EXECUTIVE_SPONSOR' } }],
      },
    ]);

    mockPrisma.governanceIncident.findMany.mockResolvedValue([
      {
        id: 'inc-101',
        hospitalId: mockHospitalId,
        incidentCode: 'INC-101',
        title: 'Minor Policy Audit Discrepancy',
        status: 'RESOLVED',
        severity: 'MEDIUM',
        capas: [
          {
            id: 'capa-101',
            capaCode: 'CAPA-101',
            title: 'Policy Revision',
            status: 'COMPLETED',
            priority: 'HIGH',
            effectivenessAssessments: [
              { id: 'eff-101', status: 'SUSTAINED', verificationMethod: 'AUDIT_SAMPLING' },
            ],
          },
        ],
      },
    ]);

    mockPrisma.governanceCapa.findMany.mockResolvedValue([
      {
        id: 'capa-101',
        hospitalId: mockHospitalId,
        capaCode: 'CAPA-101',
        title: 'Policy Revision',
        status: 'COMPLETED',
        effectivenessAssessments: [
          { id: 'eff-101', status: 'SUSTAINED', verificationMethod: 'AUDIT_SAMPLING' },
        ],
      },
    ]);

    mockPrisma.governanceImprovementOpportunity.findMany.mockResolvedValue([
      {
        id: 'imp-101',
        hospitalId: mockHospitalId,
        opportunityCode: 'IMP-101',
        title: 'Automated Log Verification',
        status: 'OPEN',
        priority: 'MEDIUM',
        improvementPlans: [
          {
            id: 'plan-101',
            planCode: 'PLAN-101',
            title: 'System Validation Plan',
            status: 'ACTIVE',
            lessonsLearned: [
              { id: 'les-101', title: 'Verify Log Redaction Early' },
            ],
          },
        ],
      },
    ]);

    mockPrisma.governanceTraceGraph.create.mockImplementation((args: any) =>
      Promise.resolve({
        id: mockSnapshotId,
        hospitalId: args.data.hospitalId,
        rootType: args.data.rootType,
        rootId: args.data.rootId,
        graphVersion: 1,
        status: 'ACTIVE',
        checksum: args.data.checksum,
        nodeCount: args.data.nodeCount,
        edgeCount: args.data.edgeCount,
        completenessState: args.data.completenessState,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    );

    mockPrisma.governanceAssuranceGap.findMany.mockResolvedValue([]);
    mockPrisma.governanceSafetyFreeze.findMany.mockResolvedValue([]);
    mockPrisma.auditLog.findMany.mockResolvedValue([
      { id: 'audit-1', hospitalId: mockHospitalId, action: 'VIEW_TRACE', resource: 'GOVERNANCE_TRACE', ipAddress: '127.0.0.1', createdAt: new Date() },
    ]);
  });

  // -------------------------------------------------------------------------
  // 1-5: Graph Construction & 13-Tier Node Generation
  // -------------------------------------------------------------------------
  it('1. Should build deterministic trace graph for a hospital root', async () => {
    const graph = await service.buildTraceGraph(mockHospitalId, 'HOSPITAL', mockHospitalId, 'user-admin-1', 'HOSPITAL_ADMIN');

    expect(graph).toBeDefined();
    expect(graph.hospitalId).toBe(mockHospitalId);
    expect(graph.rootType).toBe('HOSPITAL');
    expect(graph.nodes.length).toBeGreaterThan(0);
    expect(graph.edges.length).toBeGreaterThan(0);
    expect(graph.disclaimer).toContain('M45 TRACEABILITY GRAPH');
  });

  it('2. Should build trace graph from GATE root', async () => {
    const graph = await service.buildTraceGraph(mockHospitalId, 'GATE', 'EXECUTIVE_SPONSOR', 'user-admin-1', 'HOSPITAL_ADMIN');

    expect(graph.rootType).toBe('GATE');
    const gateNodes = graph.nodes.filter((n) => n.nodeType === 'GATE');
    expect(gateNodes.length).toBeGreaterThan(0);
  });

  it('3. Should build trace graph from CONTROL root', async () => {
    mockPrisma.governanceControl.findFirst.mockResolvedValue({
      id: mockControlId,
      code: 'CTRL-101',
      title: 'Executive Sponsor Oversight',
      gateKey: 'EXECUTIVE_SPONSOR',
      currentHealth: 'HEALTHY',
      criticality: 'HIGH',
      evidenceLinks: [],
      assessments: [],
    });

    const graph = await service.buildTraceGraph(mockHospitalId, 'CONTROL', mockControlId, 'user-admin-1', 'HOSPITAL_ADMIN');

    expect(graph.rootType).toBe('CONTROL');
    const ctrlNode = graph.nodes.find((n) => n.sourceEntityId === mockControlId);
    expect(ctrlNode).toBeDefined();
  });

  it('4. Should build trace graph from EVIDENCE root', async () => {
    mockPrisma.governanceEvidenceItem.findUnique.mockResolvedValue({
      id: mockEvidenceId,
      evidenceCode: 'EVD-101',
      title: 'Charter Document',
      status: 'VERIFIED',
      verificationStatus: 'VERIFIED',
      sensitivity: 'RESTRICTED',
      versions: [{ id: 'ver-1', version: 1, checksum: 'hash-1' }],
      controlLinks: [],
    });

    const graph = await service.buildTraceGraph(mockHospitalId, 'EVIDENCE', mockEvidenceId, 'user-admin-1', 'HOSPITAL_ADMIN');

    expect(graph.rootType).toBe('EVIDENCE');
    const evdNode = graph.nodes.find((n) => n.sourceEntityId === mockEvidenceId);
    expect(evdNode).toBeDefined();
  });

  it('5. Should generate trace edges with correct confidence and explanations', async () => {
    const graph = await service.buildTraceGraph(mockHospitalId, 'HOSPITAL', mockHospitalId, 'user-admin-1', 'HOSPITAL_ADMIN');

    expect(graph.edges.length).toBeGreaterThan(0);
    const firstEdge = graph.edges[0];
    expect(firstEdge.confidence).toBe('DETERMINISTIC');
    expect(firstEdge.explanation).toBeDefined();
  });

  // -------------------------------------------------------------------------
  // 6-10: Checksum Calculation, Snapshot Verification & Traversal Safety
  // -------------------------------------------------------------------------
  it('6. Should compute deterministic SHA-256 checksum for graph snapshot', async () => {
    const graph = await service.buildTraceGraph(mockHospitalId, 'HOSPITAL', mockHospitalId, 'user-admin-1', 'HOSPITAL_ADMIN');

    expect(graph.checksum).toBeDefined();
    expect(graph.checksum).toHaveLength(64);
  });

  it('7. Should verify snapshot checksum returning MATCH when unchanged', async () => {
    const mockNodes = [{ id: 'n1', nodeType: 'GATE', sourceEntityId: 'g1', label: 'L1', state: 'S1' }];
    const mockEdges = [{ id: 'e1', fromNodeId: 'n1', toNodeId: 'n2', edgeType: 'GATE_SUPPORTS_CONTROL', confidence: 'DETERMINISTIC', explanation: 'exp' }];
    
    const jsonStr = JSON.stringify({ nodes: mockNodes, edges: mockEdges }, Object.keys({ nodes: mockNodes, edges: mockEdges }).sort());
    const validHash = crypto.createHash('sha256').update(jsonStr).digest('hex');

    mockPrisma.governanceTraceGraph.findFirst.mockResolvedValue({
      id: mockSnapshotId,
      hospitalId: mockHospitalId,
      checksum: validHash,
      nodes: mockNodes.map((n) => ({ ...n, metadataJson: null })),
      edges: mockEdges,
    });

    const res = await service.verifySnapshotChecksum(mockHospitalId, mockSnapshotId, 'HOSPITAL_ADMIN');
    expect(res.verificationResult).toBe('MATCH');
  });

  it('8. Should verify snapshot checksum returning MISMATCH when tampered', async () => {
    mockPrisma.governanceTraceGraph.findFirst.mockResolvedValue({
      id: mockSnapshotId,
      hospitalId: mockHospitalId,
      checksum: 'tampered-checksum-12345678901234567890123456789012345678901234567890',
      nodes: [],
      edges: [],
    });

    const res = await service.verifySnapshotChecksum(mockHospitalId, mockSnapshotId, 'HOSPITAL_ADMIN');
    expect(res.verificationResult).toBe('MISMATCH');
  });

  it('9. Should throw NotFoundException if snapshot ID does not exist', async () => {
    mockPrisma.governanceTraceGraph.findFirst.mockResolvedValue(null);

    await expect(service.verifySnapshotChecksum(mockHospitalId, 'non-existent', 'HOSPITAL_ADMIN')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('10. Should limit graph traversal depth to prevent cyclic recursion', async () => {
    const graph = await service.buildTraceGraph(mockHospitalId, 'HOSPITAL', mockHospitalId, 'user-admin-1', 'HOSPITAL_ADMIN', 5);

    expect(graph).toBeDefined();
    expect(graph.nodeCount).toBeLessThan(100);
  });

  // -------------------------------------------------------------------------
  // 11-16: Explainable Assurance Reason Codes
  // -------------------------------------------------------------------------
  it('11. Should return CONTROL_HEALTHY_AND_VERIFIED for fully compliant control', async () => {
    mockPrisma.governanceControl.findFirst.mockResolvedValue({
      id: mockControlId,
      code: 'CTRL-101',
      title: 'Executive Sponsor Oversight',
      gateKey: 'EXECUTIVE_SPONSOR',
      currentHealth: 'HEALTHY',
      targetMaturityLevel: 4,
      evidenceFreshness: 'CURRENT',
      evidenceLinks: [{ evidence: { id: 'e1', freshnessStatus: 'CURRENT', verificationStatus: 'VERIFIED' } }],
      assessments: [{ healthState: 'HEALTHY', assuranceScore: 95 }],
    });

    const explanation = await service.explainControlAssurance(mockHospitalId, mockControlId, 'HOSPITAL_ADMIN');
    expect(explanation.reasonCodes).toContain('CONTROL_HEALTHY_AND_VERIFIED');
  });

  it('12. Should return EVIDENCE_MISSING when control has no evidence links', async () => {
    mockPrisma.governanceControl.findFirst.mockResolvedValue({
      id: mockControlId,
      code: 'CTRL-101',
      title: 'Executive Sponsor Oversight',
      gateKey: 'EXECUTIVE_SPONSOR',
      currentHealth: 'DEGRADED',
      targetMaturityLevel: 4,
      evidenceFreshness: 'MISSING',
      evidenceLinks: [],
      assessments: [],
    });

    const explanation = await service.explainControlAssurance(mockHospitalId, mockControlId, 'HOSPITAL_ADMIN');
    expect(explanation.reasonCodes).toContain('EVIDENCE_MISSING');
  });

  it('13. Should return EVIDENCE_EXPIRED when control evidence is stale', async () => {
    mockPrisma.governanceControl.findFirst.mockResolvedValue({
      id: mockControlId,
      code: 'CTRL-101',
      title: 'Executive Sponsor Oversight',
      gateKey: 'EXECUTIVE_SPONSOR',
      currentHealth: 'DEGRADED',
      targetMaturityLevel: 4,
      evidenceFreshness: 'EXPIRED',
      evidenceLinks: [{ evidence: { id: 'e1', freshnessStatus: 'EXPIRED', verificationStatus: 'VERIFIED' } }],
      assessments: [{ healthState: 'DEGRADED', assuranceScore: 40 }],
    });

    const explanation = await service.explainControlAssurance(mockHospitalId, mockControlId, 'HOSPITAL_ADMIN');
    expect(explanation.reasonCodes).toContain('EVIDENCE_EXPIRED');
  });

  it('14. Should return EVIDENCE_UNVERIFIED when evidence requires review', async () => {
    mockPrisma.governanceControl.findFirst.mockResolvedValue({
      id: mockControlId,
      code: 'CTRL-101',
      title: 'Executive Sponsor Oversight',
      gateKey: 'EXECUTIVE_SPONSOR',
      currentHealth: 'ATTENTION_REQUIRED',
      targetMaturityLevel: 4,
      evidenceFreshness: 'CURRENT',
      evidenceLinks: [{ evidence: { id: 'e1', freshnessStatus: 'CURRENT', verificationStatus: 'PENDING' } }],
      assessments: [{ healthState: 'ATTENTION_REQUIRED', assuranceScore: 60 }],
    });

    const explanation = await service.explainControlAssurance(mockHospitalId, mockControlId, 'HOSPITAL_ADMIN');
    expect(explanation.reasonCodes).toContain('EVIDENCE_UNVERIFIED');
  });

  it('15. Should return OPEN_ASSURANCE_GAP when control has unresolved gaps', async () => {
    mockPrisma.governanceControl.findFirst.mockResolvedValue({
      id: mockControlId,
      code: 'CTRL-101',
      title: 'Executive Sponsor Oversight',
      gateKey: 'EXECUTIVE_SPONSOR',
      currentHealth: 'ATTENTION_REQUIRED',
      targetMaturityLevel: 4,
      evidenceFreshness: 'CURRENT',
      evidenceLinks: [{ evidence: { id: 'e1', freshnessStatus: 'CURRENT', verificationStatus: 'VERIFIED' } }],
      assessments: [],
    });
    mockPrisma.governanceAssuranceGap.findMany.mockResolvedValue([
      { id: 'gap-1', title: 'Unresolved evidence link', severity: 'HIGH', status: 'DETECTED' },
    ]);

    const explanation = await service.explainControlAssurance(mockHospitalId, mockControlId, 'HOSPITAL_ADMIN');
    expect(explanation.reasonCodes).toContain('OPEN_ASSURANCE_GAP');
  });

  it('16. Should return ACTIVE_SAFETY_FREEZE when hospital safety freeze is active', async () => {
    mockPrisma.governanceControl.findFirst.mockResolvedValue({
      id: mockControlId,
      code: 'CTRL-101',
      title: 'Executive Sponsor Oversight',
      gateKey: 'EXECUTIVE_SPONSOR',
      currentHealth: 'FAILED',
      targetMaturityLevel: 4,
      evidenceFreshness: 'CURRENT',
      evidenceLinks: [{ evidence: { id: 'e1', freshnessStatus: 'CURRENT', verificationStatus: 'VERIFIED' } }],
      assessments: [],
    });
    mockPrisma.governanceSafetyFreeze.findMany.mockResolvedValue([
      { id: 'freeze-1', status: 'ACTIVE', reason: 'Critical Audit Discrepancy' },
    ]);

    const explanation = await service.explainControlAssurance(mockHospitalId, mockControlId, 'HOSPITAL_ADMIN');
    expect(explanation.reasonCodes).toContain('ACTIVE_SAFETY_FREEZE');
  });

  // -------------------------------------------------------------------------
  // 17-22: Audit Trail, Evidence Lineage & Broken Trace Detection
  // -------------------------------------------------------------------------
  it('17. Should reconstruct audit trail timeline with PHI and IP sanitization', async () => {
    const audit = await service.getAuditTrailReconstruction(mockHospitalId, 'CONTROL', mockControlId, 'HOSPITAL_ADMIN');

    expect(audit).toBeDefined();
    expect(audit.totalEvents).toBeGreaterThan(0);
    expect(audit.events[0].ipAddress).toBe('[REDACTED_IP]');
    expect(audit.disclaimer).toContain('AUDIT RECONSTRUCTION');
  });

  it('18. Should analyze evidence lineage returning version history and checksums', async () => {
    mockPrisma.governanceEvidenceItem.findFirst.mockResolvedValue({
      id: mockEvidenceId,
      evidenceCode: 'EVD-101',
      title: 'Charter Evidence',
      status: 'VERIFIED',
      verificationStatus: 'VERIFIED',
      sha256Checksum: 'hash-123456',
      currentVersion: 1,
      versions: [{ version: 1, checksum: 'hash-123456', fileSize: 1024, createdAt: new Date(), createdBy: 'admin' }],
      controlLinks: [{ control: { id: mockControlId, code: 'CTRL-101', title: 'Oversight', gateKey: 'EXECUTIVE_SPONSOR' } }],
    });

    const lineage = await service.getEvidenceLineage(mockHospitalId, mockEvidenceId, 'HOSPITAL_ADMIN');
    expect(lineage.lineageIntegrity).toBe('VALID');
    expect(lineage.versions).toHaveLength(1);
  });

  it('19. Should detect missing evidence links in broken traceability report', async () => {
    mockPrisma.governanceControl.findMany.mockResolvedValue([
      { id: 'ctrl-missing-evd', code: 'CTRL-999', evidenceLinks: [] },
    ]);
    mockPrisma.governanceEvidenceItem.findMany.mockResolvedValue([]);
    mockPrisma.governanceCapa.findMany.mockResolvedValue([]);

    const report = await service.getBrokenTraceabilityReport(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(report.missingEvidenceCount).toBe(1);
    expect(report.brokenTraceSegments.some((s) => s.issueType === 'MISSING_EVIDENCE')).toBe(true);
  });

  it('20. Should detect expired evidence items in broken traceability report', async () => {
    mockPrisma.governanceControl.findMany.mockResolvedValue([]);
    mockPrisma.governanceEvidenceItem.findMany.mockResolvedValue([
      { id: 'evd-exp', evidenceCode: 'EVD-EXP', freshnessStatus: 'EXPIRED', verificationStatus: 'VERIFIED', controlLinks: [] },
    ]);
    mockPrisma.governanceCapa.findMany.mockResolvedValue([]);

    const report = await service.getBrokenTraceabilityReport(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(report.expiredEvidenceCount).toBe(1);
    expect(report.brokenTraceSegments.some((s) => s.issueType === 'EXPIRED_EVIDENCE')).toBe(true);
  });

  it('21. Should detect unverified evidence items in broken traceability report', async () => {
    mockPrisma.governanceControl.findMany.mockResolvedValue([]);
    mockPrisma.governanceEvidenceItem.findMany.mockResolvedValue([
      { id: 'evd-unver', evidenceCode: 'EVD-UNVER', freshnessStatus: 'CURRENT', verificationStatus: 'PENDING', controlLinks: [] },
    ]);
    mockPrisma.governanceCapa.findMany.mockResolvedValue([]);

    const report = await service.getBrokenTraceabilityReport(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(report.unverifiedEvidenceCount).toBe(1);
    expect(report.brokenTraceSegments.some((s) => s.issueType === 'UNVERIFIED_EVIDENCE')).toBe(true);
  });

  it('22. Should detect CAPAs lacking effectiveness review in broken traceability report', async () => {
    mockPrisma.governanceControl.findMany.mockResolvedValue([]);
    mockPrisma.governanceEvidenceItem.findMany.mockResolvedValue([]);
    mockPrisma.governanceCapa.findMany.mockResolvedValue([
      { id: 'capa-no-eff', capaCode: 'CAPA-NO-EFF', status: 'IN_PROGRESS', effectivenessAssessments: [] },
    ]);

    const report = await service.getBrokenTraceabilityReport(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(report.missingEffectivenessCount).toBe(1);
    expect(report.brokenTraceSegments.some((s) => s.issueType === 'MISSING_EFFECTIVENESS')).toBe(true);
  });

  // -------------------------------------------------------------------------
  // 23-27: RBAC & Multi-Tenant Isolation
  // -------------------------------------------------------------------------
  it('23. Should enforce tenant isolation preventing Hospital A from viewing Hospital B trace graph', async () => {
    mockPrisma.governanceControl.findMany.mockResolvedValue([]);

    const graph = await service.buildTraceGraph('hosp-B', 'HOSPITAL', 'hosp-B', 'user-admin-1', 'HOSPITAL_ADMIN');
    expect(graph.hospitalId).toBe('hosp-B');
    expect(mockPrisma.governanceControl.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { hospitalId: 'hosp-B' } }));
  });

  it('24. Should reject PATIENT role access to governance trace graph with 403 Forbidden', async () => {
    await expect(service.buildTraceGraph(mockHospitalId, 'HOSPITAL', mockHospitalId, 'patient-1', 'PATIENT')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('25. Should reject CAREGIVER role access to governance trace graph with 403 Forbidden', async () => {
    await expect(service.buildTraceGraph(mockHospitalId, 'HOSPITAL', mockHospitalId, 'caregiver-1', 'CAREGIVER')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('26. Should allow HOSPITAL_ADMIN role access to governance trace graph', async () => {
    const graph = await service.buildTraceGraph(mockHospitalId, 'HOSPITAL', mockHospitalId, 'admin-1', 'HOSPITAL_ADMIN');
    expect(graph).toBeDefined();
  });

  it('27. Should allow DOCTOR role access to governance trace graph', async () => {
    const graph = await service.buildTraceGraph(mockHospitalId, 'HOSPITAL', mockHospitalId, 'doc-1', 'DOCTOR');
    expect(graph).toBeDefined();
  });

  // -------------------------------------------------------------------------
  // 28-41: Controller REST API Endpoints
  // -------------------------------------------------------------------------
  it('28. Should support overview GET endpoint via controller', async () => {
    const res = await controller.getOverview(mockHospitalId, 'HOSPITAL_ADMIN', 'admin-1');
    expect(res.hospitalId).toBe(mockHospitalId);
  });

  it('29. Should support gates GET endpoint via controller', async () => {
    const res = await controller.getGatesTrace(mockHospitalId, 'HOSPITAL_ADMIN', 'admin-1');
    expect(res.rootType).toBe('GATE');
  });

  it('30. Should support gate by ID GET endpoint via controller', async () => {
    const res = await controller.getGateTraceById('EXECUTIVE_SPONSOR', mockHospitalId, 'HOSPITAL_ADMIN', 'admin-1');
    expect(res.rootId).toBe('EXECUTIVE_SPONSOR');
  });

  it('31. Should support control trace GET endpoint via controller', async () => {
    mockPrisma.governanceControl.findFirst.mockResolvedValue({ id: mockControlId, code: 'CTRL-101', evidenceLinks: [], assessments: [] });
    const res = await controller.getControlTrace(mockControlId, mockHospitalId, 'HOSPITAL_ADMIN', 'admin-1');
    expect(res.rootType).toBe('CONTROL');
  });

  it('32. Should support evidence trace GET endpoint via controller', async () => {
    mockPrisma.governanceEvidenceItem.findUnique.mockResolvedValue({ id: mockEvidenceId, evidenceCode: 'EVD-101', versions: [], controlLinks: [] });
    const res = await controller.getEvidenceTrace(mockEvidenceId, mockHospitalId, 'HOSPITAL_ADMIN', 'admin-1');
    expect(res.rootType).toBe('EVIDENCE');
  });

  it('33. Should support incident trace GET endpoint via controller', async () => {
    const res = await controller.getIncidentTrace('inc-101', mockHospitalId, 'HOSPITAL_ADMIN', 'admin-1');
    expect(res.rootType).toBe('INCIDENT');
  });

  it('34. Should support CAPA trace GET endpoint via controller', async () => {
    const res = await controller.getCapaTrace('capa-101', mockHospitalId, 'HOSPITAL_ADMIN', 'admin-1');
    expect(res.rootType).toBe('CAPA');
  });

  it('35. Should support control assurance explanation GET endpoint via controller', async () => {
    mockPrisma.governanceControl.findFirst.mockResolvedValue({ id: mockControlId, code: 'CTRL-101', evidenceLinks: [], assessments: [] });
    const res = await controller.getControlAssuranceExplanation(mockControlId, mockHospitalId, 'HOSPITAL_ADMIN');
    expect(res.controlId).toBe(mockControlId);
  });

  it('36. Should support broken links report GET endpoint via controller', async () => {
    const res = await controller.getBrokenTraceabilityReport(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(res.totalBrokenLinks).toBeDefined();
  });

  it('37. Should support audit trail GET endpoint via controller', async () => {
    const res = await controller.getAuditTrailReconstruction('CONTROL', mockControlId, mockHospitalId, 'HOSPITAL_ADMIN');
    expect(res.entityId).toBe(mockControlId);
  });

  it('38. Should support evidence lineage GET endpoint via controller', async () => {
    mockPrisma.governanceEvidenceItem.findFirst.mockResolvedValue({ id: mockEvidenceId, evidenceCode: 'EVD-101', versions: [], controlLinks: [] });
    const res = await controller.getEvidenceLineage('EVIDENCE', mockEvidenceId, mockHospitalId, 'HOSPITAL_ADMIN');
    expect(res.evidenceId).toBe(mockEvidenceId);
  });

  it('39. Should support snapshot creation POST endpoint via controller', async () => {
    const res = await controller.createSnapshot({ hospitalId: mockHospitalId, rootType: 'HOSPITAL', rootId: mockHospitalId }, 'HOSPITAL_ADMIN', 'admin-1');
    expect(res.checksum).toBeDefined();
  });

  it('40. Should support snapshot verification POST endpoint via controller', async () => {
    mockPrisma.governanceTraceGraph.findFirst.mockResolvedValue({ id: mockSnapshotId, hospitalId: mockHospitalId, checksum: 'hash', nodes: [], edges: [] });
    const res = await controller.verifySnapshot(mockSnapshotId, mockHospitalId, 'HOSPITAL_ADMIN');
    expect(res.verificationResult).toBeDefined();
  });

  it('41. Should support AI summary GET endpoint via controller returning mandatory tag', async () => {
    const res = await controller.getAiSummary(mockHospitalId, 'HOSPITAL_ADMIN');
    expect(res.summary).toContain('[AI-GENERATED — HUMAN REVIEW REQUIRED]');
  });

  // -------------------------------------------------------------------------
  // 42-48: Read-Only Voice Intents
  // -------------------------------------------------------------------------
  it('42. Should parse voice command "show governance trace" to SHOW_GOVERNANCE_TRACE', () => {
    const res = voiceParser.parse('show governance trace', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_GOVERNANCE_TRACE);
  });

  it('43. Should parse voice command "show gate trace" to SHOW_GATE_TRACE', () => {
    const res = voiceParser.parse('show gate trace', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_GATE_TRACE);
  });

  it('44. Should parse voice command "show control trace" to SHOW_CONTROL_TRACE', () => {
    const res = voiceParser.parse('show control trace', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_CONTROL_TRACE);
  });

  it('45. Should parse voice command "show evidence lineage" to SHOW_EVIDENCE_LINEAGE', () => {
    const res = voiceParser.parse('show evidence lineage', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_EVIDENCE_LINEAGE);
  });

  it('46. Should parse voice command "show audit trail" to SHOW_AUDIT_TRAIL', () => {
    const res = voiceParser.parse('show audit trail', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_AUDIT_TRAIL);
  });

  it('47. Should parse voice command "show broken traceability" to SHOW_BROKEN_TRACEABILITY', () => {
    const res = voiceParser.parse('show broken traceability', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_BROKEN_TRACEABILITY);
  });

  it('48. Should parse voice command "show assurance explanation" to SHOW_ASSURANCE_EXPLANATION', () => {
    const res = voiceParser.parse('show assurance explanation', VoiceLanguage.ENGLISH);
    expect(res.intent).toBe(VoiceIntent.SHOW_ASSURANCE_EXPLANATION);
  });

  // -------------------------------------------------------------------------
  // 49-50: Governance Boundaries & SQLite Verification
  // -------------------------------------------------------------------------
  it('49. Should strictly preserve M25 gate verification status as NOT_VERIFIED and pilot BLOCKED', async () => {
    const graph = await service.buildTraceGraph(mockHospitalId, 'HOSPITAL', mockHospitalId, 'user-admin-1', 'HOSPITAL_ADMIN');

    const gateNode = graph.nodes.find((n) => n.nodeType === 'GATE');
    expect(gateNode?.state).toBe('NOT_VERIFIED');
    expect(gateNode?.assuranceState).toBe('GATES_INCOMPLETE');
    expect(graph.disclaimer).toContain('All 5 gates remain NOT_VERIFIED');
  });

  it('50. Should verify zero runtime SQLite database dependencies in Governance Trace Graph Service', () => {
    const fs = require('fs');
    const serviceCode = fs.readFileSync('src/governance/governance-trace-graph.service.ts', 'utf8');
    expect(serviceCode.toLowerCase()).not.toContain('sqlite');
  });
});
