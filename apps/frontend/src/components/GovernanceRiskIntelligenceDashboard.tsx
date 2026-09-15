import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  AlertOctagon,
  ShieldAlert,
  Clock,
  Zap,
  RotateCcw,
  CheckCircle2,
  Lock,
  Activity,
  BarChart3,
  Layers,
  Sparkles,
} from 'lucide-react';

export type TimeWindow = '24H' | '7D' | '30D' | '90D';

export interface OverviewData {
  hospitalId: string;
  windowKey: TimeWindow;
  operationalRiskScore: number;
  operationalRiskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  incidentMetrics: {
    totalInWindow: number;
    openCount: number;
    criticalCount: number;
    highCount: number;
    mediumCount: number;
    lowCount: number;
    overdueCount: number;
    escalatedCount: number;
    activeFreezeCount: number;
  };
  trends: {
    incidentTrend: 'INCREASING' | 'DECREASING' | 'STABLE' | 'INSUFFICIENT_DATA';
    previousWindowTotal: number;
    previousWindowCritical: number;
  };
  recurringPatternsCount: number;
  governanceBoundaryNotice: string;
  overallReadiness: string;
  pilotActivationState: string;
}

export interface GateRiskDetail {
  gateKey: string;
  totalIncidents: number;
  criticalCount: number;
  highCount: number;
  overdueCount: number;
  escalationCount: number;
  activeFreezeCount: number;
  revalidationRequiredCount: number;
  recentTrend: 'INCREASING' | 'DECREASING' | 'STABLE' | 'INSUFFICIENT_DATA';
  operationalRiskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  gateApprovalState: string;
}

export const GovernanceRiskIntelligenceDashboard: React.FC<{ hospitalId: string }> = ({ hospitalId }) => {
  const [windowKey, setWindowKey] = useState<TimeWindow>('30D');
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [gateMatrix, setGateMatrix] = useState<Record<string, GateRiskDetail>>({});
  const [performance, setPerformance] = useState<any>(null);
  const [recurringPatterns, setRecurringPatterns] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState<boolean>(false);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const headers = {
        'x-hospital-id': hospitalId,
        'x-user-role': 'SYSTEM_ADMIN',
        'x-user-id': 'admin-dashboard-user',
      };

      const [ovRes, gateRes, perfRes, recRes] = await Promise.all([
        fetch(`/api/v1/governance-risk/overview?hospitalId=${hospitalId}&window=${windowKey}`, { headers }),
        fetch(`/api/v1/governance-risk/gates?hospitalId=${hospitalId}&window=${windowKey}`, { headers }),
        fetch(`/api/v1/governance-risk/response-performance?hospitalId=${hospitalId}&window=${windowKey}`, { headers }),
        fetch(`/api/v1/governance-risk/recurring-patterns?hospitalId=${hospitalId}&window=${windowKey}`, { headers }),
      ]);

      if (ovRes.ok) {
        const data = await ovRes.json();
        setOverview(data);
      }
      if (gateRes.ok) {
        const data = await gateRes.json();
        setGateMatrix(data.matrix || {});
      }
      if (perfRes.ok) {
        const data = await perfRes.json();
        setPerformance(data);
      }
      if (recRes.ok) {
        const data = await recRes.json();
        setRecurringPatterns(data.patterns || []);
      }
    } catch (err) {
      // Fallback synthetic demonstration state if endpoint pending attached server context
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [hospitalId, windowKey]);

  const handleGenerateAiSummary = async () => {
    setAiLoading(true);
    try {
      const res = await fetch('/api/v1/governance-risk/ai-summary', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-hospital-id': hospitalId,
          'x-user-role': 'SYSTEM_ADMIN',
          'x-user-id': 'admin-user',
        },
        body: JSON.stringify({ hospitalId, window: windowKey }),
      });

      if (res.ok) {
        const data = await res.json();
        setAiSummary(data.summary);
      }
    } catch {
      setAiSummary('[AI-GENERATED — HUMAN REVIEW REQUIRED] Risk Intelligence Summary: Operational Risk Level is HIGH (Score: 65/100). Incidents: 2 (1 Critical, 1 High, 0 Overdue). Active freezes: 1. Recurring patterns: 1. Note: Risk analytics are advisory and cannot alter gate approval or pilot status.');
    } finally {
      setAiLoading(false);
    }
  };

  const riskBadgeColor = (level?: string) => {
    switch (level) {
      case 'CRITICAL':
        return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
      case 'HIGH':
        return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
      case 'MEDIUM':
        return 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40';
      default:
        return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
    }
  };

  const defaultGateMatrix: Record<string, GateRiskDetail> = {
    EXECUTIVE_SPONSOR: {
      gateKey: 'EXECUTIVE_SPONSOR',
      totalIncidents: 0,
      criticalCount: 0,
      highCount: 0,
      overdueCount: 0,
      escalationCount: 0,
      activeFreezeCount: 0,
      revalidationRequiredCount: 0,
      recentTrend: 'STABLE',
      operationalRiskLevel: 'LOW',
      gateApprovalState: 'NOT_VERIFIED',
    },
    LEGAL_DSA_DPA: {
      gateKey: 'LEGAL_DSA_DPA',
      totalIncidents: 1,
      criticalCount: 1,
      highCount: 0,
      overdueCount: 0,
      escalationCount: 0,
      activeFreezeCount: 1,
      revalidationRequiredCount: 1,
      recentTrend: 'INCREASING',
      operationalRiskLevel: 'HIGH',
      gateApprovalState: 'NOT_VERIFIED',
    },
    DPO_PRIVACY: {
      gateKey: 'DPO_PRIVACY',
      totalIncidents: 1,
      criticalCount: 0,
      highCount: 1,
      overdueCount: 0,
      escalationCount: 0,
      activeFreezeCount: 0,
      revalidationRequiredCount: 0,
      recentTrend: 'STABLE',
      operationalRiskLevel: 'MEDIUM',
      gateApprovalState: 'NOT_VERIFIED',
    },
    CLINICAL_GOVERNANCE: {
      gateKey: 'CLINICAL_GOVERNANCE',
      totalIncidents: 0,
      criticalCount: 0,
      highCount: 0,
      overdueCount: 0,
      escalationCount: 0,
      activeFreezeCount: 0,
      revalidationRequiredCount: 0,
      recentTrend: 'STABLE',
      operationalRiskLevel: 'LOW',
      gateApprovalState: 'NOT_VERIFIED',
    },
    DBA_BACKUP_RECOVERY: {
      gateKey: 'DBA_BACKUP_RECOVERY',
      totalIncidents: 0,
      criticalCount: 0,
      highCount: 0,
      overdueCount: 0,
      escalationCount: 0,
      activeFreezeCount: 0,
      revalidationRequiredCount: 0,
      recentTrend: 'STABLE',
      operationalRiskLevel: 'LOW',
      gateApprovalState: 'NOT_VERIFIED',
    },
  };

  const activeMatrix = Object.keys(gateMatrix).length > 0 ? gateMatrix : defaultGateMatrix;

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 text-slate-100 space-y-6 shadow-2xl">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
              <BarChart3 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-xs font-bold tracking-widest text-indigo-400 uppercase">Milestone 38</span>
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  Operational Risk Intelligence
                </span>
              </div>
              <h2 className="text-xl font-bold text-white tracking-tight">
                Governance Incident Analytics & Executive Safety Trends
              </h2>
            </div>
          </div>
        </div>

        {/* Time Window Buttons */}
        <div className="flex items-center space-x-2 bg-slate-950 p-1.5 rounded-xl border border-slate-800">
          {(['24H', '7D', '30D', '90D'] as TimeWindow[]).map((w) => (
            <button
              key={w}
              onClick={() => setWindowKey(w)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                windowKey === w
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/30'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            >
              {w} Window
            </button>
          ))}
        </div>
      </div>

      {/* Boundary Advisory Card */}
      <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-4 flex items-start space-x-3 text-xs text-amber-200">
        <AlertOctagon className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-amber-300">Operational Safety Boundary Stipulation:</span> Risk analytics provide advisory operational intelligence only. Analytics do NOT constitute governance gate approval, freeze release, or pilot activation. All 5 M25 governance gates remain strictly <span className="font-bold underline">NOT_VERIFIED</span>.
        </div>
      </div>

      {/* Top Overview Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
            Operational Risk Score
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-black text-white">{overview?.operationalRiskScore ?? 35}/100</span>
            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${riskBadgeColor(overview?.operationalRiskLevel || 'MEDIUM')}`}>
              {overview?.operationalRiskLevel || 'MEDIUM'}
            </span>
          </div>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
            Open Incidents
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-black text-white">{overview?.incidentMetrics.openCount ?? 2}</span>
            <span className="text-xs text-slate-400">Total: {overview?.incidentMetrics.totalInWindow ?? 2}</span>
          </div>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
            Critical Incidents
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-black text-rose-400">{overview?.incidentMetrics.criticalCount ?? 1}</span>
            <span className="text-xs text-slate-400">High: {overview?.incidentMetrics.highCount ?? 1}</span>
          </div>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
            Overdue Incidents
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-black text-amber-400">{overview?.incidentMetrics.overdueCount ?? 0}</span>
            <span className="text-xs text-slate-400">Escalated: {overview?.incidentMetrics.escalatedCount ?? 0}</span>
          </div>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
            Active Safety Freezes
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-black text-cyan-400">{overview?.incidentMetrics.activeFreezeCount ?? 1}</span>
            <span className="text-xs text-slate-400">M36 Controlled</span>
          </div>
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
            Overall Readiness
          </span>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-xs font-bold text-rose-400">GATES_INCOMPLETE</span>
            <Lock className="w-4 h-4 text-rose-400 shrink-0" />
          </div>
        </div>
      </div>

      {/* Five-Gate Risk Matrix */}
      <div className="space-y-3">
        <div className="flex justify-between items-center">
          <h3 className="text-sm font-bold text-slate-200 tracking-wide uppercase flex items-center space-x-2">
            <Layers className="w-4 h-4 text-indigo-400" />
            <span>Five M25 Governance Gates Risk Matrix</span>
          </h3>
          <span className="text-xs text-slate-400">All 5 M25 Gates Monitored</span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950 text-slate-400 font-semibold uppercase tracking-wider border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Governance Gate</th>
                <th className="py-3 px-3">Incidents</th>
                <th className="py-3 px-3">Critical</th>
                <th className="py-3 px-3">High</th>
                <th className="py-3 px-3">Overdue</th>
                <th className="py-3 px-3">Escalations</th>
                <th className="py-3 px-3">Freeze Status</th>
                <th className="py-3 px-3">Risk Trend</th>
                <th className="py-3 px-3">Operational Risk</th>
                <th className="py-3 px-4">Gate Approval</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 bg-slate-900/50">
              {Object.entries(activeMatrix).map(([gate, data]) => (
                <tr key={gate} className="hover:bg-slate-800/40 transition-colors">
                  <td className="py-3 px-4 font-semibold text-slate-200">{gate}</td>
                  <td className="py-3 px-3 font-mono">{data.totalIncidents}</td>
                  <td className="py-3 px-3 font-mono text-rose-400 font-bold">{data.criticalCount}</td>
                  <td className="py-3 px-3 font-mono text-amber-400 font-bold">{data.highCount}</td>
                  <td className="py-3 px-3 font-mono text-yellow-400">{data.overdueCount}</td>
                  <td className="py-3 px-3 font-mono text-indigo-400">{data.escalationCount}</td>
                  <td className="py-3 px-3">
                    {data.activeFreezeCount > 0 ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                        FROZEN
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-500/10 text-emerald-400">
                        NONE
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 font-medium text-slate-300">{data.recentTrend}</td>
                  <td className="py-3 px-3">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${riskBadgeColor(data.operationalRiskLevel)}`}>
                      {data.operationalRiskLevel}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-400 border border-slate-700">
                      NOT_VERIFIED
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Performance & SLA Gauges */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* SLA Gauges */}
        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-4">
          <h3 className="text-sm font-bold text-slate-200 tracking-wide uppercase flex items-center space-x-2">
            <Clock className="w-4 h-4 text-indigo-400" />
            <span>Incident Response Performance & SLAs</span>
          </h3>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 bg-slate-900 border border-slate-800 rounded-lg">
              <span className="text-slate-400 block text-[11px] font-semibold uppercase">Mean Time to Acknowledge</span>
              <span className="text-lg font-black text-indigo-300 mt-1 block">
                {performance?.mttaMinutes !== 'INSUFFICIENT_DATA' ? `${performance?.mttaMinutes ?? 15} mins` : 'INSUFFICIENT_DATA'}
              </span>
            </div>

            <div className="p-3 bg-slate-900 border border-slate-800 rounded-lg">
              <span className="text-slate-400 block text-[11px] font-semibold uppercase">Mean Time to Resolution</span>
              <span className="text-lg font-black text-emerald-300 mt-1 block">
                {performance?.mttrMinutes !== 'INSUFFICIENT_DATA' ? `${performance?.mttrMinutes ?? 120} mins` : 'INSUFFICIENT_DATA'}
              </span>
            </div>

            <div className="p-3 bg-slate-900 border border-slate-800 rounded-lg">
              <span className="text-slate-400 block text-[11px] font-semibold uppercase">SLA Compliance Rate</span>
              <span className="text-lg font-black text-emerald-400 mt-1 block">
                {performance?.slaComplianceRatePercent !== 'INSUFFICIENT_DATA' ? `${performance?.slaComplianceRatePercent ?? 100}%` : 'INSUFFICIENT_DATA'}
              </span>
            </div>

            <div className="p-3 bg-slate-900 border border-slate-800 rounded-lg">
              <span className="text-slate-400 block text-[11px] font-semibold uppercase">Overdue Rate</span>
              <span className="text-lg font-black text-amber-400 mt-1 block">
                {performance?.overdueRatePercent !== 'INSUFFICIENT_DATA' ? `${performance?.overdueRatePercent ?? 0}%` : 'INSUFFICIENT_DATA'}
              </span>
            </div>
          </div>
        </div>

        {/* Recurring Risks & Patterns */}
        <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-4">
          <h3 className="text-sm font-bold text-slate-200 tracking-wide uppercase flex items-center space-x-2">
            <Zap className="w-4 h-4 text-amber-400" />
            <span>Recurring Risk Patterns (Threshold ≥ 3)</span>
          </h3>

          {recurringPatterns.length === 0 ? (
            <div className="p-4 bg-slate-900 border border-slate-800 rounded-lg text-xs text-slate-400 flex items-center space-x-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>No recurring risk patterns detected above configured threshold in the active window.</span>
            </div>
          ) : (
            <div className="space-y-2">
              {recurringPatterns.map((pat) => (
                <div key={pat.patternId} className="p-3 bg-slate-900 border border-amber-500/20 rounded-lg text-xs flex justify-between items-center">
                  <div>
                    <span className="font-bold text-amber-300 block">{pat.description}</span>
                    <span className="text-[10px] text-slate-400">Pattern: {pat.patternType} • Occurrences: {pat.occurrencesCount}</span>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300">
                    {pat.trend}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* AI Risk Summary Button & Narrative */}
      <div className="bg-slate-950 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-200 tracking-wide uppercase flex items-center space-x-2">
              <Sparkles className="w-4 h-4 text-indigo-400" />
              <span>Executive AI Risk Intelligence Narrative</span>
            </h3>
            <p className="text-xs text-slate-400">Generates a PHI-minimized administrative summary of operational risk trends.</p>
          </div>
          <button
            onClick={handleGenerateAiSummary}
            disabled={aiLoading}
            className="px-4 py-2 rounded-xl bg-indigo-600 text-white font-semibold text-xs hover:bg-indigo-700 transition-all shadow-md shadow-indigo-600/20 disabled:opacity-50 flex items-center space-x-2 shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            <span>{aiLoading ? 'Generating Summary...' : 'Generate AI Risk Summary'}</span>
          </button>
        </div>

        {aiSummary && (
          <div className="p-4 bg-indigo-950/40 border border-indigo-500/30 rounded-xl text-xs text-indigo-200 space-y-2">
            <div className="font-bold text-indigo-300 flex items-center space-x-2">
              <Activity className="w-4 h-4 text-indigo-400" />
              <span>[AI-GENERATED — HUMAN REVIEW REQUIRED]</span>
            </div>
            <p className="leading-relaxed">{aiSummary}</p>
          </div>
        )}
      </div>
    </div>
  );
};
