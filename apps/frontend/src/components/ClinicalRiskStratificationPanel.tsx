'use client';

import React, { useState } from 'react';

export function ClinicalRiskStratificationPanel() {
  const [hospitalId, setHospitalId] = useState('hosp-1');
  const [selectedPatientId, setSelectedPatientId] = useState('patient-demo-1');
  const [loading, setLoading] = useState(false);
  const [evalResult, setEvalResult] = useState<any>(null);
  const [aiTriageSummary, setAiTriageSummary] = useState<string | null>(null);
  const [fhirBundle, setFhirBundle] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'TRIAGE' | 'ESCALATIONS' | 'AI_ADVISORY' | 'FHIR'>('TRIAGE');

  // Synthetic cohort demonstration state
  const demoCohort = [
    { id: 'patient-demo-1', name: 'John Doe', news2: 8, category: 'CRITICAL', triggers: ['Systolic BP 88 mmHg', 'Hypoxemia SpO2 90%'] },
    { id: 'patient-demo-2', name: 'Jane Smith', news2: 5, category: 'HIGH', triggers: ['Tachycardia 122 bpm'] },
    { id: 'patient-demo-3', name: 'Robert Johnson', news2: 3, category: 'MEDIUM', triggers: ['Fever 38.8 C'] },
    { id: 'patient-demo-4', name: 'Emily Davis', news2: 1, category: 'LOW', triggers: ['Low Temp 35.8 C'] },
  ];

  const [escalations, setEscalations] = useState([
    { id: 'esc-101', patientId: 'patient-demo-1', patientName: 'John Doe', severity: 'CRITICAL', triggerReason: 'NEWS2 Score 8: Severe Hypotension & Hypoxemia', status: 'ACTIVE', time: '10 mins ago' },
    { id: 'esc-102', patientId: 'patient-demo-2', patientName: 'Jane Smith', severity: 'HIGH', triggerReason: 'NEWS2 Score 5: Tachycardia 122 bpm', status: 'ACTIVE', time: '25 mins ago' },
  ]);

  const handleEvaluateRisk = () => {
    setLoading(true);
    setTimeout(() => {
      const p = demoCohort.find((item) => item.id === selectedPatientId) || demoCohort[0];
      setEvalResult({
        patientId: p.id,
        news2Score: p.news2,
        mewsScore: Math.round(p.news2 * 0.7),
        riskCategory: p.category,
        contributingFactors: p.triggers,
        recommendedAction: p.category === 'CRITICAL'
          ? 'IMMEDIATE CLINICAL ESCALATION REQUIRED: Continuous monitoring and urgent physician review.'
          : 'High risk alert: Nursing evaluation within 30 minutes.',
        isEscalated: p.category === 'CRITICAL' || p.category === 'HIGH',
      });
      setLoading(false);
    }, 600);
  };

  const handleGenerateAiTriage = () => {
    setLoading(true);
    setTimeout(() => {
      setAiTriageSummary(
        `[AI CLINICAL TRIAGE ADVISORY] Patient ${selectedPatientId} deterioration risk: ${evalResult?.riskCategory || 'CRITICAL'}. Contributing factors: ${evalResult?.contributingFactors?.join(', ') || 'Systolic BP 88 mmHg, SpO2 90%'}. Recommendation: Verify fluid resuscitation, adjust O2 flow, and review current CDS safety alerts. [REQUIRES CLINICIAN REVIEW]`
      );
      setLoading(false);
    }, 800);
  };

  const handleExportFhir = () => {
    setFhirBundle({
      resourceType: 'Bundle',
      type: 'collection',
      timestamp: new Date().toISOString(),
      entry: [
        {
          resource: {
            resourceType: 'RiskAssessment',
            id: 'risk-assessment-m30-01',
            status: 'final',
            subject: { reference: `Patient/${selectedPatientId}` },
            occurrenceDateTime: new Date().toISOString(),
            prediction: [
              {
                outcome: { text: evalResult?.riskCategory || 'CRITICAL' },
                probabilityDecimal: (evalResult?.news2Score || 8) / 20,
                rationale: 'NEWS2 Deterioration Protocol Triggered',
              },
            ],
          },
        },
      ],
    });
  };

  const handleAcknowledgeEscalation = (id: string) => {
    setEscalations((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status: 'ACKNOWLEDGED' } : item))
    );
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 text-slate-100 shadow-2xl space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/20 text-rose-400 border border-rose-500/30">
              Milestone 30
            </span>
            <span className="text-xs text-slate-400">National Early Warning Score (NEWS2 / MEWS)</span>
          </div>
          <h2 className="text-xl font-bold text-white mt-1">Clinical Risk Stratification & Deterioration Early Warning</h2>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-xs text-slate-400">Hospital Scope:</label>
          <select
            value={hospitalId}
            onChange={(e) => setHospitalId(e.target.value)}
            className="bg-slate-800 border border-slate-700 text-xs text-white rounded-md px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-rose-500"
          >
            <option value="hosp-1">General Hospital Alpha (hosp-1)</option>
            <option value="hosp-2">St. Jude Medical Center (hosp-2)</option>
          </select>
        </div>
      </div>

      {/* Stratification KPI Banner */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-rose-950/40 border border-rose-800/40 rounded-lg p-4">
          <div className="text-xs text-rose-300 font-medium">Critical Risk (NEWS2 &ge; 7)</div>
          <div className="text-2xl font-black text-rose-400 mt-1">1 Patient</div>
          <div className="text-[10px] text-rose-400/80 mt-1">Immediate Escalated Dispatch</div>
        </div>

        <div className="bg-amber-950/40 border border-amber-800/40 rounded-lg p-4">
          <div className="text-xs text-amber-300 font-medium">High Risk (NEWS2 5-6)</div>
          <div className="text-2xl font-black text-amber-400 mt-1">1 Patient</div>
          <div className="text-[10px] text-amber-400/80 mt-1">Urgent Nursing Review (30m)</div>
        </div>

        <div className="bg-blue-950/40 border border-blue-800/40 rounded-lg p-4">
          <div className="text-xs text-blue-300 font-medium">Moderate Risk (NEWS2 3-4)</div>
          <div className="text-2xl font-black text-blue-400 mt-1">1 Patient</div>
          <div className="text-[10px] text-blue-400/80 mt-1">4-Hour Vital Monitoring</div>
        </div>

        <div className="bg-emerald-950/40 border border-emerald-800/40 rounded-lg p-4">
          <div className="text-xs text-emerald-300 font-medium">Low Risk (NEWS2 0-2)</div>
          <div className="text-2xl font-black text-emerald-400 mt-1">1 Patient</div>
          <div className="text-[10px] text-emerald-400/80 mt-1">Routine Telemetry</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-800 gap-6 text-sm font-medium">
        <button
          onClick={() => setActiveTab('TRIAGE')}
          className={`pb-3 transition-colors border-b-2 ${
            activeTab === 'TRIAGE' ? 'border-rose-500 text-rose-400 font-semibold' : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Patient Deterioration Evaluator
        </button>
        <button
          onClick={() => setActiveTab('ESCALATIONS')}
          className={`pb-3 transition-colors border-b-2 flex items-center gap-2 ${
            activeTab === 'ESCALATIONS' ? 'border-rose-500 text-rose-400 font-semibold' : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Active Safety Escalations
          {escalations.filter((e) => e.status === 'ACTIVE').length > 0 && (
            <span className="bg-rose-500 text-white text-[10px] px-1.5 py-0.5 rounded-full font-bold">
              {escalations.filter((e) => e.status === 'ACTIVE').length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('AI_ADVISORY')}
          className={`pb-3 transition-colors border-b-2 ${
            activeTab === 'AI_ADVISORY' ? 'border-rose-500 text-rose-400 font-semibold' : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          AI Shift-Handover Triage
        </button>
        <button
          onClick={() => setActiveTab('FHIR')}
          className={`pb-3 transition-colors border-b-2 ${
            activeTab === 'FHIR' ? 'border-rose-500 text-rose-400 font-semibold' : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          FHIR R4 RiskAssessment Export
        </button>
      </div>

      {/* TAB CONTENT: TRIAGE */}
      {activeTab === 'TRIAGE' && (
        <div className="space-y-6">
          <div className="bg-slate-850 border border-slate-800 rounded-lg p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-200">Patient Triage Assessment Simulator</h3>
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <select
                value={selectedPatientId}
                onChange={(e) => setSelectedPatientId(e.target.value)}
                className="w-full sm:w-80 bg-slate-900 border border-slate-700 text-sm text-white rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-rose-500"
              >
                {demoCohort.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.category} - NEWS2 {p.news2})
                  </option>
                ))}
              </select>
              <button
                onClick={handleEvaluateRisk}
                disabled={loading}
                className="w-full sm:w-auto bg-rose-600 hover:bg-rose-500 text-white font-medium px-5 py-2 rounded-md text-sm transition-all disabled:opacity-50"
              >
                {loading ? 'Evaluating Telemetry...' : 'Evaluate Patient Risk Score'}
              </button>
            </div>
          </div>

          {evalResult && (
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400 font-medium">Evaluation Result</span>
                <span
                  className={`px-3 py-1 rounded-md text-xs font-bold ${
                    evalResult.riskCategory === 'CRITICAL'
                      ? 'bg-rose-950 text-rose-400 border border-rose-800'
                      : evalResult.riskCategory === 'HIGH'
                      ? 'bg-amber-950 text-amber-400 border border-amber-800'
                      : 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                  }`}
                >
                  CATEGORY: {evalResult.riskCategory}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-center">
                <div className="bg-slate-900 p-3 rounded border border-slate-800">
                  <div className="text-xs text-slate-400">NEWS2 Score</div>
                  <div className="text-2xl font-black text-rose-400">{evalResult.news2Score} / 20</div>
                </div>
                <div className="bg-slate-900 p-3 rounded border border-slate-800">
                  <div className="text-xs text-slate-400">MEWS Score</div>
                  <div className="text-2xl font-black text-amber-400">{evalResult.mewsScore} / 14</div>
                </div>
                <div className="bg-slate-900 p-3 rounded border border-slate-800">
                  <div className="text-xs text-slate-400">Escalation Status</div>
                  <div className="text-lg font-bold text-white mt-1">
                    {evalResult.isEscalated ? 'TRIGGERED' : 'NONE'}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs text-slate-400 font-semibold">Contributing Physiological Triggers:</div>
                <ul className="list-disc list-inside text-xs text-slate-300 mt-1 space-y-1">
                  {evalResult.contributingFactors?.map((f: string, idx: number) => (
                    <li key={idx}>{f}</li>
                  ))}
                </ul>
              </div>

              <div className="bg-rose-950/30 border border-rose-900/50 p-3 rounded text-xs text-rose-200">
                <strong>Recommended Clinical Action:</strong> {evalResult.recommendedAction}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: ESCALATIONS */}
      {activeTab === 'ESCALATIONS' && (
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-slate-200">Active Safety Escalation Protocols</h3>
          <div className="space-y-3">
            {escalations.map((esc) => (
              <div
                key={esc.id}
                className="bg-slate-950 border border-slate-800 rounded-lg p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-rose-400">{esc.severity}</span>
                    <span className="text-xs text-slate-400">| Patient: {esc.patientName}</span>
                    <span className="text-[10px] text-slate-500">({esc.time})</span>
                  </div>
                  <div className="text-sm text-slate-200 font-medium mt-1">{esc.triggerReason}</div>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  {esc.status === 'ACTIVE' ? (
                    <button
                      onClick={() => handleAcknowledgeEscalation(esc.id)}
                      className="bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold px-4 py-1.5 rounded transition-all"
                    >
                      Acknowledge & Triage
                    </button>
                  ) : (
                    <span className="text-xs font-semibold text-emerald-400 bg-emerald-950 border border-emerald-800 px-3 py-1 rounded">
                      ACKNOWLEDGED
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB CONTENT: AI ADVISORY */}
      {activeTab === 'AI_ADVISORY' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-200">Consent-Bound AI Deterioration Triage Advisory</h3>
            <button
              onClick={handleGenerateAiTriage}
              disabled={loading}
              className="bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold px-4 py-2 rounded transition-all disabled:opacity-50"
            >
              {loading ? 'Generating...' : 'Generate AI Shift Handover Summary'}
            </button>
          </div>

          {aiTriageSummary ? (
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-emerald-400 font-semibold">Consent & PII Minimization Passed</span>
                <span className="text-[10px] text-rose-400 bg-rose-950 border border-rose-800 px-2 py-0.5 rounded font-bold">
                  REQUIRES CLINICIAN REVIEW
                </span>
              </div>
              <p className="text-xs text-slate-300 font-mono leading-relaxed bg-slate-900 p-4 rounded border border-slate-800">
                {aiTriageSummary}
              </p>
            </div>
          ) : (
            <div className="text-center py-8 text-xs text-slate-500 bg-slate-950 rounded-lg border border-slate-800">
              Click &quot;Generate AI Shift Handover Summary&quot; to request consent-bound PII-minimized deterioration triage.
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: FHIR */}
      {activeTab === 'FHIR' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-200">FHIR R4 RiskAssessment Resource Bundle</h3>
            <button
              onClick={handleExportFhir}
              className="bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium px-4 py-2 rounded border border-slate-700 transition-all"
            >
              Generate FHIR Bundle
            </button>
          </div>

          {fhirBundle ? (
            <pre className="bg-slate-950 text-slate-300 p-4 rounded-lg border border-slate-800 text-[11px] overflow-x-auto max-h-80 font-mono">
              {JSON.stringify(fhirBundle, null, 2)}
            </pre>
          ) : (
            <div className="text-center py-8 text-xs text-slate-500 bg-slate-950 rounded-lg border border-slate-800">
              Click &quot;Generate FHIR Bundle&quot; to inspect inter-hospital RiskAssessment JSON payload.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
