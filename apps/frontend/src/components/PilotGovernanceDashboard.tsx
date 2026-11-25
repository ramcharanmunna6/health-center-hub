import React, { useState, useEffect, useCallback } from 'react';
import { ShieldAlert, ShieldCheck, CheckCircle2, XCircle, Clock, AlertTriangle, FileText, Lock, RefreshCw } from 'lucide-react';
import { apiRequest } from '../lib/api';

export interface GateRecord {
  id?: string;
  gateKey: string;
  name: string;
  category: string;
  status: 'NOT_VERIFIED' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED';
  evidenceRef?: string;
  safeNotes?: string;
  expiresAt?: string;
}

export interface GateEvaluationResponse {
  level: string;
  activationStatus: string;
  eligibleForLevel1: boolean;
  hospitalId: string;
  evaluatedAt: string;
  gates: GateRecord[];
  approvedCount: number;
  totalRequiredGates: number;
  blockers: string[];
  safetyGuarantees: Record<string, string>;
}

export const PilotGovernanceDashboard: React.FC<{ hospitalId: string }> = ({ hospitalId }) => {
  const [evaluation, setEvaluation] = useState<GateEvaluationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadGateEvaluation = useCallback(async () => {
    if (!hospitalId) {
      setEvaluation(null);
      setError('Hospital ID is required to evaluate governance readiness.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest(`/v1/governance/readiness?hospitalId=${encodeURIComponent(hospitalId)}`);
      setEvaluation(data);
    } catch (err: any) {
      setEvaluation(null);
      setError(err?.message || 'Failed to load governance readiness status.');
    } finally {
      setLoading(false);
    }
  }, [hospitalId]);

  useEffect(() => {
    loadGateEvaluation();
  }, [loadGateEvaluation]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'APPROVED':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3 mr-1 text-emerald-600" />
            APPROVED
          </span>
        );
      case 'PENDING':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
            <Clock className="w-3 h-3 mr-1 text-amber-600" />
            PENDING
          </span>
        );
      case 'REJECTED':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 border border-rose-200">
            <XCircle className="w-3 h-3 mr-1 text-rose-600" />
            REJECTED
          </span>
        );
      case 'EXPIRED':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-800 border border-purple-200">
            <AlertTriangle className="w-3 h-3 mr-1 text-purple-600" />
            EXPIRED
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300">
            <Lock className="w-3 h-3 mr-1 text-slate-500" />
            NOT_VERIFIED
          </span>
        );
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-center text-slate-500 text-xs">
        Loading M19 Pilot Governance & Controlled Execution Gate status...
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-rose-200 p-6 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2 text-rose-700 font-semibold text-sm">
            <AlertTriangle className="w-4 h-4" />
            <span>Unable to load governance readiness</span>
          </div>
          <button
            onClick={loadGateEvaluation}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
        <p className="text-xs text-rose-600">{error}</p>
      </div>
    );
  }

  if (!evaluation) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 text-center text-xs text-slate-500">
        No governance readiness evaluation available for this hospital.
      </div>
    );
  }

  const isBlocked = !evaluation.eligibleForLevel1;
  const gates = evaluation.gates || [];

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-6">
      {/* Banner */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            <ShieldAlert className="w-4 h-4 text-amber-600" />
            <span>M19 Controlled Pilot Execution Dashboard</span>
          </div>
          <h2 className="text-xl font-extrabold text-slate-900 mt-1">First-Patient Execution & Governance Gate</h2>
          <div className="flex items-center space-x-2 mt-1 text-xs text-slate-600">
            <span className="font-semibold">Lifecycle State:</span>
            <span className="px-2 py-0.5 bg-amber-100 text-amber-900 rounded font-mono font-bold">
              {evaluation.activationStatus}
            </span>
          </div>
        </div>

        {/* Big Status Badge */}
        <div>
          {isBlocked ? (
            <div className="flex items-center space-x-2 bg-rose-600 text-white px-4 py-2 rounded-lg font-black text-sm tracking-wide shadow-sm">
              <Lock className="w-4 h-4" />
              <span>PILOT ACTIVATION BLOCKED</span>
            </div>
          ) : (
            <div className="flex items-center space-x-2 bg-emerald-600 text-white px-4 py-2 rounded-lg font-black text-sm tracking-wide shadow-sm">
              <ShieldCheck className="w-4 h-4" />
              <span>LEVEL 1 ELIGIBLE</span>
            </div>
          )}
        </div>
      </div>

      {/* Warning Notice */}
      {isBlocked && (
        <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-r-md">
          <div className="flex items-start space-x-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 space-y-1">
              <p className="font-bold">Live Controlled Pilot Activation & First-Patient Execution Blocked</p>
              <p>
                {evaluation.approvedCount} of {evaluation.totalRequiredGates} required stakeholder approvals verified.
                All required gates must be APPROVED prior to controlled pilot activation.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Governance Gate Table */}
      <div className="overflow-x-auto border border-slate-200 rounded-lg">
        <table className="min-w-full divide-y divide-slate-200 text-xs">
          <thead className="bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider">
            <tr>
              <th className="px-4 py-3 text-left">Approval Gate Name</th>
              <th className="px-4 py-3 text-left">Category</th>
              <th className="px-4 py-3 text-center">Current Status</th>
              <th className="px-4 py-3 text-center">Required Status</th>
              <th className="px-4 py-3 text-left">Blocking Reason / Evidence</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white">
            {gates.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  No governance gates returned for hospital {evaluation.hospitalId}.
                </td>
              </tr>
            ) : (
              gates.map((gate) => (
                <tr key={gate.gateKey} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-4 py-3 font-semibold text-slate-900 flex items-center space-x-2">
                    <FileText className="w-3.5 h-3.5 text-slate-400" />
                    <span>{gate.name}</span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{gate.category}</td>
                  <td className="px-4 py-3 text-center">{getStatusBadge(gate.status)}</td>
                  <td className="px-4 py-3 text-center font-mono text-emerald-700 font-bold">APPROVED</td>
                  <td className="px-4 py-3 text-slate-600 max-w-xs truncate">
                    {gate.status !== 'APPROVED' ? (
                      <span className="text-rose-600 font-medium">{gate.safeNotes || gate.evidenceRef || 'Pending verification'}</span>
                    ) : (
                      <span className="text-emerald-600">{gate.evidenceRef || 'Verified'}</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Safety Summary Footer */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-2">
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
          <p className="text-slate-500 font-medium">Real External Connectivity</p>
          <p className="font-bold text-slate-800 mt-0.5">{evaluation.safetyGuarantees?.externalConnectivity || 'UNKNOWN'}</p>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
          <p className="text-slate-500 font-medium">Real Patient Data (PHI)</p>
          <p className="font-bold text-slate-800 mt-0.5">{evaluation.safetyGuarantees?.realPatientData || 'UNKNOWN'}</p>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
          <p className="text-slate-500 font-medium">Identity Anti-Merge Rule</p>
          <p className="font-bold text-emerald-700 mt-0.5">{evaluation.safetyGuarantees?.identityProtection || 'UNKNOWN'}</p>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
          <p className="text-slate-500 font-medium">Human Approval Boundary</p>
          <p className="font-bold text-amber-700 mt-0.5">{evaluation.safetyGuarantees?.humanApprovalBoundary || 'UNKNOWN'}</p>
        </div>
      </div>
    </div>
  );
};
