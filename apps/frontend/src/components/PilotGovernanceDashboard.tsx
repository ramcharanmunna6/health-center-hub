import React, { useState, useEffect } from 'react';
import { ShieldAlert, ShieldCheck, CheckCircle2, XCircle, Clock, AlertTriangle, FileText, Lock } from 'lucide-react';

export interface GateRecord {
  gateKey: string;
  name: string;
  category: string;
  status: 'NOT_VERIFIED' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED';
  requiredStatus: string;
  isBlocking: boolean;
  evidenceReference?: string;
  notes?: string;
  blockingReason?: string;
}

export interface GateEvaluationResponse {
  result: 'READY' | 'NOT_READY';
  overallStatus: 'PILOT ACTIVATION READY' | 'PILOT ACTIVATION BLOCKED';
  approvalGates: GateRecord[];
  blockingReasons: string[];
  safetyGuarantees: Record<string, string>;
}

export const PilotGovernanceDashboard: React.FC<{ hospitalId: string }> = ({ hospitalId }) => {
  const [evaluation, setEvaluation] = useState<GateEvaluationResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadGateEvaluation();
  }, [hospitalId]);

  const loadGateEvaluation = async () => {
    setLoading(true);
    try {
      // Fetch or default to baseline gate evaluation
      const defaultGates: GateRecord[] = [
        {
          gateKey: 'EXECUTIVE_SPONSOR',
          name: 'Executive & Hospital Sponsor Approval',
          category: 'Executive Authorization',
          status: 'NOT_VERIFIED',
          requiredStatus: 'APPROVED',
          isBlocking: true,
          evidenceReference: 'Formal executive sign-off document pending execution.',
          blockingReason: 'Executive sign-off pending.',
        },
        {
          gateKey: 'LEGAL_DSA_DPA',
          name: 'Legal Council Data Sharing & Processing Agreement',
          category: 'Legal Approval',
          status: 'NOT_VERIFIED',
          requiredStatus: 'APPROVED',
          isBlocking: true,
          evidenceReference: 'docs/m15-compliance-readiness-matrix.md — DSA/DPA pending legal execution.',
          blockingReason: 'DSA/DPA legal execution pending.',
        },
        {
          gateKey: 'DPO_PRIVACY',
          name: 'Data Protection Officer Privacy & Consent Review',
          category: 'Privacy Approval',
          status: 'NOT_VERIFIED',
          requiredStatus: 'APPROVED',
          isBlocking: true,
          evidenceReference: 'docs/m15-consent-authorization-governance.md — DPO sign-off pending.',
          blockingReason: 'DPO privacy review pending.',
        },
        {
          gateKey: 'CLINICAL_GOVERNANCE',
          name: 'Clinical Lead & Identity Linking SOP Sign-Off',
          category: 'Clinical Governance',
          status: 'NOT_VERIFIED',
          requiredStatus: 'APPROVED',
          isBlocking: true,
          evidenceReference: 'docs/m15-patient-identity-governance.md — Anti-merge SOP pending sign-off.',
          blockingReason: 'Clinical identity SOP sign-off pending.',
        },
        {
          gateKey: 'DBA_BACKUP_RECOVERY',
          name: 'DBA PostgreSQL Backup & Staging Restore Verification',
          category: 'Database Verification',
          status: 'NOT_VERIFIED',
          requiredStatus: 'APPROVED',
          isBlocking: true,
          evidenceReference: 'docs/m15-backup-recovery-governance.md — Staging restore test pending DBA record.',
          blockingReason: 'DBA restore test evidence pending.',
        },
      ];

      setEvaluation({
        result: 'NOT_READY',
        overallStatus: 'PILOT ACTIVATION BLOCKED',
        approvalGates: defaultGates,
        blockingReasons: defaultGates.map((g) => g.blockingReason!),
        safetyGuarantees: {
          realPatientData: 'NONE (Synthetic rehearsal data only)',
          realExternalConnectivity: 'DISABLED_BY_DEFAULT',
          identityMergeProtection: 'ENFORCED (Manual SOP required)',
        },
      });
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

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

  const isBlocked = evaluation?.overallStatus === 'PILOT ACTIVATION BLOCKED';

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
            <span className="px-2 py-0.5 bg-amber-100 text-amber-900 rounded font-mono font-bold">AWAITING_APPROVALS</span>
          </div>
        </div>

        {/* Big Status Badge */}
        <div>
          {isBlocked ? (
            <div className="flex items-center space-x-2 bg-rose-600 text-white px-4 py-2 rounded-lg font-black text-sm tracking-wide shadow-sm animate-pulse">
              <Lock className="w-4 h-4" />
              <span>PILOT ACTIVATION BLOCKED</span>
            </div>
          ) : (
            <div className="flex items-center space-x-2 bg-emerald-600 text-white px-4 py-2 rounded-lg font-black text-sm tracking-wide shadow-sm">
              <ShieldCheck className="w-4 h-4" />
              <span>PILOT ACTIVATION READY</span>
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
                All 5 required stakeholder approvals (Executive, Legal, DPO, Clinical, DBA Recovery) and 11 technical readiness gates must be 100% verified prior to controlled pilot activation.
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
            {evaluation?.approvalGates.map((gate) => (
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
                    <span className="text-rose-600 font-medium">{gate.blockingReason || gate.evidenceReference}</span>
                  ) : (
                    <span className="text-emerald-600">{gate.evidenceReference}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Safety Summary Footer */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-2">
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
          <p className="text-slate-500 font-medium">Real External Connectivity</p>
          <p className="font-bold text-slate-800 mt-0.5">DISABLED_BY_DEFAULT</p>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
          <p className="text-slate-500 font-medium">Real Patient Data (PHI)</p>
          <p className="font-bold text-slate-800 mt-0.5">NONE (Synthetic Only)</p>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
          <p className="text-slate-500 font-medium">Identity Anti-Merge Rule</p>
          <p className="font-bold text-emerald-700 mt-0.5">ENFORCED (No Auto-Merge)</p>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs">
          <p className="text-slate-500 font-medium">First-Patient Operational Workflow</p>
          <p className="font-bold text-amber-700 mt-0.5">GATE-PROTECTED (16-Point)</p>
        </div>
      </div>
    </div>
  );
};
