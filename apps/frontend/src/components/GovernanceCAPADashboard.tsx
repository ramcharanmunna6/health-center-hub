import React, { useState, useEffect } from 'react';
import {
  ClipboardCheck,
  AlertTriangle,
  Clock,
  UserCheck,
  FileCheck,
  CheckCircle,
  XCircle,
  TrendingUp,
  Info,
  PlusCircle,
  Sparkles,
  Layers,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';

export interface CapaItem {
  id: string;
  hospitalId: string;
  governanceGate: string;
  type: 'CORRECTIVE_ACTION' | 'PREVENTIVE_ACTION';
  sourceType: string;
  sourceReference?: string;
  title: string;
  description: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status:
    | 'PROPOSED'
    | 'ASSIGNED'
    | 'IN_PROGRESS'
    | 'EVIDENCE_SUBMITTED'
    | 'AWAITING_VERIFICATION'
    | 'VERIFIED'
    | 'EFFECTIVENESS_REVIEW'
    | 'CLOSED'
    | 'REJECTED'
    | 'CANCELLED'
    | 'OVERDUE';
  ownerId?: string;
  ownerRole?: string;
  dueAt: string;
  createdAt: string;
  capaEvidences?: any[];
  capaEffectiveness?: any[];
}

export const GovernanceCAPADashboard: React.FC<{ hospitalId: string }> = ({ hospitalId }) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [overview, setOverview] = useState<any>(null);
  const [matrix, setMatrix] = useState<Record<string, any>>({});
  const [capas, setCapas] = useState<CapaItem[]>([]);
  const [patterns, setPatterns] = useState<any[]>([]);
  const [aiSummary, setAiSummary] = useState<string>('');

  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'MATRIX' | 'QUEUE' | 'EFFECTIVENESS' | 'PATTERNS'>('OVERVIEW');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Modal states
  const [showProposeModal, setShowProposeModal] = useState<boolean>(false);
  const [selectedCapa, setSelectedCapa] = useState<CapaItem | null>(null);
  const [actionModalType, setActionModalType] = useState<'ASSIGN' | 'EVIDENCE' | 'VERIFY' | 'EFFECTIVENESS' | null>(null);

  // Form inputs
  const [proposeTitle, setProposeTitle] = useState('');
  const [proposeDesc, setProposeDesc] = useState('');
  const [proposeType, setProposeType] = useState<'CORRECTIVE_ACTION' | 'PREVENTIVE_ACTION'>('CORRECTIVE_ACTION');
  const [proposeGate, setProposeGate] = useState('LEGAL_DSA_DPA');
  const [proposePriority, setProposePriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('HIGH');
  const [proposeSource, setProposeSource] = useState('M37_GOVERNANCE_INCIDENT');

  const [assignOwnerId, setAssignOwnerId] = useState('USER-OFFICER-01');
  const [assignOwnerRole, setAssignOwnerRole] = useState('HOSPITAL_STAFF');

  const [evidenceDesc, setEvidenceDesc] = useState('');
  const [evidenceRef, setEvidenceRef] = useState('');

  const [verifyDecision, setVerifyDecision] = useState<'VERIFIED' | 'REJECTED'>('VERIFIED');
  const [verifyNotes, setVerifyNotes] = useState('');

  const [effectivenessOutcome, setEffectivenessOutcome] = useState<'EFFECTIVE' | 'PARTIALLY_EFFECTIVE' | 'INEFFECTIVE' | 'INSUFFICIENT_DATA'>('EFFECTIVE');
  const [effectivenessRationale, setEffectivenessRationale] = useState('');

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const headers = {
        'x-hospital-id': hospitalId,
        'x-user-id': 'USER-ADMIN-01',
        'x-user-role': 'HOSPITAL_ADMIN',
      };

      const [resOverview, resMatrix, resCapas, resPatterns, resAi] = await Promise.all([
        fetch(`/api/v1/governance-capa/overview?hospitalId=${hospitalId}`, { headers }),
        fetch(`/api/v1/governance-capa/gates?hospitalId=${hospitalId}`, { headers }),
        fetch(`/api/v1/governance-capa?hospitalId=${hospitalId}`, { headers }),
        fetch(`/api/v1/governance-capa/recurring-patterns?hospitalId=${hospitalId}`, { headers }),
        fetch(`/api/v1/governance-capa/ai-summary?hospitalId=${hospitalId}`, { headers }),
      ]);

      if (resOverview.ok) setOverview(await resOverview.json());
      if (resMatrix.ok) setMatrix((await resMatrix.json()).matrix || {});
      if (resCapas.ok) setCapas((await resCapas.json()).capas || []);
      if (resPatterns.ok) setPatterns((await resPatterns.json()).patterns || []);
      if (resAi.ok) setAiSummary((await resAi.json()).aiSummary || '');
    } catch (err) {
      console.error('Failed to fetch CAPA dashboard data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [hospitalId]);

  const handleProposeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const headers = {
        'x-hospital-id': hospitalId,
        'x-user-id': 'USER-ADMIN-01',
        'x-user-role': 'HOSPITAL_ADMIN',
        'Content-Type': 'application/json',
      };

      const res = await fetch('/api/v1/governance-capa', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          hospitalId,
          governanceGate: proposeGate,
          type: proposeType,
          sourceType: proposeSource,
          title: proposeTitle,
          description: proposeDesc,
          priority: proposePriority,
        }),
      });

      if (res.ok) {
        setShowProposeModal(false);
        setProposeTitle('');
        setProposeDesc('');
        fetchDashboardData();
      }
    } catch (err) {
      console.error('Failed to propose CAPA', err);
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCapa) return;
    try {
      const headers = {
        'x-hospital-id': hospitalId,
        'x-user-id': 'USER-ADMIN-01',
        'x-user-role': 'HOSPITAL_ADMIN',
        'Content-Type': 'application/json',
      };

      const res = await fetch(`/api/v1/governance-capa/${selectedCapa.id}/assign`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          ownerId: assignOwnerId,
          ownerRole: assignOwnerRole,
          hospitalId,
        }),
      });

      if (res.ok) {
        setActionModalType(null);
        setSelectedCapa(null);
        fetchDashboardData();
      }
    } catch (err) {
      console.error('Failed to assign CAPA', err);
    }
  };

  const handleStartAction = async (id: string) => {
    try {
      const headers = {
        'x-hospital-id': hospitalId,
        'x-user-id': 'USER-ADMIN-01',
        'x-user-role': 'HOSPITAL_ADMIN',
      };

      const res = await fetch(`/api/v1/governance-capa/${id}/start?hospitalId=${hospitalId}`, {
        method: 'PATCH',
        headers,
      });

      if (res.ok) fetchDashboardData();
    } catch (err) {
      console.error('Failed to start CAPA', err);
    }
  };

  const handleEvidenceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCapa) return;
    try {
      const headers = {
        'x-hospital-id': hospitalId,
        'x-user-id': 'USER-ADMIN-01',
        'x-user-role': 'HOSPITAL_ADMIN',
        'Content-Type': 'application/json',
      };

      const res = await fetch(`/api/v1/governance-capa/${selectedCapa.id}/evidence`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          evidenceDescription: evidenceDesc,
          evidenceReference: evidenceRef,
          hospitalId,
        }),
      });

      if (res.ok) {
        setActionModalType(null);
        setSelectedCapa(null);
        setEvidenceDesc('');
        setEvidenceRef('');
        fetchDashboardData();
      }
    } catch (err) {
      console.error('Failed to submit evidence', err);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCapa) return;
    try {
      const headers = {
        'x-hospital-id': hospitalId,
        'x-user-id': 'USER-REVIEWER-02', // Distinct reviewer for separation of duties
        'x-user-role': 'HOSPITAL_ADMIN',
        'Content-Type': 'application/json',
      };

      const res = await fetch(`/api/v1/governance-capa/${selectedCapa.id}/verify`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          decision: verifyDecision,
          verificationNotes: verifyNotes,
          hospitalId,
        }),
      });

      if (res.ok) {
        setActionModalType(null);
        setSelectedCapa(null);
        setVerifyNotes('');
        fetchDashboardData();
      }
    } catch (err) {
      console.error('Failed to verify CAPA', err);
    }
  };

  const handleEffectivenessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCapa) return;
    try {
      const headers = {
        'x-hospital-id': hospitalId,
        'x-user-id': 'USER-REVIEWER-02',
        'x-user-role': 'HOSPITAL_ADMIN',
        'Content-Type': 'application/json',
      };

      const res = await fetch(`/api/v1/governance-capa/${selectedCapa.id}/effectiveness`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          outcome: effectivenessOutcome,
          rationale: effectivenessRationale,
          hospitalId,
        }),
      });

      if (res.ok) {
        setActionModalType(null);
        setSelectedCapa(null);
        setEffectivenessRationale('');
        fetchDashboardData();
      }
    } catch (err) {
      console.error('Failed to submit effectiveness review', err);
    }
  };

  const handleCloseCapa = async (id: string) => {
    try {
      const headers = {
        'x-hospital-id': hospitalId,
        'x-user-id': 'USER-REVIEWER-02',
        'x-user-role': 'HOSPITAL_ADMIN',
      };

      const res = await fetch(`/api/v1/governance-capa/${id}/close?hospitalId=${hospitalId}`, {
        method: 'POST',
        headers,
      });

      if (res.ok) {
        fetchDashboardData();
      } else {
        const errData = await res.json();
        alert(`Closure blocked: ${errData.message || 'Requirements incomplete'}`);
      }
    } catch (err) {
      console.error('Failed to close CAPA', err);
    }
  };

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case 'CRITICAL':
        return <span className="px-2.5 py-0.5 text-xs font-bold rounded bg-red-900/40 text-red-400 border border-red-700/50">CRITICAL</span>;
      case 'HIGH':
        return <span className="px-2.5 py-0.5 text-xs font-bold rounded bg-amber-900/40 text-amber-400 border border-amber-700/50">HIGH</span>;
      case 'MEDIUM':
        return <span className="px-2.5 py-0.5 text-xs font-semibold rounded bg-blue-900/40 text-blue-400 border border-blue-700/50">MEDIUM</span>;
      default:
        return <span className="px-2.5 py-0.5 text-xs font-medium rounded bg-slate-800 text-slate-400">LOW</span>;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PROPOSED':
        return <span className="px-2 py-0.5 text-xs font-semibold rounded bg-yellow-950 text-yellow-400 border border-yellow-800">PROPOSED</span>;
      case 'ASSIGNED':
        return <span className="px-2 py-0.5 text-xs font-semibold rounded bg-blue-950 text-blue-400 border border-blue-800">ASSIGNED</span>;
      case 'IN_PROGRESS':
        return <span className="px-2 py-0.5 text-xs font-semibold rounded bg-indigo-950 text-indigo-400 border border-indigo-800">IN PROGRESS</span>;
      case 'EVIDENCE_SUBMITTED':
      case 'AWAITING_VERIFICATION':
        return <span className="px-2 py-0.5 text-xs font-semibold rounded bg-purple-950 text-purple-400 border border-purple-800">AWAITING VERIFICATION</span>;
      case 'VERIFIED':
        return <span className="px-2 py-0.5 text-xs font-semibold rounded bg-emerald-950 text-emerald-400 border border-emerald-800">VERIFIED</span>;
      case 'EFFECTIVENESS_REVIEW':
        return <span className="px-2 py-0.5 text-xs font-semibold rounded bg-teal-950 text-teal-400 border border-teal-800">EFFECTIVENESS REVIEW</span>;
      case 'CLOSED':
        return <span className="px-2 py-0.5 text-xs font-semibold rounded bg-slate-800 text-slate-300">CLOSED</span>;
      default:
        return <span className="px-2 py-0.5 text-xs font-semibold rounded bg-slate-800 text-slate-400">{status}</span>;
    }
  };

  const filteredCapas = capas.filter((c) => {
    if (statusFilter === 'ALL') return true;
    if (statusFilter === 'OPEN') return !['CLOSED', 'CANCELLED', 'REJECTED'].includes(c.status);
    return c.status === statusFilter;
  });

  return (
    <div className="p-6 space-y-6 bg-slate-950 text-slate-100 min-h-screen font-sans border border-slate-800 rounded-xl">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-6 border-b border-slate-800 gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-indigo-950/60 border border-indigo-800/60 text-indigo-400">
              <ClipboardCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white">GOVERNANCE CAPA CENTER</h1>
              <p className="text-sm text-slate-400">
                Corrective Action Planning & Preventive Action Management — M40 Baseline
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowProposeModal(true)}
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-colors shadow-sm"
          >
            <PlusCircle className="w-4 h-4" /> Propose CAPA
          </button>
        </div>
      </div>

      {/* Mandatory Governance Boundary Notice */}
      <div className="p-4 bg-indigo-950/30 border border-indigo-800/40 rounded-lg text-indigo-300 text-xs flex items-center gap-3">
        <Info className="w-5 h-5 flex-shrink-0 text-indigo-400" />
        <div>
          <span className="font-bold">GOVERNANCE BOUNDARY NOTICE:</span> CAPA status is operational governance information. CAPA completion does not constitute governance approval or pilot activation. Canonical M25 governance gates (0/5 verified) remain authoritative.
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-800 space-x-1">
        {[
          { id: 'OVERVIEW', label: 'Overview', icon: ClipboardCheck },
          { id: 'MATRIX', label: 'Five-Gate CAPA Matrix', icon: Layers },
          { id: 'QUEUE', label: 'CAPA Queue', icon: Clock },
          { id: 'PATTERNS', label: 'Recurring Patterns', icon: TrendingUp },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-3 text-xs font-semibold border-b-2 transition-colors ${
                activeTab === tab.id
                  ? 'border-indigo-500 text-indigo-400 bg-indigo-950/20'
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
          <Clock className="w-8 h-8 animate-spin mx-auto mb-3 text-indigo-500" />
          Loading CAPA management dashboard...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Overview Tab */}
          {activeTab === 'OVERVIEW' && (
            <div className="space-y-6">
              {/* Stat Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 bg-slate-900/80 rounded-xl border border-slate-800">
                  <div className="text-xs font-medium text-slate-400 mb-1">Total CAPAs</div>
                  <div className="text-2xl font-bold text-white">{overview?.metrics?.totalCapas || 0}</div>
                  <div className="text-[11px] text-slate-500 mt-2">Corrective & Preventive Actions</div>
                </div>

                <div className="p-4 bg-slate-900/80 rounded-xl border border-slate-800">
                  <div className="text-xs font-medium text-slate-400 mb-1">Open CAPAs</div>
                  <div className="text-2xl font-bold text-indigo-400">{overview?.metrics?.openCapas || 0}</div>
                  <div className="flex gap-2 text-[11px] text-slate-400 mt-2">
                    <span className="text-red-400 font-semibold">{overview?.metrics?.overdueCapas || 0} Overdue</span>
                    <span>•</span>
                    <span className="text-amber-400 font-semibold">{overview?.metrics?.criticalCapas || 0} Critical</span>
                  </div>
                </div>

                <div className="p-4 bg-slate-900/80 rounded-xl border border-slate-800">
                  <div className="text-xs font-medium text-slate-400 mb-1">Awaiting Verification</div>
                  <div className="text-2xl font-bold text-purple-400">
                    {overview?.metrics?.awaitingVerificationCount || 0}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-2">Submitted evidence pending review</div>
                </div>

                <div className="p-4 bg-slate-900/80 rounded-xl border border-slate-800">
                  <div className="text-xs font-medium text-slate-400 mb-1">Verified & Closed</div>
                  <div className="text-2xl font-bold text-emerald-400">
                    {overview?.metrics?.closedCapas || 0}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-2">Completed and closed CAPAs</div>
                </div>
              </div>

              {/* AI Summary Banner */}
              {aiSummary && (
                <div className="p-5 bg-gradient-to-r from-slate-900 via-indigo-950/20 to-slate-900 rounded-xl border border-indigo-800/30 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-indigo-400">
                    <Sparkles className="w-4 h-4" />
                    <span>AI EXECUTIVE CAPA NARRATIVE</span>
                    <span className="px-2 py-0.5 text-[10px] bg-indigo-950 text-indigo-300 border border-indigo-800/60 rounded">
                      [AI-GENERATED — HUMAN REVIEW REQUIRED]
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{aiSummary}</p>
                </div>
              )}
            </div>
          )}

          {/* Five-Gate CAPA Matrix Tab */}
          {activeTab === 'MATRIX' && (
            <div className="bg-slate-900/80 rounded-xl border border-slate-800 overflow-hidden">
              <div className="p-4 border-b border-slate-800 font-semibold text-sm text-slate-200">
                FIVE-GATE CAPA MATRIX
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider border-b border-slate-800">
                    <tr>
                      <th className="p-3">Governance Gate</th>
                      <th className="p-3">Open CAPAs</th>
                      <th className="p-3">Overdue</th>
                      <th className="p-3">Critical</th>
                      <th className="p-3">Verified</th>
                      <th className="p-3">Ineffective</th>
                      <th className="p-3">Gate Verification Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {Object.keys(matrix).map((gateKey) => {
                      const g = matrix[gateKey];
                      return (
                        <tr key={gateKey} className="hover:bg-slate-800/30 transition-colors">
                          <td className="p-3 font-mono font-bold text-white">{gateKey}</td>
                          <td className="p-3 font-bold text-indigo-400">{g.openCount}</td>
                          <td className="p-3 text-red-400 font-bold">{g.overdueCount}</td>
                          <td className="p-3 text-amber-400 font-bold">{g.criticalCount}</td>
                          <td className="p-3 text-emerald-400">{g.verifiedCount}</td>
                          <td className="p-3 text-slate-400">{g.ineffectiveCount}</td>
                          <td className="p-3 font-mono text-slate-500">NOT_VERIFIED</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* CAPA Queue Tab */}
          {activeTab === 'QUEUE' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <div className="flex gap-2">
                  {['ALL', 'OPEN', 'PROPOSED', 'ASSIGNED', 'IN_PROGRESS', 'AWAITING_VERIFICATION', 'VERIFIED', 'CLOSED'].map((f) => (
                    <button
                      key={f}
                      onClick={() => setStatusFilter(f)}
                      className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors ${
                        statusFilter === f ? 'bg-indigo-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-white'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                {filteredCapas.length === 0 ? (
                  <div className="p-8 text-center text-slate-500 bg-slate-900/50 rounded-xl border border-slate-800">
                    No CAPA items found matching current filter.
                  </div>
                ) : (
                  filteredCapas.map((c) => (
                    <div
                      key={c.id}
                      className="p-4 bg-slate-900/90 rounded-xl border border-slate-800 hover:border-slate-700 transition-all space-y-3"
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            {getPriorityBadge(c.priority)}
                            <span className="font-mono text-xs font-bold text-white">{c.title}</span>
                            <span className="text-xs text-slate-500">[{c.governanceGate}]</span>
                            <span className="px-2 py-0.5 text-[10px] bg-slate-800 text-indigo-300 rounded">
                              {c.type}
                            </span>
                            {getStatusBadge(c.status)}
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed">{c.description}</p>
                          <div className="flex items-center gap-4 text-[11px] text-slate-400">
                            <span>Owner: <strong className="text-slate-200">{c.ownerId || 'Unassigned'}</strong></span>
                            <span>Source: <strong className="text-slate-200">{c.sourceType}</strong></span>
                            <span>Due: <strong className="text-amber-300">{new Date(c.dueAt).toLocaleString()}</strong></span>
                          </div>
                        </div>

                        {/* Interactive Lifecycle Buttons */}
                        <div className="flex items-center gap-2 flex-wrap">
                          {c.status === 'PROPOSED' && (
                            <button
                              onClick={() => {
                                setSelectedCapa(c);
                                setActionModalType('ASSIGN');
                              }}
                              className="px-3 py-1.5 text-xs font-semibold rounded bg-blue-600 hover:bg-blue-500 text-white"
                            >
                              Assign
                            </button>
                          )}

                          {c.status === 'ASSIGNED' && (
                            <button
                              onClick={() => handleStartAction(c.id)}
                              className="px-3 py-1.5 text-xs font-semibold rounded bg-indigo-600 hover:bg-indigo-500 text-white"
                            >
                              Start
                            </button>
                          )}

                          {c.status === 'IN_PROGRESS' && (
                            <button
                              onClick={() => {
                                setSelectedCapa(c);
                                setActionModalType('EVIDENCE');
                              }}
                              className="px-3 py-1.5 text-xs font-semibold rounded bg-purple-600 hover:bg-purple-500 text-white"
                            >
                              Submit Evidence
                            </button>
                          )}

                          {(c.status === 'AWAITING_VERIFICATION' || c.status === 'EVIDENCE_SUBMITTED') && (
                            <button
                              onClick={() => {
                                setSelectedCapa(c);
                                setActionModalType('VERIFY');
                              }}
                              className="px-3 py-1.5 text-xs font-semibold rounded bg-emerald-600 hover:bg-emerald-500 text-white"
                            >
                              Verify Evidence
                            </button>
                          )}

                          {c.status === 'VERIFIED' && (
                            <>
                              <button
                                onClick={() => {
                                  setSelectedCapa(c);
                                  setActionModalType('EFFECTIVENESS');
                                }}
                                className="px-3 py-1.5 text-xs font-semibold rounded bg-teal-600 hover:bg-teal-500 text-white"
                              >
                                Review Effectiveness
                              </button>
                              <button
                                onClick={() => handleCloseCapa(c.id)}
                                className="px-3 py-1.5 text-xs font-semibold rounded bg-slate-700 hover:bg-slate-600 text-white"
                              >
                                Close CAPA
                              </button>
                            </>
                          )}

                          {c.status === 'EFFECTIVENESS_REVIEW' && (
                            <button
                              onClick={() => handleCloseCapa(c.id)}
                              className="px-3 py-1.5 text-xs font-semibold rounded bg-emerald-700 hover:bg-emerald-600 text-white"
                            >
                              Final Close
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Recurring Patterns Tab */}
          {activeTab === 'PATTERNS' && (
            <div className="bg-slate-900/80 rounded-xl border border-slate-800 overflow-hidden">
              <div className="p-4 border-b border-slate-800 font-semibold text-sm text-slate-200">
                RECURRING CAPA ACTION PATTERNS (Threshold ≥ 3)
              </div>
              <div className="divide-y divide-slate-800">
                {patterns.length === 0 ? (
                  <div className="p-6 text-center text-slate-500 text-xs">No recurring CAPA patterns detected.</div>
                ) : (
                  patterns.map((p) => (
                    <div key={p.patternId} className="p-4 flex items-start gap-4">
                      <TrendingUp className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-white">{p.patternType}</div>
                        <p className="text-xs text-slate-300">{p.description}</p>
                        <div className="text-[11px] text-slate-500">
                          Occurrences: <strong className="text-amber-400">{p.occurrencesCount}</strong>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Propose CAPA Modal */}
      {showProposeModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white">Propose Governance CAPA</h3>
            <form onSubmit={handleProposeSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={proposeTitle}
                  onChange={(e) => setProposeTitle(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                  placeholder="e.g., Review evidence-generation workflow"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Description</label>
                <textarea
                  required
                  value={proposeDesc}
                  onChange={(e) => setProposeDesc(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white h-20"
                  placeholder="Detailed explanation of proposed corrective/preventive action..."
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Action Type</label>
                  <select
                    value={proposeType}
                    onChange={(e) => setProposeType(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                  >
                    <option value="CORRECTIVE_ACTION">CORRECTIVE_ACTION</option>
                    <option value="PREVENTIVE_ACTION">PREVENTIVE_ACTION</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Governance Gate</label>
                  <select
                    value={proposeGate}
                    onChange={(e) => setProposeGate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                  >
                    <option value="EXECUTIVE_SPONSOR">EXECUTIVE_SPONSOR</option>
                    <option value="LEGAL_DSA_DPA">LEGAL_DSA_DPA</option>
                    <option value="DPO_PRIVACY">DPO_PRIVACY</option>
                    <option value="CLINICAL_GOVERNANCE">CLINICAL_GOVERNANCE</option>
                    <option value="DBA_BACKUP_RECOVERY">DBA_BACKUP_RECOVERY</option>
                    <option value="ALL">ALL</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Priority</label>
                  <select
                    value={proposePriority}
                    onChange={(e) => setProposePriority(e.target.value as any)}
                    className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                  >
                    <option value="LOW">LOW (24h SLA)</option>
                    <option value="MEDIUM">MEDIUM (12h SLA)</option>
                    <option value="HIGH">HIGH (6h SLA)</option>
                    <option value="CRITICAL">CRITICAL (2h SLA)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 mb-1">Source Category</label>
                  <select
                    value={proposeSource}
                    onChange={(e) => setProposeSource(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                  >
                    <option value="M37_GOVERNANCE_INCIDENT">M37_GOVERNANCE_INCIDENT</option>
                    <option value="M39_EARLY_WARNING">M39_EARLY_WARNING</option>
                    <option value="M36_SAFETY_FREEZE">M36_SAFETY_FREEZE</option>
                    <option value="M33_FINDING">M33_FINDING</option>
                    <option value="MANUAL_GOVERNANCE_ACTION">MANUAL_GOVERNANCE_ACTION</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowProposeModal(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 text-white rounded font-semibold hover:bg-indigo-500"
                >
                  Propose CAPA
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Action Modals */}
      {actionModalType === 'ASSIGN' && selectedCapa && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white">Assign CAPA Owner</h3>
            <form onSubmit={handleAssignSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Owner User ID</label>
                <input
                  type="text"
                  required
                  value={assignOwnerId}
                  onChange={(e) => setAssignOwnerId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Owner Role</label>
                <select
                  value={assignOwnerRole}
                  onChange={(e) => setAssignOwnerRole(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                >
                  <option value="HOSPITAL_ADMIN">HOSPITAL_ADMIN</option>
                  <option value="HOSPITAL_STAFF">HOSPITAL_STAFF</option>
                  <option value="DOCTOR">DOCTOR</option>
                  <option value="SYSTEM_ADMIN">SYSTEM_ADMIN</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActionModalType(null)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded font-semibold"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded font-semibold hover:bg-blue-500">
                  Assign
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {actionModalType === 'EVIDENCE' && selectedCapa && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white">Submit Completion Evidence</h3>
            <form onSubmit={handleEvidenceSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Evidence Description</label>
                <textarea
                  required
                  value={evidenceDesc}
                  onChange={(e) => setEvidenceDesc(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white h-20"
                  placeholder="Describe the action taken and verified documentation..."
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Evidence Reference / URL / Checksum</label>
                <input
                  type="text"
                  required
                  value={evidenceRef}
                  onChange={(e) => setEvidenceRef(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                  placeholder="DOC-REF-2026-X99"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActionModalType(null)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded font-semibold"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 bg-purple-600 text-white rounded font-semibold hover:bg-purple-500">
                  Submit Evidence
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {actionModalType === 'VERIFY' && selectedCapa && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white">Human Evidence Verification</h3>
            <form onSubmit={handleVerifySubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Verification Decision</label>
                <select
                  value={verifyDecision}
                  onChange={(e) => setVerifyDecision(e.target.value as any)}
                  className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                >
                  <option value="VERIFIED">VERIFIED (Accept Evidence)</option>
                  <option value="REJECTED">REJECTED (Reject & Reopen Action)</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Verification Rationale / Notes</label>
                <textarea
                  required
                  value={verifyNotes}
                  onChange={(e) => setVerifyNotes(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white h-20"
                  placeholder="Reviewer rationale for verification decision..."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActionModalType(null)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded font-semibold"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded font-semibold hover:bg-emerald-500">
                  Save Verification
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {actionModalType === 'EFFECTIVENESS' && selectedCapa && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white">Effectiveness Review</h3>
            <form onSubmit={handleEffectivenessSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Outcome</label>
                <select
                  value={effectivenessOutcome}
                  onChange={(e) => setEffectivenessOutcome(e.target.value as any)}
                  className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white"
                >
                  <option value="EFFECTIVE">EFFECTIVE</option>
                  <option value="PARTIALLY_EFFECTIVE">PARTIALLY_EFFECTIVE</option>
                  <option value="INEFFECTIVE">INEFFECTIVE (Reopens Action)</option>
                  <option value="INSUFFICIENT_DATA">INSUFFICIENT_DATA</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Review Rationale</label>
                <textarea
                  required
                  value={effectivenessRationale}
                  onChange={(e) => setEffectivenessRationale(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded p-2 text-white h-20"
                  placeholder="Rationale evaluating the effectiveness of completed CAPA..."
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActionModalType(null)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded font-semibold"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 bg-teal-600 text-white rounded font-semibold hover:bg-teal-500">
                  Save Effectiveness Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
