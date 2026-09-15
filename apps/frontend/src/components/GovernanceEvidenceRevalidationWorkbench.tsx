'use client';

import React, { useState, useEffect } from 'react';

export interface ChangeEvent {
  id: string;
  hospitalId: string;
  gateKey: string;
  packageId?: string | null;
  changeType: string;
  severity: string;
  status: string;
  detectedBy: string;
  createdAt: string;
}

export interface SafetyFreeze {
  id: string;
  hospitalId: string;
  freezeScope: string;
  affectedGateKey?: string | null;
  reason: string;
  severity: string;
  isFrozen: boolean;
  frozenBy: string;
  frozenAt: string;
}

export function GovernanceEvidenceRevalidationWorkbench({ hospitalId = 'hosp-001' }: { hospitalId?: string }) {
  const [changeEvents, setChangeEvents] = useState<ChangeEvent[]>([]);
  const [activeFreezes, setActiveFreezes] = useState<SafetyFreeze[]>([]);
  const [readinessImpact, setReadinessImpact] = useState<any | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [revalidatingGate, setRevalidatingGate] = useState<string | null>(null);
  const [revalRationale, setRevalRationale] = useState<string>('');
  const [selectedFreezeId, setSelectedFreezeId] = useState<string | null>(null);
  const [freezeRationale, setFreezeRationale] = useState<string>('');

  useEffect(() => {
    fetchData();
  }, [hospitalId]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [resChanges, resFreezes, resImpact] = await Promise.all([
        fetch('/api/v1/governance-revalidation/changes', {
          headers: { 'x-user-id': 'admin-1', 'x-user-role': 'HOSPITAL_ADMIN', 'x-hospital-id': hospitalId },
        }),
        fetch('/api/v1/governance-revalidation/freezes', {
          headers: { 'x-user-id': 'admin-1', 'x-user-role': 'HOSPITAL_ADMIN', 'x-hospital-id': hospitalId },
        }),
        fetch('/api/v1/governance-revalidation/readiness-impact', {
          headers: { 'x-user-id': 'admin-1', 'x-user-role': 'HOSPITAL_ADMIN', 'x-hospital-id': hospitalId },
        }),
      ]);

      if (resChanges.ok) setChangeEvents(await resChanges.json());
      if (resFreezes.ok) setActiveFreezes(await resFreezes.json());
      if (resImpact.ok) setReadinessImpact(await resImpact.json());
    } catch {
      // Fallback synthetic state
      setChangeEvents([]);
      setActiveFreezes([]);
      setReadinessImpact({
        readinessImpactState: 'GATES_INCOMPLETE',
        isFrozen: false,
        activeFreezeCount: 0,
        activeChangeCount: 0,
        revalidationRequiredCount: 0,
        disclaimer: 'Automated change detection and safety freeze do not constitute governance approval.',
        pilotState: 'PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleTriggerDetect = async () => {
    try {
      await fetch('/api/v1/governance-revalidation/detect', {
        method: 'POST',
        headers: { 'x-user-id': 'admin-1', 'x-user-role': 'HOSPITAL_ADMIN', 'x-hospital-id': hospitalId },
      });
      await fetchData();
    } catch (err) {
      console.error('Detection failed:', err);
    }
  };

  const handleRevalidate = async (gateKey: string) => {
    if (!revalRationale.trim()) return;
    try {
      await fetch(`/api/v1/governance-revalidation/gates/${gateKey}/revalidate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': 'admin-1',
          'x-user-role': 'HOSPITAL_ADMIN',
          'x-hospital-id': hospitalId,
        },
        body: JSON.stringify({ rationale: revalRationale }),
      });
      setRevalidatingGate(null);
      setRevalRationale('');
      await fetchData();
    } catch (err) {
      console.error('Revalidation failed:', err);
    }
  };

  const handleReleaseFreeze = async (freezeId: string) => {
    if (!freezeRationale.trim()) return;
    try {
      await fetch(`/api/v1/governance-revalidation/freezes/${freezeId}/release`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': 'admin-1',
          'x-user-role': 'HOSPITAL_ADMIN',
          'x-hospital-id': hospitalId,
        },
        body: JSON.stringify({ rationale: freezeRationale }),
      });
      setSelectedFreezeId(null);
      setFreezeRationale('');
      await fetchData();
    } catch (err) {
      console.error('Freeze release failed:', err);
    }
  };

  if (loading) {
    return (
      <div className="p-6 bg-slate-900 text-slate-100 rounded-xl border border-slate-800 animate-pulse space-y-4">
        <div className="h-6 w-72 bg-slate-800 rounded"></div>
        <div className="h-24 bg-slate-800 rounded"></div>
      </div>
    );
  }

  const isFrozen = activeFreezes.some((f) => f.isFrozen);

  return (
    <div className="p-6 bg-slate-900 text-slate-100 rounded-xl border border-slate-800 shadow-xl space-y-6">
      {/* Header */}
      <div className="border-b border-slate-800 pb-4 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <span className={`inline-block w-3 h-3 rounded-full ${isFrozen ? 'bg-rose-500 animate-ping' : 'bg-cyan-500'}`}></span>
            GOVERNANCE EVIDENCE REVALIDATION & SAFETY FREEZE (M36)
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Continuous Change Detection • Scoped Safety Freezes • Server-Side Revalidation Workflow
          </p>
        </div>
        <button
          onClick={handleTriggerDetect}
          className="px-3 py-1.5 bg-cyan-950 hover:bg-cyan-900 border border-cyan-800 text-cyan-300 text-xs rounded transition-colors"
        >
          Scan Evidence Changes
        </button>
      </div>

      {/* Safety Freeze Alert Banner */}
      {isFrozen && (
        <div className="p-4 bg-rose-950/60 border border-rose-800/80 rounded-lg space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-rose-300 tracking-wide flex items-center gap-2">
              ⚠️ FROZEN — AUTHORIZED HUMAN REVALIDATION REQUIRED
            </span>
            <span className="px-2 py-0.5 bg-rose-900/50 text-rose-200 text-[10px] font-mono rounded">
              CRITICAL SAFETY FREEZE
            </span>
          </div>
          <p className="text-xs text-rose-200/80">
            {activeFreezes[0]?.reason || 'Critical governance evidence integrity failure detected.'}
          </p>
          <div className="pt-2 flex items-center justify-end">
            <button
              onClick={() => setSelectedFreezeId(activeFreezes[0].id)}
              className="px-3 py-1 bg-rose-900 hover:bg-rose-800 text-white text-xs font-semibold rounded shadow transition-colors"
            >
              Release Safety Freeze (Authorized)
            </button>
          </div>
        </div>
      )}

      {/* Freeze Release Rationale Modal / Form */}
      {selectedFreezeId && (
        <div className="p-4 bg-slate-950 border border-rose-900/60 rounded-lg space-y-3">
          <h3 className="text-xs font-bold text-rose-400">Authorized Human Safety Freeze Release Rationale</h3>
          <textarea
            value={freezeRationale}
            onChange={(e) => setFreezeRationale(e.target.value)}
            placeholder="Enter mandatory explicit rationale for releasing safety freeze following revalidation..."
            className="w-full h-20 p-2 bg-slate-900 border border-slate-800 rounded text-xs text-slate-200 focus:outline-none focus:border-rose-600"
          />
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setSelectedFreezeId(null)}
              className="px-3 py-1 bg-slate-800 text-slate-400 text-xs rounded"
            >
              Cancel
            </button>
            <button
              onClick={() => handleReleaseFreeze(selectedFreezeId)}
              disabled={!freezeRationale.trim()}
              className="px-3 py-1 bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold rounded disabled:opacity-50"
            >
              Confirm Release
            </button>
          </div>
        </div>
      )}

      {/* Change Events Table */}
      <div className="space-y-2">
        <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
          Detected Governance Evidence Changes ({changeEvents.length})
        </h3>
        {changeEvents.length === 0 ? (
          <div className="p-4 bg-slate-950/40 border border-slate-800/60 rounded text-xs text-slate-500 italic text-center">
            No active governance evidence change events or checksum mismatches detected.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/50">
                  <th className="py-2.5 px-3">Gate</th>
                  <th className="py-2.5 px-3">Change Type</th>
                  <th className="py-2.5 px-3">Severity</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Detected At</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {changeEvents.map((evt) => (
                  <tr key={evt.id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 px-3 font-semibold text-slate-200">{evt.gateKey}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-cyan-300">{evt.changeType}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          evt.severity === 'CRITICAL'
                            ? 'bg-rose-950 text-rose-400 border border-rose-800'
                            : 'bg-amber-950 text-amber-400 border border-amber-800'
                        }`}
                      >
                        {evt.severity}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-400">{evt.status}</td>
                    <td className="py-2.5 px-3 text-slate-500 text-[10px]">
                      {new Date(evt.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        onClick={() => setRevalidatingGate(evt.gateKey)}
                        className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] rounded"
                      >
                        Revalidate Gate
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Gate Revalidation Modal / Form */}
      {revalidatingGate && (
        <div className="p-4 bg-slate-950 border border-cyan-900/60 rounded-lg space-y-3">
          <h3 className="text-xs font-bold text-cyan-400">Revalidate Governance Gate: {revalidatingGate}</h3>
          <textarea
            value={revalRationale}
            onChange={(e) => setRevalRationale(e.target.value)}
            placeholder="Enter mandatory explicit rationale for server-side gate revalidation..."
            className="w-full h-20 p-2 bg-slate-900 border border-slate-800 rounded text-xs text-slate-200 focus:outline-none focus:border-cyan-600"
          />
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setRevalidatingGate(null)}
              className="px-3 py-1 bg-slate-800 text-slate-400 text-xs rounded"
            >
              Cancel
            </button>
            <button
              onClick={() => handleRevalidate(revalidatingGate)}
              disabled={!revalRationale.trim()}
              className="px-3 py-1 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold rounded disabled:opacity-50"
            >
              Confirm Revalidation
            </button>
          </div>
        </div>
      )}

      {/* Policy Disclaimer */}
      <div className="p-3 bg-blue-950/40 border border-blue-800/40 rounded-lg text-xs text-blue-300">
        <strong className="text-blue-200">Governance Safety Notice:</strong>{' '}
        {readinessImpact?.disclaimer || 'Automated change detection and safety freeze do not constitute governance approval or rejection.'}
      </div>
    </div>
  );
}
