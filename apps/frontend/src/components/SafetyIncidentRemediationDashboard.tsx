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
    <div className="bg-white border border-slate-200 rounded-xl p-6 text-slate-900 shadow-sm space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
              Safety Remediation
            </span>
            <span className="text-xs text-slate-500">Closed-Loop Incident Remediation &amp; Handover Protocol</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
            Closed-Loop Clinical Safety &amp; Shift Handover Dashboard
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-medium text-slate-600">Hospital Scope:</label>
          <input
            type="text"
            value={hospitalId}
            onChange={(e) => setHospitalId(e.target.value)}
            readOnly={Boolean(propHospitalId || authHospitalId)}
            placeholder="Enter hospital ID"
            className="bg-white border border-slate-300 text-xs text-slate-900 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
          <button
            onClick={loadDashboard}
            disabled={loading || !hospitalId}
            className="bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 px-3 py-1.5 rounded-lg border border-slate-300 disabled:opacity-50"
          >
            {loading ? 'Loading...' : 'Refresh'}
          </button>
        </div>
      </div>

      {!hospitalId && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-xs text-amber-800">
          No hospital scope is assigned to the current session. Provide a hospital ID to load safety remediation records.
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-lg p-4 flex items-center justify-between text-xs text-rose-800">
          <span>{error}</span>
          <button
            onClick={loadDashboard}
            className="bg-rose-700 hover:bg-rose-800 text-white px-3 py-1 rounded-md font-semibold"
          >
            Retry
          </button>
        </div>
      )}

      {actionError && (
        <div className="bg-rose-50 border border-rose-200 rounded-lg p-3 text-xs text-rose-800">
          {actionError}
        </div>
      )}

      {/* KPI Banners */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-600 font-medium">Open Remediation Tasks</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {loading ? '...' : tasks.filter((t) => t.status !== 'RESOLVED').length}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Active Remediation Lifecycle</div>
        </div>

        <div className="bg-rose-50/70 border border-rose-200 rounded-lg p-4">
          <div className="text-xs text-rose-800 font-medium">Critical Incidents</div>
          <div className="text-2xl font-bold text-rose-700 mt-1">
            {loading ? '...' : tasks.filter((t) => t.riskCategory === 'CRITICAL' && t.status !== 'RESOLVED').length}
          </div>
          <div className="text-[11px] text-rose-700/80 mt-1">NEWS2 Deterioration Triggered</div>
        </div>

        <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-4">
          <div className="text-xs text-amber-800 font-medium">Awaiting Human Verification</div>
          <div className="text-2xl font-bold text-amber-700 mt-1">
            {loading ? '...' : tasks.filter((t) => t.status === 'AWAITING_VERIFICATION').length}
          </div>
          <div className="text-[11px] text-amber-700/80 mt-1">Clinician Sign-off Required</div>
        </div>

        <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg p-4">
          <div className="text-xs text-emerald-800 font-medium">Shift Handover Status</div>
          <div className="text-xs font-bold text-emerald-800 mt-2 truncate">
            {loading ? '...' : latestHandover ? latestHandover.status : 'NO_HANDOVER_RECORDED'}
          </div>
          <div className="text-[11px] text-emerald-700/80 mt-1">
            {latestHandover ? `Shift: ${latestHandover.shiftType}` : 'Pending outgoing handover'}
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-200 gap-4 sm:gap-6 text-xs sm:text-sm font-medium overflow-x-auto">
        <button
          onClick={() => setActiveTab('INCIDENTS')}
          className={`pb-3 transition-colors border-b-2 shrink-0 ${
            activeTab === 'INCIDENTS' ? 'border-emerald-700 text-emerald-800 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          Safety Incident Remediation Queue
        </button>
        <button
          onClick={() => setActiveTab('HANDOVER')}
          className={`pb-3 transition-colors border-b-2 shrink-0 ${
            activeTab === 'HANDOVER' ? 'border-emerald-700 text-emerald-800 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          Clinical Shift Handover
        </button>
        <button
          onClick={() => setActiveTab('AUDIT_PACKAGE')}
          className={`pb-3 transition-colors border-b-2 shrink-0 ${
            activeTab === 'AUDIT_PACKAGE' ? 'border-emerald-700 text-emerald-800 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          Audit Evidence Package &amp; Checksum
        </button>
      </div>

      {/* TAB CONTENT: INCIDENTS */}
      {activeTab === 'INCIDENTS' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Active Closed-Loop Remediation Tasks</h3>
            <span className="text-xs text-slate-500">Distinguishes Automated Detection vs Human Action vs Human Verification</span>
          </div>

          {tasks.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
              {loading ? 'Loading safety remediation tasks...' : 'No safety remediation tasks recorded for this hospital.'}
            </div>
          ) : (
            <div className="space-y-4">
              {tasks.map((task) => (
                <div key={task.id} className="bg-slate-50 border border-slate-200 rounded-lg p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded text-[10px] font-semibold ${
                          task.riskCategory === 'CRITICAL'
                            ? 'bg-rose-50 text-rose-800 border border-rose-200'
                            : task.riskCategory === 'HIGH'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}
                      >
                        {task.riskCategory}
                      </span>
                      <span className="text-xs text-slate-500 font-mono">[{task.sourceType}]</span>
                      <h4 className="text-sm font-semibold text-slate-900">{task.title}</h4>
                    </div>
                    <span className="text-xs font-medium px-3 py-1 rounded-md bg-white border border-slate-200 text-slate-700">
                      STATUS: {task.status}
                    </span>
                  </div>

                  <p className="text-xs text-slate-700">{task.description}</p>

                  {/* State Machine Stepper Visualizer */}
                  <div className="bg-white p-3 rounded-lg border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1 text-slate-700 font-medium">
                      <span className="w-2 h-2 rounded-full bg-emerald-600"></span> DETECTED
                    </div>
                    <div className="text-slate-400">&rarr;</div>
                    <div className={`flex items-center gap-1 ${task.status !== 'DETECTED' ? 'text-amber-700 font-medium' : 'text-slate-400'}`}>
                      ACKNOWLEDGED
                    </div>
                    <div className="text-slate-400">&rarr;</div>
                    <div className={`flex items-center gap-1 ${['AWAITING_VERIFICATION', 'VERIFIED', 'RESOLVED'].includes(task.status) ? 'text-slate-900 font-medium' : 'text-slate-400'}`}>
                      IN PROGRESS
                    </div>
                    <div className="text-slate-400">&rarr;</div>
                    <div className={`flex items-center gap-1 ${['VERIFIED', 'RESOLVED'].includes(task.status) ? 'text-emerald-700 font-semibold' : 'text-slate-400'}`}>
                      HUMAN VERIFIED
                    </div>
                    <div className="text-slate-400">&rarr;</div>
                    <div className={`flex items-center gap-1 ${task.status === 'RESOLVED' ? 'text-emerald-700 font-semibold' : 'text-slate-400'}`}>
                      RESOLVED
                    </div>
                  </div>

                  {/* Transition Action Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="text-xs text-slate-600">
                      Assigned Role: <strong className="text-slate-900">{task.assignedRole || 'UNASSIGNED'}</strong>
                      {task.verifiedBy && <span className="ml-3 text-emerald-700">| Verified by: {task.verifiedBy}</span>}
                    </div>

                    <div className="flex items-center gap-2">
                      {task.status === 'DETECTED' && (
                        <button
                          onClick={() => handleStatusTransition(task.id, 'ACKNOWLEDGED')}
                          disabled={actionLoading}
                          className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                        >
                          Acknowledge Task
                        </button>
                      )}
                      {task.status === 'ACKNOWLEDGED' && (
                        <button
                          onClick={() => handleStatusTransition(task.id, 'IN_PROGRESS')}
                          disabled={actionLoading}
                          className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                        >
                          Start Remediation
                        </button>
                      )}
                      {task.status === 'IN_PROGRESS' && (
                        <button
                          onClick={() => handleStatusTransition(task.id, 'AWAITING_VERIFICATION')}
                          disabled={actionLoading}
                          className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                        >
                          Submit for Verification
                        </button>
                      )}
                      {task.status === 'AWAITING_VERIFICATION' && (
                        <button
                          onClick={() => handleStatusTransition(task.id, 'VERIFIED')}
                          disabled={actionLoading}
                          className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold px-4 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                        >
                          Clinician Verify Sign-Off
                        </button>
                      )}
                      {task.status === 'VERIFIED' && (
                        <button
                          onClick={() => handleStatusTransition(task.id, 'RESOLVED')}
                          disabled={actionLoading}
                          className="bg-slate-700 hover:bg-slate-800 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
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
            <div className="text-center py-8 text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
              {loading ? 'Loading clinical shift handover...' : 'No clinical shift handover records found for this hospital.'}
            </div>
          ) : (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Clinical Shift Handover Record</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Shift Type: {latestHandover.shiftType}</p>
                </div>
                <span
                  className={`px-3 py-1 rounded-md text-xs font-semibold ${
                    latestHandover.status === 'ACKNOWLEDGED_INCOMING'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {latestHandover.status}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="bg-white p-3 rounded-lg border border-slate-200">
                  <span className="text-slate-500">Outgoing Shift Physician:</span>
                  <div className="font-semibold text-slate-900 mt-1">{latestHandover.outgoingUserId}</div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {latestHandover.signedAt ? `Signed Outgoing At: ${new Date(latestHandover.signedAt).toLocaleString()}` : 'Not yet signed outgoing'}
                  </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-slate-200">
                  <span className="text-slate-500">Incoming Shift Physician:</span>
                  <div className="font-semibold text-slate-900 mt-1">{latestHandover.incomingUserId || 'Unassigned'}</div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {latestHandover.acknowledgedAt
                      ? `Acknowledged At: ${new Date(latestHandover.acknowledgedAt).toLocaleString()}`
                      : 'Pending Incoming Acknowledgement'}
                  </div>
                </div>
              </div>

              <div className="bg-white p-4 rounded-lg border border-slate-200 text-xs space-y-2">
                <span className="font-semibold text-slate-700">Unresolved Safety Summary:</span>
                <p className="text-slate-800">{latestHandover.handoverSummary}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  onClick={() => handleGenerateAiNarrative(latestHandover.id)}
                  disabled={actionLoading}
                  className="bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium px-4 py-2 rounded-lg border border-slate-300 transition-colors disabled:opacity-50"
                >
                  {actionLoading ? 'Generating AI Summary...' : 'Generate AI Handover Narrative'}
                </button>

                {latestHandover.status !== 'ACKNOWLEDGED_INCOMING' && (
                  <button
                    onClick={() => handleAcknowledgeHandover(latestHandover.id)}
                    disabled={actionLoading}
                    className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold px-5 py-2 rounded-lg transition-colors disabled:opacity-50"
                  >
                    Acknowledge Incoming Shift Handover
                  </button>
                )}
              </div>
            </div>
          )}

          {aiNarrative && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
              <span className="text-xs font-semibold text-emerald-800">AI Assistance Summary</span>
              <pre className="text-xs text-slate-800 font-mono bg-white p-3 rounded-lg border border-slate-200 whitespace-pre-wrap">
                {aiNarrative}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: AUDIT PACKAGE */}
      {activeTab === 'AUDIT_PACKAGE' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-slate-900">Audit Evidence Package &amp; Integrity Checksum</h3>
            <button
              onClick={handleGenerateEvidencePackage}
              disabled={actionLoading || !hospitalId}
              className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors disabled:opacity-50"
            >
              {actionLoading ? 'Generating Package...' : 'Generate SHA-256 Audit Package'}
            </button>
          </div>

          {evidencePkg ? (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <span className="text-xs font-bold text-emerald-800">PACKAGE ID: {evidencePkg.id}</span>
                <span className="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1 rounded-md font-semibold">
                  {evidencePkg.governanceReviewStatus || 'READY_FOR_REVIEW'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="bg-white p-3 rounded-lg border border-slate-200">
                  <span className="text-slate-500">SHA-256 Checksum:</span>
                  <div className="font-mono text-[11px] text-emerald-800 break-all mt-1">{evidencePkg.checksumSha256}</div>
                </div>
                <div className="bg-white p-3 rounded-lg border border-slate-200">
                  <span className="text-slate-500">Evidence Item Count:</span>
                  <div className="text-lg font-bold text-slate-900 mt-1">{evidencePkg.itemCount} Items</div>
                </div>
              </div>

              {governanceStatusMap && (
                <div className="bg-white p-4 rounded-lg border border-slate-200 space-y-2">
                  <span className="text-xs font-semibold text-slate-800">Human Governance Gates Status (Unmodified):</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-600 font-mono">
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
            <div className="text-center py-8 text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
              Click &quot;Generate SHA-256 Audit Package&quot; to inspect structured PHI-minimized audit metadata and SHA-256 checksum.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
