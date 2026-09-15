'use client';

import React, { useState } from 'react';

export function ClinicalCopilotPanel() {
  const [activeTab, setActiveTab] = useState<'CONSULTATION' | 'NOTE_DRAFT' | 'CARE_PLAN' | 'REFERRAL_SYNTHESIS'>('CONSULTATION');

  // Form & State
  const [reasonForVisit, setReasonForVisit] = useState('Routine 3-month hypertension & diabetes follow-up consultation.');
  const [isAssembling, setIsAssembling] = useState(false);
  const [contextAssembled, setContextAssembled] = useState(false);

  // Note Drafter State
  const [chiefConcern, setChiefConcern] = useState('Hypertension follow-up & morning dizziness.');
  const [hpiText, setHpiText] = useState('Patient presents for routine follow-up. Reports occasional dizziness when standing.');
  const [assessmentText, setAssessmentText] = useState('[AI DRAFT] 1. Essential Hypertension (E11.9) — Controlled on Lisinopril. 2. Mild orthostatic dizziness — Monitor telemetry.');
  const [planText, setPlanText] = useState('[AI DRAFT] 1. Continue Lisinopril 10mg daily. 2. Monitor daily Blood Pressure telemetry via RPM. 3. Re-check in 4 weeks.');
  const [noteStatus, setNoteStatus] = useState<'AI_DRAFT' | 'APPROVED' | 'REJECTED'>('AI_DRAFT');

  // Care Plan State
  const [carePlanStatus, setCarePlanStatus] = useState<'PROPOSED' | 'ACTIVE'>('PROPOSED');
  const [tasks, setTasks] = useState([
    { id: 't-1', title: 'Daily Blood Pressure Telemetry Log', category: 'MONITORING', priority: 'HIGH', responsibleRole: 'PATIENT', status: 'PENDING' },
    { id: 't-2', title: 'Medication Adherence Confirmation', category: 'MEDICATION', priority: 'HIGH', responsibleRole: 'PATIENT', status: 'COMPLETED' },
    { id: 't-3', title: '30-Minute Low-Impact Aerobic Exercise', category: 'LIFESTYLE', priority: 'MEDIUM', responsibleRole: 'PATIENT', status: 'PENDING' },
    { id: 't-4', title: 'Cardiology Specialist Consultation Follow-up', category: 'REFERRAL', priority: 'MEDIUM', responsibleRole: 'DOCTOR', status: 'PENDING' },
  ]);

  const handleAssembleContext = (e: React.FormEvent) => {
    e.preventDefault();
    setIsAssembling(true);
    setTimeout(() => {
      setIsAssembling(false);
      setContextAssembled(true);
    }, 600);
  };

  const handleApproveNote = () => {
    setNoteStatus('APPROVED');
  };

  const handleRejectNote = () => {
    setNoteStatus('REJECTED');
  };

  const handleApproveCarePlan = () => {
    setCarePlanStatus('ACTIVE');
  };

  const handleToggleTask = (taskId: string) => {
    setTasks(tasks.map(t => t.id === taskId ? { ...t, status: t.status === 'COMPLETED' ? 'PENDING' : 'COMPLETED' } : t));
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-2xl text-slate-100 mt-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center pb-4 border-b border-slate-800 gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 text-xs font-semibold uppercase tracking-wider bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 rounded-full">
              Milestone 28 — AI Co-Pilot & Care Plan
            </span>
            <span className="px-2.5 py-1 text-xs font-medium bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-full">
              Clinician Authorization Required
            </span>
          </div>
          <h2 className="text-xl font-bold mt-2 text-white flex items-center gap-2">
            <svg className="w-5 h-5 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
            </svg>
            Clinical AI Consultation Co-Pilot
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 font-mono">
            Role Boundary: <strong className="text-indigo-400">AI Recommends $\rightarrow$ Clinician Decides</strong>
          </span>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-800 mt-4 overflow-x-auto">
        <button
          onClick={() => setActiveTab('CONSULTATION')}
          className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 whitespace-nowrap ${
            activeTab === 'CONSULTATION'
              ? 'border-indigo-500 text-indigo-400 bg-indigo-500/10'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Consultation Workspace
        </button>
        <button
          onClick={() => setActiveTab('NOTE_DRAFT')}
          className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 whitespace-nowrap ${
            activeTab === 'NOTE_DRAFT'
              ? 'border-indigo-500 text-indigo-400 bg-indigo-500/10'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          AI Clinical Note Drafter
        </button>
        <button
          onClick={() => setActiveTab('CARE_PLAN')}
          className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 whitespace-nowrap ${
            activeTab === 'CARE_PLAN'
              ? 'border-indigo-500 text-indigo-400 bg-indigo-500/10'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Dynamic Care Plan Engine ({tasks.length})
        </button>
        <button
          onClick={() => setActiveTab('REFERRAL_SYNTHESIS')}
          className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 whitespace-nowrap ${
            activeTab === 'REFERRAL_SYNTHESIS'
              ? 'border-indigo-500 text-indigo-400 bg-indigo-500/10'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Referral Synthesis Builder
        </button>
      </div>

      {/* Tab 1: Consultation Workspace */}
      {activeTab === 'CONSULTATION' && (
        <div className="mt-6 space-y-4 max-w-3xl">
          <form onSubmit={handleAssembleContext} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Reason for Visit / Encounter Context</label>
              <textarea
                rows={2}
                value={reasonForVisit}
                onChange={(e) => setReasonForVisit(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <button
              type="submit"
              disabled={isAssembling}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-lg text-sm transition-colors shadow-lg disabled:opacity-50"
            >
              {isAssembling ? 'Assembling Minimum-Necessary Context...' : 'Assemble Clinical Context & Generate AI Advisory'}
            </button>
          </form>

          {contextAssembled && (
            <div className="space-y-4 pt-4 border-t border-slate-800">
              <div className="p-4 bg-slate-950 border border-slate-800 rounded-lg space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">Factual Clinical Context (Source Verified)</span>
                  <span className="text-xs font-mono text-slate-400">Consent Guard: ACTIVE</span>
                </div>
                <p className="text-xs text-slate-200">
                  <strong>Active Prescriptions:</strong> Lisinopril 10mg, Metformin 850mg, Atorvastatin 20mg.<br />
                  <strong>Recent RPM Vitals:</strong> Blood Pressure: 120/80 mmHg (LOINC 85354-9), Heart Rate: 72 bpm.<br />
                  <strong>CDS Safety Signals:</strong> 0 Critical Contraindications. Polypharmacy Notice: 3 active meds.
                </p>
              </div>

              <div className="p-4 bg-indigo-950/30 border border-indigo-800/50 rounded-lg space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-400">AI Co-Pilot Structured Advisory Summary</span>
                  <span className="text-xs font-semibold text-amber-400 bg-amber-500/20 px-2 py-0.5 rounded">AI DRAFT — CLINICIAN REVIEW REQUIRED</span>
                </div>
                <p className="text-xs text-slate-300">
                  Patient presents with well-controlled hypertension and blood glucose parameters. Telemetry trends indicate stable 30-day trajectory. Recommend continuation of current Lisinopril dosage with routine quarterly renal panel and vital sign monitoring.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: AI Clinical Note Drafter */}
      {activeTab === 'NOTE_DRAFT' && (
        <div className="mt-6 space-y-4 max-w-3xl">
          <div className="flex items-center justify-between p-3 bg-slate-800/80 border border-slate-700 rounded-lg">
            <span className="text-xs text-slate-300">
              Note Status: <strong className={noteStatus === 'APPROVED' ? 'text-emerald-400 font-bold' : noteStatus === 'REJECTED' ? 'text-rose-400 font-bold' : 'text-amber-400 font-bold'}>{noteStatus}</strong>
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={handleRejectNote}
                className="px-3 py-1 bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/40 text-rose-300 text-xs font-semibold rounded transition-colors"
              >
                Reject Draft
              </button>
              <button
                onClick={handleApproveNote}
                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded transition-colors shadow"
              >
                Approve & Finalize Note
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Chief Concern</label>
              <input
                type="text"
                value={chiefConcern}
                onChange={(e) => setChiefConcern(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">History of Present Illness (HPI)</label>
              <textarea
                rows={2}
                value={hpiText}
                onChange={(e) => setHpiText(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Assessment Draft (AI Suggested)</label>
              <textarea
                rows={3}
                value={assessmentText}
                onChange={(e) => setAssessmentText(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-indigo-200 focus:outline-none focus:border-indigo-500 font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase mb-1">Plan Draft (AI Suggested)</label>
              <textarea
                rows={3}
                value={planText}
                onChange={(e) => setPlanText(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-indigo-200 focus:outline-none focus:border-indigo-500 font-mono text-xs"
              />
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Dynamic Care Plan Engine */}
      {activeTab === 'CARE_PLAN' && (
        <div className="mt-6 space-y-4 max-w-3xl">
          <div className="flex items-center justify-between p-3 bg-slate-800/80 border border-slate-700 rounded-lg">
            <div>
              <span className="text-xs text-slate-300">
                Care Plan Status: <strong className={carePlanStatus === 'ACTIVE' ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>{carePlanStatus}</strong>
              </span>
              <span className="text-xs text-slate-400 ml-3">Proposed by AI · Clinician Approval Required</span>
            </div>
            {carePlanStatus === 'PROPOSED' && (
              <button
                onClick={handleApproveCarePlan}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded transition-colors shadow"
              >
                Approve & Activate Care Plan
              </button>
            )}
          </div>

          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-white">Care Plan Tasks & Orchestration Checklist</h4>
            {tasks.map((t) => (
              <div key={t.id} className="p-3 bg-slate-800 border border-slate-700 rounded-lg flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={t.status === 'COMPLETED'}
                    onChange={() => handleToggleTask(t.id)}
                    className="rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <div className={`text-xs font-medium ${t.status === 'COMPLETED' ? 'line-through text-slate-400' : 'text-slate-100'}`}>
                      {t.title}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Category: <span className="text-slate-300">{t.category}</span> · Role: <span className="text-slate-300">{t.responsibleRole}</span> · Priority: <span className="text-amber-400">{t.priority}</span>
                    </div>
                  </div>
                </div>
                <span className={`px-2 py-0.5 text-[10px] font-bold rounded ${t.status === 'COMPLETED' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-700 text-slate-300'}`}>
                  {t.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 4: Referral Synthesis Builder */}
      {activeTab === 'REFERRAL_SYNTHESIS' && (
        <div className="mt-6 space-y-4 max-w-3xl">
          <div className="p-4 bg-slate-950 border border-slate-800 rounded-lg space-y-3">
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <svg className="w-4 h-4 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
              </svg>
              Multidisciplinary AI Referral Synthesis Draft
            </h4>
            <p className="text-xs text-slate-300 font-mono bg-slate-900 p-3 border border-slate-800 rounded">
              [AI REFERRAL SYNTHESIS DRAFT — CLINICIAN REVIEW REQUIRED]<br />
              Referral from Hospital "hosp-1" to Hospital "hosp-2" (Cardiology).<br />
              Reason: "Routine quarterly cardiology consultation and antiplatelet therapy evaluation."<br />
              Active Clinical Trajectory: Patient is receiving Remote Patient Monitoring vitals telemetry. BP: 120/80 mmHg, HR: 72 bpm.<br />
              Primary Goal: Multidisciplinary specialist consultation and treatment plan alignment.
            </p>
            <div className="flex justify-end">
              <button
                onClick={() => alert('Referral Synthesis Approved & Exported to FHIR R4 Bundle')}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-lg text-xs transition-colors shadow"
              >
                Approve & Export Referral Synthesis
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
