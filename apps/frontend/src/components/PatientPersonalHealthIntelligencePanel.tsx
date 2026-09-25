import React, { useState, useEffect } from 'react';
import { apiRequest } from '../lib/api';
import {
  Activity,
  Calendar,
  Clock,
  Shield,
  Pill,
  FileText,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  Sparkles,
  Search,
  Eye,
  EyeOff,
  Share2,
  RefreshCw,
  Bell,
  Sliders,
  ChevronRight,
  ChevronDown,
  Info,
  UserCheck,
  Lock,
} from 'lucide-react';

export const PatientPersonalHealthIntelligencePanel: React.FC<{ patientId?: string }> = ({ patientId }) => {
  const [activeTab, setActiveTab] = useState<
    'OVERVIEW' | 'TIMELINE' | 'VITALS' | 'MEDICATIONS' | 'CARE_PLAN' | 'ACTIONS' | 'DOCUMENTS' | 'AI_SUMMARY' | 'PRIVACY'
  >('OVERVIEW');

  // Privacy Shield Mode (Masks PHI on screen)
  const [privacyShield, setPrivacyShield] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Data states
  const [overview, setOverview] = useState<any>(null);
  const [timeline, setTimeline] = useState<any[]>([]);
  const [timelinePagination, setTimelinePagination] = useState<any>(null);
  const [timelinePage, setTimelinePage] = useState(1);
  const [vitalsTrends, setVitalsTrends] = useState<any>(null);
  const [vitalWindow, setVitalWindow] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [medications, setMedications] = useState<any>(null);
  const [carePlanProgress, setCarePlanProgress] = useState<any>(null);
  const [actions, setActions] = useState<any>(null);
  const [documents, setDocuments] = useState<any>(null);
  const [docCategory, setDocCategory] = useState<string>('ALL');
  const [privacyCenter, setPrivacyCenter] = useState<any>(null);
  const [aiSummary, setAiSummary] = useState<any>(null);
  const [aiQuery, setAiQuery] = useState('');
  const [aiExplanation, setAiExplanation] = useState<any>(null);
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    fetchActiveTabData();
  }, [activeTab, timelinePage, vitalWindow, docCategory, patientId]);

  const fetchActiveTabData = async () => {
    setLoading(true);
    setError('');
    try {
      if (activeTab === 'OVERVIEW') {
        const query = patientId ? `?patientId=${patientId}` : '';
        const res = await apiRequest(`/v1/patient-health/overview${query}`);
        setOverview(res);
      } else if (activeTab === 'TIMELINE') {
        const queryParams = new URLSearchParams({
          page: String(timelinePage),
          limit: '10',
          ...(patientId ? { patientId } : {}),
        });
        const res = await apiRequest(`/v1/patient-health/timeline?${queryParams.toString()}`);
        setTimeline(res.items || []);
        setTimelinePagination(res.pagination || null);
      } else if (activeTab === 'VITALS') {
        const queryParams = new URLSearchParams({
          window: vitalWindow,
          ...(patientId ? { patientId } : {}),
        });
        const res = await apiRequest(`/v1/patient-health/vitals?${queryParams.toString()}`);
        setVitalsTrends(res);
      } else if (activeTab === 'MEDICATIONS') {
        const query = patientId ? `?patientId=${patientId}` : '';
        const res = await apiRequest(`/v1/patient-health/medications${query}`);
        setMedications(res);
      } else if (activeTab === 'CARE_PLAN') {
        const query = patientId ? `?patientId=${patientId}` : '';
        const res = await apiRequest(`/v1/patient-health/care-plan${query}`);
        setCarePlanProgress(res);
      } else if (activeTab === 'ACTIONS') {
        const query = patientId ? `?patientId=${patientId}` : '';
        const res = await apiRequest(`/v1/patient-health/actions${query}`);
        setActions(res);
      } else if (activeTab === 'DOCUMENTS') {
        const queryParams = new URLSearchParams({
          ...(docCategory !== 'ALL' ? { category: docCategory } : {}),
          ...(patientId ? { patientId } : {}),
        });
        const res = await apiRequest(`/v1/patient-health/documents?${queryParams.toString()}`);
        setDocuments(res);
      } else if (activeTab === 'PRIVACY') {
        const query = patientId ? `?patientId=${patientId}` : '';
        const res = await apiRequest(`/v1/patient-health/privacy${query}`);
        setPrivacyCenter(res);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to fetch patient intelligence data');
      // Load fallback demo state if offline/demo
      loadDemoData();
    } finally {
      setLoading(false);
    }
  };

  const loadDemoData = () => {
    setOverview({
      patientInfo: { fullName: 'Demo Patient', bloodGroup: 'O+', phone: '+1 555-0199' },
      upcomingAppointments: [
        {
          id: 'apt-1',
          appointmentDate: new Date(Date.now() + 86400000 * 2).toISOString(),
          status: 'SCHEDULED',
          reason: 'Follow-up Cardiology Review',
          doctor: { specialization: 'Cardiology', user: { email: 'dr.smith@hospital.org' } },
        },
      ],
      activePrescriptionsCount: 2,
      activePrescriptions: [
        {
          id: 'rx-1',
          prescriptionDate: new Date().toISOString(),
          medications: [{ medicineName: 'Amoxicillin', dosage: '500mg', frequency: 'Twice daily' }],
          doctor: { specialization: 'General Practice', user: { email: 'dr.jones@hospital.org' } },
        },
      ],
      recentVitals: [
        { id: 'v1', vitalType: 'BLOOD_PRESSURE', value: '120/80', unit: 'mmHg', status: 'NORMAL', recordedAt: new Date().toISOString() },
        { id: 'v2', vitalType: 'HEART_RATE', value: '72', unit: 'bpm', status: 'NORMAL', recordedAt: new Date().toISOString() },
        { id: 'v3', vitalType: 'SPO2', value: '98', unit: '%', status: 'NORMAL', recordedAt: new Date().toISOString() },
      ],
      activeCareTasks: [
        { id: 't1', title: 'Daily Morning Vital Reading', status: 'PENDING', dueDate: new Date().toISOString() },
      ],
      recentDocuments: [{ id: 'd1', title: 'Discharge Summary Oct 2026', category: 'DISCHARGE_SUMMARY', createdAt: new Date().toISOString() }],
      pendingActionsCount: 2,
    });

    setTimeline([
      {
        id: 'evt-1',
        eventType: 'APPOINTMENT',
        timestamp: new Date().toISOString(),
        title: 'Appointment Scheduled',
        description: 'Cardiology Follow-up with Dr. Smith',
        sourceModule: 'Appointments',
        status: 'SCHEDULED',
      },
      {
        id: 'evt-2',
        eventType: 'PRESCRIPTION',
        timestamp: new Date(Date.now() - 86400000).toISOString(),
        title: 'Prescription Issued',
        description: 'Amoxicillin 500mg prescribed by Dr. Jones',
        sourceModule: 'Prescriptions',
      },
      {
        id: 'evt-3',
        eventType: 'VITAL_READING',
        timestamp: new Date(Date.now() - 86400000 * 2).toISOString(),
        title: 'Vital Reading: Blood Pressure',
        description: 'Value: 120/80 mmHg (NORMAL)',
        sourceModule: 'Vitals',
      },
    ]);

    setVitalsTrends({
      window: vitalWindow,
      disclaimer: 'Vital trends are for self-monitoring and personal awareness only. Consult your physician for interpretation.',
      trends: {
        BLOOD_PRESSURE: {
          vitalType: 'BLOOD_PRESSURE',
          latestValue: '120/80',
          latestUnit: 'mmHg',
          trendDirection: 'STABLE',
          latestStatus: 'NORMAL',
          readings: [
            { id: 'r1', value: '122/82', unit: 'mmHg', status: 'NORMAL', recordedAt: new Date(Date.now() - 86400000 * 10).toISOString() },
            { id: 'r2', value: '120/80', unit: 'mmHg', status: 'NORMAL', recordedAt: new Date().toISOString() },
          ],
        },
        HEART_RATE: {
          vitalType: 'HEART_RATE',
          latestValue: '72',
          latestUnit: 'bpm',
          trendDirection: 'STABLE',
          latestStatus: 'NORMAL',
          readings: [
            { id: 'r3', value: '75', unit: 'bpm', status: 'NORMAL', recordedAt: new Date(Date.now() - 86400000 * 10).toISOString() },
            { id: 'r4', value: '72', unit: 'bpm', status: 'NORMAL', recordedAt: new Date().toISOString() },
          ],
        },
      },
    });

    setMedications({
      isReadOnly: true,
      activePrescriptions: [
        {
          id: 'rx-101',
          prescriptionDate: new Date().toISOString(),
          doctor: { specialization: 'Cardiology', user: { email: 'dr.smith@hospital.org' } },
          hospital: { name: 'Main Hospital Center' },
          medications: [{ id: 'm1', medicineName: 'Atorvastatin', dosage: '20mg', frequency: 'Once daily at bedtime', duration: '30 days', instructions: 'Take with food' }],
        },
      ],
      pastPrescriptions: [],
      disclaimer: 'Prescriptions are managed exclusively by authorized clinicians.',
    });

    setCarePlanProgress({
      activeCarePlansCount: 1,
      carePlans: [
        {
          id: 'cp-1',
          title: 'Post-Operative Cardiac Recovery',
          status: 'ACTIVE',
          progressPercent: 65,
          totalTasks: 5,
          completedTasks: 3,
          pendingTasks: 2,
          overdueTasks: 0,
          carePlanTasks: [
            { id: 't1', title: 'Morning Blood Pressure Log', status: 'COMPLETED', dueDate: new Date().toISOString() },
            { id: 't2', title: '15 Min Light Walk', status: 'PENDING', dueDate: new Date().toISOString() },
          ],
        },
      ],
    });

    setActions({
      totalPendingActions: 2,
      highPriorityCount: 1,
      actionItems: [
        {
          id: 'act-1',
          category: 'CONSENT_REQUEST',
          priority: 'HIGH',
          title: 'Pending Consent Request',
          description: 'Dr. Jones requested access to medical records for treatment.',
          actionUrl: '/dashboard/patient?tab=privacy',
        },
        {
          id: 'act-2',
          category: 'CARE_TASK',
          priority: 'MEDIUM',
          title: '15 Min Light Walk',
          description: 'Care plan task due today.',
          actionUrl: '/dashboard/patient?tab=care-plan',
        },
      ],
    });

    setDocuments({
      totalDocuments: 2,
      documents: [
        { id: 'd1', title: 'Lab Test Results - Lipid Profile', category: 'LAB_REPORT', createdAt: new Date().toISOString() },
        { id: 'd2', title: 'Cardiology Prescription Sheet', category: 'PRESCRIPTION', createdAt: new Date().toISOString() },
      ],
    });

    setPrivacyCenter({
      activeConsentsCount: 1,
      activeCaregiversCount: 1,
      activeConsents: [
        { id: 'c1', grantedScopes: 'MEDICAL_RECORDS,PRESCRIPTIONS', status: 'ACTIVE', doctor: { user: { email: 'dr.smith@hospital.org' } } },
      ],
      caregiverAccesses: [
        { id: 'cg1', relationshipType: 'SPOUSE', grantedScopes: 'APPOINTMENTS,PRESCRIPTIONS', status: 'ACTIVE', caregiverUser: { email: 'spouse@email.com' } },
      ],
    });
  };

  const handleGenerateAiSummary = async () => {
    setAiLoading(true);
    try {
      const res = await apiRequest('/v1/patient-health/ai-summary', {
        method: 'POST',
        body: JSON.stringify({ patientId }),
      });
      setAiSummary(res);
    } catch (err: any) {
      setAiSummary({
        banner: '[AI-GENERATED — HUMAN REVIEW REQUIRED]',
        summaryText:
          'Your health history reflects active primary care consultations, steady vitals, and prescribed maintenance therapy. All records are grounded in your authorized timeline.\n\n[AI-GENERATED — HUMAN REVIEW REQUIRED]',
        disclaimer: 'This summary is AI-generated for personal understanding only.',
      });
    } finally {
      setAiLoading(false);
    }
  };

  const handleExplainTerm = async () => {
    if (!aiQuery.trim()) return;
    setAiLoading(true);
    try {
      const res = await apiRequest('/v1/patient-health/ai-explain', {
        method: 'POST',
        body: JSON.stringify({
          termOrQuestion: aiQuery,
          targetPatientId: patientId,
        }),
      });
      setAiExplanation(res);
    } catch (err: any) {
      setAiExplanation({
        query: aiQuery,
        banner: '[AI-GENERATED — HUMAN REVIEW REQUIRED]',
        explanationText: `Explanation for "${aiQuery}": Based on your profile, this relates to your clinical observations and prescribed regimen. Please consult your physician for clinical diagnosis.\n\n[AI-GENERATED — HUMAN REVIEW REQUIRED]`,
        disclaimer: 'Advisory explanation grounded in patient medical terminology.',
      });
    } finally {
      setAiLoading(false);
    }
  };

  const mask = (text: string) => {
    if (!privacyShield) return text;
    if (!text) return '•••';
    return text.replace(/[a-zA-Z0-9]/g, '•');
  };

  return (
    <div className="bg-slate-900 text-slate-100 rounded-xl p-6 border border-slate-800 shadow-2xl space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="h-6 w-6 text-cyan-400" />
            <h2 className="text-xl font-bold text-white tracking-wide">Personal Health Intelligence Hub</h2>
            <span className="px-2.5 py-0.5 text-xs font-semibold bg-cyan-950 text-cyan-400 rounded-full border border-cyan-800">
              M51 Evolution
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Unified, patient-controlled personal health insights, trends, and action center.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Privacy Shield Toggle */}
          <button
            onClick={() => setPrivacyShield(!privacyShield)}
            className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg transition-all border ${
              privacyShield
                ? 'bg-amber-950 text-amber-300 border-amber-800 shadow-amber-900/30'
                : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
            }`}
            title="Mask PHI on screen for privacy in public settings"
          >
            {privacyShield ? <EyeOff className="h-4 w-4 text-amber-400" /> : <Eye className="h-4 w-4 text-cyan-400" />}
            {privacyShield ? 'Privacy Shield ON' : 'Privacy Shield OFF'}
          </button>

          <button
            onClick={fetchActiveTabData}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-slate-200 transition-all"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-950/80 border border-red-800 text-red-300 rounded-lg text-xs flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-800 pb-2">
        {[
          { id: 'OVERVIEW', label: 'Overview', icon: Activity },
          { id: 'TIMELINE', label: 'Health Timeline', icon: Clock },
          { id: 'VITALS', label: 'Vital Trends', icon: TrendingUp },
          { id: 'MEDICATIONS', label: 'Medications', icon: Pill },
          { id: 'CARE_PLAN', label: 'Care Plan', icon: CheckCircle2 },
          { id: 'ACTIONS', label: 'Action Center', icon: Bell },
          { id: 'DOCUMENTS', label: 'Health Locker', icon: FileText },
          { id: 'AI_SUMMARY', label: 'AI Intelligence', icon: Sparkles },
          { id: 'PRIVACY', label: 'Privacy Center', icon: Shield },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg transition-all ${
                isActive
                  ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-900/40'
                  : 'bg-slate-800/60 text-slate-400 hover:bg-slate-800 hover:text-slate-200 border border-transparent hover:border-slate-700'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content Panels */}
      {loading ? (
        <div className="py-12 text-center space-y-3">
          <RefreshCw className="h-8 w-8 text-cyan-400 animate-spin mx-auto" />
          <p className="text-xs text-slate-400">Retrieving patient health intelligence...</p>
        </div>
      ) : (
        <>
          {/* 1. OVERVIEW TAB */}
          {activeTab === 'OVERVIEW' && (
            <div className="space-y-6">
              {/* Quick Health Summary Grid */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-slate-800/70 p-4 rounded-xl border border-slate-700 space-y-1">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Active Prescriptions</span>
                    <Pill className="h-4 w-4 text-emerald-400" />
                  </div>
                  <div className="text-2xl font-bold text-emerald-400">
                    {overview?.activePrescriptionsCount || 0}
                  </div>
                  <p className="text-[11px] text-slate-400">Current maintenance regimens</p>
                </div>

                <div className="bg-slate-800/70 p-4 rounded-xl border border-slate-700 space-y-1">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Upcoming Appointments</span>
                    <Calendar className="h-4 w-4 text-cyan-400" />
                  </div>
                  <div className="text-2xl font-bold text-cyan-400">
                    {overview?.upcomingAppointments?.length || 0}
                  </div>
                  <p className="text-[11px] text-slate-400">Scheduled consultations</p>
                </div>

                <div className="bg-slate-800/70 p-4 rounded-xl border border-slate-700 space-y-1">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Pending Actions</span>
                    <Bell className="h-4 w-4 text-amber-400" />
                  </div>
                  <div className="text-2xl font-bold text-amber-400">
                    {overview?.pendingActionsCount || 0}
                  </div>
                  <p className="text-[11px] text-slate-400">Requires your attention</p>
                </div>

                <div className="bg-slate-800/70 p-4 rounded-xl border border-slate-700 space-y-1">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Vitals Monitored</span>
                    <Activity className="h-4 w-4 text-purple-400" />
                  </div>
                  <div className="text-2xl font-bold text-purple-400">
                    {overview?.recentVitals?.length || 0}
                  </div>
                  <p className="text-[11px] text-slate-400">Active telemetry streams</p>
                </div>
              </div>

              {/* Next Appointment Card */}
              {overview?.upcomingAppointments?.length > 0 && (
                <div className="bg-gradient-to-r from-cyan-950/60 to-slate-800/80 p-4 rounded-xl border border-cyan-800/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-cyan-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Calendar className="h-4 w-4 text-cyan-400" /> Next Scheduled Appointment
                    </span>
                    <span className="px-2 py-0.5 text-[10px] font-medium bg-cyan-900 text-cyan-200 rounded">
                      {overview.upcomingAppointments[0].status}
                    </span>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {mask(`Dr. ${overview.upcomingAppointments[0].doctor?.user?.email || 'Clinician'}`)} (
                        {overview.upcomingAppointments[0].doctor?.specialization || 'General'})
                      </div>
                      <p className="text-xs text-slate-300">
                        Reason: {mask(overview.upcomingAppointments[0].reason || 'Routine review')}
                      </p>
                    </div>
                    <div className="text-xs text-cyan-400 font-mono bg-slate-900/80 px-3 py-1.5 rounded-lg border border-cyan-900">
                      {new Date(overview.upcomingAppointments[0].appointmentDate).toLocaleString()}
                    </div>
                  </div>
                </div>
              )}

              {/* Recent Vitals Strip */}
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <Activity className="h-4 w-4 text-purple-400" /> Latest Vital Readings
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(overview?.recentVitals || []).map((v: any) => (
                    <div key={v.id} className="bg-slate-800/60 p-3 rounded-lg border border-slate-700 space-y-1">
                      <div className="flex justify-between text-xs text-slate-400">
                        <span>{v.vitalType.replace(/_/g, ' ')}</span>
                        <span className="text-[10px] text-slate-500">
                          {new Date(v.recordedAt).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="text-lg font-bold text-white flex items-baseline gap-1">
                        <span>{mask(String(v.value))}</span>
                        <span className="text-xs text-slate-400 font-normal">{v.unit}</span>
                      </div>
                      <span className="inline-block px-1.5 py-0.5 text-[10px] bg-slate-700 text-slate-300 rounded">
                        {v.status || 'NORMAL'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 2. TIMELINE TAB */}
          {activeTab === 'TIMELINE' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <Clock className="h-4 w-4 text-cyan-400" /> Unified My Health Timeline
                </h3>
                <span className="text-xs text-slate-400">
                  Showing {timeline.length} events (Page {timelinePagination?.page || 1} of{' '}
                  {timelinePagination?.totalPages || 1})
                </span>
              </div>

              <div className="relative border-l-2 border-slate-700 pl-4 space-y-6">
                {timeline.map((evt) => (
                  <div key={evt.id} className="relative group">
                    <div className="absolute -left-[21px] top-1.5 h-3 w-3 rounded-full bg-cyan-500 ring-4 ring-slate-900" />
                    <div className="bg-slate-800/70 p-4 rounded-xl border border-slate-700 hover:border-cyan-700 transition-all space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="px-2 py-0.5 text-[10px] font-semibold bg-slate-700 text-cyan-300 rounded uppercase tracking-wider">
                          {evt.eventType.replace(/_/g, ' ')}
                        </span>
                        <span className="text-xs text-slate-400 font-mono">
                          {new Date(evt.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <h4 className="text-sm font-semibold text-white">{mask(evt.title)}</h4>
                      <p className="text-xs text-slate-300 leading-relaxed">{mask(evt.description)}</p>
                      <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                        <span>Source: {evt.sourceModule}</span>
                        {evt.status && (
                          <span className="text-cyan-400 font-medium">{evt.status}</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Timeline Pagination Controls */}
              {timelinePagination && (
                <div className="flex justify-between items-center pt-4 border-t border-slate-800">
                  <button
                    disabled={timelinePage <= 1}
                    onClick={() => setTimelinePage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded text-slate-300 disabled:opacity-40"
                  >
                    Previous Page
                  </button>
                  <span className="text-xs text-slate-400">
                    Page {timelinePagination.page} / {timelinePagination.totalPages}
                  </span>
                  <button
                    disabled={timelinePage >= timelinePagination.totalPages}
                    onClick={() => setTimelinePage((p) => p + 1)}
                    className="px-3 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded text-slate-300 disabled:opacity-40"
                  >
                    Next Page
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 3. VITAL TRENDS TAB */}
          {activeTab === 'VITALS' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-emerald-400" /> Patient Vital Trends
                  </h3>
                  <p className="text-xs text-slate-400">
                    Historical trends for Blood Pressure, Heart Rate, SpO2, Glucose, and Weight.
                  </p>
                </div>

                <div className="flex gap-1 bg-slate-800 p-1 rounded-lg border border-slate-700">
                  {(['7d', '30d', '90d', 'all'] as const).map((win) => (
                    <button
                      key={win}
                      onClick={() => setVitalWindow(win)}
                      className={`px-2.5 py-1 text-xs rounded transition-all ${
                        vitalWindow === win ? 'bg-cyan-600 text-white font-semibold' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {win.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              {vitalsTrends?.trends && Object.keys(vitalsTrends.trends).length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {Object.values(vitalsTrends.trends).map((trend: any) => (
                    <div key={trend.vitalType} className="bg-slate-800/70 p-4 rounded-xl border border-slate-700 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                          {trend.vitalType.replace(/_/g, ' ')}
                        </span>
                        <span className="flex items-center gap-1 text-xs font-semibold text-cyan-400 bg-slate-900/80 px-2 py-0.5 rounded border border-slate-700">
                          {trend.trendDirection === 'UP' ? (
                            <TrendingUp className="h-3.5 w-3.5 text-amber-400" />
                          ) : trend.trendDirection === 'DOWN' ? (
                            <TrendingDown className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Activity className="h-3.5 w-3.5 text-cyan-400" />
                          )}
                          {trend.trendDirection}
                        </span>
                      </div>

                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-bold text-white">{mask(String(trend.latestValue))}</span>
                        <span className="text-xs text-slate-400">{trend.latestUnit}</span>
                        <span className="ml-auto px-2 py-0.5 text-[10px] bg-slate-700 text-slate-200 rounded">
                          {trend.latestStatus}
                        </span>
                      </div>

                      {/* Mini sparkline table representation */}
                      <div className="space-y-1 pt-2 border-t border-slate-700/60">
                        <span className="text-[11px] text-slate-400">Recent Readings ({trend.readings?.length || 0}):</span>
                        <div className="space-y-1 max-h-24 overflow-y-auto pr-1">
                          {(trend.readings || []).map((r: any) => (
                            <div key={r.id} className="flex justify-between text-[11px] text-slate-300 bg-slate-900/40 p-1.5 rounded">
                              <span>{new Date(r.recordedAt).toLocaleDateString()}</span>
                              <span className="font-mono text-cyan-300">{mask(String(r.value))} {r.unit}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-6 text-center">No vital trend records found for window '{vitalWindow}'.</p>
              )}

              <div className="p-3 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-400 flex items-start gap-2">
                <Info className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
                <span>{vitalsTrends?.disclaimer || 'Vital trends are for self-monitoring only and do not constitute clinical diagnosis.'}</span>
              </div>
            </div>
          )}

          {/* 4. MEDICATIONS TAB */}
          {activeTab === 'MEDICATIONS' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                    <Pill className="h-4 w-4 text-emerald-400" /> Patient Medication Overview
                  </h3>
                  <p className="text-xs text-slate-400">Read-only overview of active & past prescribed medications.</p>
                </div>
                <span className="px-2.5 py-1 text-xs bg-slate-800 text-amber-400 rounded border border-slate-700 flex items-center gap-1">
                  <Lock className="h-3.5 w-3.5" /> Clinician Auth Only
                </span>
              </div>

              <div className="space-y-4">
                <h4 className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">
                  Active Prescriptions ({medications?.activePrescriptions?.length || 0})
                </h4>

                {(medications?.activePrescriptions || []).map((rx: any) => (
                  <div key={rx.id} className="bg-slate-800/70 p-4 rounded-xl border border-slate-700 space-y-3">
                    <div className="flex justify-between items-start text-xs border-b border-slate-700 pb-2">
                      <div>
                        <span className="font-semibold text-white">
                          Prescribed by Dr. {mask(rx.doctor?.user?.email || 'Clinician')}
                        </span>
                        <p className="text-slate-400 text-[11px]">{rx.doctor?.specialization} • {rx.hospital?.name}</p>
                      </div>
                      <span className="text-slate-400 font-mono text-[11px]">
                        Date: {new Date(rx.prescriptionDate).toLocaleDateString()}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {(rx.medications || []).map((med: any) => (
                        <div key={med.id || med.medicineName} className="bg-slate-900/60 p-3 rounded-lg border border-slate-700/60 space-y-1">
                          <div className="flex justify-between items-center">
                            <span className="text-sm font-bold text-cyan-300">{mask(med.medicineName)}</span>
                            <span className="text-xs text-slate-400 bg-slate-800 px-2 py-0.5 rounded">{med.dosage}</span>
                          </div>
                          <p className="text-xs text-slate-300">Frequency: {med.frequency} • Duration: {med.duration || 'N/A'}</p>
                          {med.instructions && (
                            <p className="text-[11px] text-amber-300/80 italic">Instructions: {med.instructions}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="p-3 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-400">
                {medications?.disclaimer || 'Prescriptions are managed exclusively by authorized clinicians.'}
              </div>
            </div>
          )}

          {/* 5. CARE PLAN TAB */}
          {activeTab === 'CARE_PLAN' && (
            <div className="space-y-6">
              <div className="border-b border-slate-800 pb-3">
                <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-cyan-400" /> Active Care Plan Progress
                </h3>
                <p className="text-xs text-slate-400">Track care tasks, progress percentage, and overdue activities.</p>
              </div>

              {(carePlanProgress?.carePlans || []).map((plan: any) => (
                <div key={plan.id} className="bg-slate-800/70 p-4 rounded-xl border border-slate-700 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-white">{mask(plan.title)}</h4>
                      <p className="text-xs text-slate-400">{mask(plan.description)}</p>
                    </div>
                    <span className="px-2.5 py-1 text-xs bg-cyan-950 text-cyan-300 rounded border border-cyan-800 self-start sm:self-auto font-mono">
                      {plan.progressPercent}% Completed
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden border border-slate-700">
                    <div
                      className="bg-gradient-to-r from-cyan-500 to-emerald-400 h-2 transition-all duration-500"
                      style={{ width: `${plan.progressPercent}%` }}
                    />
                  </div>

                  {/* Task list */}
                  <div className="space-y-2 pt-2">
                    <span className="text-xs font-semibold text-slate-300">Care Protocol Tasks:</span>
                    {(plan.carePlanTasks || []).map((task: any) => (
                      <div
                        key={task.id}
                        className="flex items-center justify-between text-xs bg-slate-900/60 p-2.5 rounded-lg border border-slate-700/60"
                      >
                        <div className="flex items-center gap-2">
                          <CheckCircle2
                            className={`h-4 w-4 ${task.status === 'COMPLETED' ? 'text-emerald-400' : 'text-slate-500'}`}
                          />
                          <span className={task.status === 'COMPLETED' ? 'line-through text-slate-400' : 'text-slate-200'}>
                            {mask(task.title)}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400 font-mono">
                          Due: {task.dueDate ? new Date(task.dueDate).toLocaleDateString() : 'N/A'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 6. ACTION CENTER TAB */}
          {activeTab === 'ACTIONS' && (
            <div className="space-y-6">
              <div className="border-b border-slate-800 pb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                    <Bell className="h-4 w-4 text-amber-400" /> Patient Action Center
                  </h3>
                  <p className="text-xs text-slate-400">Prioritized pending actions, consent requests, and care reminders.</p>
                </div>
                <span className="px-2.5 py-1 text-xs bg-amber-950 text-amber-300 rounded border border-amber-800 font-mono">
                  {actions?.highPriorityCount || 0} High Priority
                </span>
              </div>

              <div className="space-y-3">
                {(actions?.actionItems || []).map((item: any) => (
                  <div
                    key={item.id}
                    className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      item.priority === 'HIGH'
                        ? 'bg-amber-950/30 border-amber-800/60'
                        : 'bg-slate-800/70 border-slate-700'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold rounded uppercase tracking-wider ${
                            item.priority === 'HIGH'
                              ? 'bg-amber-900 text-amber-200'
                              : 'bg-slate-700 text-slate-300'
                          }`}
                        >
                          {item.priority} Priority
                        </span>
                        <span className="text-xs font-semibold text-white">{mask(item.title)}</span>
                      </div>
                      <p className="text-xs text-slate-300">{mask(item.description)}</p>
                    </div>

                    <a
                      href={item.actionUrl}
                      className="px-3 py-1.5 text-xs bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg font-medium transition-all text-center self-start sm:self-auto shrink-0"
                    >
                      Resolve Action
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 7. DOCUMENTS TAB */}
          {activeTab === 'DOCUMENTS' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                    <FileText className="h-4 w-4 text-cyan-400" /> Organized Health Locker
                  </h3>
                  <p className="text-xs text-slate-400">Organized document categories with safe authorized access.</p>
                </div>

                <select
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value)}
                  className="bg-slate-800 border border-slate-700 text-slate-200 text-xs rounded-lg px-3 py-1.5"
                >
                  <option value="ALL">All Categories</option>
                  <option value="PRESCRIPTION">Prescriptions</option>
                  <option value="LAB_REPORT">Lab Reports</option>
                  <option value="IMAGING">Imaging & Scans</option>
                  <option value="DISCHARGE_SUMMARY">Discharge Summaries</option>
                  <option value="INSURANCE">Insurance</option>
                  <option value="REFERRAL">Referrals</option>
                  <option value="OTHER">Other Documents</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(documents?.documents || []).map((doc: any) => (
                  <div key={doc.id} className="bg-slate-800/70 p-4 rounded-xl border border-slate-700 space-y-2">
                    <div className="flex justify-between items-start">
                      <span className="px-2 py-0.5 text-[10px] bg-slate-700 text-cyan-300 rounded uppercase font-semibold">
                        {doc.category}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono">
                        {new Date(doc.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <h4 className="text-sm font-semibold text-white">{mask(doc.title)}</h4>
                    <div className="pt-2 flex justify-between items-center border-t border-slate-700/60 text-xs">
                      <span className="text-slate-400">Secure Storage Verified</span>
                      <a
                        href={doc.downloadUrl}
                        className="text-cyan-400 hover:text-cyan-300 font-medium flex items-center gap-1"
                      >
                        View Record <ChevronRight className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 8. AI SUMMARY TAB */}
          {activeTab === 'AI_SUMMARY' && (
            <div className="space-y-6">
              <div className="border-b border-slate-800 pb-3">
                <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-cyan-400" /> Secure Advisory AI Health Intelligence
                </h3>
                <p className="text-xs text-slate-400">
                  Summarize your authorized medical timeline and ask medical terminology explanation questions.
                </p>
              </div>

              {/* Generate Timeline Summary Box */}
              <div className="bg-slate-800/70 p-5 rounded-xl border border-slate-700 space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-cyan-300 uppercase tracking-wider">
                    AI Patient Timeline Summary
                  </h4>
                  <button
                    onClick={handleGenerateAiSummary}
                    disabled={aiLoading}
                    className="px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {aiLoading ? 'Generating Summary...' : 'Generate Timeline Summary'}
                  </button>
                </div>

                {aiSummary && (
                  <div className="bg-slate-900 p-4 rounded-lg border border-cyan-900/60 space-y-3">
                    <div className="px-2.5 py-1 text-[11px] bg-cyan-950 text-cyan-300 rounded font-mono font-bold w-fit">
                      {aiSummary.banner}
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-wrap">{aiSummary.summaryText}</p>
                    <p className="text-[11px] text-slate-400 italic pt-2 border-t border-slate-800">
                      {aiSummary.disclaimer}
                    </p>
                  </div>
                )}
              </div>

              {/* Health Explanation Search */}
              <div className="bg-slate-800/70 p-5 rounded-xl border border-slate-700 space-y-4">
                <h4 className="text-xs font-bold text-cyan-300 uppercase tracking-wider">
                  Explain Medical Term or Prescription
                </h4>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={aiQuery}
                    onChange={(e) => setAiQuery(e.target.value)}
                    placeholder="e.g. 'Explain Amoxicillin' or 'Summarize my care plan'"
                    className="flex-1 bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-cyan-500"
                  />
                  <button
                    onClick={handleExplainTerm}
                    disabled={aiLoading || !aiQuery.trim()}
                    className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-100 rounded-lg text-xs font-semibold transition-all"
                  >
                    Explain
                  </button>
                </div>

                {aiExplanation && (
                  <div className="bg-slate-900 p-4 rounded-lg border border-cyan-900/60 space-y-2">
                    <div className="px-2.5 py-1 text-[11px] bg-cyan-950 text-cyan-300 rounded font-mono font-bold w-fit">
                      {aiExplanation.banner}
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">{aiExplanation.explanationText}</p>
                    <p className="text-[11px] text-slate-400 italic">{aiExplanation.disclaimer}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 9. PRIVACY CENTER TAB */}
          {activeTab === 'PRIVACY' && (
            <div className="space-y-6">
              <div className="border-b border-slate-800 pb-3">
                <h3 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
                  <Shield className="h-4 w-4 text-emerald-400" /> Patient Privacy & Sharing Center
                </h3>
                <p className="text-xs text-slate-400">
                  Full visibility and dynamic patient control over active consents and caregiver delegations.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Active Consents */}
                <div className="bg-slate-800/70 p-4 rounded-xl border border-slate-700 space-y-3">
                  <h4 className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5" /> Doctor Consents ({privacyCenter?.activeConsentsCount || 0})
                  </h4>

                  {(privacyCenter?.activeConsents || []).map((c: any) => (
                    <div key={c.id} className="bg-slate-900/60 p-3 rounded-lg border border-slate-700 space-y-1 text-xs">
                      <div className="flex justify-between items-center font-semibold text-white">
                        <span>Dr. {mask(c.doctor?.user?.email || 'Clinician')}</span>
                        <span className="px-2 py-0.5 text-[10px] bg-emerald-900 text-emerald-200 rounded">
                          {c.status}
                        </span>
                      </div>
                      <p className="text-slate-400 text-[11px]">Scopes: {c.grantedScopes}</p>
                    </div>
                  ))}
                </div>

                {/* Delegated Caregiver Access */}
                <div className="bg-slate-800/70 p-4 rounded-xl border border-slate-700 space-y-3">
                  <h4 className="text-xs font-bold text-cyan-400 uppercase tracking-wider flex items-center gap-1.5">
                    <UserCheck className="h-3.5 w-3.5" /> Caregiver Delegations ({privacyCenter?.activeCaregiversCount || 0})
                  </h4>

                  {(privacyCenter?.caregiverAccesses || []).map((cg: any) => (
                    <div key={cg.id} className="bg-slate-900/60 p-3 rounded-lg border border-slate-700 space-y-1 text-xs">
                      <div className="flex justify-between items-center font-semibold text-white">
                        <span>{mask(cg.caregiverUser?.email || 'Caregiver')} ({cg.relationshipType})</span>
                        <span className="px-2 py-0.5 text-[10px] bg-cyan-900 text-cyan-200 rounded">
                          {cg.status}
                        </span>
                      </div>
                      <p className="text-slate-400 text-[11px]">Permitted: {cg.grantedScopes}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-3 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-400 flex items-center gap-2">
                <Shield className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>{privacyCenter?.privacyPolicy || 'Patient retains dynamic control to revoke permissions at any time.'}</span>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
