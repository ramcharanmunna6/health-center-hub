'use client';

import React, { useState } from 'react';

export function CdsSafetyPanel() {
  const [activeTab, setActiveTab] = useState<'REPORT' | 'HISTORY' | 'CDS_RULES' | 'COHORT'>('REPORT');

  // Form State
  const [suspectMedication, setSuspectMedication] = useState('Lisinopril 10mg');
  const [severity, setSeverity] = useState<'MILD' | 'MODERATE' | 'SEVERE' | 'LIFE_THREATENING'>('MODERATE');
  const [vitalType, setVitalType] = useState('BLOOD_PRESSURE');
  const [vitalValue, setVitalValue] = useState('85/55');
  const [description, setDescription] = useState('Patient reported dizziness and lightheadedness following Lisinopril administration.');

  // Demo Feedback State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reportSuccess, setReportSuccess] = useState<string | null>(null);
  const [evalResult, setEvalResult] = useState<any | null>(null);

  const sampleEvents = [
    {
      id: 'adv-101',
      patientId: 'pat-1',
      reporterRole: 'DOCTOR',
      suspectMedication: 'Metoprolol 50mg',
      vitalCorrelationType: 'HEART_RATE',
      vitalCorrelationValue: '46 bpm',
      severity: 'SEVERE',
      status: 'UNDER_REVIEW',
      description: 'Sinus bradycardia observed post Metoprolol initiation.',
      createdAt: '2026-09-15T18:30:00Z',
    },
    {
      id: 'adv-102',
      patientId: 'pat-1',
      reporterRole: 'PATIENT',
      suspectMedication: 'Aspirin 81mg',
      vitalCorrelationType: 'BLOOD_PRESSURE',
      vitalCorrelationValue: '118/78',
      severity: 'MILD',
      status: 'RESOLVED',
      description: 'Mild stomach discomfort following morning dosage.',
      createdAt: '2026-09-14T10:15:00Z',
    },
  ];

  const sampleCdsAlerts = [
    {
      id: 'cds-1',
      alertType: 'DRUG_VITAL_INTERACTION',
      severity: 'CRITICAL',
      title: 'Drug-Vital Contraindication: Beta-Blocker + Severe Bradycardia',
      description: 'Metoprolol active prescription paired with recorded Heart Rate of 46 bpm (LOINC 8867-4). High risk of heart block.',
      recommendation: 'Withhold Beta-Blocker dose and request immediate attending clinician evaluation.',
    },
    {
      id: 'cds-2',
      alertType: 'POLYPHARMACY',
      severity: 'MEDIUM',
      title: 'Polypharmacy Surveillance Notice (5 Active Prescriptions)',
      description: 'Patient currently taking Lisinopril, Metoprolol, Metformin, Aspirin, and Atorvastatin.',
      recommendation: 'Perform formal medication reconciliation before adding additional therapies.',
    },
  ];

  const handleReportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setReportSuccess(null);

    setTimeout(() => {
      setIsSubmitting(false);
      setReportSuccess(`Adverse Safety Incident logged successfully (ID: adv-${Math.floor(Math.random() * 9000 + 1000)})`);
    }, 600);
  };

  const handleRunCdsEvaluation = () => {
    setEvalResult({
      evaluatedAt: new Date().toLocaleTimeString(),
      alertsCount: 2,
      criticalCount: 1,
      status: 'EVALUATED_SAFE_WITH_WARNINGS',
    });
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-2xl text-slate-100 mt-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center pb-4 border-b border-slate-800 gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 text-xs font-semibold uppercase tracking-wider bg-rose-500/20 text-rose-400 border border-rose-500/30 rounded-full">
              Milestone 27 — Safety Engine
            </span>
            <span className="px-2.5 py-1 text-xs font-medium bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-full">
              WHO / HL7 Standardized
            </span>
          </div>
          <h2 className="text-xl font-bold mt-2 text-white flex items-center gap-2">
            <svg className="w-5 h-5 text-rose-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            Clinical Decision Support & Adverse Event Surveillance
          </h2>
        </div>

        <button
          onClick={handleRunCdsEvaluation}
          className="px-4 py-2 bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 text-white font-medium rounded-lg text-sm transition-all shadow-lg flex items-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          Run Real-Time CDS Check
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-800 mt-4 overflow-x-auto">
        <button
          onClick={() => setActiveTab('REPORT')}
          className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 whitespace-nowrap ${
            activeTab === 'REPORT'
              ? 'border-rose-500 text-rose-400 bg-rose-500/10'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Report Adverse Event
        </button>
        <button
          onClick={() => setActiveTab('HISTORY')}
          className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 whitespace-nowrap ${
            activeTab === 'HISTORY'
              ? 'border-rose-500 text-rose-400 bg-rose-500/10'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Patient Safety History ({sampleEvents.length})
        </button>
        <button
          onClick={() => setActiveTab('CDS_RULES')}
          className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 whitespace-nowrap ${
            activeTab === 'CDS_RULES'
              ? 'border-rose-500 text-rose-400 bg-rose-500/10'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Drug-Vital CDS Alerts ({sampleCdsAlerts.length})
        </button>
        <button
          onClick={() => setActiveTab('COHORT')}
          className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 whitespace-nowrap ${
            activeTab === 'COHORT'
              ? 'border-rose-500 text-rose-400 bg-rose-500/10'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Cohort Incident Surveillance
        </button>
      </div>

      {/* Evaluation Result Toast */}
      {evalResult && (
        <div className="mt-4 p-3 bg-slate-800/90 border border-slate-700 rounded-lg flex items-center justify-between text-xs">
          <span className="text-slate-300">
            Last CDS Evaluation at <strong className="text-rose-400">{evalResult.evaluatedAt}</strong>: Identified{' '}
            <strong className="text-amber-400">{evalResult.alertsCount} CDS Alerts</strong> ({evalResult.criticalCount} Critical).
          </span>
          <span className="text-emerald-400 font-mono">Consent Guarded: PASS</span>
        </div>
      )}

      {/* Tab 1: Report Adverse Event */}
      {activeTab === 'REPORT' && (
        <form onSubmit={handleReportSubmit} className="mt-6 space-y-4 max-w-2xl">
          {reportSuccess && (
            <div className="p-3 bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-sm rounded-lg flex items-center justify-between">
              <span>{reportSuccess}</span>
              <button onClick={() => setReportSuccess(null)} className="text-emerald-400 hover:text-white font-bold">×</button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Suspect Medication</label>
              <input
                type="text"
                value={suspectMedication}
                onChange={(e) => setSuspectMedication(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-rose-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">WHO Adverse Severity</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as any)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-rose-500"
              >
                <option value="MILD">MILD — Self-limiting symptom</option>
                <option value="MODERATE">MODERATE — Requires clinical evaluation</option>
                <option value="SEVERE">SEVERE — Requires intervention</option>
                <option value="LIFE_THREATENING">LIFE_THREATENING — Urgent care</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Correlated Vital Type</label>
              <select
                value={vitalType}
                onChange={(e) => setVitalType(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-rose-500"
              >
                <option value="BLOOD_PRESSURE">Blood Pressure (LOINC 85354-9)</option>
                <option value="HEART_RATE">Heart Rate (LOINC 8867-4)</option>
                <option value="SPO2">SpO2 Oxygen Saturation (LOINC 2708-6)</option>
                <option value="BLOOD_GLUCOSE">Blood Glucose (LOINC 2339-0)</option>
                <option value="TEMPERATURE">Body Temperature (LOINC 8310-5)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Observed Vital Value</label>
              <input
                type="text"
                value={vitalValue}
                onChange={(e) => setVitalValue(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-rose-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Clinical Description & Symptoms</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-rose-500"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-rose-600 hover:bg-rose-500 text-white font-semibold py-2.5 rounded-lg text-sm transition-colors shadow-lg disabled:opacity-50"
          >
            {isSubmitting ? 'Logging Incident...' : 'Submit Adverse Safety Incident Report'}
          </button>
        </form>
      )}

      {/* Tab 2: Patient Safety History */}
      {activeTab === 'HISTORY' && (
        <div className="mt-6 space-y-3">
          {sampleEvents.map((evt) => (
            <div key={evt.id} className="p-4 bg-slate-800/80 border border-slate-700 rounded-lg flex flex-col md:flex-row justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 text-xs font-bold rounded ${
                    evt.severity === 'SEVERE' ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40' : 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                  }`}>
                    {evt.severity}
                  </span>
                  <span className="text-xs font-mono text-slate-400">{evt.id}</span>
                  <span className="text-xs text-slate-400">· Reported by {evt.reporterRole}</span>
                </div>
                <h4 className="text-sm font-semibold text-white mt-1">Suspect: {evt.suspectMedication}</h4>
                <p className="text-xs text-slate-300">{evt.description}</p>
                <div className="text-xs text-slate-400 mt-1">
                  Correlated Vital: <span className="font-mono text-slate-200">{evt.vitalCorrelationType} ({evt.vitalCorrelationValue})</span>
                </div>
              </div>
              <div className="flex flex-col items-end justify-between text-right">
                <span className="px-2.5 py-1 text-xs font-medium rounded-full bg-slate-700 text-slate-300">
                  {evt.status}
                </span>
                <span className="text-xs text-slate-400">{new Date(evt.createdAt).toLocaleDateString()}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 3: Drug-Vital CDS Alerts */}
      {activeTab === 'CDS_RULES' && (
        <div className="mt-6 space-y-4">
          {sampleCdsAlerts.map((alert) => (
            <div key={alert.id} className="p-4 bg-rose-950/30 border border-rose-800/50 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-0.5 text-xs font-bold rounded-full bg-rose-500/20 text-rose-400 border border-rose-500/40">
                  {alert.severity} — {alert.alertType}
                </span>
                <span className="text-xs font-mono text-slate-400">{alert.id}</span>
              </div>
              <h4 className="text-sm font-bold text-rose-300">{alert.title}</h4>
              <p className="text-xs text-slate-300">{alert.description}</p>
              <div className="p-2.5 bg-slate-900/90 border border-slate-800 rounded text-xs text-emerald-400">
                <strong>Clinical Recommendation:</strong> {alert.recommendation}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 4: Cohort Incident Surveillance */}
      {activeTab === 'COHORT' && (
        <div className="mt-6 p-4 bg-slate-800/60 border border-slate-700 rounded-lg space-y-4 text-xs">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
            <div className="p-3 bg-slate-900 border border-slate-700 rounded-lg">
              <div className="text-slate-400">Total Safety Incidents</div>
              <div className="text-xl font-bold text-white mt-1">2</div>
            </div>
            <div className="p-3 bg-slate-900 border border-slate-700 rounded-lg">
              <div className="text-slate-400">Under Active Review</div>
              <div className="text-xl font-bold text-amber-400 mt-1">1</div>
            </div>
            <div className="p-3 bg-slate-900 border border-slate-700 rounded-lg">
              <div className="text-slate-400">Resolved / Closed</div>
              <div className="text-xl font-bold text-emerald-400 mt-1">1</div>
            </div>
            <div className="p-3 bg-slate-900 border border-slate-700 rounded-lg">
              <div className="text-slate-400">FHIR R4 Export</div>
              <div className="text-xl font-bold text-cyan-400 mt-1">READY</div>
            </div>
          </div>
          <div className="text-slate-400 text-center pt-2">
            Hospital Cohort Incident Surveillance is isolated to current tenant boundary (`hosp-1`). Cross-hospital access strictly prohibited.
          </div>
        </div>
      )}
    </div>
  );
}
