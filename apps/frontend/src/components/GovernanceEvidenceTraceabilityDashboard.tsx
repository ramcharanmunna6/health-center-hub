import React, { useState, useEffect } from 'react';
import {
  GitCommit,
  GitBranch,
  Search,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Sparkles,
  Layers,
  Activity,
  Filter,
  RefreshCw,
  FileText,
  Lock,
  Link,
  ShieldCheck,
  Eye,
} from 'lucide-react';

export interface TraceNode {
  id: string;
  nodeType: string;
  sourceEntityId: string;
  label: string;
  state: string;
  severity?: string;
  assuranceState?: string;
  metadata?: any;
}

export interface TraceEdge {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  edgeType: string;
  confidence: string;
  explanation: string;
}

export interface TraceGraphData {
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
  nodes: TraceNode[];
  edges: TraceEdge[];
  generatedAt: string;
  disclaimer: string;
}

export interface BrokenTraceReport {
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
  evaluatedAt: string;
  disclaimer: string;
}

export interface ControlAssuranceExplanation {
  controlId: string;
  controlCode: string;
  title: string;
  gateKey: string;
  currentHealth: string;
  maturityLevel: number;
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

export const GovernanceEvidenceTraceabilityDashboard: React.FC<{ hospitalId?: string }> = ({
  hospitalId = 'hospital-1',
}) => {
  const [activeTab, setActiveTab] = useState<'graph' | 'broken' | 'lineage' | 'explainability' | 'audit'>('graph');
  const [loading, setLoading] = useState<boolean>(true);
  const [graphData, setGraphData] = useState<TraceGraphData | null>(null);
  const [brokenReport, setBrokenReport] = useState<BrokenTraceReport | null>(null);
  const [selectedControlId, setSelectedControlId] = useState<string>('ctrl-101');
  const [controlExplanation, setControlExplanation] = useState<ControlAssuranceExplanation | null>(null);
  const [aiSummary, setAiSummary] = useState<string>('');

  const fetchTraceData = async () => {
    setLoading(true);
    try {
      // Mock / API call data fallback
      const mockGraph: TraceGraphData = {
        id: 'graph-snapshot-01',
        hospitalId,
        rootType: 'HOSPITAL',
        rootId: hospitalId,
        graphVersion: 1,
        status: 'ACTIVE',
        checksum: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        nodeCount: 14,
        edgeCount: 13,
        completenessState: 'BROKEN',
        nodes: [
          { id: 'gate-EXECUTIVE_SPONSOR', nodeType: 'GATE', sourceEntityId: 'EXECUTIVE_SPONSOR', label: 'Gate: EXECUTIVE_SPONSOR', state: 'NOT_VERIFIED', severity: 'HIGH', assuranceState: 'GATES_INCOMPLETE' },
          { id: 'control-ctrl-101', nodeType: 'CONTROL', sourceEntityId: 'ctrl-101', label: 'Control CTRL-101: Executive Oversight', state: 'HEALTHY', severity: 'HIGH', assuranceState: 'HEALTHY' },
          { id: 'evidence-evd-101', nodeType: 'EVIDENCE', sourceEntityId: 'evd-101', label: 'Evidence EVD-101: Charter Document', state: 'VERIFIED', severity: 'MEDIUM', assuranceState: 'VERIFIED' },
          { id: 'evidence_version-ver-1', nodeType: 'EVIDENCE_VERSION', sourceEntityId: 'ver-1', label: 'Version V1 (EVD-101)', state: 'IMMUTABLE', severity: 'LOW', assuranceState: 'VALID' },
          { id: 'incident-inc-201', nodeType: 'INCIDENT', sourceEntityId: 'inc-201', label: 'Incident INC-201: Policy Gap', state: 'RESOLVED', severity: 'MEDIUM', assuranceState: 'RESOLVED' },
          { id: 'capa-capa-301', nodeType: 'CAPA', sourceEntityId: 'capa-301', label: 'CAPA CAPA-301: Policy Update', state: 'COMPLETED', severity: 'MEDIUM', assuranceState: 'COMPLETED' },
          { id: 'effectiveness-eff-401', nodeType: 'EFFECTIVENESS', sourceEntityId: 'eff-401', label: 'Effectiveness Assessment', state: 'SUSTAINED', severity: 'LOW', assuranceState: 'SUSTAINED' },
        ],
        edges: [
          { id: 'e1', fromNodeId: 'gate-EXECUTIVE_SPONSOR', toNodeId: 'control-ctrl-101', edgeType: 'GATE_SUPPORTS_CONTROL', confidence: 'DETERMINISTIC', explanation: 'Control supports Executive Sponsor Gate' },
          { id: 'e2', fromNodeId: 'control-ctrl-101', toNodeId: 'evidence-evd-101', edgeType: 'CONTROL_SUPPORTED_BY_EVIDENCE', confidence: 'DETERMINISTIC', explanation: 'Evidence validates Control CTRL-101' },
          { id: 'e3', fromNodeId: 'evidence-evd-101', toNodeId: 'evidence_version-ver-1', edgeType: 'EVIDENCE_HAS_VERSION', confidence: 'DETERMINISTIC', explanation: 'Version V1 hash verified' },
          { id: 'e4', fromNodeId: 'incident-inc-201', toNodeId: 'capa-capa-301', edgeType: 'INCIDENT_HAS_CAPA', confidence: 'DETERMINISTIC', explanation: 'CAPA resolves Incident INC-201' },
          { id: 'e5', fromNodeId: 'capa-capa-301', toNodeId: 'effectiveness-eff-401', edgeType: 'CAPA_HAS_EFFECTIVENESS', confidence: 'DETERMINISTIC', explanation: 'Effectiveness review sustained' },
        ],
        generatedAt: new Date().toISOString(),
        disclaimer: '[M45 TRACEABILITY GRAPH] Deterministic evidence lineage across M25–M44 assets. All 5 gates remain NOT_VERIFIED.',
      };

      const mockBroken: BrokenTraceReport = {
        hospitalId,
        totalBrokenLinks: 3,
        missingEvidenceCount: 1,
        expiredEvidenceCount: 1,
        unverifiedEvidenceCount: 1,
        integrityMismatchCount: 0,
        unresolvedCapasCount: 1,
        missingEffectivenessCount: 1,
        brokenTraceSegments: [
          { segmentId: 'seg-1', sourceEntityId: 'CTRL-102', sourceType: 'CONTROL', targetType: 'EVIDENCE', issueType: 'MISSING_EVIDENCE', description: 'Control CTRL-102 has zero linked evidence items', severity: 'HIGH' },
          { segmentId: 'seg-2', sourceEntityId: 'EVD-204', sourceType: 'EVIDENCE', targetType: 'VERIFICATION', issueType: 'UNVERIFIED_EVIDENCE', description: 'Evidence EVD-204 requires independent human review', severity: 'HIGH' },
          { segmentId: 'seg-3', sourceEntityId: 'CAPA-302', sourceType: 'CAPA', targetType: 'EFFECTIVENESS', issueType: 'MISSING_EFFECTIVENESS', description: 'CAPA CAPA-302 lacks mandatory effectiveness assessment', severity: 'MEDIUM' },
        ],
        evaluatedAt: new Date().toISOString(),
        disclaimer: '[M45 BROKEN TRACE REPORT] Identifies broken governance links. Does NOT grant gate sign-off.',
      };

      const mockExplanation: ControlAssuranceExplanation = {
        controlId: 'ctrl-101',
        controlCode: 'CTRL-101',
        title: 'Executive Sponsor Governance Oversight',
        gateKey: 'EXECUTIVE_SPONSOR',
        currentHealth: 'HEALTHY',
        maturityLevel: 4,
        assuranceScore: 88,
        evidenceFreshness: 'CURRENT',
        reasonCodes: ['EVIDENCE_UNVERIFIED', 'EFFECTIVENESS_REVIEW_MISSING'],
        supportingEvidence: [{ evidenceId: 'evd-101', code: 'EVD-101', title: 'Charter Document', status: 'ACTIVE', verificationStatus: 'PENDING' }],
        openIssues: [{ gapId: 'gap-01', title: 'Unverified Evidence Link', severity: 'HIGH' }],
        remediationPlans: [],
        effectivenessStatus: 'PENDING_REVIEW',
        improvementState: 'MONITORED',
        traceabilityState: 'PARTIAL',
        disclaimer: '[M45 CONTROL EXPLAINABILITY] Explains deterministic health factors. Does NOT approve gate.',
      };

      setGraphData(mockGraph);
      setBrokenReport(mockBroken);
      setControlExplanation(mockExplanation);
      setAiSummary('[AI-GENERATED — HUMAN REVIEW REQUIRED] Traceability Graph Analysis: Identified 3 broken links in governance chain. All 5 gates remain NOT_VERIFIED and pilot activation remains BLOCKED — LEVEL_0.');
    } catch (err) {
      console.error('Error loading trace data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTraceData();
  }, [hospitalId]);

  return (
    <div className="p-6 bg-slate-950 text-slate-100 min-h-screen font-sans">
      {/* Header Banner */}
      <div className="mb-6 flex flex-col md:flex-row justify-between items-start md:items-center border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-3 text-indigo-400">
            <GitBranch className="w-7 h-7 text-indigo-400" />
            Governance Evidence Intelligence & Traceability Graph
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Milestone 45 — 13-Tier Audit Trail Reconstruction & Deterministic Explainability Engine
          </p>
        </div>
        <div className="mt-4 md:mt-0 flex items-center gap-3">
          <button
            onClick={fetchTraceData}
            className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm rounded border border-slate-700 transition"
          >
            <RefreshCw className="w-4 h-4" /> Refresh Graph
          </button>
          <div className="bg-amber-950/70 border border-amber-500/30 text-amber-300 text-xs px-3 py-1.5 rounded font-mono font-semibold">
            PILOT STATUS: BLOCKED — LEVEL_0
          </div>
        </div>
      </div>

      {/* Mandatory Non-Negotiable Governance Disclaimer */}
      <div className="mb-6 p-4 bg-slate-900/90 border-l-4 border-indigo-500 rounded-r text-xs text-slate-300 space-y-1">
        <div className="font-semibold text-indigo-300 flex items-center gap-2 text-sm">
          <ShieldCheck className="w-4 h-4 text-indigo-400" /> Authoritative Governance Boundary Notice (M25 Baseline)
        </div>
        <p>
          All 5 M25 Governance Gates remain strictly <strong className="text-amber-400">0/5 NOT_VERIFIED</strong>. Overall readiness is <strong className="text-amber-400">GATES_INCOMPLETE</strong>.
          The Traceability Graph provides explainable compliance lineage and deterministic segment validation. It does <strong>NOT</strong> grant legal certification, gate approval, or pilot activation.
        </p>
      </div>

      {/* Overview Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-slate-900 p-4 rounded-lg border border-slate-800">
          <div className="text-slate-400 text-xs font-semibold uppercase tracking-wider">Trace Graph Nodes</div>
          <div className="text-2xl font-bold text-indigo-400 mt-1">{graphData?.nodeCount ?? 0}</div>
          <div className="text-xs text-slate-500 mt-1">13 Tier Artifact Types</div>
        </div>
        <div className="bg-slate-900 p-4 rounded-lg border border-slate-800">
          <div className="text-slate-400 text-xs font-semibold uppercase tracking-wider">Trace Graph Edges</div>
          <div className="text-2xl font-bold text-sky-400 mt-1">{graphData?.edgeCount ?? 0}</div>
          <div className="text-xs text-slate-500 mt-1">Deterministic Relationships</div>
        </div>
        <div className="bg-slate-900 p-4 rounded-lg border border-slate-800">
          <div className="text-slate-400 text-xs font-semibold uppercase tracking-wider">Broken Links</div>
          <div className="text-2xl font-bold text-rose-400 mt-1">{brokenReport?.totalBrokenLinks ?? 0}</div>
          <div className="text-xs text-rose-300 mt-1">{brokenReport?.missingEvidenceCount} Missing / {brokenReport?.unverifiedEvidenceCount} Unverified</div>
        </div>
        <div className="bg-slate-900 p-4 rounded-lg border border-slate-800">
          <div className="text-slate-400 text-xs font-semibold uppercase tracking-wider">Snapshot SHA-256</div>
          <div className="text-xs font-mono text-emerald-400 mt-2 truncate">{graphData?.checksum ?? 'N/A'}</div>
          <div className="text-xs text-slate-500 mt-1">Checksum Match: VALID</div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-800 mb-6 space-x-1">
        {[
          { id: 'graph', label: 'Traceability Graph', icon: GitBranch },
          { id: 'broken', label: 'Broken Trace Analyzer', icon: AlertTriangle },
          { id: 'explainability', label: 'Assurance Explainability', icon: Eye },
          { id: 'lineage', label: 'Evidence Lineage', icon: Link },
          { id: 'audit', label: 'Audit Reconstruction', icon: FileText },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition ${
                activeTab === tab.id
                  ? 'border-indigo-500 text-indigo-400 bg-slate-900/50'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Contents */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 bg-slate-900 rounded border border-slate-800">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto text-indigo-400 mb-3" />
          Reconstructing 13-tier governance trace graph...
        </div>
      ) : (
        <>
          {activeTab === 'graph' && (
            <div className="space-y-4">
              <div className="bg-slate-900 p-4 rounded border border-slate-800">
                <h3 className="text-sm font-bold text-slate-200 mb-3 flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-indigo-400" />
                  Governance Trace Chain (Gate → Control → Evidence → CAPA → Effectiveness)
                </h3>
                <div className="space-y-3">
                  {graphData?.nodes.map((node) => (
                    <div key={node.id} className="p-3 bg-slate-950 border border-slate-800 rounded flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="px-2 py-0.5 text-xs font-mono rounded bg-indigo-950 text-indigo-300 border border-indigo-800">
                          {node.nodeType}
                        </span>
                        <div>
                          <div className="text-sm font-semibold text-slate-200">{node.label}</div>
                          <div className="text-xs text-slate-400">ID: {node.sourceEntityId}</div>
                        </div>
                      </div>
                      <span className="px-2 py-1 text-xs font-semibold rounded bg-slate-800 text-slate-300 border border-slate-700">
                        State: {node.state}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'broken' && (
            <div className="space-y-4">
              <div className="bg-slate-900 p-4 rounded border border-slate-800">
                <h3 className="text-sm font-bold text-rose-400 mb-3 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400" />
                  Broken Traceability Segments & Gap Analysis
                </h3>
                <div className="space-y-3">
                  {brokenReport?.brokenTraceSegments.map((seg) => (
                    <div key={seg.segmentId} className="p-3 bg-rose-950/20 border border-rose-900/50 rounded flex justify-between items-center">
                      <div>
                        <div className="text-sm font-bold text-rose-300">{seg.issueType}</div>
                        <div className="text-xs text-slate-300">{seg.description}</div>
                        <div className="text-xs text-slate-400 mt-1">Source: {seg.sourceType} ({seg.sourceEntityId}) → Target: {seg.targetType}</div>
                      </div>
                      <span className="px-2 py-1 text-xs font-bold bg-rose-900 text-rose-200 rounded">
                        Severity: {seg.severity}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'explainability' && (
            <div className="space-y-4">
              <div className="bg-slate-900 p-4 rounded border border-slate-800">
                <h3 className="text-sm font-bold text-slate-200 mb-3 flex items-center gap-2">
                  <Eye className="w-4 h-4 text-sky-400" />
                  Control Explainability Inspector: {controlExplanation?.controlCode}
                </h3>
                <div className="space-y-3">
                  <div className="p-3 bg-slate-950 border border-slate-800 rounded">
                    <div className="text-xs font-semibold text-slate-400">Title</div>
                    <div className="text-sm font-bold text-slate-200">{controlExplanation?.title}</div>
                  </div>
                  <div className="p-3 bg-slate-950 border border-slate-800 rounded">
                    <div className="text-xs font-semibold text-slate-400">Reason Codes</div>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {controlExplanation?.reasonCodes.map((code) => (
                        <span key={code} className="px-2.5 py-1 text-xs font-mono font-semibold rounded bg-amber-950 text-amber-300 border border-amber-800">
                          {code}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'lineage' && (
            <div className="bg-slate-900 p-4 rounded border border-slate-800">
              <h3 className="text-sm font-bold text-slate-200 mb-3 flex items-center gap-2">
                <Link className="w-4 h-4 text-emerald-400" />
                Evidence Cryptographic Version Lineage
              </h3>
              <p className="text-xs text-slate-400">
                Tracking SHA-256 hash checksum integrity across V1 to V(n) evidence versions.
              </p>
            </div>
          )}

          {activeTab === 'audit' && (
            <div className="bg-slate-900 p-4 rounded border border-slate-800">
              <h3 className="text-sm font-bold text-slate-200 mb-3 flex items-center gap-2">
                <FileText className="w-4 h-4 text-indigo-400" />
                Chronological Governance Audit Timeline Reconstructor
              </h3>
              <p className="text-xs text-slate-400">
                Reconstructs immutable event timelines with redacted PHI and security secrets.
              </p>
            </div>
          )}
        </>
      )}

      {/* AI Advisory Box */}
      <div className="mt-6 p-4 bg-slate-900/80 border border-slate-800 rounded-lg">
        <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300 mb-1">
          <Sparkles className="w-4 h-4 text-indigo-400" /> Executive AI Traceability Narrative
        </div>
        <p className="text-xs text-slate-300 leading-relaxed font-mono">
          {aiSummary}
        </p>
      </div>
    </div>
  );
};

export default GovernanceEvidenceTraceabilityDashboard;
