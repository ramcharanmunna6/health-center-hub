import React, { useState, useEffect } from 'react';
import {
  Lightbulb,
  FileCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Layers,
  BookOpen,
  PlusCircle,
  CheckSquare,
  Activity,
  ShieldCheck,
  Target,
} from 'lucide-react';

export interface OverviewMetrics {
  hospitalId: string;
  totalOpportunities: number;
  activePlans: number;
  awaitingApproval: number;
  inProgressPlans: number;
  awaitingValidation: number;
  validatedControls: number;
  failedControls: number;
  confirmedLessons: number;
  disclaimer: string;
}

export interface OpportunityItem {
  id: string;
  hospitalId: string;
  governanceGate: string;
  category: string;
  title: string;
  description: string;
  sourceType: string;
  status: string;
  severity: string;
  systemicReviewRecommended: boolean;
  createdAt: string;
}

export interface ThemeItem {
  theme: string;
  occurrences: number;
  lastSeen: string;
  severity: string;
  activePlanStatus?: string;
}

export interface ImprovementPlanItem {
  id: string;
  hospitalId: string;
  opportunityId?: string;
  governanceGate: string;
  title: string;
  objective: string;
  problemStatement: string;
  category: string;
  priority: string;
  status: string;
  proposedById: string;
  approvedById?: string;
  targetDate: string;
  createdAt: string;
}

export interface ControlValidationItem {
  id: string;
  planId: string;
  controlName: string;
  baselineMetricValue?: string;
  currentMetricValue?: string;
  changePercentage?: number;
  observationPeriodDays: number;
  validationState: string;
  validatedBy?: string;
  notes?: string;
}

export interface InstitutionalLessonItem {
  id: string;
  hospitalId: string;
  governanceGate: string;
  title: string;
  lesson: string;
  sourceType: string;
  preventiveRecommendation: string;
  applicability: string;
  status: string;
  createdBy: string;
  reviewedBy?: string;
}

export const GovernanceContinuousImprovementPlanningDashboard: React.FC<{ hospitalId: string }> = ({ hospitalId }) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [overview, setOverview] = useState<OverviewMetrics | null>(null);
  const [opportunities, setOpportunities] = useState<OpportunityItem[]>([]);
  const [themes, setThemes] = useState<ThemeItem[]>([]);
  const [plans, setPlans] = useState<ImprovementPlanItem[]>([]);
  const [controls, setControls] = useState<ControlValidationItem[]>([]);
  const [lessons, setLessons] = useState<InstitutionalLessonItem[]>([]);
  const [matrix, setMatrix] = useState<any[]>([]);
  const [aiSummary, setAiSummary] = useState<string>('');

  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'THEMES' | 'PLANS' | 'CONTROLS' | 'LESSONS' | 'MATRIX'>('OVERVIEW');

  // Modal states
  const [showProposePlanModal, setShowProposePlanModal] = useState<boolean>(false);
  const [showCreateLessonModal, setShowCreateLessonModal] = useState<boolean>(false);

  // Propose plan form
  const [planTitle, setPlanTitle] = useState('');
  const [planObjective, setPlanObjective] = useState('');
  const [planProblem, setPlanProblem] = useState('');
  const [planCategory, setPlanCategory] = useState('PROCESS_FRICTION');
  const [planPriority, setPlanPriority] = useState('MEDIUM');
  const [planTargetDate, setPlanTargetDate] = useState(() => new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0]);

  // Create lesson form
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonBody, setLessonBody] = useState('');
  const [lessonRec, setLessonRec] = useState('');

  const fetchAllData = async () => {
    setLoading(true);
    try {
      const [ovRes, oppRes, thRes, planRes, ctrlRes, lesRes, matRes, aiRes] = await Promise.all([
        fetch(`/api/v1/governance-improvement/overview?hospitalId=${hospitalId}`),
        fetch(`/api/v1/governance-improvement/opportunities?hospitalId=${hospitalId}`),
        fetch(`/api/v1/governance-improvement/themes?hospitalId=${hospitalId}`),
        fetch(`/api/v1/governance-improvement/plans?hospitalId=${hospitalId}`),
        fetch(`/api/v1/governance-improvement/controls?hospitalId=${hospitalId}`),
        fetch(`/api/v1/governance-improvement/lessons?hospitalId=${hospitalId}`),
        fetch(`/api/v1/governance-improvement/gates?hospitalId=${hospitalId}`),
        fetch(`/api/v1/governance-improvement/ai-summary?hospitalId=${hospitalId}`),
      ]);

      if (ovRes.ok) setOverview(await ovRes.json());
      if (oppRes.ok) setOpportunities(await oppRes.json());
      if (thRes.ok) setThemes(await thRes.json());
      if (planRes.ok) setPlans(await planRes.json());
      if (ctrlRes.ok) setControls(await ctrlRes.json());
      if (lesRes.ok) setLessons(await lesRes.json());
      if (matRes.ok) setMatrix(await matRes.json());
      if (aiRes.ok) {
        const data = await aiRes.json();
        setAiSummary(data.aiSummary);
      }
    } catch (err) {
      console.error('Error loading continuous improvement planning data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, [hospitalId]);

  const handleDetectOpportunities = async () => {
    try {
      const res = await fetch(`/api/v1/governance-improvement/opportunities/detect?hospitalId=${hospitalId}`, {
        method: 'POST',
      });
      if (res.ok) {
        fetchAllData();
      }
    } catch (err) {
      console.error('Error triggering opportunity detection:', err);
    }
  };

  const handleProposePlanSubmit = async () => {
    if (!planTitle || !planObjective) return;
    try {
      const res = await fetch('/api/v1/governance-improvement/plans', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': 'GOVERNANCE_OFFICER_1',
          'x-user-role': 'CLINICAL_SAFETY_OFFICER',
          'x-hospital-id': hospitalId,
        },
        body: JSON.stringify({
          hospitalId,
          title: planTitle,
          objective: planObjective,
          problemStatement: planProblem || planTitle,
          category: planCategory,
          priority: planPriority,
          targetDate: planTargetDate,
        }),
      });

      if (res.ok) {
        setShowProposePlanModal(false);
        setPlanTitle('');
        setPlanObjective('');
        setPlanProblem('');
        fetchAllData();
      }
    } catch (err) {
      alert(`Plan Proposal Failed: ${err}`);
    }
  };

  const handleApprovePlan = async (planId: string) => {
    try {
      const res = await fetch(`/api/v1/governance-improvement/plans/${planId}/approve?hospitalId=${hospitalId}`, {
        method: 'POST',
        headers: {
          'x-user-id': 'GOVERNANCE_APPROVER_2',
          'x-user-role': 'CHIEF_MEDICAL_OFFICER',
          'x-hospital-id': hospitalId,
        },
      });

      if (res.ok) {
        fetchAllData();
      } else {
        const err = await res.json();
        alert(`Approve Failed: ${err.message}`);
      }
    } catch (err) {
      alert(`Approve Failed: ${err}`);
    }
  };

  const handleCreateLessonSubmit = async () => {
    if (!lessonTitle || !lessonBody) return;
    try {
      const res = await fetch('/api/v1/governance-improvement/lessons', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': 'GOVERNANCE_OFFICER_1',
          'x-user-role': 'CLINICAL_SAFETY_OFFICER',
          'x-hospital-id': hospitalId,
        },
        body: JSON.stringify({
          hospitalId,
          title: lessonTitle,
          lesson: lessonBody,
          sourceType: 'OPPORTUNITY',
          preventiveRecommendation: lessonRec || lessonTitle,
        }),
      });

      if (res.ok) {
        setShowCreateLessonModal(false);
        setLessonTitle('');
        setLessonBody('');
        setLessonRec('');
        fetchAllData();
      }
    } catch (err) {
      alert(`Lesson Creation Failed: ${err}`);
    }
  };

  const handleConfirmLesson = async (lessonId: string) => {
    try {
      const res = await fetch(`/api/v1/governance-improvement/lessons/${lessonId}/review?hospitalId=${hospitalId}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': 'GOVERNANCE_REVIEWER_1',
          'x-user-role': 'GOVERNANCE_COMMITTEE_MEMBER',
          'x-hospital-id': hospitalId,
        },
        body: JSON.stringify({ confirm: true }),
      });

      if (res.ok) fetchAllData();
    } catch (err) {
      alert(`Confirm Lesson Failed: ${err}`);
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-slate-600 dark:text-slate-400">
        <Activity className="w-8 h-8 animate-spin mx-auto mb-2 text-indigo-600" />
        <p className="font-medium">Loading Governance Continuous Improvement Planning & Control Engine...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-blue-950 via-slate-900 to-indigo-950 p-6 rounded-xl text-white shadow-xl">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Lightbulb className="w-7 h-7 text-amber-400" />
              <h2 className="text-2xl font-bold tracking-tight">Continuous Improvement Planning & Control Validation</h2>
            </div>
            <p className="text-indigo-200 text-sm mt-1">
              Milestone 42 — Institutional Learning Engine, Root-Cause Themes & Measurable Improvement Control
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <button
              onClick={handleDetectOpportunities}
              className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-semibold shadow flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Scan Opportunities
            </button>
            <div className="bg-indigo-950/80 border border-indigo-700/60 px-3 py-1.5 rounded text-[11px] text-indigo-300">
              Improvement evidence is advisory and does not alter governance gate verification status.
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 space-x-4">
        {[
          { id: 'OVERVIEW', label: 'Overview', icon: Activity },
          { id: 'THEMES', label: 'Root-Cause Themes', icon: Target, count: themes.length },
          { id: 'PLANS', label: 'Improvement Plans', icon: FileCheck, count: plans.length },
          { id: 'CONTROLS', label: 'Control Validation', icon: ShieldCheck, count: controls.length },
          { id: 'LESSONS', label: 'Institutional Lessons', icon: BookOpen, count: lessons.length },
          { id: 'MATRIX', label: '5-Gate View', icon: Layers },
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
                <span className="ml-1 px-2 py-0.5 text-xs rounded-full bg-indigo-600 text-white font-bold">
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
            <p className="text-xs text-slate-500 font-medium">Opportunities Identified</p>
            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{overview.totalOpportunities}</p>
            <p className="text-xs text-indigo-600 dark:text-indigo-400 mt-1 font-medium">{overview.awaitingApproval} Awaiting Approval</p>
          </div>
          <div className="p-4 bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-900/40 rounded-xl shadow-sm">
            <p className="text-xs text-indigo-600 dark:text-indigo-400 font-medium font-semibold">Active Improvement Plans</p>
            <p className="text-2xl font-bold text-indigo-700 dark:text-indigo-300 mt-1">{overview.activePlans}</p>
            <p className="text-xs text-slate-500 mt-1">{overview.inProgressPlans} in progress execution</p>
          </div>
          <div className="p-4 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/40 rounded-xl shadow-sm">
            <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium font-semibold">Validated Controls</p>
            <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-300 mt-1">{overview.validatedControls}</p>
            <p className="text-xs text-rose-600 dark:text-rose-400 mt-1 font-medium">{overview.failedControls} failed validation</p>
          </div>
          <div className="p-4 bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-900/40 rounded-xl shadow-sm">
            <p className="text-xs text-purple-600 dark:text-purple-400 font-medium font-semibold">Confirmed Lessons</p>
            <p className="text-2xl font-bold text-purple-700 dark:text-purple-300 mt-1">{overview.confirmedLessons}</p>
            <p className="text-xs text-slate-500 mt-1">Institutional Knowledge Base</p>
          </div>
        </div>
      )}

      {/* AI Executive Summary Block */}
      {aiSummary && (
        <div className="p-5 bg-gradient-to-r from-purple-900/10 via-slate-900/20 to-indigo-900/10 border border-purple-300 dark:border-purple-800/50 rounded-xl">
          <div className="flex items-center gap-2 mb-2">
            <Sparkles className="w-5 h-5 text-purple-600 dark:text-purple-400" />
            <h3 className="font-semibold text-purple-950 dark:text-purple-200 text-sm">
              Continuous Improvement Planning AI Summary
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
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-semibold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-amber-500" /> Recent Improvement Opportunities
              </h3>
            </div>
            {opportunities.length === 0 ? (
              <p className="text-xs text-slate-500 italic p-4 text-center">No improvement opportunities logged yet. Click 'Scan Opportunities' to scan.</p>
            ) : (
              <div className="space-y-3">
                {opportunities.slice(0, 5).map((opp) => (
                  <div key={opp.id} className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg text-xs">
                    <div className="flex justify-between items-start">
                      <span className="font-semibold text-slate-900 dark:text-white">{opp.title}</span>
                      <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">{opp.category}</span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 mt-1">{opp.description}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm">
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-semibold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-indigo-600" /> Active Improvement Plans
              </h3>
              <button
                onClick={() => setShowProposePlanModal(true)}
                className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-xs font-medium shadow flex items-center gap-1"
              >
                <PlusCircle className="w-3.5 h-3.5" /> Propose Plan
              </button>
            </div>
            {plans.length === 0 ? (
              <p className="text-xs text-slate-500 italic p-4 text-center">No improvement plans proposed yet.</p>
            ) : (
              <div className="space-y-3">
                {plans.slice(0, 5).map((p) => (
                  <div key={p.id} className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg text-xs flex justify-between items-center">
                    <div>
                      <span className="font-semibold text-slate-900 dark:text-white">{p.title}</span>
                      <p className="text-slate-500 mt-0.5">{p.objective}</p>
                    </div>
                    <div>
                      {p.status === 'PLAN_PROPOSED' ? (
                        <button
                          onClick={() => handleApprovePlan(p.id)}
                          className="px-2.5 py-1 bg-emerald-600 text-white rounded font-semibold text-[11px]"
                        >
                          Approve Plan
                        </button>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold text-[10px]">{p.status}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'THEMES' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
            <h3 className="font-semibold text-slate-900 dark:text-white text-sm">Recurring Root-Cause Themes</h3>
          </div>
          <table className="w-full text-xs text-left text-slate-700 dark:text-slate-300">
            <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 uppercase font-semibold">
              <tr>
                <th className="p-3">Root-Cause Theme</th>
                <th className="p-3">Occurrences</th>
                <th className="p-3">Severity</th>
                <th className="p-3">Plan Status</th>
                <th className="p-3">Last Observed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {themes.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-4 text-center text-slate-500 italic">No root-cause theme reviews recorded yet.</td>
                </tr>
              ) : (
                themes.map((th, idx) => (
                  <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="p-3 font-semibold text-slate-900 dark:text-white">{th.theme}</td>
                    <td className="p-3 font-bold text-indigo-600">{th.occurrences}</td>
                    <td className="p-3">{th.severity}</td>
                    <td className="p-3 font-semibold">{th.activePlanStatus || 'IDENTIFIED'}</td>
                    <td className="p-3 font-mono text-slate-500">{new Date(th.lastSeen).toLocaleDateString()}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'PLANS' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex justify-between items-center">
            <h3 className="font-semibold text-slate-900 dark:text-white text-sm">Controlled Improvement Plans Workbench</h3>
            <button
              onClick={() => setShowProposePlanModal(true)}
              className="px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-xs font-semibold shadow"
            >
              Propose New Plan
            </button>
          </div>
          <table className="w-full text-xs text-left text-slate-700 dark:text-slate-300">
            <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 uppercase font-semibold">
              <tr>
                <th className="p-3">Plan Title</th>
                <th className="p-3">Category / Priority</th>
                <th className="p-3">Target Date</th>
                <th className="p-3">Status</th>
                <th className="p-3">Proposer / Approver</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {plans.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-4 text-center text-slate-500 italic">No improvement plans proposed.</td>
                </tr>
              ) : (
                plans.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="p-3 font-semibold text-slate-900 dark:text-white">{p.title}</td>
                    <td className="p-3">{p.category} / <span className="font-bold">{p.priority}</span></td>
                    <td className="p-3 font-mono">{new Date(p.targetDate).toLocaleDateString()}</td>
                    <td className="p-3 font-bold text-indigo-600">{p.status}</td>
                    <td className="p-3 text-slate-500">{p.proposedById} / {p.approvedById || 'PENDING'}</td>
                    <td className="p-3 text-right">
                      {p.status === 'PLAN_PROPOSED' && (
                        <button
                          onClick={() => handleApprovePlan(p.id)}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-medium text-xs shadow-sm"
                        >
                          Human Approve
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'CONTROLS' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
            <h3 className="font-semibold text-slate-900 dark:text-white text-sm">Control Validation Engine</h3>
          </div>
          <table className="w-full text-xs text-left text-slate-700 dark:text-slate-300">
            <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 uppercase font-semibold">
              <tr>
                <th className="p-3">Control Name</th>
                <th className="p-3">Baseline</th>
                <th className="p-3">Current</th>
                <th className="p-3">Change %</th>
                <th className="p-3">Observation Period</th>
                <th className="p-3">Validation State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {controls.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-4 text-center text-slate-500 italic">No control validations recorded yet.</td>
                </tr>
              ) : (
                controls.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="p-3 font-semibold text-slate-900 dark:text-white">{c.controlName}</td>
                    <td className="p-3 font-mono">{c.baselineMetricValue || 'N/A'}</td>
                    <td className="p-3 font-mono">{c.currentMetricValue || 'N/A'}</td>
                    <td className="p-3 font-mono font-bold text-indigo-600">{c.changePercentage !== undefined ? `${c.changePercentage}%` : 'N/A'}</td>
                    <td className="p-3 font-mono">{c.observationPeriodDays} days</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                        c.validationState === 'VALIDATED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                      }`}>
                        {c.validationState}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'LESSONS' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex justify-between items-center">
            <h3 className="font-semibold text-slate-900 dark:text-white text-sm">Institutional Lessons Learned Repository</h3>
            <button
              onClick={() => setShowCreateLessonModal(true)}
              className="px-3 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded text-xs font-semibold shadow"
            >
              Add Lesson Draft
            </button>
          </div>
          <table className="w-full text-xs text-left text-slate-700 dark:text-slate-300">
            <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 uppercase font-semibold">
              <tr>
                <th className="p-3">Lesson Title</th>
                <th className="p-3">Source Type</th>
                <th className="p-3">Lesson Learned Body</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {lessons.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-4 text-center text-slate-500 italic">No institutional lessons recorded yet.</td>
                </tr>
              ) : (
                lessons.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="p-3 font-semibold text-slate-900 dark:text-white">{l.title}</td>
                    <td className="p-3">{l.sourceType}</td>
                    <td className="p-3 text-slate-600 dark:text-slate-400">{l.lesson}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                        l.status === 'CONFIRMED' ? 'bg-purple-100 text-purple-900' : 'bg-slate-200 text-slate-800'
                      }`}>
                        {l.status}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      {l.status === 'DRAFT' && (
                        <button
                          onClick={() => handleConfirmLesson(l.id)}
                          className="px-2.5 py-1 bg-purple-600 text-white rounded font-medium text-xs shadow-sm"
                        >
                          Confirm Lesson
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'MATRIX' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
            <h3 className="font-semibold text-slate-900 dark:text-white text-sm">Five-Gate Continuous Improvement View</h3>
          </div>
          <table className="w-full text-xs text-left text-slate-700 dark:text-slate-300">
            <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 uppercase font-semibold">
              <tr>
                <th className="p-3">Governance Gate</th>
                <th className="p-3">Opportunities</th>
                <th className="p-3">Active Plans</th>
                <th className="p-3">Completed Plans</th>
                <th className="p-3">Validated Controls</th>
                <th className="p-3">Confirmed Lessons</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {matrix.map((g) => (
                <tr key={g.gate} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                  <td className="p-3 font-semibold text-slate-900 dark:text-white">{g.gate}</td>
                  <td className="p-3 font-bold text-amber-600">{g.opportunities}</td>
                  <td className="p-3 font-bold text-indigo-600">{g.activePlans}</td>
                  <td className="p-3">{g.completedPlans}</td>
                  <td className="p-3 font-bold text-emerald-600">{g.validatedControls}</td>
                  <td className="p-3 font-bold text-purple-600">{g.confirmedLessons}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Propose Plan Modal */}
      {showProposePlanModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Propose Controlled Improvement Plan</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Plan Title</label>
                <input
                  type="text"
                  value={planTitle}
                  onChange={(e) => setPlanTitle(e.target.value)}
                  placeholder="e.g. Automated Evidence Expiry Warning Protocol"
                  className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="font-semibold block mb-1">Objective</label>
                <textarea
                  rows={2}
                  value={planObjective}
                  onChange={(e) => setPlanObjective(e.target.value)}
                  placeholder="e.g. Reduce evidence expiry warnings to 0 over next 30 days"
                  className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="font-semibold block mb-1">Problem Statement</label>
                <textarea
                  rows={2}
                  value={planProblem}
                  onChange={(e) => setPlanProblem(e.target.value)}
                  placeholder="e.g. Repeated evidence expiry warnings observed on DPO gate"
                  className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold block mb-1">Category</label>
                  <select
                    value={planCategory}
                    onChange={(e) => setPlanCategory(e.target.value)}
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="PREVENTIVE_CONTROL_GAP">PREVENTIVE_CONTROL_GAP</option>
                    <option value="EVIDENCE_EXPIRY">EVIDENCE_EXPIRY</option>
                    <option value="RECURRING_INCIDENT">RECURRING_INCIDENT</option>
                    <option value="PROCESS_FRICTION">PROCESS_FRICTION</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold block mb-1">Target Date</label>
                  <input
                    type="date"
                    value={planTargetDate}
                    onChange={(e) => setPlanTargetDate(e.target.value)}
                    className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setShowProposePlanModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                Cancel
              </button>
              <button
                onClick={handleProposePlanSubmit}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded font-semibold text-xs shadow"
              >
                Propose Plan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Lesson Modal */}
      {showCreateLessonModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl max-w-lg w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Add Institutional Lesson Learned</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1">Lesson Title</label>
                <input
                  type="text"
                  value={lessonTitle}
                  onChange={(e) => setLessonTitle(e.target.value)}
                  placeholder="e.g. Verification Cadence for High SLA Incidents"
                  className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="font-semibold block mb-1">Lesson Learned Body</label>
                <textarea
                  rows={3}
                  value={lessonBody}
                  onChange={(e) => setLessonBody(e.target.value)}
                  placeholder="Describe the institutional lesson learned..."
                  className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="font-semibold block mb-1">Preventive Recommendation</label>
                <input
                  type="text"
                  value={lessonRec}
                  onChange={(e) => setLessonRec(e.target.value)}
                  placeholder="e.g. Schedule bi-weekly evidence checks prior to expiration horizon"
                  className="w-full p-2 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setShowCreateLessonModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateLessonSubmit}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded font-semibold text-xs shadow"
              >
                Submit Lesson Draft
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
