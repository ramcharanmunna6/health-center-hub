import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  HelpCircle,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Layers,
  Search,
  CheckSquare,
  FileText,
  Activity,
  Award,
} from 'lucide-react';

export interface ContinuousImprovementOverview {
  hospitalId: string;
  totalEvaluated: number;
  effective: number;
  partiallyEffective: number;
  ineffective: number;
  recurrenceDetected: number;
  sustainedEffectiveness: number;
  insufficientData: number;
  reviewsRequired: number;
  effectiveRatePercentage: number;
  disclaimer: string;
}

export interface GateImprovementItem {
  gate: string;
  totalCapas: number;
  effective: number;
  ineffective: number;
  recurrence: number;
  reviewRequired: number;
  trend: string;
}

export interface BeforeAfterMetricItem {
  assessmentId: string;
  capaId: string;
  title: string;
  governanceGate: string;
  sourceType: string;
  baselineWindow: string;
  observationWindow: string;
  baselineMetricValue: string;
  postMetricValue: string;
  changePercentage: number | null;
  recurrenceCount: number;
  recurrenceSeverity: string;
  assessmentState: string;
  trajectory: string;
  recommendation: string;
  reopenRecommended: boolean;
  humanDecision: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface RecurrenceMonitorItem {
  id: string;
  capaId: string;
  capaTitle: string;
  governanceGate: string;
  sourceType: string;
  occurrences: number;
  severity: string;
  lastSeen: string;
  reviewRequired: boolean;
  recommendation: string;
}

export interface ReviewQueueItem {
  assessmentId: string;
  capaId: string;
  capaTitle: string;
  capaOwnerId?: string;
  governanceGate: string;
  assessmentState: string;
  recurrenceCount: number;
  recurrenceSeverity: string;
  trajectory: string;
  reopenRecommended: boolean;
  humanDecision: string;
  recommendation: string;
  createdAt: string;
}

export const GovernanceContinuousImprovementDashboard: React.FC<{ hospitalId: string }> = ({ hospitalId }) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [overview, setOverview] = useState<ContinuousImprovementOverview | null>(null);
  const [gates, setGates] = useState<GateImprovementItem[]>([]);
  const [metrics, setMetrics] = useState<BeforeAfterMetricItem[]>([]);
  const [recurrences, setRecurrences] = useState<RecurrenceMonitorItem[]>([]);
  const [queue, setQueue] = useState<ReviewQueueItem[]>([]);
  const [aiSummary, setAiSummary] = useState<string>('');

  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'GATES' | 'BEFORE_AFTER' | 'RECURRENCE' | 'QUEUE'>('OVERVIEW');
  const [reviewModalItem, setReviewModalItem] = useState<ReviewQueueItem | null>(null);
  const [humanDecision, setHumanDecision] = useState<string>('CONFIRM_EFFECTIVE');
  const [humanNotes, setHumanNotes] = useState<string>('');

  const fetchAllData = async () => {
    setLoading(true);
    try {
      const [ovRes, gateRes, metricRes, recRes, queueRes, aiRes] = await Promise.all([
        fetch(`/api/v1/governance-capa-effectiveness/overview?hospitalId=${hospitalId}`),
        fetch(`/api/v1/governance-capa-effectiveness/gates?hospitalId=${hospitalId}`),
        fetch(`/api/v1/governance-capa-effectiveness/trends?hospitalId=${hospitalId}`),
        fetch(`/api/v1/governance-capa-effectiveness/recurrence?hospitalId=${hospitalId}`),
        fetch(`/api/v1/governance-capa-effectiveness/review-queue?hospitalId=${hospitalId}`),
        fetch(`/api/v1/governance-capa-effectiveness/ai-summary?hospitalId=${hospitalId}`),
      ]);

      if (ovRes.ok) setOverview(await ovRes.json());
      if (gateRes.ok) setGates(await gateRes.json());
      if (metricRes.ok) setMetrics(await metricRes.json());
      if (recRes.ok) setRecurrences(await recRes.json());
      if (queueRes.ok) setQueue(await queueRes.json());
      if (aiRes.ok) {
        const data = await aiRes.json();
        setAiSummary(data.aiSummary);
      }
    } catch (err) {
      console.error('Error fetching continuous improvement data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, [hospitalId]);

  const handleHumanReviewSubmit = async () => {
    if (!reviewModalItem) return;
    try {
      const res = await fetch(`/api/v1/governance-capa-effectiveness/${reviewModalItem.capaId}/human-review?hospitalId=${hospitalId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': 'GOVERNANCE_REVIEWER_1',
          'x-user-role': 'CLINICAL_SAFETY_OFFICER',
          'x-hospital-id': hospitalId,
        },
        body: JSON.stringify({
          decision: humanDecision,
          notes: humanNotes,
        }),
      });

      if (res.ok) {
        setReviewModalItem(null);
        setHumanNotes('');
        fetchAllData();
      } else {
        const errorData = await res.json();
        alert(`Review Submission Failed: ${errorData.message || 'Unknown error'}`);
      }
    } catch (err) {
      alert(`Error submitting human review: ${err}`);
    }
  };

  const getAssessmentStateBadge = (state: string) => {
    switch (state) {
      case 'SUSTAINED_EFFECTIVENESS':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"><Award className="w-3.5 h-3.5" /> Sustained Effectiveness</span>;
      case 'EFFECTIVE':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"><CheckCircle2 className="w-3.5 h-3.5" /> Effective</span>;
      case 'PARTIALLY_EFFECTIVE':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"><Activity className="w-3.5 h-3.5" /> Partially Effective</span>;
      case 'INEFFECTIVE':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"><XCircle className="w-3.5 h-3.5" /> Ineffective</span>;
      case 'RECURRENCE_DETECTED':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"><RotateCcw className="w-3.5 h-3.5" /> Recurrence Detected</span>;
      case 'INSUFFICIENT_DATA':
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300"><HelpCircle className="w-3.5 h-3.5" /> Insufficient Data</span>;
      default:
        return <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300">Not Assessed</span>;
    }
  };

  const getSeverityBadge = (sev: string) => {
    switch (sev) {
      case 'CRITICAL':
        return <span className="px-2 py-0.5 rounded text-xs font-bold bg-red-600 text-white">CRITICAL</span>;
      case 'HIGH':
        return <span className="px-2 py-0.5 rounded text-xs font-semibold bg-amber-500 text-white">HIGH</span>;
      case 'MODERATE':
        return <span className="px-2 py-0.5 rounded text-xs font-semibold bg-yellow-500 text-black">MODERATE</span>;
      case 'LOW':
        return <span className="px-2 py-0.5 rounded text-xs font-semibold bg-blue-500 text-white">LOW</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-xs font-semibold bg-gray-400 text-white">NONE</span>;
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-slate-600 dark:text-slate-400">
        <Activity className="w-8 h-8 animate-spin mx-auto mb-2 text-indigo-600" />
        <p className="font-medium">Loading Governance Continuous Improvement & CAPA Effectiveness Engine...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-indigo-900 via-slate-900 to-blue-950 p-6 rounded-xl text-white shadow-xl">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-7 h-7 text-indigo-400" />
              <h2 className="text-2xl font-bold tracking-tight">Governance Continuous Improvement & CAPA Effectiveness</h2>
            </div>
            <p className="text-indigo-200 text-sm mt-1">
              Milestone 41 — Sustained Improvement Evaluation, Recurrence Prevention & Continuous Analytics
            </p>
          </div>
          <div className="bg-indigo-950/80 border border-indigo-700/60 px-4 py-2 rounded-lg text-xs text-indigo-300 max-w-md">
            <span className="font-semibold text-white block mb-0.5">Non-Delegable Governance Notice:</span>
            Effectiveness analytics are operational evidence and do not constitute governance gate approval, freeze release, or pilot activation.
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 space-x-4">
        {[
          { id: 'OVERVIEW', label: 'Continuous Improvement Overview', icon: Activity },
          { id: 'GATES', label: '5-Gate Matrix', icon: Layers },
          { id: 'BEFORE_AFTER', label: 'Before / After Analytics', icon: FileText },
          { id: 'RECURRENCE', label: 'Recurrence Monitor', icon: RotateCcw },
          { id: 'QUEUE', label: 'Review Queue', icon: CheckSquare, count: queue.length },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 py-3 px-4 border-b-2 font-medium text-sm transition-colors ${
                isActive
                  ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400 font-semibold'
                  : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
              {tab.count !== undefined && tab.count > 0 && (
                <span className="ml-1 px-2 py-0.5 text-xs rounded-full bg-amber-500 text-white font-bold">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Overview Cards */}
      {overview && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Total CAPAs Assessed</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{overview.totalEvaluated}</p>
            <p className="text-xs text-indigo-600 dark:text-indigo-400 mt-1 font-medium">{overview.effectiveRatePercentage}% Effective Rate</p>
          </div>
          <div className="p-4 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/40 rounded-xl shadow-sm">
            <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">Effective & Sustained</p>
            <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-300 mt-1">{overview.effective + overview.sustainedEffectiveness}</p>
            <p className="text-xs text-slate-500 mt-1">{overview.sustainedEffectiveness} confirmed sustained</p>
          </div>
          <div className="p-4 bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/40 rounded-xl shadow-sm">
            <p className="text-xs text-amber-600 dark:text-amber-400 font-medium font-semibold">Partially / Ineffective</p>
            <p className="text-2xl font-bold text-amber-700 dark:text-amber-300 mt-1">{overview.partiallyEffective + overview.ineffective}</p>
            <p className="text-xs text-slate-500 mt-1">{overview.ineffective} ineffective</p>
          </div>
          <div className="p-4 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/40 rounded-xl shadow-sm">
            <p className="text-xs text-rose-600 dark:text-rose-400 font-medium font-semibold">Recurrence Detected</p>
            <p className="text-2xl font-bold text-rose-700 dark:text-rose-300 mt-1">{overview.recurrenceDetected}</p>
            <p className="text-xs text-rose-500 mt-1 font-medium">{overview.reviewsRequired} Reviews Required</p>
          </div>
        </div>
      )}

      {/* AI Executive Summary Block */}
      {aiSummary && (
        <div className="p-5 bg-gradient-to-r from-purple-900/10 via-slate-900/20 to-indigo-900/10 border border-purple-300 dark:border-purple-800/50 rounded-xl">
          <div className="flex items-center gap-2 mb-2">
            <Sparkles className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            <h3 className="font-semibold text-purple-950 dark:text-purple-200 text-sm">
              Continuous Improvement AI Executive Summary
            </h3>
            <span className="ml-auto text-xs px-2.5 py-0.5 rounded bg-purple-200 dark:bg-purple-900 text-purple-900 dark:text-purple-200 font-semibold">
              [AI-GENERATED — HUMAN REVIEW REQUIRED]
            </span>
          </div>
          <pre className="text-xs font-mono whitespace-pre-wrap text-slate-800 dark:text-slate-200 leading-relaxed bg-white/50 dark:bg-slate-950/50 p-3 rounded-lg border border-purple-200 dark:border-purple-900/30">
            {aiSummary}
          </pre>
        </div>
      )}

      {/* Tab Contents */}
      {activeTab === 'OVERVIEW' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm">
            <h3 className="font-semibold text-slate-900 dark:text-white mb-3 text-sm flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600" /> Gate Improvement Summary
            </h3>
            <div className="space-y-3">
              {gates.map((g) => (
                <div key={g.gate} className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg flex justify-between items-center text-xs">
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">{g.gate}</span>
                    <p className="text-slate-500 mt-0.5">{g.totalCapas} CAPA(s) evaluated</p>
                  </div>
                  <div className="text-right">
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">{g.effective} Effective</span>
                    <p className="text-amber-600 dark:text-amber-400">{g.ineffective} Ineffective / Recurrent</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm">
            <h3 className="font-semibold text-slate-900 dark:text-white mb-3 text-sm flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-rose-600" /> Key Recurrence Warnings
            </h3>
            {recurrences.length === 0 ? (
              <p className="text-xs text-slate-500 italic p-4 text-center">No recurring root cause patterns detected.</p>
            ) : (
              <div className="space-y-3">
                {recurrences.slice(0, 4).map((r) => (
                  <div key={r.id} className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 rounded-lg text-xs">
                    <div className="flex justify-between items-start">
                      <span className="font-semibold text-rose-950 dark:text-rose-200">{r.capaTitle}</span>
                      {getSeverityBadge(r.severity)}
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 mt-1">{r.recommendation}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'GATES' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
            <h3 className="font-semibold text-slate-900 dark:text-white text-sm">Five-Gate Continuous Improvement Matrix</h3>
          </div>
          <table className="w-full text-xs text-left text-slate-700 dark:text-slate-300">
            <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 uppercase font-semibold">
              <tr>
                <th className="p-3">Governance Gate</th>
                <th className="p-3">Total CAPAs</th>
                <th className="p-3">Effective</th>
                <th className="p-3">Ineffective</th>
                <th className="p-3">Recurrences</th>
                <th className="p-3">Review Required</th>
                <th className="p-3">Trajectory</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {gates.map((g) => (
                <tr key={g.gate} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                  <td className="p-3 font-semibold text-slate-900 dark:text-white">{g.gate}</td>
                  <td className="p-3">{g.totalCapas}</td>
                  <td className="p-3 font-semibold text-emerald-600">{g.effective}</td>
                  <td className="p-3 font-semibold text-rose-600">{g.ineffective}</td>
                  <td className="p-3">{g.recurrence}</td>
                  <td className="p-3">{g.reviewRequired > 0 ? <span className="font-bold text-amber-600">{g.reviewRequired}</span> : 0}</td>
                  <td className="p-3 font-semibold text-indigo-600">{g.trend}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'BEFORE_AFTER' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
            <h3 className="font-semibold text-slate-900 dark:text-white text-sm">Deterministic Before / After Metric Comparisons</h3>
          </div>
          <table className="w-full text-xs text-left text-slate-700 dark:text-slate-300">
            <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 uppercase font-semibold">
              <tr>
                <th className="p-3">CAPA Title</th>
                <th className="p-3">Gate / Source</th>
                <th className="p-3">Pre Metric</th>
                <th className="p-3">Post Metric</th>
                <th className="p-3">Change %</th>
                <th className="p-3">Assessment State</th>
                <th className="p-3">Human Review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {metrics.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-4 text-center text-slate-500 italic">No CAPA effectiveness metrics calculated yet.</td>
                </tr>
              ) : (
                metrics.map((m) => (
                  <tr key={m.assessmentId} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="p-3 font-semibold text-slate-900 dark:text-white">{m.title}</td>
                    <td className="p-3">{m.governanceGate} / {m.sourceType}</td>
                    <td className="p-3 font-mono">{m.baselineMetricValue} ({m.baselineWindow})</td>
                    <td className="p-3 font-mono">{m.postMetricValue} ({m.observationWindow})</td>
                    <td className="p-3 font-mono font-semibold">
                      {m.changePercentage !== null ? `${m.changePercentage}%` : 'N/A'}
                    </td>
                    <td className="p-3">{getAssessmentStateBadge(m.assessmentState)}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded text-xs font-semibold ${
                        m.humanDecision.startsWith('CONFIRM') ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {m.humanDecision}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'RECURRENCE' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
            <h3 className="font-semibold text-slate-900 dark:text-white text-sm">Recurrence Prevention Monitor</h3>
          </div>
          <table className="w-full text-xs text-left text-slate-700 dark:text-slate-300">
            <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 uppercase font-semibold">
              <tr>
                <th className="p-3">CAPA Title</th>
                <th className="p-3">Gate</th>
                <th className="p-3">Source Type</th>
                <th className="p-3">Occurrences</th>
                <th className="p-3">Severity</th>
                <th className="p-3">Advisory Recommendation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {recurrences.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-4 text-center text-slate-500 italic">Zero recurring CAPA root cause patterns detected.</td>
                </tr>
              ) : (
                recurrences.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="p-3 font-semibold text-slate-900 dark:text-white">{r.capaTitle}</td>
                    <td className="p-3">{r.governanceGate}</td>
                    <td className="p-3">{r.sourceType}</td>
                    <td className="p-3 font-bold text-rose-600">{r.occurrences}</td>
                    <td className="p-3">{getSeverityBadge(r.severity)}</td>
                    <td className="p-3 text-slate-600 dark:text-slate-400">{r.recommendation}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'QUEUE' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
            <h3 className="font-semibold text-slate-900 dark:text-white text-sm">Continuous Improvement Human Review Queue</h3>
          </div>
          <table className="w-full text-xs text-left text-slate-700 dark:text-slate-300">
            <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 uppercase font-semibold">
              <tr>
                <th className="p-3">CAPA Title</th>
                <th className="p-3">Assessment</th>
                <th className="p-3">Recurrence</th>
                <th className="p-3">Reopen Recommended</th>
                <th className="p-3">Human Review</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {queue.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-4 text-center text-slate-500 italic">No CAPA reviews currently required in queue.</td>
                </tr>
              ) : (
                queue.map((item) => (
                  <tr key={item.assessmentId} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="p-3 font-semibold text-slate-900 dark:text-white">{item.capaTitle}</td>
                    <td className="p-3">{getAssessmentStateBadge(item.assessmentState)}</td>
                    <td className="p-3 font-bold text-rose-600">{item.recurrenceCount}</td>
                    <td className="p-3 font-semibold">
                      {item.reopenRecommended ? (
                        <span className="text-amber-600 dark:text-amber-400">REOPEN_RECOMMENDED</span>
                      ) : (
                        <span className="text-slate-400">NO</span>
                      )}
                    </td>
                    <td className="p-3">{item.humanDecision}</td>
                    <td className="p-3 text-right">
                      <button
                        onClick={() => setReviewModalItem(item)}
                        className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded font-medium text-xs shadow-sm"
                      >
                        Review Effectiveness
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Human Review Modal */}
      {reviewModalItem && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Human Effectiveness Review: {reviewModalItem.capaTitle}
            </h3>
            <p className="text-xs text-slate-500">
              CAPA ID: {reviewModalItem.capaId} | Gate: {reviewModalItem.governanceGate}
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Human Effectiveness Decision</label>
                <select
                  value={humanDecision}
                  onChange={(e) => setHumanDecision(e.target.value)}
                  className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="CONFIRM_EFFECTIVE">CONFIRM_EFFECTIVE</option>
                  <option value="CONFIRM_PARTIALLY_EFFECTIVE">CONFIRM_PARTIALLY_EFFECTIVE</option>
                  <option value="CONFIRM_INEFFECTIVE">CONFIRM_INEFFECTIVE</option>
                  <option value="REQUEST_MORE_OBSERVATION">REQUEST_MORE_OBSERVATION</option>
                  <option value="REQUEST_NEW_CAPA">REQUEST_NEW_CAPA</option>
                </select>
              </div>

              <div>
                <label className="font-semibold block mb-1">Review Notes & Rationales</label>
                <textarea
                  rows={3}
                  value={humanNotes}
                  onChange={(e) => setHumanNotes(e.target.value)}
                  placeholder="Enter human effectiveness review observations..."
                  className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 rounded text-amber-900 dark:text-amber-200 text-xs">
                <strong>Separation of Duties Notice:</strong> The assigned CAPA owner cannot perform this review.
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setReviewModalItem(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                Cancel
              </button>
              <button
                onClick={handleHumanReviewSubmit}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded font-semibold text-xs shadow"
              >
                Submit Review Decision
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
