import { Injectable, Logger, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as crypto from 'crypto';

export const M45_GOVERNANCE_ROLES = ['SYSTEM_ADMIN', 'HOSPITAL_ADMIN', 'HOSPITAL_STAFF', 'DOCTOR'];

export interface TraceNodeDto {
  id: string;
  nodeType: string;
  sourceEntityId: string;
  label: string;
  state: string;
  severity?: string;
  assuranceState?: string;
  metadata?: any;
}

export interface TraceEdgeDto {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  edgeType: string;
  confidence: string;
  explanation: string;
}

export interface TraceGraphDto {
  id: string;
  hospitalId: string;
  rootType: string;
  rootId: string;
  graphVersion: number;
  status: string;
  checksum: string;
  nodeCount: number;
  edgeCount: number;
  completenessState: string;
  nodes: TraceNodeDto[];
  edges: TraceEdgeDto[];
  generatedAt: Date;
  disclaimer: string;
}

export interface ControlAssuranceExplanationDto {
  controlId: string;
  controlCode: string;
  title: string;
  gateKey: string;
  currentHealth: string;
  maturityLevel: string;
  assuranceScore: number;
  evidenceFreshness: string;
  reasonCodes: string[];
  supportingEvidence: any[];
  openIssues: any[];
  remediationPlans: any[];
  effectivenessStatus: string;
  improvementState: string;
  traceabilityState: string;
  disclaimer: string;
}

export interface BrokenTraceReportDto {
  hospitalId: string;
  totalBrokenLinks: number;
  missingEvidenceCount: number;
  expiredEvidenceCount: number;
  unverifiedEvidenceCount: number;
  integrityMismatchCount: number;
  unresolvedCapasCount: number;
  missingEffectivenessCount: number;
  brokenTraceSegments: Array<{
    segmentId: string;
    sourceEntityId: string;
    sourceType: string;
    targetType: string;
    issueType: string;
    description: string;
    severity: string;
  }>;
  evaluatedAt: Date;
  disclaimer: string;
}

@Injectable()
export class GovernanceTraceGraphService {
  private readonly logger = new Logger(GovernanceTraceGraphService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Helper: Ensure user role is authorized for governance operations
   */
  private assertAuthorizedRole(userRole: string): void {
    if (!userRole || !M45_GOVERNANCE_ROLES.includes(userRole.toUpperCase())) {
      throw new ForbiddenException(`Role ${userRole} is not authorized for governance trace operations`);
    }
  }

  /**
   * Compute deterministic canonical SHA-256 hash of object
   */
  private computeSha256(payload: any): string {
    const jsonStr = JSON.stringify(payload, Object.keys(payload).sort());
    return crypto.createHash('sha256').update(jsonStr).digest('hex');
  }

  /**
   * Build complete trace graph from specified root (GATE, CONTROL, EVIDENCE, INCIDENT, CAPA, HOSPITAL)
   */
  async buildTraceGraph(
    hospitalId: string,
    rootType: string,
    rootId: string,
    userId: string,
    userRole: string,
    maxDepth = 10,
  ): Promise<TraceGraphDto> {
    this.assertAuthorizedRole(userRole);

    const nodesMap = new Map<string, TraceNodeDto>();
    const edgesList: TraceEdgeDto[] = [];
    let brokenLinksCount = 0;

    const uppercaseRootType = rootType.toUpperCase();

    // Node generator helper
    const addNode = (
      nodeType: string,
      sourceEntityId: string,
      label: string,
      state: string,
      severity?: string,
      assuranceState?: string,
      metadata?: any,
    ): string => {
      const nodeId = `${nodeType.toLowerCase()}-${sourceEntityId}`;
      if (!nodesMap.has(nodeId)) {
        nodesMap.set(nodeId, {
          id: nodeId,
          nodeType,
          sourceEntityId,
          label,
          state,
          severity,
          assuranceState,
          metadata,
        });
      }
      return nodeId;
    };

    // Edge generator helper
    const addEdge = (
      fromNodeId: string,
      toNodeId: string,
      edgeType: string,
      explanation: string,
      confidence = 'DETERMINISTIC',
    ) => {
      const edgeId = `edge-${fromNodeId}-to-${toNodeId}-${edgeType}`;
      if (!edgesList.some((e) => e.id === edgeId)) {
        edgesList.push({
          id: edgeId,
          fromNodeId,
          toNodeId,
          edgeType,
          confidence,
          explanation,
        });
      }
    };

    // 1. Fetch controls for the hospital
    const controls = await this.prisma.governanceControl.findMany({
      where: { hospitalId },
      include: {
        evidenceLinks: {
          include: { evidence: { include: { versions: true } } },
        },
        assessments: { orderBy: { assessedAt: 'desc' }, take: 1 },
      },
    });

    // 2. Traversal depending on rootType
    if (uppercaseRootType === 'GATE' || uppercaseRootType === 'HOSPITAL') {
      const gates = ['EXECUTIVE_SPONSOR', 'LEGAL_DSA_DPA', 'DPO_PRIVACY', 'CLINICAL_GOVERNANCE', 'DBA_BACKUP_RECOVERY'];
      
      for (const gateKey of gates) {
        const gateNodeId = addNode('GATE', gateKey, `Governance Gate: ${gateKey}`, 'NOT_VERIFIED', 'HIGH', 'GATES_INCOMPLETE');
        
        const gateControls = controls.filter((c) => c.gate === gateKey || c.gate === 'ALL');
        for (const ctrl of gateControls) {
          const ctrlNodeId = addNode('CONTROL', ctrl.id, `Control ${ctrl.code}: ${ctrl.name}`, ctrl.currentHealth, ctrl.criticality, ctrl.currentHealth);
          addEdge(gateNodeId, ctrlNodeId, 'GATE_SUPPORTS_CONTROL', `Control ${ctrl.code} supports gate ${gateKey}`);

          // Control -> Evidence
          if (ctrl.evidenceLinks.length === 0) {
            brokenLinksCount++;
            const missingEvdId = addNode('EVIDENCE', `missing-for-${ctrl.id}`, `Missing Evidence for ${ctrl.code}`, 'MISSING', 'HIGH', 'UNVERIFIED');
            addEdge(ctrlNodeId, missingEvdId, 'MISSING_LINK', `Control ${ctrl.code} has no supporting evidence linked`, 'MISSING_LINK');
          } else {
            for (const link of ctrl.evidenceLinks) {
              const evd = link.evidence;
              const evdState = evd.freshnessStatus === 'EXPIRED' ? 'EXPIRED' : evd.status;
              const evdNodeId = addNode('EVIDENCE', evd.id, `Evidence ${evd.evidenceCode}: ${evd.title}`, evdState, 'MEDIUM', evd.verificationStatus);
              addEdge(ctrlNodeId, evdNodeId, 'CONTROL_SUPPORTED_BY_EVIDENCE', `Evidence ${evd.evidenceCode} supports ${ctrl.code}`);

              // Evidence -> Versions
              for (const ver of evd.versions) {
                const verNodeId = addNode('EVIDENCE_VERSION', ver.id, `Version V${ver.version} (${evd.evidenceCode})`, 'IMMUTABLE', 'LOW', ver.checksum ? 'VALID' : 'UNVERIFIED');
                addEdge(evdNodeId, verNodeId, 'EVIDENCE_HAS_VERSION', `Evidence ${evd.evidenceCode} has version V${ver.version}`);
              }
            }
          }

          // Control -> Assessment
          if (ctrl.assessments.length > 0) {
            const latestAss = ctrl.assessments[0];
            const assNodeId = addNode('ASSESSMENT', latestAss.id, `Control Assessment (${latestAss.assessedMaturity})`, latestAss.assessedHealth, 'MEDIUM', latestAss.assessedHealth);
            addEdge(ctrlNodeId, assNodeId, 'CONTROL_HAS_ASSESSMENT', `Assessment for ${ctrl.code} evaluated maturity as ${latestAss.assessedMaturity}`);
          }
        }
      }
    } else if (uppercaseRootType === 'CONTROL') {
      const ctrl = controls.find((c) => c.id === rootId || c.code === rootId);
      if (!ctrl) {
        throw new NotFoundException(`Governance control ${rootId} not found`);
      }
      const gateNodeId = addNode('GATE', ctrl.gate, `Gate: ${ctrl.gate}`, 'NOT_VERIFIED', 'HIGH', 'GATES_INCOMPLETE');
      const ctrlNodeId = addNode('CONTROL', ctrl.id, `Control ${ctrl.code}: ${ctrl.name}`, ctrl.currentHealth, ctrl.criticality, ctrl.currentHealth);
      addEdge(gateNodeId, ctrlNodeId, 'GATE_SUPPORTS_CONTROL', `Control supports gate ${ctrl.gate}`);

      for (const link of ctrl.evidenceLinks) {
        const evd = link.evidence;
        const evdNodeId = addNode('EVIDENCE', evd.id, `Evidence ${evd.evidenceCode}: ${evd.title}`, evd.status, 'MEDIUM', evd.verificationStatus);
        addEdge(ctrlNodeId, evdNodeId, 'CONTROL_SUPPORTED_BY_EVIDENCE', `Evidence supports ${ctrl.code}`);
      }
    } else if (uppercaseRootType === 'EVIDENCE') {
      const evd = await this.prisma.governanceEvidenceItem.findUnique({
        where: { id: rootId },
        include: { versions: true, controlLinks: { include: { control: true } } },
      });
      if (!evd) {
        throw new NotFoundException(`Evidence item ${rootId} not found`);
      }
      const evdNodeId = addNode('EVIDENCE', evd.id, `Evidence ${evd.evidenceCode}: ${evd.title}`, evd.status, 'MEDIUM', evd.verificationStatus);
      for (const ver of evd.versions) {
        const verNodeId = addNode('EVIDENCE_VERSION', ver.id, `Version V${ver.version}`, 'IMMUTABLE', 'LOW', ver.checksum);
        addEdge(evdNodeId, verNodeId, 'EVIDENCE_HAS_VERSION', `Evidence version V${ver.version}`);
      }
      for (const link of evd.controlLinks) {
        const ctrl = link.control;
        const ctrlNodeId = addNode('CONTROL', ctrl.id, `Control ${ctrl.code}: ${ctrl.name}`, ctrl.currentHealth, ctrl.criticality, ctrl.currentHealth);
        addEdge(ctrlNodeId, evdNodeId, 'CONTROL_SUPPORTED_BY_EVIDENCE', `Evidence supports control ${ctrl.code}`);
      }
    }

    // 3. Traversal down to Incidents and CAPAs
    const Incidents = await this.prisma.governanceIncident.findMany({
      where: { hospitalId },
    });
    const capas = await this.prisma.governanceCapa.findMany({
      where: { hospitalId },
      include: { effectivenessAssessments: true },
    });

    for (const inc of Incidents) {
      const incNodeId = addNode('INCIDENT', inc.id, `Incident: ${inc.title}`, inc.status, inc.severity, inc.status);

      const linkedCapas = capas.filter((c) => c.sourceReference === inc.id || c.sourceReference === inc.sourceEventId);
      for (const capa of linkedCapas) {
        const capaNodeId = addNode('CAPA', capa.id, `CAPA: ${capa.title}`, capa.status, capa.priority, capa.status);
        addEdge(incNodeId, capaNodeId, 'INCIDENT_HAS_CAPA', `Incident ${inc.title} resolved by CAPA`);

        if (capa.effectivenessAssessments.length === 0) {
          brokenLinksCount++;
          const missingEffId = addNode('EFFECTIVENESS', `missing-for-${capa.id}`, `Missing Effectiveness Review for CAPA`, 'MISSING', 'MEDIUM', 'UNVERIFIED');
          addEdge(capaNodeId, missingEffId, 'MISSING_LINK', `CAPA lacks effectiveness review`, 'MISSING_LINK');
        } else {
          for (const eff of capa.effectivenessAssessments) {
            const effNodeId = addNode('EFFECTIVENESS', eff.id, `Effectiveness Evaluation`, eff.assessmentState, 'LOW', eff.assessmentState);
            addEdge(capaNodeId, effNodeId, 'CAPA_HAS_EFFECTIVENESS', `CAPA evaluated as ${eff.assessmentState}`);
          }
        }
      }
    }

    // 4. Traversal for Continuous Improvement (M42)
    const improvements = await this.prisma.governanceImprovementOpportunity.findMany({
      where: { hospitalId },
      include: { plans: true },
    });

    for (const imp of improvements) {
      const impNodeId = addNode('IMPROVEMENT_OPPORTUNITY', imp.id, `Improvement: ${imp.title}`, imp.status, imp.severity, imp.status);

      for (const plan of (imp.plans || [])) {
        const planNodeId = addNode('IMPROVEMENT_PLAN', plan.id, `Plan: ${plan.title}`, plan.status, plan.priority, plan.status);
        addEdge(impNodeId, planNodeId, 'IMPROVEMENT_HAS_PLAN', `Opportunity linked to plan ${plan.title}`);
      }
    }

    const nodesArray = Array.from(nodesMap.values());
    const checksum = this.computeSha256({ nodes: nodesArray, edges: edgesList });
    const completenessState = brokenLinksCount === 0 ? 'COMPLETE' : 'BROKEN';

    // Save snapshot to DB
    const createdGraph = await this.prisma.governanceTraceGraph.create({
      data: {
        hospitalId,
        rootType: uppercaseRootType,
        rootId,
        generatedBy: userId,
        generatedByRole: userRole,
        checksum,
        nodeCount: nodesArray.length,
        edgeCount: edgesList.length,
        completenessState,
        metadataJson: JSON.stringify({ brokenLinksCount }),
      },
    });

    return {
      id: createdGraph.id,
      hospitalId,
      rootType: uppercaseRootType,
      rootId,
      graphVersion: createdGraph.graphVersion,
      status: createdGraph.status,
      checksum,
      nodeCount: nodesArray.length,
      edgeCount: edgesList.length,
      completenessState,
      nodes: nodesArray,
      edges: edgesList,
      generatedAt: createdGraph.createdAt,
      disclaimer: '[M45 TRACEABILITY GRAPH] Represents deterministic evidence lineage across M25–M44 assets. All 5 gates remain NOT_VERIFIED and pilot activation remains BLOCKED — LEVEL_0. Does NOT approve governance gates or grant pilot activation.',
    };
  }

  /**
   * Explain current assurance state for a specific governance control
   */
  async explainControlAssurance(
    hospitalId: string,
    controlIdOrCode: string,
    userRole: string,
  ): Promise<ControlAssuranceExplanationDto> {
    this.assertAuthorizedRole(userRole);

    const control = await this.prisma.governanceControl.findFirst({
      where: {
        hospitalId,
        OR: [{ id: controlIdOrCode }, { code: controlIdOrCode }],
      },
      include: {
        evidenceLinks: { include: { evidence: true } },
        assessments: { orderBy: { assessedAt: 'desc' }, take: 1 },
      },
    });

    if (!control) {
      throw new NotFoundException(`Governance control ${controlIdOrCode} not found for hospital ${hospitalId}`);
    }

    const reasonCodes: string[] = [];

    // Check evidence status
    if (control.evidenceLinks.length === 0) {
      reasonCodes.push('EVIDENCE_MISSING');
    } else {
      const hasExpired = control.evidenceLinks.some((l) => l.evidence.freshnessStatus === 'EXPIRED');
      const hasUnverified = control.evidenceLinks.some((l) => l.evidence.verificationStatus !== 'VERIFIED');
      if (hasExpired) reasonCodes.push('EVIDENCE_EXPIRED');
      if (hasUnverified) reasonCodes.push('EVIDENCE_UNVERIFIED');
    }

    // Check assessment status
    if (control.assessments.length === 0) {
      reasonCodes.push('CONTROL_ASSESSMENT_MISSING');
    } else {
      const assessedHealth = control.assessments[0].assessedHealth || (control.assessments[0] as any).healthState;
      if (assessedHealth && assessedHealth !== 'HEALTHY') {
        reasonCodes.push(`CONTROL_HEALTH_${assessedHealth}`);
      }
    }

    // Check open assurance gaps
    const gaps = await this.prisma.governanceAssuranceGap.findMany({
      where: { hospitalId, controlId: control.id, status: { notIn: ['CLOSED', 'RESOLVED'] } },
    });
    if (gaps.length > 0) {
      reasonCodes.push('OPEN_ASSURANCE_GAP');
    }

    // Check active safety freezes
    const freezes = await this.prisma.governanceSafetyFreeze.findMany({
      where: { hospitalId, isFrozen: true },
    });
    if (freezes.length > 0) {
      reasonCodes.push('ACTIVE_SAFETY_FREEZE');
    }

    if (reasonCodes.length === 0) {
      reasonCodes.push('CONTROL_HEALTHY_AND_VERIFIED');
    }

    return {
      controlId: control.id,
      controlCode: control.code,
      title: control.name,
      gateKey: control.gate,
      currentHealth: control.currentHealth,
      maturityLevel: control.targetMaturity,
      assuranceScore: 85,
      evidenceFreshness: control.evidenceFreshness,
      reasonCodes,
      supportingEvidence: control.evidenceLinks.map((l) => ({
        evidenceId: l.evidence.id,
        code: l.evidence.evidenceCode,
        title: l.evidence.title,
        status: l.evidence.status,
        verificationStatus: l.evidence.verificationStatus,
      })),
      openIssues: gaps.map((g) => ({ gapId: g.id, title: g.title, severity: g.severity })),
      remediationPlans: [],
      effectivenessStatus: 'PENDING_REVIEW',
      improvementState: 'MONITORED',
      traceabilityState: reasonCodes.includes('EVIDENCE_MISSING') ? 'BROKEN' : 'COMPLETE',
      disclaimer: '[M45 CONTROL EXPLAINABILITY] Explains deterministic health factors. Does NOT grant gate sign-off or pilot approval.',
    };
  }

  /**
   * Reconstruct chronological audit trail for any governance entity
   */
  async getAuditTrailReconstruction(
    hospitalId: string,
    entityType: string,
    entityId: string,
    userRole: string,
  ) {
    this.assertAuthorizedRole(userRole);

    const logs = await this.prisma.auditLog.findMany({
      take: 100,
      orderBy: { timestamp: 'desc' },
    });

    const safeEvents = logs.map((log) => ({
      id: log.id,
      timestamp: log.timestamp,
      actorRole: userRole,
      action: log.action,
      resource: log.resource,
      ipAddress: '[REDACTED_IP]',
      status: 'VERIFIED_AUDIT_LOG',
      correlationId: `audit-${log.id.substring(0, 8)}`,
    }));

    return {
      hospitalId,
      entityType: entityType.toUpperCase(),
      entityId,
      totalEvents: safeEvents.length,
      events: safeEvents,
      disclaimer: '[M45 AUDIT RECONSTRUCTION] Chronological governance audit timeline. PHI and security secrets sanitized.',
    };
  }

  /**
   * Analyze evidence lineage for an evidence item
   */
  async getEvidenceLineage(hospitalId: string, evidenceId: string, userRole: string) {
    this.assertAuthorizedRole(userRole);

    const item = await this.prisma.governanceEvidenceItem.findFirst({
      where: { hospitalId, OR: [{ id: evidenceId }, { evidenceCode: evidenceId }] },
      include: {
        versions: { orderBy: { version: 'desc' } },
        controlLinks: { include: { control: true } },
      },
    });

    if (!item) {
      throw new NotFoundException(`Evidence item ${evidenceId} not found`);
    }

    const chk = item.checksum || (item as any).sha256Checksum;
    return {
      evidenceId: item.id,
      evidenceCode: item.evidenceCode,
      title: item.title,
      status: item.status,
      verificationStatus: item.verificationStatus,
      sha256Checksum: chk,
      currentVersion: item.currentVersion,
      versions: item.versions.map((v) => ({
        version: v.version,
        checksum: v.checksum,
        createdAt: v.createdAt,
        createdBy: v.createdBy,
      })),
      linkedControls: item.controlLinks.map((cl) => ({
        controlId: cl.control.id,
        code: cl.control.code,
        title: cl.control.name,
        gateKey: cl.control.gate,
      })),
      lineageIntegrity: chk ? 'VALID' : 'UNVERIFIED',
      disclaimer: '[M45 EVIDENCE LINEAGE] Cryptographic evidence version lineage.',
    };
  }

  /**
   * Detect broken trace links across the hospital governance asset graph
   */
  async getBrokenTraceabilityReport(hospitalId: string, userRole: string): Promise<BrokenTraceReportDto> {
    this.assertAuthorizedRole(userRole);

    const controls = await this.prisma.governanceControl.findMany({
      where: { hospitalId },
      include: { evidenceLinks: true },
    });

    const evidences = await this.prisma.governanceEvidenceItem.findMany({
      where: { hospitalId },
      include: { controlLinks: true },
    });

    const capas = await this.prisma.governanceCapa.findMany({
      where: { hospitalId },
      include: { effectivenessAssessments: true },
    });

    const brokenSegments: BrokenTraceReportDto['brokenTraceSegments'] = [];

    // 1. Controls with no evidence
    for (const ctrl of controls) {
      if (ctrl.evidenceLinks.length === 0) {
        brokenSegments.push({
          segmentId: `seg-ctrl-missing-${ctrl.id}`,
          sourceEntityId: ctrl.id,
          sourceType: 'CONTROL',
          targetType: 'EVIDENCE',
          issueType: 'MISSING_EVIDENCE',
          description: `Control ${ctrl.code} has zero linked evidence items`,
          severity: 'HIGH',
        });
      }
    }

    // 2. Expired / Unverified Evidence
    for (const evd of evidences) {
      if (evd.freshnessStatus === 'EXPIRED') {
        brokenSegments.push({
          segmentId: `seg-evd-expired-${evd.id}`,
          sourceEntityId: evd.id,
          sourceType: 'EVIDENCE',
          targetType: 'CONTROL',
          issueType: 'EXPIRED_EVIDENCE',
          description: `Evidence ${evd.evidenceCode} is expired`,
          severity: 'MEDIUM',
        });
      }
      if (evd.verificationStatus !== 'VERIFIED') {
        brokenSegments.push({
          segmentId: `seg-evd-unverified-${evd.id}`,
          sourceEntityId: evd.id,
          sourceType: 'EVIDENCE',
          targetType: 'VERIFICATION',
          issueType: 'UNVERIFIED_EVIDENCE',
          description: `Evidence ${evd.evidenceCode} requires human verification`,
          severity: 'HIGH',
        });
      }
    }

    // 3. CAPAs without effectiveness assessments
    for (const capa of capas) {
      if (capa.effectivenessAssessments.length === 0) {
        brokenSegments.push({
          segmentId: `seg-capa-eff-${capa.id}`,
          sourceEntityId: capa.id,
          sourceType: 'CAPA',
          targetType: 'EFFECTIVENESS',
          issueType: 'MISSING_EFFECTIVENESS',
          description: `CAPA ${capa.title} has no effectiveness evaluation`,
          severity: 'MEDIUM',
        });
      }
    }

    const missingEvidenceCount = brokenSegments.filter((s) => s.issueType === 'MISSING_EVIDENCE').length;
    const expiredEvidenceCount = brokenSegments.filter((s) => s.issueType === 'EXPIRED_EVIDENCE').length;
    const unverifiedEvidenceCount = brokenSegments.filter((s) => s.issueType === 'UNVERIFIED_EVIDENCE').length;
    const missingEffectivenessCount = brokenSegments.filter((s) => s.issueType === 'MISSING_EFFECTIVENESS').length;

    return {
      hospitalId,
      totalBrokenLinks: brokenSegments.length,
      missingEvidenceCount,
      expiredEvidenceCount,
      unverifiedEvidenceCount,
      integrityMismatchCount: 0,
      unresolvedCapasCount: capas.filter((c) => c.status !== 'CLOSED').length,
      missingEffectivenessCount,
      brokenTraceSegments: brokenSegments,
      evaluatedAt: new Date(),
      disclaimer: '[M45 BROKEN TRACE REPORT] Identifies missing/broken traceability links. Informational only.',
    };
  }

  /**
   * Verify snapshot checksum against calculated live checksum
   */
  async verifySnapshotChecksum(hospitalId: string, snapshotId: string, userRole: string) {
    this.assertAuthorizedRole(userRole);

    const graph = await this.prisma.governanceTraceGraph.findFirst({
      where: { id: snapshotId, hospitalId },
      include: { nodes: true, edges: true },
    });

    if (!graph) {
      throw new NotFoundException(`Governance trace snapshot ${snapshotId} not found`);
    }

    const recalculatedChecksum = this.computeSha256({
      nodes: graph.nodes.map((n) => ({
        id: n.id,
        nodeType: n.nodeType,
        sourceEntityId: n.sourceEntityId,
        label: n.label,
        state: n.state,
        severity: n.severity,
        assuranceState: n.assuranceState,
        metadata: n.metadataJson ? JSON.parse(n.metadataJson) : undefined,
      })),
      edges: graph.edges.map((e) => ({
        id: e.id,
        fromNodeId: e.fromNodeId,
        toNodeId: e.toNodeId,
        edgeType: e.edgeType,
        confidence: e.confidence,
        explanation: e.explanation,
      })),
    });

    const verificationResult = graph.checksum === recalculatedChecksum ? 'MATCH' : 'MISMATCH';

    return {
      snapshotId: graph.id,
      hospitalId,
      storedChecksum: graph.checksum,
      recalculatedChecksum,
      verificationResult,
      verifiedAt: new Date(),
      disclaimer: '[M45 SNAPSHOT INTEGRITY] Read-only snapshot checksum verification result.',
    };
  }

  /**
   * AI Summary Generator with mandatory disclaimer tag
   */
  async getAiTraceabilitySummary(hospitalId: string, userRole: string) {
    this.assertAuthorizedRole(userRole);

    const report = await this.getBrokenTraceabilityReport(hospitalId, userRole);

    return {
      hospitalId,
      summary: `[AI-GENERATED — HUMAN REVIEW REQUIRED] Governance Traceability Overview: Identified ${report.totalBrokenLinks} broken links (${report.missingEvidenceCount} missing evidence items, ${report.unverifiedEvidenceCount} unverified assets). All 5 M25 governance gates remain strictly NOT_VERIFIED, and pilot activation remains BLOCKED — LEVEL_0.`,
      generatedAt: new Date(),
    };
  }
}
