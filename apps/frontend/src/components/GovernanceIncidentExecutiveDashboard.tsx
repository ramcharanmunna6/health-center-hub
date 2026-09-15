'use client';

import React, { useState, useEffect } from 'react';

export interface GovernanceIncidentItem {
  id: string;
  hospitalId: string;
  gateKey: string;
  sourceEventId?: string | null;
  title: string;
  category: string;
  severity: string;
  status: string;
  assignedOwnerId?: string | null;
  assignedOwnerRole?: string | null;
  acknowledgedBy?: string | null;
  acknowledgedAt?: string | null;
  isOverdue: boolean;
  isEscalated: boolean;
  escalationLevel: number;
  slaDueAt: string;
  resolutionSummary?: string | null;
  createdAt: string;
}

export interface DashboardData {
  hospitalId: string;
  executiveOverview: {
    openIncidentsCount: number;
    criticalIncidentsCount: number;
    highIncidentsCount: number;
    overdueIncidentsCount: number;
    activeFreezesCount: number;
  };
  fiveGateStatus: Record<string, { gateKey: string; openIncidentCount: number; hasCriticalIncident: boolean; isFrozen: boolean }>;
  incidents: GovernanceIncidentItem[];
  disclaimer: string;
  pilotState: string;
  retrievedAt: string;
}

export function GovernanceIncidentExecutiveDashboard({ hospitalId = 'hosp-001' }: { hospitalId?: string }) {
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedIncident, setSelectedIncident] = useState<GovernanceIncidentItem | null>(null);
  const [actionType, setActionType] = useState<'acknowledge' | 'assign' | 'resolve' | 'close' | null>(null);
  const [actionInput, setActionInput] = useState<string>('');
  const [assignRole, setAssignRole] = useState<string>('HOSPITAL_ADMIN');

  useEffect(() => {
    fetchDashboard();
  }, [hospitalId]);

  const fetchDashboard = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/governance-incidents/dashboard', {
        headers: { 'x-user-id': 'admin-1', 'x-user-role': 'HOSPITAL_ADMIN', 'x-hospital-id': hospitalId },
      });
      if (res.ok) {
        setDashboardData(await res.json());
      } else {
        setDashboardData(getSyntheticBaseline(hospitalId));
      }
    } catch {
      setDashboardData(getSyntheticBaseline(hospitalId));
    } finally {
      setLoading(false);
    }
  };

  const getSyntheticBaseline = (hId: string): DashboardData => ({
    hospitalId: hId,
    executiveOverview: {
      openIncidentsCount: 0,
      criticalIncidentsCount: 0,
      highIncidentsCount: 0,
      overdueIncidentsCount: 0,
      activeFreezesCount: 0,
    },
    fiveGateStatus: {
      EXECUTIVE_SPONSOR: { gateKey: 'EXECUTIVE_SPONSOR', openIncidentCount: 0, hasCriticalIncident: false, isFrozen: false },
      LEGAL_DSA_DPA: { gateKey: 'LEGAL_DSA_DPA', openIncidentCount: 0, hasCriticalIncident: false, isFrozen: false },
      DPO_PRIVACY: { gateKey: 'DPO_PRIVACY', openIncidentCount: 0, hasCriticalIncident: false, isFrozen: false },
      CLINICAL_GOVERNANCE: { gateKey: 'CLINICAL_GOVERNANCE', openIncidentCount: 0, hasCriticalIncident: false, isFrozen: false },
      DBA_BACKUP_RECOVERY: { gateKey: 'DBA_BACKUP_RECOVERY', openIncidentCount: 0, hasCriticalIncident: false, isFrozen: false },
    },
    incidents: [],
    disclaimer: 'Operational incident status does not constitute governance approval. Safety freezes remain controlled by M36.',
    pilotState: 'PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline',
    retrievedAt: new Date().toISOString(),
  });

  const handleExecuteAction = async () => {
    if (!selectedIncident || !actionType) return;
    try {
      const incId = selectedIncident.id;
      let url = `/api/v1/governance-incidents/${incId}/${actionType}`;
      let method = 'POST';
      let body: any = {};

      if (actionType === 'acknowledge') {
        method = 'PATCH';
      } else if (actionType === 'assign') {
        method = 'PATCH';
        body = { ownerId: actionInput || 'admin-1', ownerRole: assignRole };
      } else if (actionType === 'resolve') {
        body = { resolutionSummary: actionInput };
      } else if (actionType === 'close') {
        body = { closureNotes: actionInput || 'Resolved and verified' };
      }

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': 'admin-1',
          'x-user-role': 'HOSPITAL_ADMIN',
          'x-hospital-id': hospitalId,
        },
        body: Object.keys(body).length ? JSON.stringify(body) : undefined,
      });

      if (!res.ok) {
        const err = await res.json();
        alert(err.message || 'Operation failed');
      } else {
        setSelectedIncident(null);
        setActionType(null);
        setActionInput('');
        await fetchDashboard();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to execute operation');
    }
  };

  if (loading) {
    return (
      <div className="p-6 bg-slate-900 text-slate-100 rounded-xl border border-slate-800 animate-pulse space-y-4">
        <div className="h-6 w-80 bg-slate-800 rounded"></div>
        <div className="grid grid-cols-4 gap-4">
          <div className="h-20 bg-slate-800 rounded"></div>
          <div className="h-20 bg-slate-800 rounded"></div>
          <div className="h-20 bg-slate-800 rounded"></div>
          <div className="h-20 bg-slate-800 rounded"></div>
        </div>
      </div>
    );
  }

  const overview = dashboardData?.executiveOverview;

  return (
    <div className="p-6 bg-slate-900 text-slate-100 rounded-xl border border-slate-800 shadow-xl space-y-6">
      {/* Header */}
      <div className="border-b border-slate-800 pb-4 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <span className="inline-block w-3 h-3 rounded-full bg-rose-500"></span>
            GOVERNANCE INCIDENT RESPONSE & EXECUTIVE DASHBOARD (M37)
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Operational Response • SLA Escalation • Role Assignment • Server-Side Closure Verification
          </p>
        </div>
        <div className="text-right">
          <span className="px-3 py-1 bg-rose-500/10 text-rose-400 border border-rose-500/20 text-xs font-semibold rounded-full">
            {overview?.openIncidentsCount || 0} Open Incidents
          </span>
          <p className="text-[10px] text-slate-500 mt-1">{dashboardData?.pilotState}</p>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 bg-slate-950/70 border border-slate-800 rounded-lg">
          <span className="text-slate-400 text-xs block">Open Incidents</span>
          <strong className="text-2xl font-bold text-white">{overview?.openIncidentsCount || 0}</strong>
        </div>
        <div className="p-4 bg-slate-950/70 border border-slate-800 rounded-lg">
          <span className="text-slate-400 text-xs block">Critical Severity</span>
          <strong className="text-2xl font-bold text-rose-400">{overview?.criticalIncidentsCount || 0}</strong>
        </div>
        <div className="p-4 bg-slate-950/70 border border-slate-800 rounded-lg">
          <span className="text-slate-400 text-xs block">SLA Overdue</span>
          <strong className="text-2xl font-bold text-amber-400">{overview?.overdueIncidentsCount || 0}</strong>
        </div>
        <div className="p-4 bg-slate-950/70 border border-slate-800 rounded-lg">
          <span className="text-slate-400 text-xs block">Active Safety Freezes</span>
          <strong className="text-2xl font-bold text-purple-400">{overview?.activeFreezesCount || 0}</strong>
        </div>
      </div>

      {/* 5-Gate Governance Incident Summary */}
      <div className="space-y-2">
        <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">Five Governance Gates Incident Status</h3>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          {Object.entries(dashboardData?.fiveGateStatus || {}).map(([key, gate]) => (
            <div key={key} className="p-3 bg-slate-950/50 border border-slate-800 rounded-lg text-xs space-y-1">
              <span className="font-bold text-slate-200 block truncate">{key}</span>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Open:</span>
                <strong className={gate.openIncidentCount > 0 ? 'text-amber-400' : 'text-slate-400'}>
                  {gate.openIncidentCount}
                </strong>
              </div>
              {gate.isFrozen && (
                <span className="inline-block px-1.5 py-0.5 bg-rose-950 text-rose-300 border border-rose-800 text-[10px] rounded font-bold">
                  FROZEN
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Incidents List */}
      <div className="space-y-2">
        <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">Active Governance Incidents</h3>
        {dashboardData?.incidents.length === 0 ? (
          <div className="p-4 bg-slate-950/40 border border-slate-800/60 rounded text-xs text-slate-500 italic text-center">
            No active governance incidents recorded. System operating within normal parameters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/50">
                  <th className="py-2.5 px-3">Gate</th>
                  <th className="py-2.5 px-3">Title / Category</th>
                  <th className="py-2.5 px-3">Severity</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Assigned Owner</th>
                  <th className="py-2.5 px-3">SLA Due</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {dashboardData?.incidents.map((inc) => (
                  <tr key={inc.id} className="hover:bg-slate-800/30">
                    <td className="py-2.5 px-3 font-semibold text-slate-200">{inc.gateKey}</td>
                    <td className="py-2.5 px-3">
                      <span className="font-semibold text-slate-100 block">{inc.title}</span>
                      <span className="text-[10px] text-slate-500 font-mono">{inc.category}</span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          inc.severity === 'CRITICAL'
                            ? 'bg-rose-950 text-rose-400 border border-rose-800'
                            : 'bg-amber-950 text-amber-400 border border-amber-800'
                        }`}
                      >
                        {inc.severity}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-cyan-300">{inc.status}</td>
                    <td className="py-2.5 px-3 text-slate-400">
                      {inc.assignedOwnerId ? `${inc.assignedOwnerId} (${inc.assignedOwnerRole})` : <em className="text-slate-600">Unassigned</em>}
                    </td>
                    <td className="py-2.5 px-3 text-slate-400 text-[10px]">
                      {new Date(inc.slaDueAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right space-x-1">
                      {inc.status === 'OPEN' && (
                        <button
                          onClick={() => { setSelectedIncident(inc); setActionType('acknowledge'); }}
                          className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] rounded"
                        >
                          Ack
                        </button>
                      )}
                      <button
                        onClick={() => { setSelectedIncident(inc); setActionType('assign'); }}
                        className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] rounded"
                      >
                        Assign
                      </button>
                      <button
                        onClick={() => { setSelectedIncident(inc); setActionType('resolve'); }}
                        className="px-2 py-1 bg-cyan-950 hover:bg-cyan-900 border border-cyan-800 text-cyan-300 text-[10px] rounded"
                      >
                        Resolve
                      </button>
                      <button
                        onClick={() => { setSelectedIncident(inc); setActionType('close'); }}
                        className="px-2 py-1 bg-emerald-950 hover:bg-emerald-900 border border-emerald-800 text-emerald-300 text-[10px] rounded"
                      >
                        Close
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Action Modal */}
      {selectedIncident && actionType && (
        <div className="p-4 bg-slate-950 border border-slate-800 rounded-lg space-y-3">
          <h3 className="text-xs font-bold text-cyan-400 uppercase">
            Execute Action [{actionType}] for Incident: {selectedIncident.id}
          </h3>
          {actionType === 'assign' && (
            <div className="space-y-2">
              <input
                type="text"
                value={actionInput}
                onChange={(e) => setActionInput(e.target.value)}
                placeholder="Owner User ID (e.g. exec-1, legal-1, dpo-1)..."
                className="w-full p-2 bg-slate-900 border border-slate-800 rounded text-xs text-slate-200"
              />
              <select
                value={assignRole}
                onChange={(e) => setAssignRole(e.target.value)}
                className="w-full p-2 bg-slate-900 border border-slate-800 rounded text-xs text-slate-200"
              >
                <option value="EXECUTIVE_SPONSOR">EXECUTIVE_SPONSOR</option>
                <option value="LEGAL_OFFICER">LEGAL_OFFICER</option>
                <option value="DPO_OFFICER">DPO_OFFICER</option>
                <option value="CLINICAL_GOVERNANCE_OFFICER">CLINICAL_GOVERNANCE_OFFICER</option>
                <option value="DBA_OFFICER">DBA_OFFICER</option>
                <option value="HOSPITAL_ADMIN">HOSPITAL_ADMIN</option>
              </select>
            </div>
          )}

          {(actionType === 'resolve' || actionType === 'close') && (
            <textarea
              value={actionInput}
              onChange={(e) => setActionInput(e.target.value)}
              placeholder={`Enter explicit rationale for ${actionType} action...`}
              className="w-full h-20 p-2 bg-slate-900 border border-slate-800 rounded text-xs text-slate-200"
            />
          )}

          <div className="flex justify-end gap-2">
            <button onClick={() => { setSelectedIncident(null); setActionType(null); }} className="px-3 py-1 bg-slate-800 text-slate-400 text-xs rounded">
              Cancel
            </button>
            <button onClick={handleExecuteAction} className="px-3 py-1 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold rounded">
              Confirm Action
            </button>
          </div>
        </div>
      )}

      {/* Policy Disclaimer */}
      <div className="p-3 bg-blue-950/40 border border-blue-800/40 rounded-lg text-xs text-blue-300">
        <strong className="text-blue-200">Governance Safety Notice:</strong>{' '}
        {dashboardData?.disclaimer}
      </div>
    </div>
  );
}
