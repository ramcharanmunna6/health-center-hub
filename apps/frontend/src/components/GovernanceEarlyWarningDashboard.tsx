import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Activity,
  CheckCircle,
  FileCheck,
  PauseCircle,
  Clock,
  Eye,
  Info,
  Layers,
  Sparkles,
} from 'lucide-react';

export type TimeWindow = '24H' | '7D' | '30D';

export interface EarlyWarningItem {
  id: string;
  hospitalId: string;
  governanceGate: string;
  warningType: string;
  severity: 'INFO' | 'WARNING' | 'HIGH' | 'CRITICAL';
  status: 'ACTIVE' | 'ACKNOWLEDGED' | 'CLEARED';
  sourceType: string;
  metricValue?: string;
  thresholdValue?: string;
  trajectory: 'IMPROVING' | 'STABLE' | 'WORSENING' | 'INSUFFICIENT_DATA';
  riskHorizon: 'NOW' | '7D' | '30D';
  recommendedAction: string;
  responsibleArea: string;
  firstDetectedAt: string;
  acknowledgedAt?: string;
  acknowledgedBy?: string;
}

export interface GateMatrixItem {
  gateKey: string;
  trajectory: string;
  activeWarningsCount: number;
  criticalCount: number;
  highCount: number;
  evidenceExpiryWarnings: number;
  revalidationWarnings: number;
  incidentWarnings: number;
  escalationWarnings: number;
  freezeWarnings: number;
  recommendedAttention: string;
  gateApprovalState: string;
}

export const GovernanceEarlyWarningDashboard: React.FC<{ hospitalId: string }> = ({ hospitalId }) => {
  const [windowKey, setWindowKey] = useState<TimeWindow>('30D');
  const [loading, setLoading] = useState<boolean>(true);
  const [overview, setOverview] = useState<any>(null);
  const [matrix, setMatrix] = useState<Record<string, GateMatrixItem>>({});
  const [warnings, setWarnings] = useState<EarlyWarningItem[]>([]);
  const [aiSummary, setAiSummary] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'MATRIX' | 'FEED' | 'TRAJECTORY' | 'RECOMMENDATIONS'>('OVERVIEW');

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const headers = {
        'x-hospital-id': hospitalId,
        'x-user-id': 'USER-ADMIN-01',
        'x-user-role': 'HOSPITAL_ADMIN',
      };

      const [resOverview, resMatrix, resWarnings, resAi] = await Promise.all([
        fetch(`/api/v1/governance-early-warning/overview?hospitalId=${hospitalId}&window=${windowKey}`, { headers }),
        fetch(`/api/v1/governance-early-warning/gates?hospitalId=${hospitalId}&window=${windowKey}`, { headers }),
        fetch(`/api/v1/governance-early-warning/warnings?hospitalId=${hospitalId}`, { headers }),
        fetch(`/api/v1/governance-early-warning/ai-summary?hospitalId=${hospitalId}&window=${windowKey}`, { headers }),
      ]);

      if (resOverview.ok) {
        const data = await resOverview.json();
        setOverview(data);
      }
      if (resMatrix.ok) {
        const data = await resMatrix.json();
        setMatrix(data.matrix || {});
      }
      if (resWarnings.ok) {
        const data = await resWarnings.json();
        setWarnings(data.warnings || []);
      }
      if (resAi.ok) {
        const data = await resAi.json();
        setAiSummary(data.aiSummary || '');
      }
    } catch (err) {
      console.error('Failed to fetch governance early warning data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [hospitalId, windowKey]);

  const handleAcknowledge = async (id: string) => {
    try {
      const headers = {
        'x-hospital-id': hospitalId,
        'x-user-id': 'USER-ADMIN-01',
        'x-user-role': 'HOSPITAL_ADMIN',
      };

      const res = await fetch(`/api/v1/governance-early-warning/${id}/acknowledge?hospitalId=${hospitalId}`, {
        method: 'PATCH',
        headers,
      });

      if (res.ok) {
        fetchDashboardData();
      }
    } catch (err) {
      console.error('Failed to acknowledge warning', err);
    }
  };

  const getSeverityBadge = (severity: string) => {
    switch (severity) {
      case 'CRITICAL':
        return <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-red-900/40 text-red-400 border border-red-700/50">CRITICAL</span>;
      case 'HIGH':
        return <span className="px-2.5 py-1 text-xs font-bold rounded-full bg-amber-900/40 text-amber-400 border border-amber-700/50">HIGH</span>;
      case 'WARNING':
        return <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-yellow-900/40 text-yellow-400 border border-yellow-700/50">WARNING</span>;
      default:
        return <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-blue-900/40 text-blue-400 border border-blue-700/50">INFO</span>;
    }
  };

  const getTrajectoryBadge = (trajectory: string) => {
    switch (trajectory) {
      case 'WORSENING':
        return <span className="px-2 py-0.5 text-xs font-semibold rounded bg-red-900/30 text-red-400">WORSENING</span>;
      case 'IMPROVING':
        return <span className="px-2 py-0.5 text-xs font-semibold rounded bg-emerald-900/30 text-emerald-400">IMPROVING</span>;
      case 'STABLE':
        return <span className="px-2 py-0.5 text-xs font-semibold rounded bg-blue-900/30 text-blue-400">STABLE</span>;
      default:
        return <span className="px-2 py-0.5 text-xs font-semibold rounded bg-slate-800 text-slate-400">INSUFFICIENT DATA</span>;
    }
  };

  return (
    <div className="p-6 space-y-6 bg-slate-950 text-slate-100 min-h-screen font-sans border border-slate-800 rounded-xl">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-slate-800 gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-amber-950/60 border border-amber-800/60 text-amber-400">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white">GOVERNANCE EARLY-WARNING CENTER</h1>
              <p className="text-sm text-slate-400">
                Preventive Safety Intelligence & Risk Trajectory Engine — M39 Master Baseline
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="bg-slate-900 p-1 rounded-lg border border-slate-800 flex items-center">
            {(['24H', '7D', '30D'] as TimeWindow[]).map((w) => (
              <button
                key={w}
                onClick={() => setWindowKey(w)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  windowKey === w ? 'bg-amber-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                }`}
              >
                {w} Analysis
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Mandatory Governance Boundary Notice */}
      <div className="p-4 bg-amber-950/30 border border-amber-800/40 rounded-lg text-amber-300 text-xs flex items-center gap-3">
        <Info className="w-5 h-5 flex-shrink-0 text-amber-400" />
        <div>
          <span className="font-bold">GOVERNANCE BOUNDARY NOTICE:</span> Early warnings are advisory and do not constitute governance approval. Canonical M25 governance gate approvals (0/5 verified) and M36 safety freeze rules remain authoritative.
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-800 space-x-1">
        {[
          { id: 'OVERVIEW', label: 'Executive Overview', icon: Activity },
          { id: 'MATRIX', label: 'Five-Gate Warning Matrix', icon: Layers },
          { id: 'FEED', label: 'Early-Warning Feed', icon: AlertTriangle },
          { id: 'TRAJECTORY', label: 'Risk Trajectory', icon: TrendingUp },
          { id: 'RECOMMENDATIONS', label: 'Preventive Actions', icon: CheckCircle },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-3 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === tab.id
                  ? 'border-amber-500 text-amber-400 bg-amber-950/20'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Main Content Area */}
      {loading ? (
        <div className="p-12 text-center text-slate-500">
          <Activity className="w-8 h-8 animate-spin mx-auto mb-3 text-amber-500" />
          Evaluating early warning indicators and risk trajectories...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Executive Overview Tab */}
          {activeTab === 'OVERVIEW' && (
            <div className="space-y-6">
              {/* Stat Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 bg-slate-900/80 rounded-xl border border-slate-800">
                  <div className="text-xs font-medium text-slate-400 mb-1">Current Risk Trajectory</div>
                  <div className="flex items-center justify-between">
                    <div className="text-xl font-bold text-amber-400">{overview?.riskTrajectory || 'STABLE'}</div>
                    {getTrajectoryBadge(overview?.riskTrajectory)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-2">Evaluated over {windowKey} window</div>
                </div>

                <div className="p-4 bg-slate-900/80 rounded-xl border border-slate-800">
                  <div className="text-xs font-medium text-slate-400 mb-1">Active Early Warnings</div>
                  <div className="text-2xl font-bold text-white">{overview?.activeWarningsCount || 0}</div>
                  <div className="flex gap-2 text-[11px] text-slate-400 mt-2">
                    <span className="text-red-400 font-semibold">{overview?.severityBreakdown?.criticalCount || 0} Critical</span>
                    <span>•</span>
                    <span className="text-amber-400 font-semibold">{overview?.severityBreakdown?.highCount || 0} High</span>
                  </div>
                </div>

                <div className="p-4 bg-slate-900/80 rounded-xl border border-slate-800">
                  <div className="text-xs font-medium text-slate-400 mb-1">Upcoming Evidence Expiry</div>
                  <div className="text-2xl font-bold text-amber-400">
                    {overview?.categoryBreakdown?.upcomingExpiryCount || 0}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-2">Evidence packages approaching expiry</div>
                </div>

                <div className="p-4 bg-slate-900/80 rounded-xl border border-slate-800">
                  <div className="text-xs font-medium text-slate-400 mb-1">Freeze & SLA Warnings</div>
                  <div className="text-2xl font-bold text-amber-300">
                    {(overview?.categoryBreakdown?.freezeWarningCount || 0) + (overview?.categoryBreakdown?.slaWarningCount || 0)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-2">Operational friction indicators</div>
                </div>
              </div>

              {/* AI Summary Banner */}
              {aiSummary && (
                <div className="p-5 bg-gradient-to-r from-slate-900 via-amber-950/20 to-slate-900 rounded-xl border border-amber-800/30 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
                    <Sparkles className="w-4 h-4" />
                    <span>AI EARLY-WARNING SUMMARY</span>
                    <span className="px-2 py-0.5 text-[10px] bg-amber-950 text-amber-300 border border-amber-800/60 rounded">
                      [AI-GENERATED — HUMAN REVIEW REQUIRED]
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{aiSummary}</p>
                </div>
              )}
            </div>
          )}

          {/* Five-Gate Warning Matrix Tab */}
          {activeTab === 'MATRIX' && (
            <div className="bg-slate-900/80 rounded-xl border border-slate-800 overflow-hidden">
              <div className="p-4 border-b border-slate-800 font-semibold text-sm text-slate-200">
                FIVE-GATE EARLY-WARNING MATRIX
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
                    <tr>
                      <th className="p-3">Governance Gate</th>
                      <th className="p-3">Trajectory</th>
                      <th className="p-3">Active Warnings</th>
                      <th className="p-3">Critical / High</th>
                      <th className="p-3">Expiry / Reval</th>
                      <th className="p-3">Incidents / Freeze</th>
                      <th className="p-3">Recommended Human Attention</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {Object.keys(matrix).map((gateKey) => {
                      const g = matrix[gateKey];
                      return (
                        <tr key={gateKey} className="hover:bg-slate-800/30 transition-colors">
                          <td className="p-3 font-mono font-bold text-white">{gateKey}</td>
                          <td className="p-3">{getTrajectoryBadge(g.trajectory)}</td>
                          <td className="p-3 font-bold text-slate-200">{g.activeWarningsCount}</td>
                          <td className="p-3 text-red-400 font-bold">
                            {g.criticalCount} / {g.highCount}
                          </td>
                          <td className="p-3 text-amber-300">
                            {g.evidenceExpiryWarnings} exp / {g.revalidationWarnings} reval
                          </td>
                          <td className="p-3 text-slate-400">
                            {g.incidentWarnings} inc / {g.freezeWarnings} freeze
                          </td>
                          <td className="p-3 text-slate-300 italic">{g.recommendedAttention}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Early-Warning Feed Tab */}
          {activeTab === 'FEED' && (
            <div className="space-y-4">
              <div className="font-semibold text-sm text-slate-200 flex items-center justify-between">
                <span>EARLY-WARNING FEED ({warnings.length} Records)</span>
              </div>
              <div className="space-y-3">
                {warnings.length === 0 ? (
                  <div className="p-8 text-center text-slate-500 bg-slate-900/50 rounded-xl border border-slate-800">
                    No active early warnings detected. All parameters within baseline bounds.
                  </div>
                ) : (
                  warnings.map((w) => (
                    <div
                      key={w.id}
                      className="p-4 bg-slate-900/90 rounded-xl border border-slate-800 hover:border-slate-700 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 max-w-3xl">
                        <div className="flex items-center gap-2">
                          {getSeverityBadge(w.severity)}
                          <span className="font-mono text-xs text-amber-400 font-bold">{w.warningType}</span>
                          <span className="text-xs text-slate-500">[{w.governanceGate}]</span>
                          {getTrajectoryBadge(w.trajectory)}
                          {w.status === 'ACKNOWLEDGED' && (
                            <span className="px-2 py-0.5 text-[10px] bg-emerald-950 text-emerald-400 border border-emerald-800 rounded">
                              ACKNOWLEDGED
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-200 font-medium">{w.recommendedAction}</p>
                        <div className="flex items-center gap-4 text-[11px] text-slate-400">
                          <span>Metric: <strong className="text-slate-200">{w.metricValue || 'N/A'}</strong></span>
                          <span>Threshold: <strong className="text-slate-200">{w.thresholdValue || 'N/A'}</strong></span>
                          <span>Horizon: <strong className="text-amber-300">{w.riskHorizon}</strong></span>
                          <span>Area: <strong className="text-slate-300">{w.responsibleArea}</strong></span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {w.status === 'ACTIVE' && (
                          <button
                            onClick={() => handleAcknowledge(w.id)}
                            className="px-3 py-1.5 text-xs font-semibold rounded bg-amber-600 hover:bg-amber-500 text-white transition-colors"
                          >
                            Acknowledge
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Risk Trajectory Tab */}
          {activeTab === 'TRAJECTORY' && (
            <div className="p-6 bg-slate-900/90 rounded-xl border border-slate-800 space-y-4">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">RISK TRAJECTORY INTELLIGENCE</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                The Risk Trajectory Engine analyzes multi-window trends across M32–M38 data sources to derive deterministic operational trajectory status. Trajectory values are advisory and do NOT predict exact future outcomes or pass/fail decisions.
              </p>
              <div className="p-4 bg-slate-950 rounded-lg border border-slate-800 space-y-2">
                <div className="text-xs font-bold text-amber-400">OPERATIONAL TRAJECTORY STATUS</div>
                <div className="text-lg font-mono font-bold text-white">
                  Operational risk trajectory is {overview?.riskTrajectory || 'STABLE'} based on observed indicators.
                </div>
              </div>
            </div>
          )}

          {/* Preventive Actions Tab */}
          {activeTab === 'RECOMMENDATIONS' && (
            <div className="bg-slate-900/80 rounded-xl border border-slate-800 overflow-hidden">
              <div className="p-4 border-b border-slate-800 font-semibold text-sm text-slate-200">
                PREVENTIVE HUMAN-REVIEW RECOMMENDATIONS
              </div>
              <div className="divide-y divide-slate-800">
                {warnings.map((w) => (
                  <div key={w.id} className="p-4 flex items-start gap-4">
                    <CheckCircle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="text-xs font-bold text-white">{w.warningType} ({w.governanceGate})</div>
                      <p className="text-xs text-slate-300">{w.recommendedAction}</p>
                      <div className="text-[11px] text-slate-500">
                        Responsible Governance Area: <span className="text-amber-400">{w.responsibleArea}</span> • Human Review Required
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
