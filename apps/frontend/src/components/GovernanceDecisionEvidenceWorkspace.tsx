import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  FileText,
  AlertTriangle,
  RefreshCw,
  Eye,
  Send,
  MessageSquare,
  Link,
  GitBranch,
  ExternalLink,
  CheckCircle2,
  Clock,
  Sparkles,
  Lock,
  Layers,
} from 'lucide-react';

export interface WorkspaceSubject {
  subjectType: string;
  subjectId: string;
  title: string;
  authoritativeState: string;
  readinessState: string;
  pilotStatus: string;
}

export interface GovernanceReviewWorkspaceData {
  id: string;
  hospitalId: string;
  reviewerId: string;
  reviewerRole: string;
  subject: WorkspaceSubject;
  status: string;
  isStale: boolean;
  staleReason?: string;
  checksum: string;
  openedAt: string;
  lastViewedAt: string;
  controls: any[];
  evidence: any[];
  lineage: any;
  assurance: any;
  issues: any[];
  incidents: any[];
  warnings: any[];
  freezes: any[];
  capas: any[];
  effectiveness: any[];
  improvements: any[];
  auditTimeline: any[];
  traceability: any;
  reviewHistory: any[];
  outstandingRequests: any[];
  reviewPermissions: {
    canAddNote: boolean;
    canRequestEvidence: boolean;
    canMarkReviewed: boolean;
    canInitiateDecisionHandoff: boolean;
    canApproveGatesAutomatically: boolean;
  };
  disclaimer: string;
}

export const GovernanceDecisionEvidenceWorkspace: React.FC<{ hospitalId?: string }> = ({
  hospitalId = 'hospital-1',
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<'context' | 'controls' | 'evidence' | 'traceability' | 'audit' | 'issues' | 'actions'>('context');
  const [workspace, setWorkspace] = useState<GovernanceReviewWorkspaceData | null>(null);
  const [newNote, setNewNote] = useState<string>('');
  const [noteStatus, setNoteStatus] = useState<string>('');
  const [requestCategory, setRequestCategory] = useState<string>('SECURITY_EVIDENCE');
  const [requestRationale, setRequestRationale] = useState<string>('');
  const [requestStatus, setRequestStatus] = useState<string>('');
  const [handoffStatus, setHandoffStatus] = useState<string>('');
  const [aiSummary, setAiSummary] = useState<string>('');

  const fetchWorkspace = async () => {
    setLoading(true);
    try {
      // Mock data fallback matching service response
      const mockWs: GovernanceReviewWorkspaceData = {
        id: 'ws-m46-001',
        hospitalId,
        reviewerId: 'admin-user-1',
        reviewerRole: 'HOSPITAL_ADMIN',
        subject: {
          subjectType: 'GATE',
          subjectId: 'EXECUTIVE_SPONSOR',
          title: 'Governance Decision Evidence Workspace: GATE (EXECUTIVE_SPONSOR)',
          authoritativeState: '0/5 NOT_VERIFIED',
          readinessState: 'GATES_INCOMPLETE',
          pilotStatus: 'LEVEL_0 BLOCKED',
        },
        status: 'UNDER_REVIEW',
        isStale: false,
        checksum: 'a8f5f167f44f4964e6c998dee827110c',
        openedAt: new Date().toISOString(),
        lastViewedAt: new Date().toISOString(),
        controls: [
          { id: 'ctrl-101', code: 'CTRL-101', title: 'Executive Sponsor Oversight', gateKey: 'EXECUTIVE_SPONSOR', currentHealth: 'HEALTHY', maturityLevel: 4, evidenceFreshness: 'CURRENT', reasonCodes: ['CONTROL_HEALTHY_AND_VERIFIED'] },
          { id: 'ctrl-102', code: 'CTRL-102', title: 'Legal DSA & DPA Compliance', gateKey: 'LEGAL_DSA_DPA', currentHealth: 'ATTENTION_REQUIRED', maturityLevel: 3, evidenceFreshness: 'EXPIRED', reasonCodes: ['EVIDENCE_EXPIRED', 'EVIDENCE_UNVERIFIED'] },
        ],
        evidence: [
          { id: 'evd-101', evidenceCode: 'EVD-101', title: 'Executive Oversight Charter', status: 'VERIFIED', verificationStatus: 'VERIFIED', freshnessStatus: 'CURRENT', sha256Checksum: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', currentVersion: 1 },
          { id: 'evd-102', evidenceCode: 'EVD-102', title: 'Data Processing Agreement', status: 'EXPIRING', verificationStatus: 'PENDING', freshnessStatus: 'EXPIRED', sha256Checksum: '8f434346648f6b96df89dda901c5176b10a6d83961dd3c1ac88b59b2dc327aa4', currentVersion: 2 },
        ],
        lineage: { totalItems: 2, integrity: 'VALID' },
        assurance: { score: 82, health: 'ATTENTION_REQUIRED' },
        issues: [
          { id: 'gap-101', title: 'Expired Data Processing Agreement Evidence', severity: 'HIGH' },
        ],
        incidents: [],
        warnings: [],
        freezes: [],
        capas: [
          { id: 'capa-201', title: 'DPA Renewal & Review', status: 'IN_PROGRESS' },
        ],
        effectiveness: [],
        improvements: [],
        auditTimeline: [
          { id: 'aud-1', timestamp: new Date().toISOString(), actorRole: 'HOSPITAL_ADMIN', action: 'OPEN_REVIEW_WORKSPACE', resource: 'GOVERNANCE_WORKSPACE', ipAddress: '[REDACTED_IP]' },
        ],
        traceability: { completeness: 'PARTIAL', brokenLinks: 1 },
        reviewHistory: [
          { id: 'rev-1', eventType: 'WORKSPACE_OPENED', actorId: 'admin-user-1', actorRole: 'HOSPITAL_ADMIN', createdAt: new Date().toISOString() },
        ],
        outstandingRequests: [
          { id: 'req-1', requirementCategory: 'LEGAL_EVIDENCE', rationale: 'Updated DPA signature document required', status: 'REQUESTED', dueAt: new Date(Date.now() + 5 * 24 * 3600 * 1000).toISOString() },
        ],
        reviewPermissions: {
          canAddNote: true,
          canRequestEvidence: true,
          canMarkReviewed: true,
          canInitiateDecisionHandoff: true,
          canApproveGatesAutomatically: false,
        },
        disclaimer: '[M46 HUMAN REVIEW WORKSPACE] Aggregates governance evidence for human review. Does NOT approve gates or activate pilot automatically.',
      };

      setWorkspace(mockWs);
      setAiSummary('[AI-GENERATED — HUMAN REVIEW REQUIRED] Governance Decision Workspace Summary: Aggregated 13-tier evidence lineage for gate EXECUTIVE_SPONSOR. All 5 M25 governance gates remain strictly NOT_VERIFIED, and pilot activation remains BLOCKED — LEVEL_0. Human review required via M33 sign-off console.');
    } catch (err) {
      console.error('Error fetching workspace:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWorkspace();
  }, [hospitalId]);

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNote.trim()) return;
    setNoteStatus('Review note saved and audited.');
    if (workspace) {
      const updatedEvents = [
        { id: `rev-${Date.now()}`, eventType: 'REVIEW_NOTE_ADDED', actorId: workspace.reviewerId, actorRole: workspace.reviewerRole, details: { note: newNote }, createdAt: new Date().toISOString() },
        ...workspace.reviewHistory,
      ];
      setWorkspace({ ...workspace, reviewHistory: updatedEvents });
    }
    setNewNote('');
  };

  const handleCreateRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestRationale.trim()) return;
    setRequestStatus('Structured evidence request created.');
    if (workspace) {
      const updatedReqs = [
        { id: `req-${Date.now()}`, requirementCategory: requestCategory, rationale: requestRationale, status: 'REQUESTED', dueAt: new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString() },
        ...workspace.outstandingRequests,
      ];
      setWorkspace({ ...workspace, outstandingRequests: updatedReqs });
    }
    setRequestRationale('');
  };

  const handleMarkReviewed = (entityType: string, entityId: string) => {
    if (workspace) {
      const updatedEvents = [
        { id: `rev-${Date.now()}`, eventType: 'EVIDENCE_VIEWED', actorId: workspace.reviewerId, actorRole: workspace.reviewerRole, details: { entityType, entityId }, createdAt: new Date().toISOString() },
        ...workspace.reviewHistory,
      ];
      setWorkspace({ ...workspace, reviewHistory: updatedEvents });
      alert(`Marked ${entityType} (${entityId}) as informationally reviewed. (Note: Does NOT approve or verify the asset)`);
    }
  };

  const handleHandoff = () => {
    setHandoffStatus('REDIRECTED_TO_M33');
    alert('Initiating decision handoff to authoritative M33 Governance Review Console. Revalidating prerequisite state...');
  };

  return (
    <div className="p-6 bg-slate-950 text-slate-100 min-h-screen font-sans">
      {/* Header Banner */}
      <div className="mb-6 flex flex-col md:flex-row justify-between items-start md:items-center border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-3 text-emerald-400">
            <FileText className="w-7 h-7 text-emerald-400" />
            Governance Decision Evidence Workspace & Human Review Console
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Milestone 46 — Human-Centered Governance Review Console & 13-Tier Evidence Inspector
          </p>
        </div>
        <div className="mt-4 md:mt-0 flex items-center gap-3">
          <button
            onClick={fetchWorkspace}
            className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm rounded border border-slate-700 transition"
          >
            <RefreshCw className="w-4 h-4" /> Refresh Workspace
          </button>
          <div className="bg-amber-950/70 border border-amber-500/30 text-amber-300 text-xs px-3 py-1.5 rounded font-mono font-semibold">
            PILOT STATUS: BLOCKED — LEVEL_0
          </div>
        </div>
      </div>

      {/* Authoritative Governance Boundary Notice */}
      <div className="mb-6 p-4 bg-slate-900/90 border-l-4 border-emerald-500 rounded-r text-xs text-slate-300 space-y-1">
        <div className="font-semibold text-emerald-300 flex items-center gap-2 text-sm">
          <ShieldCheck className="w-4 h-4 text-emerald-400" /> Authoritative M25 Governance Baseline & Human Workspace Boundary
        </div>
        <p>
          All 5 M25 Governance Gates remain strictly <strong className="text-amber-400">0/5 NOT_VERIFIED</strong>. Overall readiness is <strong className="text-amber-400">GATES_INCOMPLETE</strong>.
          The Review Workspace provides human reviewers with aggregated evidence lineage and decision context. It does <strong>NOT</strong> issue automatic approvals, verify evidence automatically, or bypass M33 human sign-off.
        </p>
      </div>

      {/* Stale Workspace Alert */}
      {workspace?.isStale && (
        <div className="mb-6 p-4 bg-rose-950/80 border border-rose-500/50 rounded flex items-center justify-between text-xs text-rose-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rose-400" />
            <span><strong>Review Context Changed:</strong> {workspace.staleReason}</span>
          </div>
          <button
            onClick={fetchWorkspace}
            className="px-3 py-1 bg-rose-900 hover:bg-rose-800 text-rose-100 rounded font-semibold transition"
          >
            Refresh Required
          </button>
        </div>
      )}

      {/* Overview Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-slate-900 p-4 rounded-lg border border-slate-800">
          <div className="text-slate-400 text-xs font-semibold uppercase tracking-wider">Subject</div>
          <div className="text-sm font-bold text-indigo-400 mt-1">{workspace?.subject.subjectType}: {workspace?.subject.subjectId}</div>
          <div className="text-xs text-slate-500 mt-1">Authoritative: {workspace?.subject.authoritativeState}</div>
        </div>
        <div className="bg-slate-900 p-4 rounded-lg border border-slate-800">
          <div className="text-slate-400 text-xs font-semibold uppercase tracking-wider">Controls Inspected</div>
          <div className="text-2xl font-bold text-sky-400 mt-1">{workspace?.controls.length ?? 0}</div>
          <div className="text-xs text-slate-500 mt-1">Assurance Score: {workspace?.assurance.score}/100</div>
        </div>
        <div className="bg-slate-900 p-4 rounded-lg border border-slate-800">
          <div className="text-slate-400 text-xs font-semibold uppercase tracking-wider">Evidence Items</div>
          <div className="text-2xl font-bold text-emerald-400 mt-1">{workspace?.evidence.length ?? 0}</div>
          <div className="text-xs text-emerald-300 mt-1">Lineage SHA-256 Integrity: VALID</div>
        </div>
        <div className="bg-slate-900 p-4 rounded-lg border border-slate-800">
          <div className="text-slate-400 text-xs font-semibold uppercase tracking-wider">Open Findings / Issues</div>
          <div className="text-2xl font-bold text-amber-400 mt-1">{workspace?.issues.length ?? 0}</div>
          <div className="text-xs text-amber-300 mt-1">{workspace?.outstandingRequests.length} Open Evidence Requests</div>
        </div>
      </div>

      {/* Workspace Navigation Tabs */}
      <div className="flex border-b border-slate-800 mb-6 space-x-1 overflow-x-auto">
        {[
          { id: 'context', label: '1. Decision Context', icon: Layers },
          { id: 'controls', label: '2. Control Assurance', icon: ShieldCheck },
          { id: 'evidence', label: '3. Evidence Review', icon: FileText },
          { id: 'traceability', label: '4. Traceability Graph', icon: GitBranch },
          { id: 'audit', label: '5. Audit History', icon: Clock },
          { id: 'issues', label: '6. Open Issues', icon: AlertTriangle },
          { id: 'actions', label: '7. Review Actions & Notes', icon: MessageSquare },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition whitespace-nowrap ${
                activeTab === tab.id
                  ? 'border-emerald-500 text-emerald-400 bg-slate-900/50'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Panel Contents */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 bg-slate-900 rounded border border-slate-800">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto text-emerald-400 mb-3" />
          Loading Governance Decision Evidence Workspace...
        </div>
      ) : (
        <>
          {/* Panel 1: Decision Context */}
          {activeTab === 'context' && (
            <div className="space-y-4">
              <div className="bg-slate-900 p-5 rounded border border-slate-800">
                <h3 className="text-base font-bold text-slate-200 mb-4 flex items-center gap-2">
                  <Layers className="w-5 h-5 text-emerald-400" />
                  Governance Decision Context Overview
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-3 bg-slate-950 border border-slate-800 rounded">
                    <div className="text-xs text-slate-400 font-semibold">Subject Title</div>
                    <div className="text-sm font-bold text-slate-200 mt-1">{workspace?.subject.title}</div>
                  </div>
                  <div className="p-3 bg-slate-950 border border-slate-800 rounded">
                    <div className="text-xs text-slate-400 font-semibold">Authoritative Gate Verification</div>
                    <div className="text-sm font-bold text-amber-400 mt-1">{workspace?.subject.authoritativeState}</div>
                  </div>
                  <div className="p-3 bg-slate-950 border border-slate-800 rounded">
                    <div className="text-xs text-slate-400 font-semibold">Readiness Status</div>
                    <div className="text-sm font-bold text-amber-300 mt-1">{workspace?.subject.readinessState}</div>
                  </div>
                  <div className="p-3 bg-slate-950 border border-slate-800 rounded">
                    <div className="text-xs text-slate-400 font-semibold">Controlled Pilot Status</div>
                    <div className="text-sm font-bold text-amber-300 mt-1">{workspace?.subject.pilotStatus}</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Panel 2: Control Assurance */}
          {activeTab === 'controls' && (
            <div className="space-y-4">
              <div className="bg-slate-900 p-5 rounded border border-slate-800">
                <h3 className="text-base font-bold text-slate-200 mb-4 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-sky-400" />
                  Control Assurance & Deterministic Reason Codes
                </h3>
                <div className="space-y-3">
                  {workspace?.controls.map((ctrl) => (
                    <div key={ctrl.id} className="p-4 bg-slate-950 border border-slate-800 rounded flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 text-xs font-mono font-bold bg-sky-950 text-sky-300 border border-sky-800 rounded">{ctrl.code}</span>
                          <span className="text-sm font-bold text-slate-200">{ctrl.title}</span>
                        </div>
                        <div className="text-xs text-slate-400 mt-1">Gate: {ctrl.gateKey} | Target Maturity: Level {ctrl.maturityLevel} | Freshness: {ctrl.evidenceFreshness}</div>
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {ctrl.reasonCodes.map((rc: string) => (
                            <span key={rc} className="px-2 py-0.5 text-xs font-mono rounded bg-slate-800 text-amber-300 border border-slate-700">
                              {rc}
                            </span>
                          ))}
                        </div>
                      </div>
                      <span className={`px-3 py-1 text-xs font-bold rounded ${ctrl.currentHealth === 'HEALTHY' ? 'bg-emerald-950 text-emerald-300 border border-emerald-800' : 'bg-amber-950 text-amber-300 border border-amber-800'}`}>
                        {ctrl.currentHealth}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Panel 3: Evidence Review */}
          {activeTab === 'evidence' && (
            <div className="space-y-4">
              <div className="bg-slate-900 p-5 rounded border border-slate-800">
                <h3 className="text-base font-bold text-slate-200 mb-4 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-emerald-400" />
                  Evidence Version Lineage & SHA-256 Checksum Inspection
                </h3>
                <div className="space-y-3">
                  {workspace?.evidence.map((evd) => (
                    <div key={evd.id} className="p-4 bg-slate-950 border border-slate-800 rounded flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 text-xs font-mono font-bold bg-emerald-950 text-emerald-300 border border-emerald-800 rounded">{evd.evidenceCode}</span>
                          <span className="text-sm font-bold text-slate-200">{evd.title}</span>
                          <span className="px-2 py-0.5 text-xs bg-slate-800 text-slate-300 rounded font-mono">V{evd.currentVersion}</span>
                        </div>
                        <div className="text-xs font-mono text-slate-400 mt-1">SHA-256: {evd.sha256Checksum}</div>
                        <div className="text-xs text-slate-500 mt-1">Verification: {evd.verificationStatus} | Freshness: {evd.freshnessStatus}</div>
                      </div>
                      <button
                        onClick={() => handleMarkReviewed('EVIDENCE', evd.id)}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded border border-slate-700 transition flex items-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5 text-emerald-400" /> Mark Reviewed
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Panel 4: Traceability Graph */}
          {activeTab === 'traceability' && (
            <div className="bg-slate-900 p-5 rounded border border-slate-800">
              <h3 className="text-base font-bold text-slate-200 mb-3 flex items-center gap-2">
                <GitBranch className="w-5 h-5 text-indigo-400" />
                M45 Deterministic Governance Traceability Graph Snapshot
              </h3>
              <p className="text-xs text-slate-400 mb-4">
                Full 13-tier lineage completeness: <span className="text-amber-300 font-semibold">{workspace?.traceability.completeness}</span> ({workspace?.traceability.brokenLinks} broken link identified).
              </p>
              <div className="p-4 bg-slate-950 border border-slate-800 rounded text-xs font-mono text-indigo-300">
                Gate: EXECUTIVE_SPONSOR → Control: CTRL-101 → Evidence: EVD-101 (V1 VALID) → Assessment: HEALTHY
              </div>
            </div>
          )}

          {/* Panel 5: Audit History */}
          {activeTab === 'audit' && (
            <div className="bg-slate-900 p-5 rounded border border-slate-800">
              <h3 className="text-base font-bold text-slate-200 mb-4 flex items-center gap-2">
                <Clock className="w-5 h-5 text-indigo-400" />
                Sanitized Chronological Audit Timeline
              </h3>
              <div className="space-y-2">
                {workspace?.auditTimeline.map((item) => (
                  <div key={item.id} className="p-3 bg-slate-950 border border-slate-800 rounded text-xs flex justify-between items-center">
                    <div>
                      <span className="font-bold text-indigo-300">{item.action}</span> — <span className="text-slate-300">{item.resource}</span>
                      <div className="text-slate-500 text-tiny mt-0.5">{item.timestamp} | Role: {item.actorRole}</div>
                    </div>
                    <span className="font-mono text-slate-400 bg-slate-900 px-2 py-0.5 rounded">{item.ipAddress}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Panel 6: Open Issues */}
          {activeTab === 'issues' && (
            <div className="bg-slate-900 p-5 rounded border border-slate-800">
              <h3 className="text-base font-bold text-amber-400 mb-4 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-400" />
                Open Assurance Gaps & Active Remediation
              </h3>
              <div className="space-y-3">
                {workspace?.issues.map((iss) => (
                  <div key={iss.id} className="p-3 bg-amber-950/20 border border-amber-900/50 rounded flex justify-between items-center text-xs">
                    <div>
                      <div className="font-bold text-amber-300">{iss.title}</div>
                      <div className="text-slate-400 mt-0.5">ID: {iss.id}</div>
                    </div>
                    <span className="px-2 py-1 bg-amber-900 text-amber-100 font-bold rounded">Severity: {iss.severity}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Panel 7: Review Actions & Notes */}
          {activeTab === 'actions' && (
            <div className="space-y-6">
              {/* Add Note Form */}
              <div className="bg-slate-900 p-5 rounded border border-slate-800">
                <h3 className="text-base font-bold text-slate-200 mb-3 flex items-center gap-2">
                  <MessageSquare className="w-5 h-5 text-emerald-400" />
                  Add Human Review Note
                </h3>
                <form onSubmit={handleAddNote} className="space-y-3">
                  <textarea
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="Enter observations, metadata notes, or audit comments..."
                    maxLength={2000}
                    rows={3}
                    className="w-full p-3 bg-slate-950 border border-slate-800 rounded text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                  />
                  <div className="flex justify-between items-center">
                    <span className="text-tiny text-slate-500">{newNote.length}/2000 characters</span>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded transition flex items-center gap-2"
                    >
                      <Send className="w-3.5 h-3.5" /> Record Review Note
                    </button>
                  </div>
                  {noteStatus && <div className="text-xs text-emerald-400 font-semibold">{noteStatus}</div>}
                </form>
              </div>

              {/* Create Evidence Request Form */}
              <div className="bg-slate-900 p-5 rounded border border-slate-800">
                <h3 className="text-base font-bold text-slate-200 mb-3 flex items-center gap-2">
                  <Send className="w-5 h-5 text-indigo-400" />
                  Request Additional Evidence
                </h3>
                <form onSubmit={handleCreateRequest} className="space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">Category</label>
                      <select
                        value={requestCategory}
                        onChange={(e) => setRequestCategory(e.target.value)}
                        className="w-full p-2 bg-slate-950 border border-slate-800 rounded text-xs text-slate-200"
                      >
                        <option value="SECURITY_EVIDENCE">SECURITY_EVIDENCE</option>
                        <option value="LEGAL_EVIDENCE">LEGAL_EVIDENCE</option>
                        <option value="CLINICAL_EVIDENCE">CLINICAL_EVIDENCE</option>
                        <option value="PRIVACY_EVIDENCE">PRIVACY_EVIDENCE</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-slate-400 block mb-1">Rationale</label>
                      <input
                        type="text"
                        value={requestRationale}
                        onChange={(e) => setRequestRationale(e.target.value)}
                        placeholder="Reason for evidence request..."
                        className="w-full p-2 bg-slate-950 border border-slate-800 rounded text-xs text-slate-200"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded transition"
                  >
                    Submit Evidence Request
                  </button>
                  {requestStatus && <div className="text-xs text-indigo-400 font-semibold">{requestStatus}</div>}
                </form>
              </div>

              {/* Authoritative M33 Decision Handoff */}
              <div className="bg-slate-900 p-5 rounded border border-slate-800 flex justify-between items-center">
                <div>
                  <h4 className="text-sm font-bold text-slate-200">Formal Governance Review Handoff (M33)</h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Proceed to authoritative M33 human sign-off process after revalidating workspace state.
                  </p>
                </div>
                <button
                  onClick={handleHandoff}
                  className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold rounded transition flex items-center gap-2"
                >
                  <ExternalLink className="w-4 h-4" /> Proceed to Governance Review
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* AI Advisory Narrative */}
      <div className="mt-6 p-4 bg-slate-900/80 border border-slate-800 rounded-lg">
        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300 mb-1">
          <Sparkles className="w-4 h-4 text-emerald-400" /> Executive AI Workspace Narrative
        </div>
        <p className="text-xs text-slate-300 leading-relaxed font-mono">
          {aiSummary}
        </p>
      </div>
    </div>
  );
};

export default GovernanceDecisionEvidenceWorkspace;
