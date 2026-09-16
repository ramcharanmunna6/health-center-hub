import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Sparkles,
  Layers,
  Activity,
  FileCheck,
  Search,
  Filter,
  UserCheck,
  TrendingUp,
  Award,
  RefreshCw,
} from 'lucide-react';

export interface AssuranceOverview {
  totalControls: number;
  healthyControls: number;
  attentionControls: number;
  degradedControls: number;
  failedControls: number;
  notAssessedControls: number;
  openAssuranceGaps: number;
  criticalGaps: number;
  overdueReviews: number;
  evidenceFreshness: {
    current: number;
    dueSoon: number;
    expired: number;
    missing: number;
  };
  maturityBreakdown: Record<string, number>;
  assuranceScore: {
    score: number;
    category: string;
    explanation: string;
    components: {
      freshnessWeight: number;
      healthWeight: number;
      validationWeight: number;
      recurrenceWeight: number;
    };
  };
  disclaimer: string;
}

export interface ControlItem {
  id: string;
  code: string;
  name: string;
  description: string;
  category: string;
  gate: string;
  criticality: string;
  targetMaturity: string;
  currentMaturity: string;
  currentHealth: string;
  evidenceFreshness: string;
  reviewIntervalDays: number;
  lastReviewedAt?: string;
  nextReviewAt?: string;
  gaps?: any[];
}

export interface GapItem {
  id: string;
  controlId: string;
  gate: string;
  category: string;
  severity: string;
  title: string;
  reason: string;
  status: string;
  assignedTo?: string;
  detectedAt: string;
  control?: {
    code: string;
    name: string;
  };
}

export interface GateSummary {
  gate: string;
  totalControls: number;
  healthy: number;
  attentionRequired: number;
  degraded: number;
  failed: number;
  evidenceGaps: number;
  openGaps: number;
  validatedControls: number;
  sustainedControls: number;
  trend: string;
  gateVerificationStatus: string;
}

export const GovernanceAssuranceDashboard: React.FC<{ hospitalId: string }> = ({ hospitalId }) => {
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'CONTROLS' | 'GAPS' | 'GATES' | 'TRENDS'>('OVERVIEW');
  const [overview, setOverview] = useState<AssuranceOverview | null>(null);
  const [controls, setControls] = useState<ControlItem[]>([]);
  const [gaps, setGaps] = useState<GapItem[]>([]);
  const [gateMatrix, setGateMatrix] = useState<GateSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedGateFilter, setSelectedGateFilter] = useState<string>('ALL');

  // Review Modal State
  const [selectedControl, setSelectedControl] = useState<ControlItem | null>(null);
  const [reviewDecision, setReviewDecision] = useState<string>('CONFIRM_HEALTHY');
  const [reviewNotes, setReviewNotes] = useState<string>('');
  const [assignedMaturity, setAssignedMaturity] = useState<string>('LEVEL_3_MONITORED');

  const fetchData = async () => {
    setLoading(true);
    try {
      const [ovRes, ctrlRes, gapRes, gateRes] = await Promise.all([
        fetch(`/api/v1/governance-assurance/overview?hospitalId=${hospitalId}`),
        fetch(`/api/v1/governance-assurance/controls?hospitalId=${hospitalId}`),
        fetch(`/api/v1/governance-assurance/gaps?hospitalId=${hospitalId}`),
        fetch(`/api/v1/governance-assurance/gates?hospitalId=${hospitalId}`),
      ]);

      if (ovRes.ok) setOverview(await ovRes.json());
      if (ctrlRes.ok) setControls(await ctrlRes.json());
      if (gapRes.ok) setGaps(await gapRes.json());
      if (gateRes.ok) setGateMatrix(await gateRes.json());
    } catch {
      // Fallback preview baseline if offline
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [hospitalId]);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedControl) return;

    try {
      const res = await fetch(`/api/v1/governance-assurance/controls/${selectedControl.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hospitalId,
          reviewDecision,
          assignedMaturity,
          notes: reviewNotes,
        }),
      });

      if (res.ok) {
        setSelectedControl(null);
        setReviewNotes('');
        fetchData();
      }
    } catch {
      // Handled
    }
  };

  const filteredControls = controls.filter(
    (c) => selectedGateFilter === 'ALL' || c.gate === selectedGateFilter || c.gate === 'ALL',
  );

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-2xl text-slate-100 space-y-6">
      {/* Header Title */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2 text-indigo-400 font-semibold text-sm mb-1">
            <ShieldCheck className="w-5 h-5 text-indigo-400" />
            <span>M43 — Governance Assurance & Continuous Compliance Engine</span>
          </div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            Control Maturity & Continuous Compliance Assurance Center
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Deterministic control health monitoring, evidence freshness evaluation, and human review workflows.
          </p>
        </div>
        <button
          onClick={fetchData}
          disabled={loading}
          className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg text-sm transition"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Telemetry</span>
        </button>
      </div>

      {/* Non-Negotiable Governance Disclaimer */}
      <div className="bg-amber-950/40 border border-amber-800/60 rounded-lg p-3 text-xs text-amber-300 flex items-center gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
        <span>
          <strong>Canonical Governance Notice:</strong> Assurance monitoring provides operational evidence. Control health and maturity values <strong>do not constitute M25 governance gate approval, legal certification, or pilot activation</strong>. All 5 gates remain strictly NOT_VERIFIED.
        </span>
      </div>

      {/* Assurance Score Banner */}
      {overview && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 bg-slate-950/80 border border-slate-800 p-4 rounded-xl">
          <div className="col-span-1 md:col-span-2 flex items-center gap-4 border-r border-slate-800 pr-4">
            <div className="w-16 h-16 rounded-full bg-indigo-950 border-2 border-indigo-500 flex items-center justify-center text-2xl font-black text-indigo-300">
              {overview.assuranceScore.score}
            </div>
            <div>
              <div className="text-xs font-semibold text-indigo-400 uppercase tracking-wider">Overall Assurance Score</div>
              <div className="text-lg font-bold text-white flex items-center gap-2">
                <span>{overview.assuranceScore.category}</span>
                <span className="text-xs bg-indigo-900/60 text-indigo-300 px-2 py-0.5 rounded border border-indigo-700">
                  Explained
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 line-clamp-2">{overview.assuranceScore.explanation}</p>
            </div>
          </div>

          <div className="flex flex-col justify-center gap-1 text-xs">
            <div className="flex justify-between text-slate-400">
              <span>Evidence Freshness:</span>
              <span className="text-slate-200 font-mono">{overview.assuranceScore.components.freshnessWeight}/25</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Control Health:</span>
              <span className="text-slate-200 font-mono">{overview.assuranceScore.components.healthWeight}/25</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Validation Maturity:</span>
              <span className="text-slate-200 font-mono">{overview.assuranceScore.components.validationWeight}/25</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Recurrence Guard:</span>
              <span className="text-slate-200 font-mono">{overview.assuranceScore.components.recurrenceWeight}/25</span>
            </div>
          </div>

          <div className="flex flex-col justify-center items-end border-l border-slate-800 pl-4 text-xs space-y-1">
            <span className="text-slate-400">Total Registered Controls:</span>
            <span className="text-xl font-bold text-white font-mono">{overview.totalControls}</span>
            <span className="text-emerald-400 font-semibold">{overview.healthyControls} Healthy</span>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-slate-800 gap-2">
        <button
          onClick={() => setActiveTab('OVERVIEW')}
          className={`px-4 py-2 text-sm font-semibold border-b-2 transition ${
            activeTab === 'OVERVIEW'
              ? 'border-indigo-500 text-indigo-400 bg-slate-800/50'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Assurance Overview
        </button>
        <button
          onClick={() => setActiveTab('CONTROLS')}
          className={`px-4 py-2 text-sm font-semibold border-b-2 transition ${
            activeTab === 'CONTROLS'
              ? 'border-indigo-500 text-indigo-400 bg-slate-800/50'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Control Register & Maturity ({controls.length})
        </button>
        <button
          onClick={() => setActiveTab('GAPS')}
          className={`px-4 py-2 text-sm font-semibold border-b-2 transition ${
            activeTab === 'GAPS'
              ? 'border-indigo-500 text-indigo-400 bg-slate-800/50'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Assurance Gaps ({gaps.length})
        </button>
        <button
          onClick={() => setActiveTab('GATES')}
          className={`px-4 py-2 text-sm font-semibold border-b-2 transition ${
            activeTab === 'GATES'
              ? 'border-indigo-500 text-indigo-400 bg-slate-800/50'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Five-Gate Assurance Matrix
        </button>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'OVERVIEW' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-slate-950 p-4 rounded-lg border border-emerald-900/40">
              <div className="text-xs font-medium text-emerald-400">Healthy Controls</div>
              <div className="text-2xl font-bold text-emerald-200 mt-1">{overview.healthyControls}</div>
              <div className="text-[10px] text-slate-400 mt-1">Normal operational state</div>
            </div>
            <div className="bg-slate-950 p-4 rounded-lg border border-amber-900/40">
              <div className="text-xs font-medium text-amber-400">Attention Required</div>
              <div className="text-2xl font-bold text-amber-200 mt-1">{overview.attentionControls}</div>
              <div className="text-[10px] text-slate-400 mt-1">Stale or upcoming review</div>
            </div>
            <div className="bg-slate-950 p-4 rounded-lg border border-rose-900/40">
              <div className="text-xs font-medium text-rose-400">Degraded / Failed</div>
              <div className="text-2xl font-bold text-rose-200 mt-1">{overview.degradedControls + overview.failedControls}</div>
              <div className="text-[10px] text-slate-400 mt-1">Active failure signals</div>
            </div>
            <div className="bg-slate-950 p-4 rounded-lg border border-indigo-900/40">
              <div className="text-xs font-medium text-indigo-400">Open Assurance Gaps</div>
              <div className="text-2xl font-bold text-indigo-200 mt-1">{overview.openAssuranceGaps}</div>
              <div className="text-[10px] text-slate-400 mt-1">{overview.criticalGaps} High/Critical</div>
            </div>
          </div>

          {/* Evidence Freshness Breakdown */}
          <div className="bg-slate-950 p-5 rounded-xl border border-slate-800">
            <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-indigo-400" />
              <span>Evidence Freshness Status</span>
            </h3>
            <div className="grid grid-cols-4 gap-3 text-center">
              <div className="bg-slate-900 p-3 rounded-lg border border-slate-800">
                <div className="text-xs text-slate-400">Current</div>
                <div className="text-xl font-bold text-emerald-400">{overview.evidenceFreshness.current}</div>
              </div>
              <div className="bg-slate-900 p-3 rounded-lg border border-slate-800">
                <div className="text-xs text-slate-400">Due Soon</div>
                <div className="text-xl font-bold text-amber-400">{overview.evidenceFreshness.dueSoon}</div>
              </div>
              <div className="bg-slate-900 p-3 rounded-lg border border-slate-800">
                <div className="text-xs text-slate-400">Expired</div>
                <div className="text-xl font-bold text-rose-400">{overview.evidenceFreshness.expired}</div>
              </div>
              <div className="bg-slate-900 p-3 rounded-lg border border-slate-800">
                <div className="text-xs text-slate-400">Missing</div>
                <div className="text-xl font-bold text-slate-400">{overview.evidenceFreshness.missing}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CONTROLS */}
      {activeTab === 'CONTROLS' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center bg-slate-950 p-3 rounded-lg border border-slate-800">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <Filter className="w-4 h-4 text-indigo-400" />
              <span>Filter by Gate:</span>
              <select
                value={selectedGateFilter}
                onChange={(e) => setSelectedGateFilter(e.target.value)}
                className="bg-slate-900 border border-slate-700 text-white rounded px-2 py-1 text-xs"
              >
                <option value="ALL">All Gates</option>
                <option value="EXECUTIVE_SPONSOR">Executive Sponsor</option>
                <option value="LEGAL_DSA_DPA">Legal DSA/DPA</option>
                <option value="DPO_PRIVACY">DPO Privacy</option>
                <option value="CLINICAL_GOVERNANCE">Clinical Governance</option>
                <option value="DBA_BACKUP_RECOVERY">DBA Backup & Recovery</option>
              </select>
            </div>
            <span className="text-xs text-slate-400">Showing {filteredControls.length} controls</span>
          </div>

          <div className="space-y-3">
            {filteredControls.map((ctrl) => (
              <div key={ctrl.id} className="bg-slate-950 p-4 rounded-xl border border-slate-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-indigo-400 bg-indigo-950 px-2 py-0.5 rounded border border-indigo-800">
                      {ctrl.code}
                    </span>
                    <h4 className="font-semibold text-white text-sm">{ctrl.name}</h4>
                    <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${
                      ctrl.currentHealth === 'HEALTHY' ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' : 'bg-rose-950 text-rose-400 border border-rose-800'
                    }`}>
                      {ctrl.currentHealth}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{ctrl.description}</p>
                  <div className="flex items-center gap-3 text-[11px] text-slate-400 pt-1">
                    <span>Gate: <strong className="text-slate-200">{ctrl.gate}</strong></span>
                    <span>Category: <strong className="text-slate-200">{ctrl.category}</strong></span>
                    <span>Maturity: <strong className="text-indigo-300">{ctrl.currentMaturity}</strong></span>
                    <span>Freshness: <strong className="text-emerald-300">{ctrl.evidenceFreshness}</strong></span>
                  </div>
                </div>

                <button
                  onClick={() => {
                    setSelectedControl(ctrl);
                    setAssignedMaturity(ctrl.currentMaturity);
                  }}
                  className="bg-indigo-900/60 hover:bg-indigo-800 text-indigo-200 border border-indigo-700 px-3 py-1.5 rounded text-xs font-medium transition"
                >
                  Review Control
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: GAPS */}
      {activeTab === 'GAPS' && (
        <div className="space-y-3">
          {gaps.length === 0 ? (
            <div className="bg-slate-950 p-8 rounded-xl text-center text-slate-400 text-sm border border-slate-800">
              No active assurance gaps detected. All governance controls remain within target operational limits.
            </div>
          ) : (
            gaps.map((gap) => (
              <div key={gap.id} className="bg-slate-950 p-4 rounded-xl border border-rose-900/40 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-rose-400 bg-rose-950 px-2 py-0.5 rounded border border-rose-800">
                      {gap.severity}
                    </span>
                    <h4 className="font-semibold text-white text-sm">{gap.title}</h4>
                    <span className="text-[10px] bg-slate-900 text-slate-400 px-2 py-0.5 rounded border border-slate-800">
                      {gap.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{gap.reason}</p>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 4: FIVE-GATE MATRIX */}
      {activeTab === 'GATES' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {gateMatrix.map((g) => (
            <div key={g.gate} className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-2">
              <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                <h4 className="font-bold text-white text-sm">{g.gate}</h4>
                <span className="text-[10px] font-bold bg-rose-950 text-rose-300 px-2 py-0.5 rounded border border-rose-800">
                  {g.gateVerificationStatus}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="bg-slate-900 p-2 rounded">
                  <div className="text-slate-400 text-[10px]">Controls</div>
                  <div className="font-bold text-white mt-0.5">{g.totalControls}</div>
                </div>
                <div className="bg-slate-900 p-2 rounded">
                  <div className="text-slate-400 text-[10px]">Healthy</div>
                  <div className="font-bold text-emerald-400 mt-0.5">{g.healthy}</div>
                </div>
                <div className="bg-slate-900 p-2 rounded">
                  <div className="text-slate-400 text-[10px]">Open Gaps</div>
                  <div className="font-bold text-amber-400 mt-0.5">{g.openGaps}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Control Review Modal */}
      {selectedControl && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 max-w-lg w-full space-y-4">
            <h3 className="text-lg font-bold text-white">Human Control Review — {selectedControl.code}</h3>
            <p className="text-xs text-slate-400">{selectedControl.name}</p>

            <form onSubmit={handleReviewSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-300 mb-1 font-medium">Review Decision:</label>
                <select
                  value={reviewDecision}
                  onChange={(e) => setReviewDecision(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 text-white rounded p-2 text-xs"
                >
                  <option value="CONFIRM_HEALTHY">CONFIRM HEALTHY</option>
                  <option value="CONFIRM_ATTENTION_REQUIRED">CONFIRM ATTENTION REQUIRED</option>
                  <option value="CONFIRM_DEGRADED">CONFIRM DEGRADED</option>
                  <option value="CONFIRM_FAILED">CONFIRM FAILED</option>
                  <option value="UPDATE_MATURITY">UPDATE MATURITY</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 mb-1 font-medium">Assigned Maturity Level:</label>
                <select
                  value={assignedMaturity}
                  onChange={(e) => setAssignedMaturity(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 text-white rounded p-2 text-xs"
                >
                  <option value="LEVEL_0_UNDEFINED">LEVEL 0 - Undefined</option>
                  <option value="LEVEL_1_DEFINED">LEVEL 1 - Defined</option>
                  <option value="LEVEL_2_IMPLEMENTED">LEVEL 2 - Implemented</option>
                  <option value="LEVEL_3_MONITORED">LEVEL 3 - Monitored</option>
                  <option value="LEVEL_4_VALIDATED">LEVEL 4 - Validated</option>
                  <option value="LEVEL_5_SUSTAINED">LEVEL 5 - Sustained</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 mb-1 font-medium">Review Rationale & Notes:</label>
                <textarea
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  required
                  rows={3}
                  placeholder="Provide audit rationale for this review decision..."
                  className="w-full bg-slate-950 border border-slate-700 text-white rounded p-2 text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedControl(null)}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-indigo-600 hover:bg-indigo-500 text-white font-medium px-4 py-1.5 rounded text-xs"
                >
                  Submit Audit Decision
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
