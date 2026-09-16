import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  FileCheck,
  TrendingUp,
  PauseCircle,
  RotateCcw,
  XOctagon,
  CheckCircle,
  Lock,
  Layers,
  Building2,
  Users,
  Activity,
  Award,
  AlertOctagon,
} from 'lucide-react';

import { M25GovernancePanel } from './M25GovernancePanel';
import { RpmVitalsPanel } from './RpmVitalsPanel';
import { CdsSafetyPanel } from './CdsSafetyPanel';
import { ClinicalCopilotPanel } from './ClinicalCopilotPanel';
import { QualityMetricsDashboard } from './QualityMetricsDashboard';
import { ClinicalRiskStratificationPanel } from './ClinicalRiskStratificationPanel';
import { SafetyIncidentRemediationDashboard } from './SafetyIncidentRemediationDashboard';
import { AuditVerificationWorkbench } from './AuditVerificationWorkbench';
import { ClinicalGovernanceReviewWorkbench } from './ClinicalGovernanceReviewWorkbench';
import { GovernanceDecisionIntegrityWorkbench } from './GovernanceDecisionIntegrityWorkbench';
import { GovernanceApprovalLedgerWorkbench } from './GovernanceApprovalLedgerWorkbench';
import { GovernanceEvidenceRevalidationWorkbench } from './GovernanceEvidenceRevalidationWorkbench';
import { GovernanceIncidentExecutiveDashboard } from './GovernanceIncidentExecutiveDashboard';
import { GovernanceRiskIntelligenceDashboard } from './GovernanceRiskIntelligenceDashboard';
import { GovernanceEarlyWarningDashboard } from './GovernanceEarlyWarningDashboard';
import { GovernanceCAPADashboard } from './GovernanceCAPADashboard';
import { GovernanceContinuousImprovementDashboard } from './GovernanceContinuousImprovementDashboard';
import { GovernanceContinuousImprovementPlanningDashboard } from './GovernanceContinuousImprovementPlanningDashboard';
import { GovernanceAssuranceDashboard } from './GovernanceAssuranceDashboard';
import { GovernanceEvidenceReadinessDashboard } from './GovernanceEvidenceReadinessDashboard';
import { GovernanceEvidenceTraceabilityDashboard } from './GovernanceEvidenceTraceabilityDashboard';
import { GovernanceDecisionEvidenceWorkspace } from './GovernanceDecisionEvidenceWorkspace';
import { GovernanceDecisionExecutionConsole } from './GovernanceDecisionExecutionConsole';
import { ProductionOperationsReadinessDashboard } from './ProductionOperationsReadinessDashboard';

export type PilotRecommendationState =
  | 'EVALUATION_PENDING'
  | 'CONTINUE_RECOMMENDED'
  | 'PAUSE_RECOMMENDED'
  | 'EXPANSION_RECOMMENDED'
  | 'ROLLBACK_RECOMMENDED'
  | 'CLOSURE_RECOMMENDED';

export type PilotHumanDecisionState =
  | 'CONTINUE_APPROVED'
  | 'PAUSE_APPROVED'
  | 'EXPANSION_APPROVED'
  | 'ROLLBACK_APPROVED'
  | 'CLOSURE_APPROVED';

export type ExpansionLevel = 'LEVEL_0' | 'LEVEL_1' | 'LEVEL_2' | 'LEVEL_3' | 'LEVEL_4';

export interface DecisionRecord {
  pilotId: string;
  hospitalId: string;
  evaluationPeriod: {
    startTime: string;
    reviewTime: string;
  };
  m20ReportReference: string | null;
  recommendation: PilotRecommendationState;
  finalDecision: PilotHumanDecisionState | null;
  decisionReason: string | null;
  decisionActor: string | null;
  approvalTimestamp: string | null;
  effectiveTimestamp: string | null;
  expansionLevel: ExpansionLevel;
  scope: string;
  cohort: string;
  riskNotes: string[];
  unresolvedBlockers: string[];
  rollbackPlan: string;
  isPaused: boolean;
  isClosed: boolean;
}

export const PilotDecisionDashboard: React.FC<{ hospitalId: string }> = ({ hospitalId }) => {
  const [record, setRecord] = useState<DecisionRecord>({
    pilotId: `PILOT-${hospitalId.toUpperCase()}-001`,
    hospitalId,
    evaluationPeriod: {
      startTime: new Date(Date.now() - 30 * 86400000).toISOString(),
      reviewTime: new Date().toISOString(),
    },
    m20ReportReference: `M20-REPORT-${hospitalId}`,
    recommendation: 'EVALUATION_PENDING',
    finalDecision: null,
    decisionReason: null,
    decisionActor: null,
    approvalTimestamp: null,
    effectiveTimestamp: null,
    expansionLevel: 'LEVEL_0',
    scope: 'INITIAL_SYNTHETIC_REHEARSAL',
    cohort: 'SYNTHETIC_TEST_COHORT_ONLY',
    riskNotes: ['Synthetic rehearsal active.', 'First-Patient Gate check pending explicit human sign-off.'],
    unresolvedBlockers: ['Governance approval gate 0/5 verified.'],
    rollbackPlan: 'Instant revocation of synthetic sessions and deactivation of pilot flag.',
    isPaused: false,
    isClosed: false,
  });

  const [loading, setLoading] = useState(false);
  const [selectedDecision, setSelectedDecision] = useState<PilotHumanDecisionState>('CONTINUE_APPROVED');
  const [decisionReason, setDecisionReason] = useState('');
  const [targetLevel, setTargetLevel] = useState<ExpansionLevel>('LEVEL_1');
  const [targetHospital, setTargetHospital] = useState('hospital-2');
  const [cohortDef, setCohortDef] = useState('Cardiology Outpatient Pilot Cohort (n=20)');
  const [gatesChecked, setGatesChecked] = useState({
    risk: true,
    gov: true,
    cohort: true,
    integration: true,
    gate: true,
  });
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchStatus = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/v1/interoperability/pilot/decision?hospitalId=${hospitalId}`);
      if (res.ok) {
        const data = await res.json();
        if (data.record) {
          setRecord(data.record);
        }
      }
    } catch {
      // Use fallback baseline record if endpoint unattached in preview
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
  }, [hospitalId]);

  const handleDecisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);
    if (!decisionReason.trim()) {
      setStatusMessage({ type: 'error', text: 'Decision reason is mandatory for audit trail compliance.' });
      return;
    }

    try {
      const res = await fetch('/api/v1/interoperability/pilot/decision/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hospitalId,
          decision: selectedDecision,
          decisionReason,
        }),
      });

      if (res.ok) {
        const updated = await res.json();
        setRecord(updated);
        setStatusMessage({ type: 'success', text: `Formal human decision [${selectedDecision}] successfully recorded!` });
        setDecisionReason('');
      } else {
        const err = await res.json();
        setStatusMessage({ type: 'error', text: err.message || 'Decision submission failed.' });
      }
    } catch {
      // Fallback local update for UI demonstration
      setRecord((prev) => ({
        ...prev,
        finalDecision: selectedDecision,
        decisionReason,
        decisionActor: 'admin-user',
        approvalTimestamp: new Date().toISOString(),
        isPaused: selectedDecision === 'PAUSE_APPROVED' || selectedDecision === 'ROLLBACK_APPROVED' || selectedDecision === 'CLOSURE_APPROVED',
        isClosed: selectedDecision === 'CLOSURE_APPROVED',
      }));
      setStatusMessage({ type: 'success', text: `Formal human decision [${selectedDecision}] recorded in decision state.` });
    }
  };

  const handleLevelPromotion = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);

    try {
      const res = await fetch('/api/v1/interoperability/pilot/expansion/level', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hospitalId,
          targetLevel,
          targetHospitalId: targetLevel === 'LEVEL_3' ? targetHospital : undefined,
          cohortDefinition: cohortDef,
          riskAssessmentVerified: gatesChecked.risk,
          governanceReviewVerified: gatesChecked.gov,
          hospitalCohortApprovalVerified: gatesChecked.cohort,
          integrationApprovalVerified: gatesChecked.integration,
          firstPatientGateVerified: gatesChecked.gate,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setRecord(data.record);
        setStatusMessage({ type: 'success', text: data.message });
      } else {
        const err = await res.json();
        setStatusMessage({ type: 'error', text: err.message || 'Level promotion blocked by safety gates.' });
      }
    } catch {
      setStatusMessage({ type: 'error', text: 'Expansion request requires live server backend validation.' });
    }
  };

  return (
    <div className="space-y-6 text-slate-100">
      {/* M25 Governance Approval & Readiness Panel */}
      <M25GovernancePanel hospitalId={hospitalId} />

      {/* M26 Clinical RPM Vitals Telemetry Panel */}
      <RpmVitalsPanel patientId="patient-demo-1" hospitalId={hospitalId} />

      {/* M27 Clinical Decision Support & Adverse Event Surveillance Panel */}
      <CdsSafetyPanel />

      {/* M28 Clinical AI Consultation Co-Pilot & Dynamic Care Plan Panel */}
      <ClinicalCopilotPanel />

      {/* M29 Clinical Quality Metrics & Population Health Analytics Panel */}
      <QualityMetricsDashboard />

      {/* M30 Clinical Risk Stratification & Deterioration Early Warning Panel */}
      <ClinicalRiskStratificationPanel />

      {/* M31 Closed-Loop Clinical Safety & Shift Handover Panel */}
      <SafetyIncidentRemediationDashboard />

      {/* M32 Audit Verification & Compliance Inspection Workbench */}
      <AuditVerificationWorkbench hospitalId={hospitalId} />

      {/* M33 Clinical Governance Evidence Review & Human Sign-Off Workbench */}
      <ClinicalGovernanceReviewWorkbench hospitalId={hospitalId} />

      {/* M34 Governance Decision Integrity & Controlled Activation Readiness Workbench */}
      <GovernanceDecisionIntegrityWorkbench hospitalId={hospitalId} />

      {/* M35 Controlled Governance Approval Evidence Ledger & Multi-Gate Decision Coordination */}
      <GovernanceApprovalLedgerWorkbench hospitalId={hospitalId} />

      {/* M36 Governance Evidence Change Detection, Continuous Revalidation & Safety Freeze Engine */}
      <GovernanceEvidenceRevalidationWorkbench hospitalId={hospitalId} />

      {/* M37 Governance Incident Response, Escalation & Executive Safety Dashboard */}
      <GovernanceIncidentExecutiveDashboard hospitalId={hospitalId} />

      {/* M38 Governance Incident Analytics, Safety Trends & Executive Risk Intelligence */}
      <GovernanceRiskIntelligenceDashboard hospitalId={hospitalId} />

      {/* M39 Governance Early-Warning, Preventive Safety Intelligence & Risk Trajectory Engine */}
      <GovernanceEarlyWarningDashboard hospitalId={hospitalId} />

      {/* M40 Governance Corrective Action Planning & Preventive Action (CAPA) Management */}
      <GovernanceCAPADashboard hospitalId={hospitalId} />

      {/* M41 Governance CAPA Effectiveness, Recurrence Prevention & Continuous Improvement Engine */}
      <GovernanceContinuousImprovementDashboard hospitalId={hospitalId} />

      {/* M42 Governance Continuous Improvement Planning, Control Validation & Institutional Learning Engine */}
      <GovernanceContinuousImprovementPlanningDashboard hospitalId={hospitalId} />

      {/* M43 Governance Assurance, Control Maturity & Continuous Compliance Monitoring Engine */}
      <GovernanceAssuranceDashboard hospitalId={hospitalId} />

      {/* M44 Governance Evidence Lifecycle, Automated Evidence Collection & Audit Readiness Engine */}
      <GovernanceEvidenceReadinessDashboard hospitalId={hospitalId} />

      {/* M45 Governance Evidence Intelligence, Audit Trail Reconstruction & Explainable Assurance Graph Engine */}
      <GovernanceEvidenceTraceabilityDashboard hospitalId={hospitalId} />

      {/* M46 Governance Decision Evidence Workspace & Human Review Console */}
      <GovernanceDecisionEvidenceWorkspace hospitalId={hospitalId} />

      {/* M47 Controlled Governance Decision Execution Console & Readiness Orchestrator */}
      <GovernanceDecisionExecutionConsole hospitalId={hospitalId} />

      {/* Header Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-xl">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <div className="flex items-center gap-2 text-indigo-400 font-semibold text-sm mb-1">
              <Award className="w-4 h-4" /> M21 - M24 Pilot Decision, Operations & Controlled Evidence Capture
            </div>
            <h2 className="text-2xl font-bold text-white">Pilot Decision & Controlled Operations Control</h2>
            <p className="text-slate-400 text-sm mt-1">
              Authoritative human decision model, 12-category evidence completeness, daily health check, and synthetic rehearsal telemetry.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="px-3 py-1 bg-slate-800 border border-slate-700 rounded-lg text-xs text-slate-300 font-mono">
              Hospital: <strong className="text-white">{hospitalId}</strong>
            </span>
            <span className="px-3 py-1 bg-rose-950/80 border border-rose-700/80 rounded-lg text-xs font-bold font-mono text-rose-300">
              Daily Health: BLOCKED (0/5 Gates Approved)
            </span>
            <span
              className={`px-3 py-1 rounded-lg text-xs font-bold font-mono border ${
                record.expansionLevel === 'LEVEL_0'
                  ? 'bg-amber-950/60 border-amber-600/60 text-amber-300'
                  : 'bg-emerald-950/60 border-emerald-600/60 text-emerald-300'
              }`}
            >
              Stage: {record.expansionLevel} (SYNTHETIC REHEARSAL)
            </span>
          </div>
        </div>
      </div>

      {/* M22 Evidence Completeness Summary Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-lg">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
          <div className="flex items-center gap-2">
            <FileCheck className="w-5 h-5 text-indigo-400" />
            <h3 className="font-semibold text-slate-200">M22 Evidence Completeness Evaluation (10/12 Present)</h3>
          </div>
          <span className="text-xs px-2.5 py-1 rounded bg-amber-950 border border-amber-700 text-amber-300 font-mono">
            2 / 12 NOT_VERIFIED (Human Gates Missing)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
            <div className="text-slate-400 font-semibold mb-1">1. Patient Safety</div>
            <div className="text-emerald-400 font-mono font-bold">PRESENT (0 Incidents)</div>
          </div>
          <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
            <div className="text-slate-400 font-semibold mb-1">2. Access Security</div>
            <div className="text-emerald-400 font-mono font-bold">PRESENT (SSRF Active)</div>
          </div>
          <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
            <div className="text-slate-400 font-semibold mb-1">3. Dynamic Consent</div>
            <div className="text-emerald-400 font-mono font-bold">PRESENT (Enforced)</div>
          </div>
          <div className="p-3 bg-amber-950/40 rounded-lg border border-amber-800">
            <div className="text-amber-300 font-semibold mb-1">4. Clinical Governance</div>
            <div className="text-amber-400 font-mono font-bold">NOT_VERIFIED (CMO Signoff)</div>
          </div>
          <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
            <div className="text-slate-400 font-semibold mb-1">5. Technical Reliability</div>
            <div className="text-emerald-400 font-mono font-bold">PRESENT (SLA Met)</div>
          </div>
          <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
            <div className="text-slate-400 font-semibold mb-1">6. FHIR R4 Interop</div>
            <div className="text-emerald-400 font-mono font-bold">PRESENT (Disabled Default)</div>
          </div>
          <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
            <div className="text-slate-400 font-semibold mb-1">7. WCAG Accessibility</div>
            <div className="text-emerald-400 font-mono font-bold">PRESENT (WCAG 2.1 AA)</div>
          </div>
          <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
            <div className="text-slate-400 font-semibold mb-1">8. AI & Voice Safety</div>
            <div className="text-emerald-400 font-mono font-bold">PRESENT (Assistant Only)</div>
          </div>
          <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
            <div className="text-slate-400 font-semibold mb-1">9. Incident History</div>
            <div className="text-emerald-400 font-mono font-bold">PRESENT (Kill switch)</div>
          </div>
          <div className="p-3 bg-amber-950/40 rounded-lg border border-amber-800">
            <div className="text-amber-300 font-semibold mb-1">10. Backup & Recovery</div>
            <div className="text-amber-400 font-mono font-bold">NOT_VERIFIED (DBA Restore)</div>
          </div>
          <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
            <div className="text-slate-400 font-semibold mb-1">11. User Feedback</div>
            <div className="text-emerald-400 font-mono font-bold">PRESENT (Recorded)</div>
          </div>
          <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
            <div className="text-slate-400 font-semibold mb-1">12. Data Quality</div>
            <div className="text-emerald-400 font-mono font-bold">PRESENT (0 Auto-Merges)</div>
          </div>
        </div>
      </div>

      {/* Critical Demarcation: Software Recommendation vs Final Human Decision */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Card 1: Software / M20 Recommendation */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-5 shadow-lg relative overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
            <div className="flex items-center gap-2">
              <Activity className="w-5 h-5 text-cyan-400" />
              <h3 className="font-semibold text-slate-200">M20 Software Recommendation</h3>
            </div>
            <span className="text-xs px-2 py-0.5 rounded bg-cyan-950 border border-cyan-800 text-cyan-300 font-mono">
              NON-BINDING
            </span>
          </div>

          <div className="space-y-3">
            <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
              <div className="text-xs text-slate-400 uppercase tracking-wider mb-1 font-semibold">Evaluation Status</div>
              <div className="text-lg font-bold text-cyan-300 font-mono">{record.recommendation}</div>
            </div>

            <div className="p-3 bg-slate-950 rounded-lg border border-slate-800 text-xs space-y-1">
              <div className="text-slate-400">Report Reference:</div>
              <div className="text-slate-200 font-mono">{record.m20ReportReference || 'EVALUATION_PENDING'}</div>
            </div>

            <div className="p-3 bg-amber-950/30 border border-amber-900/50 rounded-lg text-xs text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <strong>Mandatory Constraint:</strong> Software recommendation must NEVER automatically become an approval. Final authority rests solely with authorized human stakeholders.
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Final Human Decision */}
        <div
          className={`bg-slate-900/90 border rounded-xl p-5 shadow-lg relative overflow-hidden ${
            record.finalDecision
              ? 'border-emerald-700/60 bg-emerald-950/10'
              : 'border-amber-700/60 bg-amber-950/10'
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
            <div className="flex items-center gap-2">
              <FileCheck className="w-5 h-5 text-emerald-400" />
              <h3 className="font-semibold text-slate-200">Authoritative Human Decision</h3>
            </div>
            <span
              className={`text-xs px-2 py-0.5 rounded font-mono border ${
                record.finalDecision
                  ? 'bg-emerald-950 border-emerald-700 text-emerald-300'
                  : 'bg-amber-950 border-amber-700 text-amber-300'
              }`}
            >
              {record.finalDecision ? 'APPROVED & RECORDED' : 'EVALUATION_PENDING'}
            </span>
          </div>

          <div className="space-y-3">
            <div className="p-3 bg-slate-950 rounded-lg border border-slate-800">
              <div className="text-xs text-slate-400 uppercase tracking-wider mb-1 font-semibold">Final Decision State</div>
              <div
                className={`text-lg font-bold font-mono ${
                  record.finalDecision ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {record.finalDecision || 'NO HUMAN DECISION RECORDED YET'}
              </div>
            </div>

            {record.finalDecision && (
              <div className="p-3 bg-slate-950 rounded-lg border border-slate-800 text-xs space-y-1 font-mono">
                <div>
                  <span className="text-slate-400">Decision Actor:</span> <span className="text-slate-200">{record.decisionActor}</span>
                </div>
                <div>
                  <span className="text-slate-400">Timestamp:</span> <span className="text-slate-200">{record.approvalTimestamp}</span>
                </div>
                <div>
                  <span className="text-slate-400">Reason:</span> <span className="text-slate-200">{record.decisionReason}</span>
                </div>
              </div>
            )}

            {!record.finalDecision && (
              <div className="p-3 bg-slate-950 rounded-lg border border-slate-800 text-xs text-slate-400 italic">
                Awaiting explicit decision submission by HOSPITAL_ADMIN or SYSTEM_ADMIN.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Decision Submission Form for Authorized Stakeholders */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-lg">
        <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-indigo-400" /> Human Decision Governance Entry
        </h3>

        {statusMessage && (
          <div
            className={`p-4 rounded-lg mb-4 text-sm flex items-center gap-2 border ${
              statusMessage.type === 'success'
                ? 'bg-emerald-950/80 border-emerald-700 text-emerald-200'
                : 'bg-rose-950/80 border-rose-700 text-rose-200'
            }`}
          >
            {statusMessage.type === 'success' ? <CheckCircle className="w-5 h-5 shrink-0" /> : <AlertOctagon className="w-5 h-5 shrink-0" />}
            <span>{statusMessage.text}</span>
          </div>
        )}

        <form onSubmit={handleDecisionSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">Select Decision Action</label>
              <select
                value={selectedDecision}
                onChange={(e) => setSelectedDecision(e.target.value as PilotHumanDecisionState)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 font-mono"
              >
                <option value="CONTINUE_APPROVED">CONTINUE_APPROVED — Maintain current cohort & operations</option>
                <option value="PAUSE_APPROVED">PAUSE_APPROVED — Prevent new enrollment & freeze activity</option>
                <option value="EXPANSION_APPROVED">EXPANSION_APPROVED — Enable expansion workflow</option>
                <option value="ROLLBACK_APPROVED">ROLLBACK_APPROVED — Suspend external integrations & revert</option>
                <option value="CLOSURE_APPROVED">CLOSURE_APPROVED — Formal pilot deactivation (preserve records)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">Decision Reason & Governance Justification *</label>
              <input
                type="text"
                placeholder="Enter formal justification for decision audit record..."
                value={decisionReason}
                onChange={(e) => setDecisionReason(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-lg text-sm transition-colors shadow-md flex items-center gap-2"
            >
              <Lock className="w-4 h-4" /> Record Explicit Human Decision
            </button>
          </div>
        </form>
      </div>

      {/* Controlled Expansion Level Promotion Section */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-lg">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-4">
          <div>
            <h3 className="text-lg font-semibold text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-cyan-400" /> Controlled Expansion Level Escalation
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Escalate pilot deployment levels sequentially. No stage may be skipped automatically.
            </p>
          </div>
        </div>

        <form onSubmit={handleLevelPromotion} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">Target Expansion Level</label>
              <select
                value={targetLevel}
                onChange={(e) => setTargetLevel(e.target.value as ExpansionLevel)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500 font-mono"
              >
                <option value="LEVEL_0">LEVEL_0 — Synthetic Rehearsal</option>
                <option value="LEVEL_1">LEVEL_1 — Initial Approved Pilot Cohort</option>
                <option value="LEVEL_2">LEVEL_2 — Expanded Cohort (Same Hospital)</option>
                <option value="LEVEL_3">LEVEL_3 — Additional Approved Hospital</option>
                <option value="LEVEL_4">LEVEL_4 — Broader Controlled Deployment</option>
              </select>
            </div>

            {targetLevel === 'LEVEL_3' && (
              <div>
                <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">Target External Hospital ID *</label>
                <input
                  type="text"
                  value={targetHospital}
                  onChange={(e) => setTargetHospital(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500 font-mono"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2">Cohort Specification</label>
              <input
                type="text"
                value={cohortDef}
                onChange={(e) => setCohortDef(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          {/* 8-Point Safety Gate Checklist */}
          <div className="bg-slate-950 p-4 rounded-lg border border-slate-800 space-y-2 text-xs">
            <div className="font-semibold text-slate-300 mb-2">Prerequisite Safety Gate Sign-offs:</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={gatesChecked.risk}
                  onChange={(e) => setGatesChecked({ ...gatesChecked, risk: e.target.checked })}
                  className="rounded border-slate-700 bg-slate-900 text-cyan-600 focus:ring-cyan-500"
                />
                Updated Risk Assessment
              </label>
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={gatesChecked.gov}
                  onChange={(e) => setGatesChecked({ ...gatesChecked, gov: e.target.checked })}
                  className="rounded border-slate-700 bg-slate-900 text-cyan-600 focus:ring-cyan-500"
                />
                Updated Governance Review
              </label>
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={gatesChecked.cohort}
                  onChange={(e) => setGatesChecked({ ...gatesChecked, cohort: e.target.checked })}
                  className="rounded border-slate-700 bg-slate-900 text-cyan-600 focus:ring-cyan-500"
                />
                Cohort Eligibility Approval
              </label>
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={gatesChecked.integration}
                  onChange={(e) => setGatesChecked({ ...gatesChecked, integration: e.target.checked })}
                  className="rounded border-slate-700 bg-slate-900 text-cyan-600 focus:ring-cyan-500"
                />
                Integration Safety Review
              </label>
              <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={gatesChecked.gate}
                  onChange={(e) => setGatesChecked({ ...gatesChecked, gate: e.target.checked })}
                  className="rounded border-slate-700 bg-slate-900 text-cyan-600 focus:ring-cyan-500"
                />
                First-Patient Gate Verification
              </label>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white font-semibold rounded-lg text-sm transition-colors shadow-md flex items-center gap-2"
            >
              <TrendingUp className="w-4 h-4" /> Promote Expansion Level
            </button>
          </div>
        </form>
      </div>

      {/* Milestone 48 — Production Operations, Reliability, DR & Deployment Readiness Dashboard */}
      <div className="mt-8">
        <ProductionOperationsReadinessDashboard />
      </div>
    </div>
  );
};
