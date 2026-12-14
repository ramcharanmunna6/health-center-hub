'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface CohortAssessment {
  id: string;
  patientId: string;
  hospitalId: string;
  news2Score: number;
  mewsScore: number;
  riskCategory: string;
  contributingFactors: string;
  recommendedAction: string;
  isEscalated: boolean;
  createdAt: string;
  patient?: {
    id: string;
    fullName?: string;
    gender?: string;
  };
}

interface EscalationProtocol {
  id: string;
  patientId: string;
  hospitalId: string;
  triggerReason: string;
  severity: string;
  targetRole: string;
  actionStatus: string;
  createdAt: string;
}

interface CohortResponse {
  hospitalId: string;
  generatedAt: string;
  totalEvaluatedPatients: number | string;
  privacySuppressed: boolean;
  stratificationCounts: {
    CRITICAL: number | string;
    HIGH: number | string;
    MEDIUM: number | string;
    LOW: number | string;
  };
  activeEscalationsCount: number;
  activeEscalations: EscalationProtocol[];
  cohortPatients: CohortAssessment[];
}

function parseFactors(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item));
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item));
      }
    } catch {
      return raw ? [raw] : [];
    }
  }
  return [];
}

function formatStratificationCount(val: number | string | undefined): string {
  if (val === undefined || val === null) return '—';
  if (typeof val === 'number') {
    return `${val} ${val === 1 ? 'Patient' : 'Patients'}`;
  }
  if (val === 'SUPPRESSED_PRIVACY_GUARD') {
    return 'Suppressed (<5)';
  }
  return String(val);
}

export function ClinicalRiskStratificationPanel({ hospitalId: propHospitalId }: { hospitalId?: string }) {
  const { user } = useAuth();
  const authHospitalId = user?.doctor?.hospitalId || user?.staff?.hospitalId || '';
  const [hospitalId, setHospitalId] = useState(propHospitalId || authHospitalId);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [cohortLoading, setCohortLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [cohortData, setCohortData] = useState<CohortResponse | null>(null);
  const [evalResult, setEvalResult] = useState<any>(null);
  const [aiTriageSummary, setAiTriageSummary] = useState<string | null>(null);
  const [fhirBundle, setFhirBundle] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'TRIAGE' | 'ESCALATIONS' | 'AI_ADVISORY' | 'FHIR'>('TRIAGE');

  useEffect(() => {
    const resolved = propHospitalId || authHospitalId;
    if (resolved) {
      setHospitalId(resolved);
    }
  }, [propHospitalId, authHospitalId]);

  const loadCohort = useCallback(async () => {
    if (!hospitalId) {
      setCohortData(null);
      return;
    }

    setCohortLoading(true);
    setError(null);
    try {
      const data: CohortResponse = await apiRequest(
        `/v1/clinical-risk/cohort?hospitalId=${encodeURIComponent(hospitalId)}`
      );
      setCohortData(data);
      if (data.cohortPatients && data.cohortPatients.length > 0) {
        setSelectedPatientId((prev) => prev || data.cohortPatients[0].patientId);
      }
    } catch (err: any) {
      setCohortData(null);
      setError(err?.message || 'Failed to load clinical risk stratification cohort.');
    } finally {
      setCohortLoading(false);
    }
  }, [hospitalId]);

  useEffect(() => {
    loadCohort();
  }, [loadCohort]);

  const handleEvaluateRisk = async () => {
    if (!hospitalId || !selectedPatientId.trim()) {
      setActionError('Hospital ID and Patient ID are required to evaluate risk.');
      return;
    }
    setActionLoading(true);
    setActionError(null);
    try {
      const res = await apiRequest('/v1/clinical-risk/evaluate', {
        method: 'POST',
        body: JSON.stringify({
          patientId: selectedPatientId.trim(),
          hospitalId,
        }),
      });
      setEvalResult(res.assessment || res);
      await loadCohort();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to evaluate patient risk score.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleGenerateAiTriage = async () => {
    if (!hospitalId || !selectedPatientId.trim()) {
      setActionError('Hospital ID and Patient ID are required for AI triage advisory.');
      return;
    }
    setActionLoading(true);
    setActionError(null);
    try {
      const res = await apiRequest('/v1/clinical-risk/ai-triage-summary', {
        method: 'POST',
        body: JSON.stringify({
          patientId: selectedPatientId.trim(),
          hospitalId,
        }),
      });
      setAiTriageSummary(res.aiSummaryText || null);
    } catch (err: any) {
      setActionError(err?.message || 'Failed to generate consent-bound AI triage summary.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleExportFhir = async () => {
    if (!hospitalId || !selectedPatientId.trim()) {
      setActionError('Hospital ID and Patient ID are required for FHIR R4 export.');
      return;
    }
    setActionLoading(true);
    setActionError(null);
    try {
      const res = await apiRequest(
        `/v1/clinical-risk/patient/${encodeURIComponent(selectedPatientId.trim())}/fhir-export?hospitalId=${encodeURIComponent(hospitalId)}`
      );
      setFhirBundle(res);
    } catch (err: any) {
      setActionError(err?.message || 'Failed to export FHIR R4 RiskAssessment bundle.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleAcknowledgeEscalation = async (escalationId: string) => {
    if (!hospitalId) return;
    setActionLoading(true);
    setActionError(null);
    try {
      await apiRequest(`/v1/clinical-risk/escalation/${encodeURIComponent(escalationId)}/action`, {
        method: 'PATCH',
        body: JSON.stringify({
          hospitalId,
          actionStatus: 'ACKNOWLEDGED',
          actionNotes: 'Acknowledged via clinical risk stratification panel',
        }),
      });
      await loadCohort();
    } catch (err: any) {
      setActionError(err?.message || 'Failed to acknowledge escalation.');
    } finally {
      setActionLoading(false);
    }
  };

  const cohortPatients = cohortData?.cohortPatients || [];
  const activeEscalations = cohortData?.activeEscalations || [];
  const counts = cohortData?.stratificationCounts;
  const evalFactors = evalResult ? parseFactors(evalResult.contributingFactors) : [];

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 text-slate-900 shadow-sm space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
              Clinical Risk Triage
            </span>
            <span className="text-xs text-slate-500">National Early Warning Score (NEWS2 / MEWS)</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
            Clinical Risk Stratification &amp; Deterioration Early Warning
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
            onClick={loadCohort}
            disabled={cohortLoading || !hospitalId}
            className="bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 px-3 py-1.5 rounded-lg border border-slate-300 disabled:opacity-50"
          >
            {cohortLoading ? 'Loading...' : 'Refresh'}
          </button>
        </div>
      </div>

      {!hospitalId && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-xs text-amber-800">
          No hospital scope is assigned to the current session. Provide a hospital ID to load risk stratification data.
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-lg p-4 flex items-center justify-between text-xs text-rose-800">
          <span>{error}</span>
          <button
            onClick={loadCohort}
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

      {cohortData?.privacySuppressed && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900">
          Privacy guard active: cohort counts are suppressed when fewer than 5 evaluated patients exist in this hospital.
        </div>
      )}

      {/* Stratification KPI Banner */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-rose-50/70 border border-rose-200 rounded-lg p-4">
          <div className="text-xs text-rose-800 font-medium">Critical Risk (NEWS2 &ge; 7)</div>
          <div className="text-xl sm:text-2xl font-bold text-rose-700 mt-1">
            {cohortLoading ? '...' : formatStratificationCount(counts?.CRITICAL)}
          </div>
          <div className="text-[11px] text-rose-700/80 mt-1">Immediate Escalated Dispatch</div>
        </div>

        <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-4">
          <div className="text-xs text-amber-800 font-medium">High Risk (NEWS2 5-6)</div>
          <div className="text-xl sm:text-2xl font-bold text-amber-700 mt-1">
            {cohortLoading ? '...' : formatStratificationCount(counts?.HIGH)}
          </div>
          <div className="text-[11px] text-amber-700/80 mt-1">Urgent Nursing Review (30m)</div>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-700 font-medium">Moderate Risk (NEWS2 3-4)</div>
          <div className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
            {cohortLoading ? '...' : formatStratificationCount(counts?.MEDIUM)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">4-Hour Vital Monitoring</div>
        </div>

        <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg p-4">
          <div className="text-xs text-emerald-800 font-medium">Low Risk (NEWS2 0-2)</div>
          <div className="text-xl sm:text-2xl font-bold text-emerald-700 mt-1">
            {cohortLoading ? '...' : formatStratificationCount(counts?.LOW)}
          </div>
          <div className="text-[11px] text-emerald-700/80 mt-1">Routine Telemetry</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 gap-4 sm:gap-6 text-xs sm:text-sm font-medium overflow-x-auto">
        <button
          onClick={() => setActiveTab('TRIAGE')}
          className={`pb-3 transition-colors border-b-2 shrink-0 ${
            activeTab === 'TRIAGE' ? 'border-emerald-700 text-emerald-800 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          Patient Deterioration Evaluator
        </button>
        <button
          onClick={() => setActiveTab('ESCALATIONS')}
          className={`pb-3 transition-colors border-b-2 flex items-center gap-2 shrink-0 ${
            activeTab === 'ESCALATIONS' ? 'border-emerald-700 text-emerald-800 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          Active Safety Escalations
          {activeEscalations.filter((e) => e.actionStatus === 'ACTIVE').length > 0 && (
            <span className="bg-rose-600 text-white text-[10px] px-1.5 py-0.5 rounded-full font-bold">
              {activeEscalations.filter((e) => e.actionStatus === 'ACTIVE').length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('AI_ADVISORY')}
          className={`pb-3 transition-colors border-b-2 shrink-0 ${
            activeTab === 'AI_ADVISORY' ? 'border-emerald-700 text-emerald-800 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          AI Shift-Handover Triage
        </button>
        <button
          onClick={() => setActiveTab('FHIR')}
          className={`pb-3 transition-colors border-b-2 shrink-0 ${
            activeTab === 'FHIR' ? 'border-emerald-700 text-emerald-800 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          FHIR R4 RiskAssessment Export
        </button>
      </div>

      {/* TAB CONTENT: TRIAGE */}
      {activeTab === 'TRIAGE' && (
        <div className="space-y-6">
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Patient Deterioration Risk Evaluator</h3>
            <div className="flex flex-col sm:flex-row items-center gap-3">
              {cohortPatients.length > 0 ? (
                <select
                  value={selectedPatientId}
                  onChange={(e) => setSelectedPatientId(e.target.value)}
                  className="w-full sm:w-80 bg-white border border-slate-300 text-sm text-slate-900 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {cohortPatients.map((p) => (
                    <option key={p.patientId} value={p.patientId}>
                      {p.patient?.fullName || p.patientId} ({p.riskCategory} - NEWS2 {p.news2Score})
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={selectedPatientId}
                  onChange={(e) => setSelectedPatientId(e.target.value)}
                  placeholder="Enter patient ID to evaluate"
                  className="w-full sm:w-80 bg-white border border-slate-300 text-sm text-slate-900 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              )}
              <button
                onClick={handleEvaluateRisk}
                disabled={actionLoading || !hospitalId || !selectedPatientId.trim()}
                className="w-full sm:w-auto bg-emerald-700 hover:bg-emerald-800 text-white font-medium px-5 py-2 rounded-lg text-sm transition-colors disabled:opacity-50"
              >
                {actionLoading ? 'Evaluating Telemetry...' : 'Evaluate Patient Risk Score'}
              </button>
            </div>
          </div>

          {evalResult && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-600 font-medium">Evaluation Result</span>
                <span
                  className={`px-3 py-1 rounded-md text-xs font-semibold ${
                    evalResult.riskCategory === 'CRITICAL'
                      ? 'bg-rose-50 text-rose-800 border border-rose-200'
                      : evalResult.riskCategory === 'HIGH'
                      ? 'bg-amber-50 text-amber-800 border border-amber-200'
                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  }`}
                >
                  CATEGORY: {evalResult.riskCategory}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-center">
                <div className="bg-white p-3 rounded-lg border border-slate-200">
                  <div className="text-xs text-slate-500">NEWS2 Score</div>
                  <div className="text-2xl font-bold text-rose-700">{evalResult.news2Score} / 20</div>
                </div>
                <div className="bg-white p-3 rounded-lg border border-slate-200">
                  <div className="text-xs text-slate-500">MEWS Score</div>
                  <div className="text-2xl font-bold text-amber-700">{evalResult.mewsScore} / 14</div>
                </div>
                <div className="bg-white p-3 rounded-lg border border-slate-200">
                  <div className="text-xs text-slate-500">Escalation Status</div>
                  <div className="text-lg font-bold text-slate-900 mt-1">
                    {evalResult.isEscalated ? 'TRIGGERED' : 'NONE'}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs text-slate-700 font-semibold">Contributing Physiological Triggers:</div>
                {evalFactors.length > 0 ? (
                  <ul className="list-disc list-inside text-xs text-slate-700 mt-1 space-y-1">
                    {evalFactors.map((f, idx) => (
                      <li key={idx}>{f}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500 mt-1">No acute physiological triggers recorded.</p>
                )}
              </div>

              <div className="bg-rose-50 border border-rose-200 p-3 rounded-lg text-xs text-rose-900">
                <strong>Recommended Clinical Action:</strong> {evalResult.recommendedAction}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: ESCALATIONS */}
      {activeTab === 'ESCALATIONS' && (
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Active Safety Escalation Protocols</h3>
          {activeEscalations.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
              No active clinical safety escalations for this hospital.
            </div>
          ) : (
            <div className="space-y-3">
              {activeEscalations.map((esc) => (
                <div
                  key={esc.id}
                  className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-rose-700">{esc.severity}</span>
                      <span className="text-xs text-slate-600">| Patient: {esc.patientId}</span>
                      <span className="text-[11px] text-slate-500">
                        ({new Date(esc.createdAt).toLocaleString()})
                      </span>
                    </div>
                    <div className="text-sm text-slate-900 font-medium mt-1">{esc.triggerReason}</div>
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    {esc.actionStatus === 'ACTIVE' ? (
                      <button
                        onClick={() => handleAcknowledgeEscalation(esc.id)}
                        disabled={actionLoading}
                        className="bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold px-4 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                      >
                        Acknowledge &amp; Triage
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-md">
                        {esc.actionStatus}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: AI ADVISORY */}
      {activeTab === 'AI_ADVISORY' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-slate-900">Consent-Bound AI Deterioration Triage Advisory</h3>
            <button
              onClick={handleGenerateAiTriage}
              disabled={actionLoading || !hospitalId || !selectedPatientId.trim()}
              className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold px-4 py-2 rounded-lg transition-colors disabled:opacity-50"
            >
              {actionLoading ? 'Generating...' : 'Generate AI Shift Handover Summary'}
            </button>
          </div>

          {aiTriageSummary ? (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-emerald-800 font-semibold">Consent &amp; PII Minimization Passed</span>
                <span className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded font-semibold">
                  REQUIRES CLINICIAN REVIEW
                </span>
              </div>
              <p className="text-xs text-slate-800 font-mono leading-relaxed bg-white p-4 rounded-lg border border-slate-200">
                {aiTriageSummary}
              </p>
            </div>
          ) : (
            <div className="text-center py-8 text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
              Select or enter a patient ID and click &quot;Generate AI Shift Handover Summary&quot; to request consent-bound PII-minimized deterioration triage.
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: FHIR */}
      {activeTab === 'FHIR' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-slate-900">FHIR R4 RiskAssessment Resource Bundle</h3>
            <button
              onClick={handleExportFhir}
              disabled={actionLoading || !hospitalId || !selectedPatientId.trim()}
              className="bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium px-4 py-2 rounded-lg border border-slate-300 transition-colors disabled:opacity-50"
            >
              {actionLoading ? 'Exporting...' : 'Generate FHIR Bundle'}
            </button>
          </div>

          {fhirBundle ? (
            <pre className="bg-slate-50 text-slate-800 p-4 rounded-lg border border-slate-200 text-[11px] overflow-x-auto max-h-80 font-mono">
              {JSON.stringify(fhirBundle, null, 2)}
            </pre>
          ) : (
            <div className="text-center py-8 text-xs text-slate-500 bg-slate-50 rounded-lg border border-slate-200">
              Select or enter a patient ID and click &quot;Generate FHIR Bundle&quot; to inspect inter-hospital RiskAssessment JSON payload.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
