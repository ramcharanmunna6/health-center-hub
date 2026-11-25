'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface RemediationTask {
  id: string;
  hospitalId: string;
  sourceType: string;
  title: string;
  description: string;
  riskCategory: string;
  assignedRole?: string;
  status: string;
  dueDate?: string;
  isOverdue?: boolean;
  verifiedBy?: string;
  verifiedAt?: string;
}

interface ShiftHandover {
  id: string;
  hospitalId: string;
  shiftType: string;
  outgoingUserId: string;
  incomingUserId?: string;
  handoverSummary: string;
  status: string;
  signedAt?: string;
  acknowledgedAt?: string;
}

interface EvidencePackageRecord {
  id: string;
  hospitalId: string;
  packageVersion: string;
  createdAt?: string;
  itemCount: number;
  checksumSha256: string;
  governanceReviewStatus?: string;
  packageDataJson?: string;
}

function parseGovernanceStatus(packageDataJson?: string): Record<string, string> | null {
  if (!packageDataJson) return null;
  try {
    const parsed = JSON.parse(packageDataJson);
    return parsed?.governanceStatus || null;
  } catch {
    return null;
  }
}

export function SafetyIncidentRemediationDashboard({ hospitalId: propHospitalId }: { hospitalId?: string }) {
  const { user } = useAuth();
  const authHospitalId = user?.doctor?.hospitalId || user?.staff?.hospitalId || '';
  const [hospitalId, setHospitalId] = useState(propHospitalId || authHospitalId);
  const [activeTab, setActiveTab] = useState<'INCIDENTS' | 'HANDOVER' | 'AUDIT_PACKAGE'>('INCIDENTS');
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [verificationNotes, setVerificationNotes] = useState('');
  const [aiNarrative, setAiNarrative] = useState<string | null>(null);
  const [tasks, setTasks] = useState<RemediationTask[]>([]);
  const [handovers, setHandovers] = useState<ShiftHandover[]>([]);
  const [evidencePkg, setEvidencePkg] = useState<EvidencePackageRecord | null>(null);

  useEffect(() => {
    const resolved = propHospitalId || authHospitalId;
    if (resolved) {
      setHospitalId(resolved);
    }
  }, [propHospitalId, authHospitalId]);

  const loadDashboard = useCallback(async () => {
    if (!hospitalId) {
      setTasks([]);
      setHandovers([]);
      setEvidencePkg(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest(
        `/v1/safety-remediation/dashboard?hospitalId=${encodeURIComponent(hospitalId)}`
      );
      setTasks(data.tasks || []);
      setHandovers(data.handovers || []);
      setEvidencePkg(data.latestEvidencePackage || null);
    } catch (err: any) {
      setTasks([]);
      setHandovers([]);
      setEvidencePkg(null);
      setError(err?.message || 'Failed to load safety remediation dashboard.');
    } finally {
      setLoading(false);
    }
  }, [hospitalId]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleStatusTransition = async (taskId: string, targetStatus: string) => {
    setActionLoading(true);
    setActionError(null);
    try {
      const updated = await apiRequest(`/v1/safety-remediation/tasks/${encodeURIComponent(taskId)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: targetStatus,
          notes: verificationNotes || undefined,
        }),
      });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
      setVerificationNotes('');
    } catch (err: any) {
      setActionError(err?.message || 'Failed to transition remediation task status.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleAcknowledgeHandover = async (handoverId: string) => {
    setActionLoading(true);
    setActionError(null);
    try {
      const updated = await apiRequest(`/v1/safety-remediation/handovers/${encodeURIComponent(handoverId)}/acknowledge`, {
        method: 'PATCH',
        body: JSON.stringify({}),
      });
      setHandovers((prev) => prev.map((h) => (h.id === handoverId ? updated : h)));
    } catch (err: any) {
      setActionError(err?.message || 'Failed to acknowledge incoming shift handover.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleGenerateAiNarrative = async (handoverId: string) => {
    setActionLoading(true);
    setActionError(null);
    try {
      const res = await apiRequest(`/v1/safety-remediation/handovers/${encodeURIComponent(handoverId)}/ai-narrative`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setAiNarrative(res.narrativeText || null);
    } catch (err: any) {
      setActionError(err?.message || 'Failed to generate AI handover narrative.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleGenerateEvidencePackage = async () => {
    if (!hospitalId) return;
    setActionLoading(true);
    setActionError(null);
    try {
      const pkg = await apiRequest(
        `/v1/safety-remediation/audit-evidence-package?hospitalId=${encodeURIComponent(hospitalId)}`,
        {
          method: 'POST',
          body: JSON.stringify({}),
        }
      );
      setEvidencePkg(pkg);
    } catch (err: any) {
      setActionError(err?.message || 'Failed to generate SHA-256 audit evidence package.');
    } finally {
      setActionLoading(false);
    }
  };

  const latestHandover = handovers[0] || null;
  const governanceStatusMap = parseGovernanceStatus(evidencePkg?.packageDataJson);

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 text-slate-100 shadow-2xl space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              Milestone 31
            </span>
            <span className="text-xs text-slate-400">Closed-Loop Incident Remediation & Handover Protocol</span>
          </div>
          <h2 className="text-xl font-bold text-white mt-1">Closed-Loop Clinical Safety & Shift Handover Dashboard</h2>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-xs text-slate-400">Hospital Scope:</label>
          <input
            type="text"
            value={hospitalId}
            onChange={(e) => setHospitalId(e.target.value)}
            readOnly={Boolean(propHospitalId || authHospitalId)}
            placeholder="Enter hospital ID"
            className="bg-slate-800 border border-slate-700 text-xs text-white rounded-md px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <button
            onClick={loadDashboard}
            disabled={loading || !hospitalId}
            className="bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 px-3 py-1.5 rounded-md border border-slate-700 disabled:opacity-50"
          >
            {loading ? 'Loading...' : 'Refresh'}
          </button>
        </div>
      </div>

      {!hospitalId && (
        <div className="bg-amber-950/40 border border-amber-800/60 rounded-lg p-4 text-xs text-amber-200">
          No hospital scope is assigned to the current session. Provide a hospital ID to load safety remediation records.
        </div>
      )}

      {error && (
        <div className="bg-rose-950/50 border border-rose-800 rounded-lg p-4 flex items-center justify-between text-xs text-rose-200">
          <span>{error}</span>
          <button
            onClick={loadDashboard}
            className="bg-rose-800 hover:bg-rose-700 text-white px-3 py-1 rounded font-semibold"
          >
            Retry
          </button>
        </div>
      )}

      {actionError && (
        <div className="bg-rose-950/50 border border-rose-800 rounded-lg p-3 text-xs text-rose-200">
          {actionError}
        </div>
      )}

      {/* KPI Banners */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-slate-950 border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400 font-medium">Open Remediation Tasks</div>
          <div className="text-2xl font-black text-white mt-1">
            {loading ? '...' : tasks.filter((t) => t.status !== 'RESOLVED').length}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">Active Remediation Lifecycle</div>
        </div>

        <div className="bg-rose-950/40 border border-rose-800/40 rounded-lg p-4">
          <div className="text-xs text-rose-300 font-medium">Critical Incidents</div>
          <div className="text-2xl font-black text-rose-400 mt-1">
            {loading ? '...' : tasks.filter((t) => t.riskCategory === 'CRITICAL' && t.status !== 'RESOLVED').length}
          </div>
          <div className="text-[10px] text-rose-400/80 mt-1">NEWS2 Deterioration Triggered</div>
        </div>

        <div className="bg-amber-950/40 border border-amber-800/40 rounded-lg p-4">
          <div className="text-xs text-amber-300 font-medium">Awaiting Human Verification</div>
          <div className="text-2xl font-black text-amber-400 mt-1">
            {loading ? '...' : tasks.filter((t) => t.status === 'AWAITING_VERIFICATION').length}
          </div>
          <div className="text-[10px] text-amber-400/80 mt-1">Clinician Sign-off Required</div>
        </div>

        <div className="bg-emerald-950/40 border border-emerald-800/40 rounded-lg p-4">
          <div className="text-xs text-emerald-300 font-medium">Shift Handover Status</div>
          <div className="text-xs font-bold text-emerald-400 mt-2 truncate">
            {loading ? '...' : latestHandover ? latestHandover.status : 'NO_HANDOVER_RECORDED'}
          </div>
          <div className="text-[10px] text-emerald-400/80 mt-1">
            {latestHandover ? `Shift: ${latestHandover.shiftType}` : 'Pending outgoing handover'}
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-800 gap-6 text-sm font-medium">
        <button
          onClick={() => setActiveTab('INCIDENTS')}
          className={`pb-3 transition-colors border-b-2 ${
            activeTab === 'INCIDENTS' ? 'border-emerald-500 text-emerald-400 font-semibold' : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Safety Incident Remediation Queue
        </button>
        <button
          onClick={() => setActiveTab('HANDOVER')}
          className={`pb-3 transition-colors border-b-2 ${
            activeTab === 'HANDOVER' ? 'border-emerald-500 text-emerald-400 font-semibold' : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Clinical Shift Handover
        </button>
        <button
          onClick={() => setActiveTab('AUDIT_PACKAGE')}
          className={`pb-3 transition-colors border-b-2 ${
            activeTab === 'AUDIT_PACKAGE' ? 'border-emerald-500 text-emerald-400 font-semibold' : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Audit Evidence Package & Checksum
        </button>
      </div>

      {/* TAB CONTENT: INCIDENTS */}
      {activeTab === 'INCIDENTS' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-200">Active Closed-Loop Remediation Tasks</h3>
            <span className="text-xs text-slate-400">Distinguishes Automated Detection vs Human Action vs Human Verification</span>
          </div>

          {tasks.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-500 bg-slate-950 rounded-lg border border-slate-800">
              {loading ? 'Loading safety remediation tasks...' : 'No safety remediation tasks recorded for this hospital.'}
            </div>
          ) : (
            <div className="space-y-4">
              {tasks.map((task) => (
                <div key={task.id} className="bg-slate-950 border border-slate-800 rounded-lg p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-900 pb-3">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded text-[10px] font-bold ${
                          task.riskCategory === 'CRITICAL'
                            ? 'bg-rose-950 text-rose-400 border border-rose-800'
                            : task.riskCategory === 'HIGH'
                            ? 'bg-amber-950 text-amber-400 border border-amber-800'
                            : 'bg-blue-950 text-blue-400 border border-blue-800'
                        }`}
                      >
                        {task.riskCategory}
                      </span>
                      <span className="text-xs text-slate-400 font-mono">[{task.sourceType}]</span>
                      <h4 className="text-sm font-bold text-white">{task.title}</h4>
                    </div>
                    <span className="text-xs font-semibold px-3 py-1 rounded bg-slate-900 border border-slate-800 text-slate-300">
                      STATUS: {task.status}
                    </span>
                  </div>

                  <p className="text-xs text-slate-300">{task.description}</p>

                  {/* State Machine Stepper Visualizer */}
                  <div className="bg-slate-900 p-3 rounded border border-slate-850 flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-1 text-slate-400">
                      <span className="w-2 h-2 rounded-full bg-cyan-500"></span> DETECTED
                    </div>
                    <div className="text-slate-600">&rarr;</div>
                    <div className={`flex items-center gap-1 ${task.status !== 'DETECTED' ? 'text-amber-400' : 'text-slate-500'}`}>
                      ACKNOWLEDGED
                    </div>
                    <div className="text-slate-600">&rarr;</div>
                    <div className={`flex items-center gap-1 ${['AWAITING_VERIFICATION', 'VERIFIED', 'RESOLVED'].includes(task.status) ? 'text-blue-400' : 'text-slate-500'}`}>
                      IN PROGRESS
                    </div>
                    <div className="text-slate-600">&rarr;</div>
                    <div className={`flex items-center gap-1 ${['VERIFIED', 'RESOLVED'].includes(task.status) ? 'text-emerald-400 font-bold' : 'text-slate-500'}`}>
                      HUMAN VERIFIED
                    </div>
                    <div className="text-slate-600">&rarr;</div>
                    <div className={`flex items-center gap-1 ${task.status === 'RESOLVED' ? 'text-emerald-400 font-bold' : 'text-slate-500'}`}>
                      RESOLVED
                    </div>
                  </div>

                  {/* Transition Action Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <div className="text-xs text-slate-400">
                      Assigned Role: <strong className="text-slate-200">{task.assignedRole || 'UNASSIGNED'}</strong>
                      {task.verifiedBy && <span className="ml-3 text-emerald-400">| Verified by: {task.verifiedBy}</span>}
                    </div>

                    <div className="flex items-center gap-2">
                      {task.status === 'DETECTED' && (
                        <button
                          onClick={() => handleStatusTransition(task.id, 'ACKNOWLEDGED')}
                          disabled={actionLoading}
                          className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold px-3 py-1.5 rounded transition-all disabled:opacity-50"
                        >
                          Acknowledge Task
                        </button>
                      )}
                      {task.status === 'ACKNOWLEDGED' && (
                        <button
                          onClick={() => handleStatusTransition(task.id, 'IN_PROGRESS')}
                          disabled={actionLoading}
                          className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-3 py-1.5 rounded transition-all disabled:opacity-50"
                        >
                          Start Remediation
                        </button>
                      )}
                      {task.status === 'IN_PROGRESS' && (
                        <button
                          onClick={() => handleStatusTransition(task.id, 'AWAITING_VERIFICATION')}
                          disabled={actionLoading}
                          className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-3 py-1.5 rounded transition-all disabled:opacity-50"
                        >
                          Submit for Verification
                        </button>
                      )}
                      {task.status === 'AWAITING_VERIFICATION' && (
                        <button
                          onClick={() => handleStatusTransition(task.id, 'VERIFIED')}
                          disabled={actionLoading}
                          className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-4 py-1.5 rounded transition-all disabled:opacity-50"
                        >
                          Clinician Verify Sign-Off
                        </button>
                      )}
                      {task.status === 'VERIFIED' && (
                        <button
                          onClick={() => handleStatusTransition(task.id, 'RESOLVED')}
                          disabled={actionLoading}
                          className="bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold px-3 py-1.5 rounded transition-all disabled:opacity-50"
                        >
                          Mark Resolved
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: SHIFT HANDOVER */}
      {activeTab === 'HANDOVER' && (
        <div className="space-y-6">
          {!latestHandover ? (
            <div className="text-center py-8 text-xs text-slate-500 bg-slate-950 rounded-lg border border-slate-800">
              {loading ? 'Loading clinical shift handover...' : 'No clinical shift handover records found for this hospital.'}
            </div>
          ) : (
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-900 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-white">Clinical Shift Handover Record</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Shift Type: {latestHandover.shiftType}</p>
                </div>
                <span
                  className={`px-3 py-1 rounded text-xs font-bold ${
                    latestHandover.status === 'ACKNOWLEDGED_INCOMING'
                      ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                      : 'bg-amber-950 text-amber-400 border border-amber-800'
                  }`}
                >
                  {latestHandover.status}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="bg-slate-900 p-3 rounded border border-slate-800">
                  <span className="text-slate-400">Outgoing Shift Physician:</span>
                  <div className="font-semibold text-white mt-1">{latestHandover.outgoingUserId}</div>
                  <div className="text-[10px] text-slate-500 mt-1">
                    {latestHandover.signedAt ? `Signed Outgoing At: ${new Date(latestHandover.signedAt).toLocaleString()}` : 'Not yet signed outgoing'}
                  </div>
                </div>

                <div className="bg-slate-900 p-3 rounded border border-slate-800">
                  <span className="text-slate-400">Incoming Shift Physician:</span>
                  <div className="font-semibold text-white mt-1">{latestHandover.incomingUserId || 'Unassigned'}</div>
                  <div className="text-[10px] text-slate-500 mt-1">
                    {latestHandover.acknowledgedAt
                      ? `Acknowledged At: ${new Date(latestHandover.acknowledgedAt).toLocaleString()}`
                      : 'Pending Incoming Acknowledgement'}
                  </div>
                </div>
              </div>

              <div className="bg-slate-900 p-4 rounded border border-slate-800 text-xs space-y-2">
                <span className="font-semibold text-slate-300">Unresolved Safety Summary:</span>
                <p className="text-slate-200">{latestHandover.handoverSummary}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  onClick={() => handleGenerateAiNarrative(latestHandover.id)}
                  disabled={actionLoading}
                  className="bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium px-4 py-2 rounded border border-slate-700 transition-all disabled:opacity-50"
                >
                  {actionLoading ? 'Generating AI Summary...' : 'Generate AI Handover Narrative'}
                </button>

                {latestHandover.status !== 'ACKNOWLEDGED_INCOMING' && (
                  <button
                    onClick={() => handleAcknowledgeHandover(latestHandover.id)}
                    disabled={actionLoading}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-5 py-2 rounded transition-all disabled:opacity-50"
                  >
                    Acknowledge Incoming Shift Handover
                  </button>
                )}
              </div>
            </div>
          )}

          {aiNarrative && (
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 space-y-2">
              <span className="text-xs font-semibold text-emerald-400">AI Assistance Summary</span>
              <pre className="text-xs text-slate-300 font-mono bg-slate-900 p-3 rounded border border-slate-800 whitespace-pre-wrap">
                {aiNarrative}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: AUDIT PACKAGE */}
      {activeTab === 'AUDIT_PACKAGE' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-200">Audit Evidence Package & Integrity Checksum</h3>
            <button
              onClick={handleGenerateEvidencePackage}
              disabled={actionLoading || !hospitalId}
              className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-4 py-2 rounded transition-all disabled:opacity-50"
            >
              {actionLoading ? 'Generating Package...' : 'Generate SHA-256 Audit Package'}
            </button>
          </div>

          {evidencePkg ? (
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-900 pb-3">
                <span className="text-xs font-bold text-emerald-400">PACKAGE ID: {evidencePkg.id}</span>
                <span className="text-xs text-amber-400 bg-amber-950 border border-amber-800 px-3 py-1 rounded font-bold">
                  {evidencePkg.governanceReviewStatus || 'READY_FOR_REVIEW'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="bg-slate-900 p-3 rounded border border-slate-800">
                  <span className="text-slate-400">SHA-256 Checksum:</span>
                  <div className="font-mono text-[11px] text-emerald-300 break-all mt-1">{evidencePkg.checksumSha256}</div>
                </div>
                <div className="bg-slate-900 p-3 rounded border border-slate-800">
                  <span className="text-slate-400">Evidence Item Count:</span>
                  <div className="text-lg font-bold text-white mt-1">{evidencePkg.itemCount} Items</div>
                </div>
              </div>

              {governanceStatusMap && (
                <div className="bg-slate-900 p-4 rounded border border-slate-800 space-y-2">
                  <span className="text-xs font-semibold text-slate-300">Human Governance Gates Status (Unmodified):</span>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400 font-mono">
                    {Object.entries(governanceStatusMap).map(([key, val]) => (
                      <div key={key}>
                        {key}: {String(val)}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-8 text-xs text-slate-500 bg-slate-950 rounded-lg border border-slate-800">
              Click &quot;Generate SHA-256 Audit Package&quot; to inspect structured PHI-minimized audit metadata and SHA-256 checksum.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
