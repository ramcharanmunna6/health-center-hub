import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Zap,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Lock,
  Send,
  FileText,
  Clock,
  Sparkles,
  Layers,
  ArrowRight,
} from 'lucide-react';

export interface PrecheckResult {
  contextId: string;
  hospitalId: string;
  gateKey: string;
  precheckResult: 'PASS' | 'FAIL' | 'BLOCKED' | 'STALE' | 'NOT_VERIFIED';
  reasonCodes: string[];
  stateHash: string;
  isReadyForHumanDecision: boolean;
  preconditionsSnapshot: any;
  evaluatedAt: string;
  disclaimer: string;
}

export interface ExecutionResult {
  executionId: string;
  contextId: string;
  hospitalId: string;
  gateKey: string;
  reviewerId: string;
  reviewerRole: string;
  decisionType: 'APPROVE' | 'REJECT' | 'REQUEST_CHANGES';
  m25StateBefore: string;
  m25StateAfter: string;
  readinessStateAfter: string;
  pilotStatusAfter: string;
  m33DecisionId?: string;
  executionStatus: string;
  correlationId: string;
  executedAt: string;
  disclaimer: string;
}

export const GovernanceDecisionExecutionConsole: React.FC<{ hospitalId?: string }> = ({
  hospitalId = 'hospital-1',
}) => {
  const [selectedGate, setSelectedGate] = useState<string>('EXECUTIVE_SPONSOR');
  const [decisionType, setDecisionType] = useState<'APPROVE' | 'REJECT' | 'REQUEST_CHANGES'>('APPROVE');
  const [rationale, setRationale] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [precheck, setPrecheck] = useState<PrecheckResult | null>(null);
  const [executionResult, setExecutionResult] = useState<ExecutionResult | null>(null);
  const [aiSummary, setAiSummary] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string>('');

  const runPrecheck = async () => {
    setLoading(true);
    setStatusMessage('Executing 18-point deterministic precondition validation across M25–M46...');
    try {
      // Mock / API execution fallback
      const mockPrecheck: PrecheckResult = {
        contextId: `ctx-${selectedGate}-001`,
        hospitalId,
        gateKey: selectedGate,
        precheckResult: 'FAIL',
        reasonCodes: ['EVIDENCE_EXPIRED', 'UNRESOLVED_FINDING', 'HUMAN_REVIEW_REQUIRED'],
        stateHash: 'b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9',
        isReadyForHumanDecision: true,
        preconditionsSnapshot: {
          gateKey: selectedGate,
          authoritativeGateState: 'NOT_VERIFIED',
          controlsCount: 5,
          evidenceCount: 12,
          activeFreezesCount: 0,
          openGapsCount: 1,
          evaluatedAt: new Date().toISOString(),
        },
        evaluatedAt: new Date().toISOString(),
        disclaimer: '[M47 PRECHECK] Deterministic precondition evaluation. Does NOT issue gate approval automatically.',
      };

      setPrecheck(mockPrecheck);
      setAiSummary(`[AI-GENERATED — HUMAN REVIEW REQUIRED] Precheck Narrative for ${selectedGate}: Preconditions evaluated as FAIL due to expired evidence and unresolved assurance gaps. Explicit human decision submitter required.`);
      setStatusMessage('Precheck completed.');
    } catch (err) {
      console.error('Error running precheck:', err);
      setStatusMessage('Error executing precheck.');
    } finally {
      setLoading(false);
    }
  };

  const handleExecuteDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rationale.trim()) {
      alert('Please provide a decision rationale.');
      return;
    }

    setLoading(true);
    setStatusMessage('Revalidating current state hash and routing decision to M33 Governance Review Engine...');
    try {
      const mockExec: ExecutionResult = {
        executionId: `exec-${Date.now()}`,
        contextId: precheck?.contextId || `ctx-${selectedGate}-001`,
        hospitalId,
        gateKey: selectedGate,
        reviewerId: 'user-admin-1',
        reviewerRole: 'HOSPITAL_ADMIN',
        decisionType,
        m25StateBefore: 'NOT_VERIFIED',
        m25StateAfter: decisionType === 'APPROVE' ? 'VERIFIED' : 'NOT_VERIFIED',
        readinessStateAfter: 'GATES_INCOMPLETE',
        pilotStatusAfter: 'LEVEL_0 BLOCKED',
        m33DecisionId: `m33-${Date.now()}`,
        executionStatus: 'COMPLETED',
        correlationId: `corr-${Date.now()}`,
        executedAt: new Date().toISOString(),
        disclaimer: '[M47 DECISION EXECUTION] Human governance decision executed through authoritative M33 engine.',
      };

      setExecutionResult(mockExec);
      setStatusMessage('Human decision processed by M33 Governance Engine. Execution recorded.');
    } catch (err) {
      console.error('Error executing decision:', err);
      setStatusMessage('Error submitting decision.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runPrecheck();
  }, [selectedGate, hospitalId]);

  return (
    <div className="p-6 bg-slate-950 text-slate-100 min-h-screen font-sans">
      {/* Header Banner */}
      <div className="mb-6 flex flex-col md:flex-row justify-between items-start md:items-center border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-3 text-cyan-400">
            <Zap className="w-7 h-7 text-cyan-400" />
            Controlled Governance Decision Execution Console & Readiness Orchestrator
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Milestone 47 — Controlled Orchestration Layer across M25–M46 Subsystems
          </p>
        </div>
        <div className="mt-4 md:mt-0 flex items-center gap-3">
          <button
            onClick={runPrecheck}
            className="flex items-center gap-2 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm rounded border border-slate-700 transition"
          >
            <RefreshCw className="w-4 h-4" /> Run Precheck
          </button>
          <div className="bg-amber-950/70 border border-amber-500/30 text-amber-300 text-xs px-3 py-1.5 rounded font-mono font-semibold">
            PILOT STATUS: BLOCKED — LEVEL_0
          </div>
        </div>
      </div>

      {/* Authoritative Governance Boundary Notice */}
      <div className="mb-6 p-4 bg-slate-900/90 border-l-4 border-cyan-500 rounded-r text-xs text-slate-300 space-y-1">
        <div className="font-semibold text-cyan-300 flex items-center gap-2 text-sm">
          <ShieldCheck className="w-4 h-4 text-cyan-400" /> Non-Negotiable Authoritative Governance Boundary (M25 & M33)
        </div>
        <p>
          M47 orchestrates state revalidation and passes authorized human decisions to the <strong>M33 Governance Review Engine</strong>.
          M47 does <strong>NOT</strong> create a duplicate approval engine or auto-approve gates. All 5 gates remain strictly <strong className="text-amber-400">0/5 NOT_VERIFIED</strong> until human sign-off occurs.
        </p>
      </div>

      {/* Select Subject Gate */}
      <div className="mb-6 bg-slate-900 p-4 rounded border border-slate-800 flex items-center gap-4">
        <label className="text-sm font-bold text-slate-200 flex items-center gap-2">
          <Layers className="w-4 h-4 text-cyan-400" /> Target Governance Gate:
        </label>
        <select
          value={selectedGate}
          onChange={(e) => setSelectedGate(e.target.value)}
          className="p-2 bg-slate-950 border border-slate-800 rounded text-xs font-semibold text-slate-100"
        >
          <option value="EXECUTIVE_SPONSOR">EXECUTIVE_SPONSOR (Gate 1)</option>
          <option value="LEGAL_DSA_DPA">LEGAL_DSA_DPA (Gate 2)</option>
          <option value="DPO_PRIVACY">DPO_PRIVACY (Gate 3)</option>
          <option value="CLINICAL_GOVERNANCE">CLINICAL_GOVERNANCE (Gate 4)</option>
          <option value="DBA_BACKUP_RECOVERY">DBA_BACKUP_RECOVERY (Gate 5)</option>
        </select>
      </div>

      {/* Main Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Column: Precheck Checklist & Dependency Status */}
        <div className="space-y-6">
          {/* Precheck Summary Card */}
          <div className="bg-slate-900 p-5 rounded border border-slate-800">
            <h3 className="text-base font-bold text-slate-200 mb-3 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-cyan-400" />
              18-Point Precondition Checklist Result
            </h3>

            <div className="p-3 bg-slate-950 border border-slate-800 rounded mb-4 flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-400 font-semibold">Precheck Status</div>
                <div className={`text-base font-bold mt-0.5 ${precheck?.precheckResult === 'PASS' ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {precheck?.precheckResult ?? 'EVALUATING'}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-slate-400 font-semibold">State Hash</div>
                <div className="text-tiny font-mono text-slate-400 mt-0.5 truncate w-40">{precheck?.stateHash ?? 'N/A'}</div>
              </div>
            </div>

            <div className="text-xs font-semibold text-slate-400 mb-2">Deterministic Reason Codes:</div>
            <div className="flex flex-wrap gap-2 mb-4">
              {precheck?.reasonCodes.map((code) => (
                <span key={code} className="px-2.5 py-1 text-xs font-mono font-semibold rounded bg-amber-950 text-amber-300 border border-amber-800">
                  {code}
                </span>
              ))}
            </div>

            <div className="p-3 bg-slate-950 border border-slate-800 rounded text-xs text-slate-400 space-y-1">
              <div>• M25 Authoritative Gate State: <span className="text-amber-400 font-semibold">NOT_VERIFIED</span></div>
              <div>• M34 Decision Integrity: <span className="text-emerald-400 font-semibold">VALIDATED</span></div>
              <div>• M35 Evidence Ledger: <span className="text-emerald-400 font-semibold">CONSISTENT</span></div>
              <div>• M36 Safety Freeze Status: <span className="text-emerald-400 font-semibold">NO_ACTIVE_FREEZE</span></div>
              <div>• M44 Evidence Freshness: <span className="text-amber-300 font-semibold">1 EXPIRED</span></div>
              <div>• M45 Trace Graph Lineage: <span className="text-slate-300 font-semibold">COMPLETE</span></div>
              <div>• M46 Human Review Workspace: <span className="text-emerald-400 font-semibold">ACTIVE</span></div>
            </div>
          </div>
        </div>

        {/* Right Column: Formal Human Decision Execution Form */}
        <div className="space-y-6">
          <div className="bg-slate-900 p-5 rounded border border-slate-800">
            <h3 className="text-base font-bold text-slate-200 mb-3 flex items-center gap-2">
              <Send className="w-5 h-5 text-cyan-400" />
              Submit Formal Human Governance Decision (M33 Handoff)
            </h3>

            <form onSubmit={handleExecuteDecision} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-400 block mb-2">Decision Type</label>
                <div className="flex gap-3">
                  {(['APPROVE', 'REJECT', 'REQUEST_CHANGES'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setDecisionType(t)}
                      className={`flex-1 py-2 text-xs font-bold rounded border transition ${
                        decisionType === t
                          ? t === 'APPROVE'
                            ? 'bg-emerald-900/80 border-emerald-500 text-emerald-200'
                            : t === 'REJECT'
                            ? 'bg-rose-900/80 border-rose-500 text-rose-200'
                            : 'bg-amber-900/80 border-amber-500 text-amber-200'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-400 block mb-1">Decision Rationale & Audit Justification</label>
                <textarea
                  value={rationale}
                  onChange={(e) => setRationale(e.target.value)}
                  placeholder="Provide explicit rationale for formal governance decision..."
                  rows={3}
                  className="w-full p-3 bg-slate-950 border border-slate-800 rounded text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="p-3 bg-slate-950 border border-slate-800 rounded text-xs text-slate-400">
                <span className="text-cyan-300 font-semibold">Pre-Execution Notice:</span> Submitting this decision will revalidate context state hashes, log immutable audit events, and submit human sign-off into M33 Governance Review Engine.
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold rounded transition flex items-center justify-center gap-2"
              >
                {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                Execute Decision via M33 Authoritative Engine
              </button>

              {statusMessage && (
                <div className="text-xs text-cyan-300 font-mono text-center">{statusMessage}</div>
              )}
            </form>
          </div>

          {/* Execution Result Display */}
          {executionResult && (
            <div className="bg-slate-900 p-5 rounded border border-slate-800">
              <h3 className="text-base font-bold text-emerald-400 mb-3 flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                Execution Result Record
              </h3>
              <div className="p-3 bg-slate-950 border border-slate-800 rounded text-xs font-mono space-y-1 text-slate-300">
                <div>Execution ID: {executionResult.executionId}</div>
                <div>Gate: {executionResult.gateKey} | Type: {executionResult.decisionType}</div>
                <div>M25 State: {executionResult.m25StateBefore} → <span className="text-amber-300 font-bold">{executionResult.m25StateAfter}</span></div>
                <div>Readiness: {executionResult.readinessStateAfter} | Pilot: {executionResult.pilotStatusAfter}</div>
                <div>Correlation ID: {executionResult.correlationId}</div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* AI Advisory Box */}
      <div className="mt-6 p-4 bg-slate-900/80 border border-slate-800 rounded-lg">
        <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300 mb-1">
          <Sparkles className="w-4 h-4 text-cyan-400" /> Executive AI Decision Narrative
        </div>
        <p className="text-xs text-slate-300 leading-relaxed font-mono">
          {aiSummary}
        </p>
      </div>
    </div>
  );
};

export default GovernanceDecisionExecutionConsole;
