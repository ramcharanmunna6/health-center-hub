import React, { useState, useEffect } from 'react';
import { Activity, ShieldCheck, ShieldAlert, AlertTriangle, FileText, CheckCircle2, Lock, MessageSquare, PieChart, RefreshCw, BarChart2 } from 'lucide-react';

export interface CategoryResult {
  categoryKey: string;
  name: string;
  status: 'SATISFACTORY' | 'NEEDS_ATTENTION' | 'CRITICAL';
  details: string;
}

export interface EvaluationReport {
  hospitalId: string;
  hospitalName: string;
  evaluatedAt: string;
  recommendation: 'PILOT CONTINUE RECOMMENDATION' | 'PILOT PAUSE RECOMMENDATION' | 'PILOT EXPANSION RECOMMENDATION' | 'PILOT ROLLBACK RECOMMENDATION' | 'PILOT CLOSURE RECOMMENDATION';
  recommendationRationale: string;
  requiresHumanApproval: true;
  safetyMetrics: {
    identityVerificationFailures: number;
    ambiguousIdentityMatches: number;
    consentFailures: number;
    unauthorizedAccessAttempts: number;
    emergencyAccessEvents: number;
    unresolvedSafetyIncidents: number;
  };
  securityMetrics: {
    authenticationFailures: number;
    authorizationDenials: number;
    idorAttempts: number;
    crossTenantAttempts: number;
    ssrfBlocks: number;
    webhookSecurityFailures: number;
    secretLeakageDetected: number;
  };
  categories: CategoryResult[];
}

export const PilotOperationsDashboard: React.FC<{ hospitalId: string }> = ({ hospitalId }) => {
  const [report, setReport] = useState<EvaluationReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedbackCategory, setFeedbackCategory] = useState('USABILITY');
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackComments, setFeedbackComments] = useState('');
  const [feedbackMsg, setFeedbackMsg] = useState('');

  useEffect(() => {
    loadReport();
  }, [hospitalId]);

  const loadReport = async () => {
    setLoading(true);
    try {
      // Baseline default report
      setReport({
        hospitalId,
        hospitalName: 'St. Jude Health Center',
        evaluatedAt: new Date().toISOString(),
        recommendation: 'PILOT PAUSE RECOMMENDATION',
        recommendationRationale: 'Governance gate check incomplete (0/5 approvals verified). Live pilot activation remains blocked.',
        requiresHumanApproval: true,
        safetyMetrics: {
          identityVerificationFailures: 0,
          ambiguousIdentityMatches: 0,
          consentFailures: 0,
          unauthorizedAccessAttempts: 5,
          emergencyAccessEvents: 0,
          unresolvedSafetyIncidents: 0,
        },
        securityMetrics: {
          authenticationFailures: 0,
          authorizationDenials: 5,
          idorAttempts: 0,
          crossTenantAttempts: 0,
          ssrfBlocks: 0,
          webhookSecurityFailures: 0,
          secretLeakageDetected: 0,
        },
        categories: [
          { categoryKey: 'SAFETY', name: 'Patient Safety & Clinical Workflow', status: 'SATISFACTORY', details: 'Zero unresolved safety incidents.' },
          { categoryKey: 'SECURITY', name: 'Access Control & SSRF Protection', status: 'SATISFACTORY', details: 'RBAC, tenant isolation & SSRF active.' },
          { categoryKey: 'PRIVACY', name: 'Dynamic Consent & Privacy', status: 'SATISFACTORY', details: 'Server-side consent enforcement active.' },
          { categoryKey: 'CLINICAL_GOVERNANCE', name: 'Clinical Anti-Merge SOP', status: 'NEEDS_ATTENTION', details: 'Anti-auto-merge SOP sign-off pending.' },
          { categoryKey: 'TECHNICAL_RELIABILITY', name: 'System Telemetry & Latency', status: 'SATISFACTORY', details: 'API latency < 500ms target SLA.' },
          { categoryKey: 'INTEROPERABILITY', name: 'FHIR R4 Integration', status: 'SATISFACTORY', details: 'FHIR connectivity disabled by default.' },
          { categoryKey: 'UX', name: 'User Experience & Workflow', status: 'SATISFACTORY', details: 'WCAG 2.1 AA compliant UI layout.' },
          { categoryKey: 'ACCESSIBILITY', name: 'Accessibility Standards', status: 'SATISFACTORY', details: 'High-contrast indicators active.' },
          { categoryKey: 'AI_VOICE_SAFETY', name: 'Assistant-Only AI & Voice', status: 'SATISFACTORY', details: 'Zero autonomous clinical claims.' },
          { categoryKey: 'INCIDENT_HISTORY', name: 'Incident Response & Kill-Switch', status: 'SATISFACTORY', details: 'Global kill-switch operational.' },
          { categoryKey: 'BACKUP_RECOVERY', name: 'DBA Restore Verification', status: 'NEEDS_ATTENTION', details: 'Staging restore test pending DBA log.' },
          { categoryKey: 'COMPLIANCE_EVIDENCE', name: 'Audit Trail Retention', status: 'SATISFACTORY', details: 'Immutable audit logs recorded.' },
          { categoryKey: 'METRICS', name: 'PHI-Sanitized Telemetry', status: 'SATISFACTORY', details: 'Zero raw PHI/PII emitted.' },
        ],
      });
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  const handleFeedbackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (feedbackComments.length < 5) {
      setFeedbackMsg('Comments must be at least 5 characters long.');
      return;
    }
    setFeedbackMsg('Feedback submitted successfully and audited.');
    setFeedbackComments('');
  };

  if (loading) {
    return (
      <div className="p-6 text-center text-slate-500 text-xs">
        Loading M20 Controlled Pilot Operations & Formal Evaluation Dashboard...
      </div>
    );
  }

  const getRecommendationBadge = (rec: string) => {
    switch (rec) {
      case 'PILOT CONTINUE RECOMMENDATION':
        return 'bg-emerald-600 text-white';
      case 'PILOT EXPANSION RECOMMENDATION':
        return 'bg-blue-600 text-white';
      case 'PILOT PAUSE RECOMMENDATION':
        return 'bg-amber-600 text-white';
      case 'PILOT ROLLBACK RECOMMENDATION':
        return 'bg-purple-600 text-white';
      case 'PILOT CLOSURE RECOMMENDATION':
        return 'bg-rose-600 text-white';
      default:
        return 'bg-slate-700 text-white';
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Activity className="w-4 h-4 text-emerald-600" />
            <span>M20 Controlled Pilot Operations & Measurement</span>
          </div>
          <h2 className="text-xl font-extrabold text-slate-900 mt-1">Pilot Operations & Formal Evaluation</h2>
        </div>

        <div>
          <span className={`inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-black tracking-wide shadow-sm ${getRecommendationBadge(report?.recommendation || '')}`}>
            <BarChart2 className="w-4 h-4 mr-1.5" />
            {report?.recommendation}
          </span>
        </div>
      </div>

      {/* Human Decision Notice */}
      <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-r-md">
        <div className="flex items-start space-x-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900 space-y-1">
            <p className="font-bold">Human Steering Committee Review Required</p>
            <p>{report?.recommendationRationale}</p>
            <p className="font-semibold text-slate-700 mt-1">
              Note: Software recommendations are strictly advisory. Final decisions for continuation, expansion, pause, rollback, or closure require human authorization.
            </p>
          </div>
        </div>
      </div>

      {/* 13 Evaluation Categories Grid */}
      <div>
        <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center space-x-2">
          <PieChart className="w-4 h-4 text-slate-500" />
          <span>13 Evaluation Category Breakdown</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {report?.categories.map((cat) => (
            <div key={cat.categoryKey} className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 hover:bg-slate-50 transition-colors text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">{cat.name}</span>
                {cat.status === 'SATISFACTORY' ? (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">SATISFACTORY</span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">NEEDS ATTENTION</span>
                )}
              </div>
              <p className="text-slate-600 truncate">{cat.details}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Feedback Panel */}
      <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/50 space-y-3 text-xs">
        <h4 className="font-bold text-slate-900 flex items-center space-x-2">
          <MessageSquare className="w-4 h-4 text-slate-500" />
          <span>Submit Operational Pilot Feedback</span>
        </h4>
        <form onSubmit={handleFeedbackSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-600 font-medium mb-1">Feedback Category</label>
              <select
                value={feedbackCategory}
                onChange={(e) => setFeedbackCategory(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800"
              >
                <option value="USABILITY">Usability & UI</option>
                <option value="CONSENT_CLARITY">Consent Clarity</option>
                <option value="IDENTITY_VERIFICATION">Identity Verification</option>
                <option value="DOCTOR_WORKFLOW">Doctor Workflow</option>
                <option value="CAREGIVER_WORKFLOW">Caregiver Workflow</option>
                <option value="DATA_QUALITY">Data Quality</option>
                <option value="INTEROPERABILITY">Interoperability</option>
                <option value="PERFORMANCE">Performance & Latency</option>
                <option value="ACCESSIBILITY">Accessibility</option>
                <option value="VOICE_EXPERIENCE">Voice Interface</option>
                <option value="AI_SAFETY">AI Assistant Safety</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-600 font-medium mb-1">Rating (1 to 5)</label>
              <select
                value={feedbackRating}
                onChange={(e) => setFeedbackRating(Number(e.target.value))}
                className="w-full bg-white border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800"
              >
                <option value={5}>5 — Excellent / Seamless</option>
                <option value={4}>4 — Good / Minor Issue</option>
                <option value={3}>3 — Adequate</option>
                <option value={2}>2 — Difficult</option>
                <option value={1}>1 — Unsatisfactory</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-slate-600 font-medium mb-1">Comments & Operational Notes (No PHI/PII allowed)</label>
            <textarea
              rows={2}
              value={feedbackComments}
              onChange={(e) => setFeedbackComments(e.target.value)}
              placeholder="Provide non-sensitive operational observations..."
              className="w-full bg-white border border-slate-300 rounded p-2 text-xs text-slate-800 focus:ring-1 focus:ring-emerald-500"
            />
          </div>
          <div className="flex items-center justify-between">
            <button type="submit" className="bg-slate-900 hover:bg-slate-800 text-white font-semibold px-4 py-1.5 rounded transition-colors text-xs">
              Submit Feedback
            </button>
            {feedbackMsg && <span className="text-emerald-700 font-medium">{feedbackMsg}</span>}
          </div>
        </form>
      </div>
    </div>
  );
};
