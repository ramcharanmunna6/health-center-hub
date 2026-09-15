'use client';

import React, { useState } from 'react';

export function SafetyIncidentRemediationDashboard() {
  const [hospitalId, setHospitalId] = useState('hosp-1');
  const [activeTab, setActiveTab] = useState<'INCIDENTS' | 'HANDOVER' | 'AUDIT_PACKAGE'>('INCIDENTS');
  const [loading, setLoading] = useState(false);
  const [verificationNotes, setVerificationNotes] = useState('');
  const [aiNarrative, setAiNarrative] = useState<string | null>(null);
  const [evidencePkg, setEvidencePkg] = useState<any>(null);

  // Demo Safety Incidents & Remediation Tasks State
  const [tasks, setTasks] = useState([
    {
      id: 'task-rem-101',
      sourceType: 'RISK_DETERIORATION',
      title: 'NEWS2 Severe Hypotension Alert (BP 88 mmHg)',
      description: 'Patient John Doe vital telemetry alert: SBP 88 mmHg. Urgent fluid order review required.',
      riskCategory: 'CRITICAL',
      assignedRole: 'DOCTOR',
      status: 'AWAITING_VERIFICATION',
      dueDate: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
      isOverdue: false,
      completedBy: 'nurse-sarah',
    },
    {
      id: 'task-rem-102',
      sourceType: 'CDS_ALERT',
      title: 'Beta-Blocker + Bradycardia Drug Interaction',
      description: 'Potentially dangerous drug-vital interaction: Metoprolol prescribed with HR 42 bpm.',
      riskCategory: 'HIGH',
      assignedRole: 'DOCTOR',
      status: 'IN_PROGRESS',
      dueDate: new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString(),
      isOverdue: false,
    },
    {
      id: 'task-rem-103',
      sourceType: 'ADVERSE_EVENT',
      title: 'Reported Mild Allergic Rash Post-Antibiotic',
      description: 'Patient reported mild localized rash following Amoxicillin dose.',
      riskCategory: 'MEDIUM',
      assignedRole: 'HOSPITAL_STAFF',
      status: 'ACKNOWLEDGED',
      dueDate: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
      isOverdue: false,
    },
  ]);

  // Demo Shift Handover State
  const [handover, setHandover] = useState({
    id: 'handover-m31-01',
    shiftType: 'DAY_TO_NIGHT',
    outgoingUser: 'Dr. Alice Vance (Outgoing Charge Physician)',
    incomingUser: 'Dr. Marcus Brody (Incoming Night Physician)',
    summary: '3 active safety remediation tasks pending. 1 Critical hypotension alert awaiting clinician verification.',
    status: 'SIGNED_OUTGOING',
    signedAt: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
    acknowledgedAt: null as string | null,
  });

  const handleStatusTransition = (taskId: string, targetStatus: string) => {
    setLoading(true);
    setTimeout(() => {
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id === taskId) {
            return {
              ...t,
              status: targetStatus,
              verifiedBy: targetStatus === 'VERIFIED' ? 'Dr. Alice Vance' : (t as any).verifiedBy,
              verifiedAt: targetStatus === 'VERIFIED' ? new Date().toISOString() : (t as any).verifiedAt,
            };
          }
          return t;
        })
      );
      setLoading(false);
      setVerificationNotes('');
    }, 500);
  };

  const handleAcknowledgeHandover = () => {
    setLoading(true);
    setTimeout(() => {
      setHandover((prev) => ({
        ...prev,
        status: 'ACKNOWLEDGED_INCOMING',
        acknowledgedAt: new Date().toISOString(),
      }));
      setLoading(false);
    }, 600);
  };

  const handleGenerateAiNarrative = () => {
    setLoading(true);
    setTimeout(() => {
      setAiNarrative(
        `[AI-GENERATED — HUMAN REVIEW REQUIRED] Outgoing shift handover summary for Hospital ${hospitalId}: ${handover.summary}. Outgoing shift signed by Dr. Alice Vance. 1 critical safety task awaiting clinician verification. [REQUIRES HUMAN CLINICIAN REVIEW]`
      );
      setLoading(false);
    }, 700);
  };

  const handleGenerateEvidencePackage = () => {
    setLoading(true);
    setTimeout(() => {
      setEvidencePkg({
        packageId: 'audit-pkg-m31-99',
        hospitalId,
        packageVersion: '1.0.0',
        generatedAt: new Date().toISOString(),
        itemCount: tasks.length + 1,
        checksumSha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        governanceStatus: {
          EXECUTIVE_SPONSOR: 'NOT_VERIFIED',
          LEGAL_DSA_DPA: 'NOT_VERIFIED',
          DPO_PRIVACY: 'NOT_VERIFIED',
          CLINICAL_GOVERNANCE: 'NOT_VERIFIED',
          DBA_BACKUP_RECOVERY: 'NOT_VERIFIED',
          pilotStatus: 'PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline',
        },
      });
      setLoading(false);
    }, 600);
  };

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
          <select
            value={hospitalId}
            onChange={(e) => setHospitalId(e.target.value)}
            className="bg-slate-800 border border-slate-700 text-xs text-white rounded-md px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="hosp-1">General Hospital Alpha (hosp-1)</option>
            <option value="hosp-2">St. Jude Medical Center (hosp-2)</option>
          </select>
        </div>
      </div>

      {/* KPI Banners */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-slate-950 border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400 font-medium">Open Remediation Tasks</div>
          <div className="text-2xl font-black text-white mt-1">{tasks.filter((t) => t.status !== 'RESOLVED').length}</div>
          <div className="text-[10px] text-slate-500 mt-1">Active Remediation Lifecycle</div>
        </div>

        <div className="bg-rose-950/40 border border-rose-800/40 rounded-lg p-4">
          <div className="text-xs text-rose-300 font-medium">Critical Incidents</div>
          <div className="text-2xl font-black text-rose-400 mt-1">
            {tasks.filter((t) => t.riskCategory === 'CRITICAL' && t.status !== 'RESOLVED').length}
          </div>
          <div className="text-[10px] text-rose-400/80 mt-1">NEWS2 Deterioration Triggered</div>
        </div>

        <div className="bg-amber-950/40 border border-amber-800/40 rounded-lg p-4">
          <div className="text-xs text-amber-300 font-medium">Awaiting Human Verification</div>
          <div className="text-2xl font-black text-amber-400 mt-1">
            {tasks.filter((t) => t.status === 'AWAITING_VERIFICATION').length}
          </div>
          <div className="text-[10px] text-amber-400/80 mt-1">Clinician Sign-off Required</div>
        </div>

        <div className="bg-emerald-950/40 border border-emerald-800/40 rounded-lg p-4">
          <div className="text-xs text-emerald-300 font-medium">Shift Handover Status</div>
          <div className="text-xs font-bold text-emerald-400 mt-2 truncate">{handover.status}</div>
          <div className="text-[10px] text-emerald-400/80 mt-1">Outgoing Signed by Physician</div>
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
                    Assigned Role: <strong className="text-slate-200">{task.assignedRole}</strong>
                    {(task as any).verifiedBy && <span className="ml-3 text-emerald-400">| Verified by: {(task as any).verifiedBy}</span>}
                  </div>

                  <div className="flex items-center gap-2">
                    {task.status === 'DETECTED' && (
                      <button
                        onClick={() => handleStatusTransition(task.id, 'ACKNOWLEDGED')}
                        disabled={loading}
                        className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold px-3 py-1.5 rounded transition-all"
                      >
                        Acknowledge Task
                      </button>
                    )}
                    {task.status === 'ACKNOWLEDGED' && (
                      <button
                        onClick={() => handleStatusTransition(task.id, 'IN_PROGRESS')}
                        disabled={loading}
                        className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-3 py-1.5 rounded transition-all"
                      >
                        Start Remediation
                      </button>
                    )}
                    {task.status === 'IN_PROGRESS' && (
                      <button
                        onClick={() => handleStatusTransition(task.id, 'AWAITING_VERIFICATION')}
                        disabled={loading}
                        className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-3 py-1.5 rounded transition-all"
                      >
                        Submit for Verification
                      </button>
                    )}
                    {task.status === 'AWAITING_VERIFICATION' && (
                      <button
                        onClick={() => handleStatusTransition(task.id, 'VERIFIED')}
                        disabled={loading}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-4 py-1.5 rounded transition-all"
                      >
                        Clinician Verify Sign-Off
                      </button>
                    )}
                    {task.status === 'VERIFIED' && (
                      <button
                        onClick={() => handleStatusTransition(task.id, 'RESOLVED')}
                        disabled={loading}
                        className="bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold px-3 py-1.5 rounded transition-all"
                      >
                        Mark Resolved
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB CONTENT: SHIFT HANDOVER */}
      {activeTab === 'HANDOVER' && (
        <div className="space-y-6">
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-900 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">Clinical Shift Handover Record</h3>
                <p className="text-xs text-slate-400 mt-0.5">Shift Type: {handover.shiftType}</p>
              </div>
              <span
                className={`px-3 py-1 rounded text-xs font-bold ${
                  handover.status === 'ACKNOWLEDGED_INCOMING'
                    ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                    : 'bg-amber-950 text-amber-400 border border-amber-800'
                }`}
              >
                {handover.status}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="bg-slate-900 p-3 rounded border border-slate-800">
                <span className="text-slate-400">Outgoing Shift Physician:</span>
                <div className="font-semibold text-white mt-1">{handover.outgoingUser}</div>
                <div className="text-[10px] text-slate-500 mt-1">Signed Outgoing At: {handover.signedAt}</div>
              </div>

              <div className="bg-slate-900 p-3 rounded border border-slate-800">
                <span className="text-slate-400">Incoming Shift Physician:</span>
                <div className="font-semibold text-white mt-1">{handover.incomingUser}</div>
                <div className="text-[10px] text-slate-500 mt-1">
                  {handover.acknowledgedAt ? `Acknowledged At: ${handover.acknowledgedAt}` : 'Pending Incoming Acknowledgement'}
                </div>
              </div>
            </div>

            <div className="bg-slate-900 p-4 rounded border border-slate-800 text-xs space-y-2">
              <span className="font-semibold text-slate-300">Unresolved Safety Summary:</span>
              <p className="text-slate-200">{handover.summary}</p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                onClick={handleGenerateAiNarrative}
                disabled={loading}
                className="bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium px-4 py-2 rounded border border-slate-700 transition-all disabled:opacity-50"
              >
                {loading ? 'Generating AI Summary...' : 'Generate AI Handover Narrative'}
              </button>

              {handover.status !== 'ACKNOWLEDGED_INCOMING' && (
                <button
                  onClick={handleAcknowledgeHandover}
                  disabled={loading}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-5 py-2 rounded transition-all"
                >
                  Acknowledge Incoming Shift Handover
                </button>
              )}
            </div>
          </div>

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
              disabled={loading}
              className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold px-4 py-2 rounded transition-all disabled:opacity-50"
            >
              {loading ? 'Generating Package...' : 'Generate SHA-256 Audit Package'}
            </button>
          </div>

          {evidencePkg ? (
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-900 pb-3">
                <span className="text-xs font-bold text-emerald-400">PACKAGE ID: {evidencePkg.packageId}</span>
                <span className="text-xs text-amber-400 bg-amber-950 border border-amber-800 px-3 py-1 rounded font-bold">
                  {evidencePkg.governanceStatus.governanceReviewStatus || 'READY_FOR_REVIEW'}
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

              <div className="bg-slate-900 p-4 rounded border border-slate-800 space-y-2">
                <span className="text-xs font-semibold text-slate-300">Human Governance Gates Status (Unmodified):</span>
                <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400 font-mono">
                  <div>EXECUTIVE_SPONSOR: NOT_VERIFIED</div>
                  <div>LEGAL_DSA_DPA: NOT_VERIFIED</div>
                  <div>DPO_PRIVACY: NOT_VERIFIED</div>
                  <div>CLINICAL_GOVERNANCE: NOT_VERIFIED</div>
                  <div>DBA_BACKUP_RECOVERY: NOT_VERIFIED</div>
                </div>
              </div>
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
