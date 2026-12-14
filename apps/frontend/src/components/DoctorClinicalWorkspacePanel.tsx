'use client';

import React, { useState, useEffect } from 'react';
import {
  Stethoscope,
  Search,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  Activity,
  Calendar,
  Pill,
  ArrowRightLeft,
  Bot,
  Shield,
  Filter,
  Eye,
  Check,
  X,
  AlertOctagon,
  ChevronRight,
  UserCheck,
  Building2,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../lib/api';

export const DoctorClinicalWorkspacePanel: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'WORKLIST' | 'SEARCH' | 'SNAPSHOT' | 'TIMELINE' | 'SAFETY' | 'NOTES'>('OVERVIEW');
  const [overviewData, setOverviewData] = useState<any>(null);
  const [worklistData, setWorklistData] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  
  // Patient-specific views state
  const [snapshotData, setSnapshotData] = useState<any>(null);
  const [timelineData, setTimelineData] = useState<any>(null);
  const [timelineFilter, setTimelineFilter] = useState<string>('');
  const [safetyData, setSafetyData] = useState<any>(null);
  const [consultPrepData, setConsultPrepData] = useState<any>(null);
  const [aiSummaryResult, setAiSummaryResult] = useState<any>(null);
  const [notesData, setNotesData] = useState<any>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    loadOverview();
    loadWorklist();
  }, []);

  useEffect(() => {
    if (selectedPatientId) {
      loadPatientDetails(selectedPatientId);
    }
  }, [selectedPatientId]);

  const loadOverview = async () => {
    try {
      const data = await apiRequest('/v1/clinical-workspace/overview');
      setOverviewData(data);
    } catch (err: any) {
      // Graceful fallback for demo or dev environment
    }
  };

  const loadWorklist = async () => {
    try {
      const data = await apiRequest('/v1/clinical-workspace/worklist');
      setWorklistData(data);
    } catch (err: any) {}
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest(`/v1/clinical-workspace/search-patients?query=${encodeURIComponent(searchQuery)}`);
      setSearchResults(res.patients || []);
      if ((res.patients || []).length === 0) {
        setError('No authorized patients found matching query within your hospital tenant scope.');
      }
    } catch (err: any) {
      setError(err.message || 'Error searching authorized patients.');
    } finally {
      setLoading(false);
    }
  };

  const loadPatientDetails = async (patientId: string) => {
    setLoading(true);
    setError(null);
    try {
      const [snapRes, timeRes, safeRes, prepRes, noteRes] = await Promise.all([
        apiRequest(`/v1/clinical-workspace/patient/${patientId}/summary`),
        apiRequest(`/v1/clinical-workspace/patient/${patientId}/timeline`),
        apiRequest(`/v1/clinical-workspace/patient/${patientId}/vitals`),
        apiRequest(`/v1/clinical-workspace/patient/${patientId}/consultation-prep`),
        apiRequest(`/v1/clinical-workspace/patient/${patientId}/notes`),
      ]);
      setSnapshotData(snapRes);
      setTimelineData(timeRes);
      setSafetyData(safeRes);
      setConsultPrepData(prepRes);
      setNotesData(noteRes);
    } catch (err: any) {
      setError(err.message || 'Patient access denied: Active patient consent or doctor authorization required.');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateAiSummary = async () => {
    if (!selectedPatientId) return;
    setLoading(true);
    try {
      const res = await apiRequest('/v1/clinical-workspace/ai-summary', {
        method: 'POST',
        body: JSON.stringify({
          patientId: selectedPatientId,
          summaryType: 'GENERAL',
        }),
      });
      setAiSummaryResult(res);
      setSuccess('Advisory AI Clinical Summary generated.');
    } catch (err: any) {
      setError(err.message || 'Failed to generate AI summary.');
    } finally {
      setLoading(false);
    }
  };

  const handleReviewNote = async (draftId: string, status: 'APPROVED' | 'REJECTED') => {
    setLoading(true);
    try {
      await apiRequest(`/v1/clinical-workspace/notes/${draftId}/approve`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      setSuccess(`Clinical Note Draft ${status.toLowerCase()} successfully.`);
      if (selectedPatientId) loadPatientDetails(selectedPatientId);
    } catch (err: any) {
      setError(err.message || `Failed to update note status.`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 text-slate-900 shadow-sm space-y-6">
      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-700">
            <Stethoscope className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex flex-wrap items-center gap-2">
              <span>Doctor &amp; Clinical Workflow Intelligence</span>
              <span className="text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                Clinician Workspace
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Unified clinician workspace, longitudinal timeline, priority worklist &amp; consent-bound safety surveillance.
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav aria-label="Clinician Workspace Tabs" className="flex flex-wrap gap-1.5">
          {[
            { key: 'OVERVIEW', label: 'Overview', icon: Building2 },
            { key: 'WORKLIST', label: `Worklist (${worklistData?.totalItems || 0})`, icon: AlertTriangle },
            { key: 'SEARCH', label: 'Patient Search', icon: Search },
            { key: 'SNAPSHOT', label: 'Clinical Snapshot', icon: Activity },
            { key: 'TIMELINE', label: 'Timeline', icon: Clock },
            { key: 'SAFETY', label: 'Vitals & Safety', icon: Shield },
            { key: 'NOTES', label: 'Notes Workflow', icon: FileText },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as any)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  isActive
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Alerts / Feedback */}
      {error && (
        <div role="alert" className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-center justify-between">
          <span className="flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 text-rose-600 shrink-0" />
            {error}
          </span>
          <button onClick={() => setError(null)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
        </div>
      )}

      {success && (
        <div role="status" className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {success}
          </span>
          <button onClick={() => setSuccess(null)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'OVERVIEW' && (
        <section aria-labelledby="overview-heading" className="space-y-6">
          <h3 id="overview-heading" className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-emerald-700" />
            Clinician Operational Dashboard
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
              <div className="flex items-center justify-between text-slate-600 text-xs font-medium">
                <span>Today&apos;s Appointments</span>
                <Calendar className="w-4 h-4 text-emerald-700" />
              </div>
              <p className="text-2xl font-bold text-slate-900 mt-2">{overviewData?.todaysAppointmentsCount || 0}</p>
            </div>

            <div className="p-4 bg-rose-50/70 border border-rose-200 rounded-lg">
              <div className="flex items-center justify-between text-rose-800 text-xs font-medium">
                <span>Critical Safety Alerts</span>
                <AlertTriangle className="w-4 h-4 text-rose-600" />
              </div>
              <p className="text-2xl font-bold text-rose-700 mt-2">{overviewData?.criticalAlertsCount || 0}</p>
            </div>

            <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-lg">
              <div className="flex items-center justify-between text-amber-800 text-xs font-medium">
                <span>Overdue Care Tasks</span>
                <Clock className="w-4 h-4 text-amber-600" />
              </div>
              <p className="text-2xl font-bold text-amber-700 mt-2">{overviewData?.overdueCareTasksCount || 0}</p>
            </div>

            <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-lg">
              <div className="flex items-center justify-between text-emerald-800 text-xs font-medium">
                <span>Pending Draft Notes</span>
                <FileText className="w-4 h-4 text-emerald-700" />
              </div>
              <p className="text-2xl font-bold text-emerald-800 mt-2">{overviewData?.pendingDraftNotesCount || 0}</p>
            </div>
          </div>

          {/* Today's Schedule List */}
          <div className="p-5 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
            <h4 className="text-sm font-semibold text-slate-900">Today&apos;s Patient Consultations</h4>
            {(overviewData?.todaysAppointments || []).length === 0 ? (
              <p className="text-xs text-slate-500">No scheduled appointments for today.</p>
            ) : (
              <div className="space-y-2">
                {overviewData?.todaysAppointments?.map((appt: any) => (
                  <div key={appt.id} className="p-3 bg-white border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3">
                      <div className="px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-md font-mono font-semibold">
                        {appt.timeSlot || '09:00 AM'}
                      </div>
                      <div>
                        <p className="font-semibold text-slate-900">{appt.patient?.fullName || 'Patient'}</p>
                        <p className="text-slate-500 text-[11px]">{appt.type} &mdash; {appt.reason || 'Routine Visit'}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setSelectedPatientId(appt.patientId);
                        setActiveTab('SNAPSHOT');
                      }}
                      className="px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-700 hover:text-white font-semibold rounded-lg transition-colors self-start sm:self-center"
                    >
                      Open Snapshot
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 2: PRIORITY WORKLIST */}
      {activeTab === 'WORKLIST' && (
        <section aria-labelledby="worklist-heading" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 id="worklist-heading" className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Clinical Priority Worklist
            </h3>
            <span className="text-xs text-slate-600 bg-slate-100 border border-slate-200 px-3 py-1 rounded-full">
              Explainable &amp; Non-Autonomous Prioritization
            </span>
          </div>

          <div className="space-y-3">
            {(worklistData?.worklist || []).map((item: any) => {
              const priorityColors: Record<string, string> = {
                CRITICAL: 'bg-rose-50 text-rose-800 border-rose-200',
                HIGH: 'bg-amber-50 text-amber-800 border-amber-200',
                MEDIUM: 'bg-slate-100 text-slate-700 border-slate-200',
                LOW: 'bg-emerald-50 text-emerald-800 border-emerald-200',
              };

              return (
                <div key={item.id} className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2.5 py-0.5 border text-[11px] font-semibold rounded-full font-mono ${priorityColors[item.priority] || priorityColors.LOW}`}>
                        {item.priority}
                      </span>
                      <span className="text-xs text-emerald-800 font-mono">[{item.sourceType}]</span>
                      <h4 className="text-sm font-semibold text-slate-900">{item.title}</h4>
                    </div>
                    <p className="text-xs text-slate-700">{item.description}</p>
                    <p className="text-[11px] text-slate-500">
                      Patient: <strong className="text-slate-800">{item.patientName}</strong> | Action: {item.actionRequired}
                    </p>
                  </div>

                  <button
                    onClick={() => {
                      setSelectedPatientId(item.patientId);
                      setActiveTab('SNAPSHOT');
                    }}
                    className="px-3.5 py-2 bg-white hover:bg-emerald-700 text-slate-800 hover:text-white border border-slate-300 text-xs font-semibold rounded-lg transition-colors self-start md:self-center shrink-0"
                  >
                    Drill Down
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* TAB 3: PATIENT SEARCH */}
      {activeTab === 'SEARCH' && (
        <section aria-labelledby="search-heading" className="space-y-4">
          <h3 id="search-heading" className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <Search className="w-4 h-4 text-emerald-700" />
            Tenant-Isolated Patient Search
          </h3>

          <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search authorized patient by name, phone, or ID..."
              className="flex-1 px-4 py-2.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs rounded-lg transition-colors"
            >
              Search
            </button>
          </form>

          {searchResults.length > 0 && (
            <div className="space-y-2">
              {searchResults.map((p) => (
                <div key={p.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900">{p.fullName}</p>
                    <p className="text-slate-500 text-[11px]">DOB: {new Date(p.dateOfBirth).toLocaleDateString()} | Gender: {p.gender} | Phone: {p.phone}</p>
                  </div>
                  <button
                    onClick={() => {
                      setSelectedPatientId(p.id);
                      setActiveTab('SNAPSHOT');
                    }}
                    className="px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold rounded-lg hover:bg-emerald-700 hover:text-white transition-colors self-start sm:self-center"
                  >
                    Select Patient
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: CLINICAL SNAPSHOT */}
      {activeTab === 'SNAPSHOT' && (
        <section aria-labelledby="snapshot-heading" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-3">
            <div>
              <h3 id="snapshot-heading" className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-emerald-700" />
                Authorized Clinical Snapshot: {snapshotData?.demographics?.fullName || selectedPatientId || 'No Patient Selected'}
              </h3>
              <p className="text-xs text-slate-500">Consent Verified Scope: Minimum Necessary Data</p>
            </div>

            <button
              onClick={handleGenerateAiSummary}
              disabled={loading || !selectedPatientId}
              className="flex items-center gap-2 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs rounded-lg transition-colors disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              Generate AI Summary
            </button>
          </div>

          {/* AI Clinical Summary Banner */}
          {aiSummaryResult && (
            <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-lg space-y-2 text-xs">
              <div className="flex items-center gap-2 text-emerald-800 font-semibold">
                <Bot className="w-4 h-4" />
                <span>{aiSummaryResult.mandatoryTag}</span>
              </div>
              <p className="text-slate-700 whitespace-pre-line">{aiSummaryResult.summaryText}</p>
            </div>
          )}

          {/* Pre-Consultation Preparation Section */}
          {consultPrepData && (
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3 text-xs">
              <h4 className="font-semibold text-slate-900 flex items-center gap-2">
                <Stethoscope className="w-4 h-4 text-emerald-700" />
                Clinical Consultation Preparation
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-1">
                  <p className="font-semibold text-slate-600 uppercase tracking-wider text-[10px]">SOURCE DATA</p>
                  <p className="text-slate-700">{consultPrepData?.SOURCE_DATA?.factSummary || JSON.stringify(consultPrepData?.SOURCE_DATA)}</p>
                </div>
                <div className="p-3 bg-white border border-emerald-200 rounded-lg space-y-1">
                  <p className="font-semibold text-emerald-800 uppercase tracking-wider text-[10px]">AI-GENERATED SUMMARY</p>
                  <p className="text-slate-700">{consultPrepData?.AI_GENERATED_SUMMARY}</p>
                </div>
              </div>
            </div>
          )}

          {/* Snapshot Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <h4 className="text-xs font-semibold text-slate-800 flex items-center gap-2">
                <Pill className="w-4 h-4 text-emerald-700" />
                Active Prescriptions
              </h4>
              {(snapshotData?.activePrescriptions || []).length === 0 ? (
                <p className="text-xs text-slate-500">No active prescriptions.</p>
              ) : (
                snapshotData?.activePrescriptions?.map((rx: any) => (
                  <div key={rx.id} className="p-2.5 bg-white border border-slate-200 rounded-lg text-xs space-y-1">
                    <p className="font-semibold text-slate-900">Prescription ({rx.medications?.length || 0} meds)</p>
                    <p className="text-slate-500 text-[11px]">{rx.medications?.map((m: any) => m.medicineName).join(', ')}</p>
                  </div>
                ))
              )}
            </div>

            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <h4 className="text-xs font-semibold text-slate-800 flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-700" />
                Recent Telemetry Vitals
              </h4>
              {(snapshotData?.recentVitals || []).length === 0 ? (
                <p className="text-xs text-slate-500">No recent vital readings.</p>
              ) : (
                snapshotData?.recentVitals?.map((v: any) => (
                  <div key={v.id} className="p-2 bg-white border border-slate-200 rounded-lg text-xs flex justify-between items-center">
                    <span className="font-medium text-slate-700">{v.vitalType}</span>
                    <span className={`font-mono font-bold ${v.isCritical ? 'text-rose-700' : v.isWarning ? 'text-amber-700' : 'text-emerald-700'}`}>
                      {v.vitalValue} {v.unit}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      )}

      {/* TAB 5: LONGITUDINAL TIMELINE */}
      {activeTab === 'TIMELINE' && (
        <section aria-labelledby="timeline-heading" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 id="timeline-heading" className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-700" />
              Longitudinal Clinical Timeline
            </h3>
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-slate-500" />
              <select
                value={timelineFilter}
                onChange={(e) => setTimelineFilter(e.target.value)}
                className="bg-white border border-slate-300 text-xs rounded-lg px-3 py-1.5 text-slate-800"
              >
                <option value="">All Event Types</option>
                <option value="APPOINTMENT">Appointments</option>
                <option value="MEDICAL_RECORD">Medical Records</option>
                <option value="PRESCRIPTION">Prescriptions</option>
                <option value="VITAL">Vitals</option>
                <option value="CDS_ALERT">CDS Alerts</option>
                <option value="CARE_TASK">Care Tasks</option>
              </select>
            </div>
          </div>

          <div className="space-y-3 relative border-l-2 border-slate-200 ml-3 pl-5">
            {(timelineData?.events || [])
              .filter((e: any) => !timelineFilter || e.eventType === timelineFilter)
              .map((event: any) => (
                <div key={event.id} className="relative p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-xs">
                  <div className="absolute -left-[27px] top-4 w-3.5 h-3.5 rounded-full bg-emerald-600 border-2 border-white"></div>
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-emerald-800 font-mono">[{event.eventType}]</span>
                    <span className="text-[11px] text-slate-500">{new Date(event.timestamp).toLocaleString()}</span>
                  </div>
                  <h4 className="font-semibold text-slate-900">{event.title}</h4>
                  <p className="text-slate-700">{event.description}</p>
                  <p className="text-[11px] text-slate-500">Source: {event.source}</p>
                </div>
              ))}
          </div>
        </section>
      )}

      {/* TAB 6: VITALS & SAFETY */}
      {activeTab === 'SAFETY' && (
        <section aria-labelledby="safety-heading" className="space-y-4">
          <h3 id="safety-heading" className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <Shield className="w-4 h-4 text-emerald-700" />
            Vital &amp; Safety Surveillance Summary
          </h3>

          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Surveillance Status</span>
              <span className={`px-2.5 py-0.5 rounded-full font-mono font-semibold ${
                safetyData?.vitalStatus === 'CRITICAL' ? 'bg-rose-50 text-rose-800 border border-rose-200' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              }`}>
                {safetyData?.vitalStatus || 'STABLE'}
              </span>
            </div>

            <h4 className="text-xs font-semibold text-slate-800">Active CDS Alerts &amp; Evidence Links</h4>
            {(safetyData?.activeCdsAlerts || []).length === 0 ? (
              <p className="text-xs text-slate-500">No active CDS safety alerts for selected patient.</p>
            ) : (
              safetyData?.activeCdsAlerts?.map((alert: any) => (
                <div key={alert.id} className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs space-y-1">
                  <p className="font-semibold text-rose-900">{alert.title}</p>
                  <p className="text-slate-700">{alert.description}</p>
                  <p className="text-[11px] text-emerald-800 underline">Evidence Link: /api/v1/clinical/cds-alerts/{alert.id}</p>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* TAB 7: CLINICAL NOTE WORKFLOW */}
      {activeTab === 'NOTES' && (
        <section aria-labelledby="notes-heading" className="space-y-4">
          <h3 id="notes-heading" className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-700" />
            Clinical Note Approval Workflow (Human Boundary)
          </h3>

          {(notesData?.drafts || []).length === 0 ? (
            <p className="text-xs text-slate-500">No pending clinical note drafts for selected patient.</p>
          ) : (
            notesData?.drafts?.map((note: any) => (
              <div key={note.id} className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">Chief Concern: {note.chiefConcern}</span>
                  <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-full font-mono text-[11px]">
                    Status: {note.status}
                  </span>
                </div>
                <div className="p-3 bg-white border border-slate-200 rounded-lg space-y-1">
                  <p className="font-semibold text-slate-500 text-[10px]">ASSESSMENT DRAFT</p>
                  <p className="text-slate-800">{note.assessmentDraft}</p>
                </div>
                {note.status === 'AI_DRAFT' && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => handleReviewNote(note.id, 'APPROVED')}
                      className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-semibold rounded-lg flex items-center gap-1.5 transition-colors"
                    >
                      <Check className="w-4 h-4" /> Clinician Approve
                    </button>
                    <button
                      onClick={() => handleReviewNote(note.id, 'REJECTED')}
                      className="px-3.5 py-2 bg-rose-50 hover:bg-rose-700 text-rose-700 hover:text-white border border-rose-200 font-semibold rounded-lg flex items-center gap-1.5 transition-colors"
                    >
                      <X className="w-4 h-4" /> Reject Draft
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </section>
      )}
    </div>
  );
};
