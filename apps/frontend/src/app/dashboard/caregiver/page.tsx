'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../context/AuthContext';
import { apiRequest } from '../../../lib/api';
import { VoiceAssistant } from '../../../components/voice/VoiceAssistant';
import {
  Users,
  ShieldCheck,
  Calendar,
  Pill,
  FileText,
  Lock,
  Clock,
  Sparkles,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ShieldAlert,
  ChevronRight,
  ArrowRightLeft,
  Activity,
  Download,
  Info,
  X,
} from 'lucide-react';

export default function CaregiverDashboard() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const isAuthorized = user?.role === 'CAREGIVER' || user?.role === 'PATIENT';
  const [patients, setPatients] = useState<any[]>([]);
  const [pendingInvitations, setPendingInvitations] = useState<any[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<any>(null);
  
  // Patient Authorized Resources State
  const [appointments, setAppointments] = useState<any[]>([]);
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [records, setRecords] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [referrals, setReferrals] = useState<any[]>([]);
  const [insurance, setInsurance] = useState<any[]>([]);
  const [emergencyInfo, setEmergencyInfo] = useState<any>(null);

  const [activeSubTab, setActiveSubTab] = useState<
    'APPOINTMENTS' | 'PRESCRIPTIONS' | 'MEDICAL_RECORDS' | 'DOCUMENTS' | 'REFERRALS' | 'INSURANCE' | 'EMERGENCY'
  >('APPOINTMENTS');

  // AI State
  const [aiResult, setAiResult] = useState<any>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (!isAuthorized) {
      const roleRoutes: Record<string, string> = {
        PATIENT: '/dashboard/patient',
        CAREGIVER: '/dashboard/caregiver',
        DOCTOR: '/dashboard/doctor',
        HOSPITAL_STAFF: '/dashboard/hospital',
        HOSPITAL_ADMIN: '/dashboard/hospital',
      };
      router.replace(roleRoutes[user.role] || '/login');
      return;
    }
    loadCaregiverOverview();
  }, [authLoading, user, isAuthorized, router]);

  const loadCaregiverOverview = async () => {
    try {
      setLoading(true);
      setError('');
      const [invites, patientList] = await Promise.all([
        apiRequest('/v1/caregivers/invitations/pending'),
        apiRequest('/v1/caregiver/patients'),
      ]);

      setPendingInvitations(invites || []);
      setPatients(patientList || []);

      if (patientList && patientList.length > 0 && !selectedPatient) {
        selectPatient(patientList[0]);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load caregiver dashboard.');
    } finally {
      setLoading(false);
    }
  };

  const selectPatient = async (p: any) => {
    setSelectedPatient(p);
    setError('');

    // Pre-select first available authorized tab
    const scopes: string[] = p.grantedScopes || [];
    if (scopes.includes('APPOINTMENTS')) setActiveSubTab('APPOINTMENTS');
    else if (scopes.includes('PRESCRIPTIONS')) setActiveSubTab('PRESCRIPTIONS');
    else if (scopes.includes('MEDICAL_RECORDS')) setActiveSubTab('MEDICAL_RECORDS');
    else if (scopes.includes('DOCUMENTS')) setActiveSubTab('DOCUMENTS');
    else if (scopes.includes('REFERRALS')) setActiveSubTab('REFERRALS');
    else if (scopes.includes('INSURANCE')) setActiveSubTab('INSURANCE');
    else if (scopes.includes('EMERGENCY_INFORMATION')) setActiveSubTab('EMERGENCY');

    await fetchAuthorizedResources(p.patientId, scopes);
  };

  const fetchAuthorizedResources = async (patientId: string, scopes: string[]) => {
    setAppointments([]);
    setPrescriptions([]);
    setRecords([]);
    setDocuments([]);
    setReferrals([]);
    setInsurance([]);
    setEmergencyInfo(null);
    try {
      if (scopes.includes('APPOINTMENTS')) {
        const appts = await apiRequest(`/v1/caregiver/patients/${patientId}/appointments`);
        setAppointments(appts || []);
      }
      if (scopes.includes('PRESCRIPTIONS')) {
        const rxs = await apiRequest(`/v1/caregiver/patients/${patientId}/prescriptions`);
        setPrescriptions(rxs || []);
      }
      if (scopes.includes('MEDICAL_RECORDS')) {
        const recs = await apiRequest(`/v1/caregiver/patients/${patientId}/records`);
        setRecords(recs || []);
      }
      if (scopes.includes('DOCUMENTS')) {
        const docs = await apiRequest(`/v1/caregiver/patients/${patientId}/documents`);
        setDocuments(docs || []);
      }
      if (scopes.includes('REFERRALS')) {
        const refs = await apiRequest(`/v1/caregiver/patients/${patientId}/referrals`);
        setReferrals(refs || []);
      }
      if (scopes.includes('INSURANCE')) {
        const ins = await apiRequest(`/v1/caregiver/patients/${patientId}/insurance`);
        setInsurance(ins || []);
      }
      if (scopes.includes('EMERGENCY_INFORMATION')) {
        const emg = await apiRequest(`/v1/caregiver/patients/${patientId}/emergency`);
        setEmergencyInfo(emg || null);
      }
    } catch (err: any) {
      setError(err.message || 'Caregiver authorization expired or revoked.');
    }
  };

  const handleDeclineInvitation = async (invitationId: string) => {
    try {
      setError('');
      await apiRequest(`/v1/caregivers/invitations/${invitationId}/decline`, { method: 'POST' });
      setSuccess('Invitation declined.');
      loadCaregiverOverview();
    } catch (err: any) {
      setError(err.message || 'Failed to decline invitation.');
    }
  };

  const handleExplainPrescription = async (prescriptionId: string) => {
    setAiLoading(true);
    setError('');
    try {
      const res = await apiRequest('/v1/ai/prescription-explanation', {
        method: 'POST',
        body: JSON.stringify({ prescriptionId, language: 'en' }),
      });
      setAiResult(res);
      setAiModalOpen(true);
    } catch (err: any) {
      setError(err.message || 'AI request failed or scope unauthorized.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleExplainRecord = async (recordId: string) => {
    setAiLoading(true);
    setError('');
    try {
      const res = await apiRequest('/v1/ai/medical-record-summary', {
        method: 'POST',
        body: JSON.stringify({ recordId, language: 'en' }),
      });
      setAiResult(res);
      setAiModalOpen(true);
    } catch (err: any) {
      setError(err.message || 'AI request failed or scope unauthorized.');
    } finally {
      setAiLoading(false);
    }
  };

  if (authLoading || !user || !isAuthorized || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="flex items-center space-x-3 text-emerald-800 font-medium">
          <div className="w-5 h-5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin"></div>
          <span>Loading Caregiver Portal...</span>
        </div>
      </div>
    );
  }

  const isScopeGranted = (scope: string) => {
    return selectedPatient?.grantedScopes?.includes(scope);
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* Header Banner */}
      <section className="bg-white border-b border-slate-200 py-6 sm:py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 mb-2">
                <Users className="w-3.5 h-3.5 text-emerald-700" />
                <span>Delegated Caregiver Access Portal</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">Caregiver &amp; Family Support</h1>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Access authorized health information strictly delegated by the patient under patient-controlled consent.
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 space-y-6">
        {/* Global Alert Messages */}
        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between text-xs text-rose-700">
            <div className="flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
              <span>{error}</span>
            </div>
            <button onClick={() => setError('')}><X className="w-4 h-4" /></button>
          </div>
        )}

        {success && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs text-emerald-800">
            <div className="flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{success}</span>
            </div>
            <button onClick={() => setSuccess('')}><X className="w-4 h-4" /></button>
          </div>
        )}

        {/* Pending Caregiver Invitations Alert */}
        {pendingInvitations.length > 0 && (
          <div className="p-5 bg-amber-50 rounded-xl border border-amber-200 space-y-3">
            <div className="flex items-start space-x-3">
              <div className="p-2 rounded-lg bg-amber-100 text-amber-800 border border-amber-200 shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-amber-900 text-sm">
                  {pendingInvitations.length} Pending Caregiver Invitation{pendingInvitations.length > 1 ? 's' : ''}
                </h3>
                <p className="text-xs text-amber-800 mt-0.5">
                  A patient has invited you to assist with their healthcare navigation.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              {pendingInvitations.map((inv) => (
                <div key={inv.id} className="p-4 bg-white rounded-xl border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-bold text-slate-900 block text-sm">
                      {inv.patient?.fullName} ({inv.relationshipType})
                    </span>
                    <p className="text-slate-600 mt-0.5">
                      Granted Scopes: <span className="font-mono text-emerald-800 font-bold">{inv.grantedScopes}</span>
                    </p>
                  </div>
                  <div className="flex items-center space-x-2 shrink-0">
                    <span className="text-[11px] font-medium text-amber-900 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg">
                      Open the activation link in your invitation email to accept
                    </span>
                    <button
                      onClick={() => handleDeclineInvitation(inv.id)}
                      className="px-3.5 py-2 rounded-xl bg-slate-200 hover:bg-rose-100 text-slate-700 hover:text-rose-700 font-semibold transition-all"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Main Content: Patient Selector & Resource Views */}
        {patients.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center max-w-xl mx-auto space-y-4 shadow-sm">
            <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto">
              <Users className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">No Active Patient Authorizations</h2>
            <p className="text-slate-600 text-xs leading-relaxed">
              You currently have no active delegated caregiver authorizations. When a patient invites you via email or phone, pending invitations will appear here.
            </p>
          </div>
        ) : (
          <div className="grid lg:grid-cols-4 gap-6">
            {/* Left Sidebar: People I Help */}
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
                <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center space-x-1.5">
                  <Users className="w-4 h-4 text-emerald-700" />
                  <span>People I Help ({patients.length})</span>
                </h2>

                <div className="space-y-2">
                  {patients.map((p) => {
                    const isSelected = selectedPatient?.patientId === p.patientId;
                    return (
                      <button
                        key={p.caregiverAccessId}
                        onClick={() => selectPatient(p)}
                        className={`w-full text-left p-3.5 rounded-xl border transition-all ${
                          isSelected
                            ? 'bg-emerald-50 border-emerald-500 shadow-sm'
                            : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-slate-900 text-sm">{p.patientName}</span>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-semibold">
                            {p.relationship}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">
                          Expires: {p.expiresAt ? new Date(p.expiresAt).toLocaleDateString() : 'Until Revoked'}
                        </p>
                        <div className="flex flex-wrap gap-1 mt-2">
                          {(p.grantedScopes || []).map((scope: string) => (
                            <span key={scope} className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[9px] font-mono font-medium">
                              {scope}
                            </span>
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Main Panel: Delegated Patient Data */}
            <div className="lg:col-span-3 space-y-6">
              {selectedPatient && (
                <>
                  {/* Selected Patient Header */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center space-x-2">
                        <h2 className="text-xl font-bold text-slate-900">{selectedPatient.patientName}</h2>
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                          {selectedPatient.relationship}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Active Delegated Access • Expiration: <span className="font-semibold text-slate-700">{selectedPatient.expiresAt ? new Date(selectedPatient.expiresAt).toLocaleString() : 'Until Revoked'}</span>
                      </p>
                    </div>

                    <div className="flex items-center space-x-2 text-xs">
                      <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold flex items-center space-x-1">
                        <ShieldCheck className="w-4 h-4 text-emerald-600" />
                        <span>Dynamic Consent Verified</span>
                      </span>
                    </div>
                  </div>

                  {/* Resource Navigation Tabs */}
                  <div className="flex items-center space-x-2 border-b border-slate-200 pb-2 overflow-x-auto">
                    <button
                      onClick={() => setActiveSubTab('APPOINTMENTS')}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center space-x-1.5 shrink-0 ${
                        activeSubTab === 'APPOINTMENTS' ? 'bg-emerald-700 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Appointments</span>
                      {!isScopeGranted('APPOINTMENTS') && <Lock className="w-3 h-3 opacity-70" />}
                    </button>

                    <button
                      onClick={() => setActiveSubTab('PRESCRIPTIONS')}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center space-x-1.5 shrink-0 ${
                        activeSubTab === 'PRESCRIPTIONS' ? 'bg-emerald-700 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Pill className="w-3.5 h-3.5" />
                      <span>Prescriptions</span>
                      {!isScopeGranted('PRESCRIPTIONS') && <Lock className="w-3 h-3 opacity-70" />}
                    </button>

                    <button
                      onClick={() => setActiveSubTab('MEDICAL_RECORDS')}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center space-x-1.5 shrink-0 ${
                        activeSubTab === 'MEDICAL_RECORDS' ? 'bg-emerald-700 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Medical Records</span>
                      {!isScopeGranted('MEDICAL_RECORDS') && <Lock className="w-3 h-3 opacity-70" />}
                    </button>

                    <button
                      onClick={() => setActiveSubTab('DOCUMENTS')}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center space-x-1.5 shrink-0 ${
                        activeSubTab === 'DOCUMENTS' ? 'bg-emerald-700 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Documents</span>
                      {!isScopeGranted('DOCUMENTS') && <Lock className="w-3 h-3 opacity-70" />}
                    </button>

                    <button
                      onClick={() => setActiveSubTab('REFERRALS')}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center space-x-1.5 shrink-0 ${
                        activeSubTab === 'REFERRALS' ? 'bg-emerald-700 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      <span>Referrals</span>
                      {!isScopeGranted('REFERRALS') && <Lock className="w-3 h-3 opacity-70" />}
                    </button>

                    <button
                      onClick={() => setActiveSubTab('INSURANCE')}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center space-x-1.5 shrink-0 ${
                        activeSubTab === 'INSURANCE' ? 'bg-emerald-700 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Insurance</span>
                      {!isScopeGranted('INSURANCE') && <Lock className="w-3 h-3 opacity-70" />}
                    </button>

                    <button
                      onClick={() => setActiveSubTab('EMERGENCY')}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center space-x-1.5 shrink-0 ${
                        activeSubTab === 'EMERGENCY' ? 'bg-emerald-700 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Activity className="w-3.5 h-3.5" />
                      <span>Emergency Profile</span>
                      {!isScopeGranted('EMERGENCY_INFORMATION') && <Lock className="w-3 h-3 opacity-70" />}
                    </button>
                  </div>

                  {/* Resource Views */}

                  {/* APPOINTMENTS */}
                  {activeSubTab === 'APPOINTMENTS' && (
                    !isScopeGranted('APPOINTMENTS') ? (
                      <RestrictedScopeNotice scope="APPOINTMENTS" />
                    ) : (
                      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
                        <h3 className="font-bold text-slate-900 text-base">Authorized Appointments ({appointments.length})</h3>
                        {appointments.length === 0 ? (
                          <p className="text-xs text-slate-500">No appointments recorded for this patient.</p>
                        ) : (
                          <div className="space-y-3">
                            {appointments.map((apt) => (
                              <div key={apt.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                                <div>
                                  <div className="flex items-center space-x-2">
                                    <span className="font-bold text-slate-900 text-sm">{apt.hospital?.name}</span>
                                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                      {apt.status}
                                    </span>
                                  </div>
                                  <p className="text-slate-600 mt-1">
                                    Department: <span className="font-semibold text-slate-800">{apt.department}</span> • Dr. {apt.doctor?.licenseNumber}
                                  </p>
                                  <p className="text-[11px] text-slate-500 mt-0.5">
                                    Date: {new Date(apt.appointmentDate).toLocaleDateString()} at {apt.slotTime}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  )}

                  {/* PRESCRIPTIONS */}
                  {activeSubTab === 'PRESCRIPTIONS' && (
                    !isScopeGranted('PRESCRIPTIONS') ? (
                      <RestrictedScopeNotice scope="PRESCRIPTIONS" />
                    ) : (
                      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
                        <h3 className="font-bold text-slate-900 text-base">Authorized Prescriptions ({prescriptions.length})</h3>
                        {prescriptions.length === 0 ? (
                          <p className="text-xs text-slate-500">No prescriptions recorded for this patient.</p>
                        ) : (
                          <div className="space-y-4">
                            {prescriptions.map((rx) => (
                              <div key={rx.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2">
                                  <div>
                                    <span className="font-bold text-slate-900">{rx.hospital?.name}</span>
                                    <p className="text-[11px] text-slate-500">
                                      Prescribed on {new Date(rx.prescriptionDate).toLocaleDateString()} by Dr. {rx.doctor?.licenseNumber}
                                    </p>
                                  </div>
                                  <button
                                    onClick={() => handleExplainPrescription(rx.id)}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold hover:bg-emerald-800 transition-colors flex items-center space-x-1 shadow-sm shrink-0"
                                  >
                                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                                    <span>AI Medication Guide</span>
                                  </button>
                                </div>

                                <div className="space-y-1.5">
                                  <span className="font-semibold text-slate-700">Prescribed Medications:</span>
                                  {(rx.medications || []).map((med: any) => (
                                    <div key={med.id} className="p-2.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between text-slate-800">
                                      <span className="font-bold text-emerald-900">{med.medicineName} ({med.dosage})</span>
                                      <span className="text-slate-500">{med.frequency} • {med.duration}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  )}

                  {/* MEDICAL RECORDS */}
                  {activeSubTab === 'MEDICAL_RECORDS' && (
                    !isScopeGranted('MEDICAL_RECORDS') ? (
                      <RestrictedScopeNotice scope="MEDICAL_RECORDS" />
                    ) : (
                      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
                        <h3 className="font-bold text-slate-900 text-base">Authorized Medical Records ({records.length})</h3>
                        {records.length === 0 ? (
                          <p className="text-xs text-slate-500">No medical records available.</p>
                        ) : (
                          <div className="space-y-3">
                            {records.map((rec) => (
                              <div key={rec.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-slate-900 text-sm">{rec.title}</span>
                                  <button
                                    onClick={() => handleExplainRecord(rec.id)}
                                    className="px-3 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-bold hover:bg-emerald-200 transition-colors flex items-center space-x-1"
                                  >
                                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                                    <span>AI Summary</span>
                                  </button>
                                </div>
                                <p className="text-slate-700">{rec.summary}</p>
                                {rec.clinicalNotes && (
                                  <p className="text-slate-500 italic bg-white p-2.5 rounded-lg border border-slate-100">
                                    Notes: &ldquo;{rec.clinicalNotes}&rdquo;
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  )}

                  {/* DOCUMENTS */}
                  {activeSubTab === 'DOCUMENTS' && (
                    !isScopeGranted('DOCUMENTS') ? (
                      <RestrictedScopeNotice scope="DOCUMENTS" />
                    ) : (
                      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
                        <h3 className="font-bold text-slate-900 text-base">Authorized Health Locker Documents ({documents.length})</h3>
                        {documents.length === 0 ? (
                          <p className="text-xs text-slate-500">No documents available.</p>
                        ) : (
                          <div className="space-y-3">
                            {documents.map((doc) => (
                              <div key={doc.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                                <div>
                                  <span className="font-bold text-slate-900 text-sm block">{doc.title}</span>
                                  <p className="text-slate-500 text-[11px]">
                                    Category: {doc.category} • Uploaded {new Date(doc.createdAt).toLocaleDateString()}
                                  </p>
                                </div>
                                <span className="px-3 py-1 rounded-lg bg-slate-200 text-slate-700 font-mono text-[11px]">
                                  {doc.fileName}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  )}

                  {/* REFERRALS */}
                  {activeSubTab === 'REFERRALS' && (
                    !isScopeGranted('REFERRALS') ? (
                      <RestrictedScopeNotice scope="REFERRALS" />
                    ) : (
                      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
                        <h3 className="font-bold text-slate-900 text-base">Authorized Inter-Hospital Referrals ({referrals.length})</h3>
                        {referrals.length === 0 ? (
                          <p className="text-xs text-slate-500">No referrals available.</p>
                        ) : (
                          <div className="space-y-3">
                            {referrals.map((ref) => (
                              <div key={ref.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1 text-xs">
                                <span className="font-bold text-slate-900">
                                  {ref.sendingHospital?.name} ➔ {ref.receivingHospital?.name} ({ref.receivingDepartment})
                                </span>
                                <p className="text-slate-600">Reason: {ref.clinicalReason}</p>
                                <p className="text-[11px] text-slate-500">Status: {ref.status}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  )}

                  {/* INSURANCE */}
                  {activeSubTab === 'INSURANCE' && (
                    !isScopeGranted('INSURANCE') ? (
                      <RestrictedScopeNotice scope="INSURANCE" />
                    ) : (
                      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
                        <h3 className="font-bold text-slate-900 text-base">Authorized Insurance Documents ({insurance.length})</h3>
                        {insurance.length === 0 ? (
                          <p className="text-xs text-slate-500">No insurance records available.</p>
                        ) : (
                          <div className="space-y-3">
                            {insurance.map((ins) => (
                              <div key={ins.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                                <div>
                                  <span className="font-bold text-slate-900 text-sm block">{ins.title}</span>
                                  <p className="text-slate-500 text-[11px]">
                                    Category: {ins.category} • Uploaded {new Date(ins.createdAt).toLocaleDateString()}
                                  </p>
                                </div>
                                <span className="px-3 py-1 rounded-lg bg-slate-200 text-slate-700 font-mono text-[11px]">
                                  {ins.fileName}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  )}

                  {/* EMERGENCY */}
                  {activeSubTab === 'EMERGENCY' && (
                    !isScopeGranted('EMERGENCY_INFORMATION') ? (
                      <RestrictedScopeNotice scope="EMERGENCY_INFORMATION" />
                    ) : (
                      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
                        <h3 className="font-bold text-slate-900 text-base flex items-center space-x-2">
                          <Activity className="w-5 h-5 text-rose-600" />
                          <span>Emergency Medical Profile</span>
                        </h3>
                        {!emergencyInfo ? (
                          <p className="text-xs text-slate-500">No emergency profile set by patient.</p>
                        ) : (
                          <div className="grid sm:grid-cols-2 gap-4 text-xs">
                            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200">
                              <span className="font-bold text-rose-900 block mb-1">Critical Allergies:</span>
                              <p className="text-rose-800">{emergencyInfo.criticalAllergies || 'None Documented'}</p>
                            </div>
                            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200">
                              <span className="font-bold text-amber-900 block mb-1">Important Conditions:</span>
                              <p className="text-amber-800">{emergencyInfo.importantConditions || 'None Documented'}</p>
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* AI Explanation Modal */}
      {aiModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <Sparkles className="w-5 h-5 text-amber-500" />
                <h3 className="font-bold text-slate-900 text-base">AI Delegated Explanation Guide</h3>
              </div>
              <button onClick={() => setAiModalOpen(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            {aiLoading ? (
              <div className="py-8 text-center text-xs text-slate-500 space-y-2">
                <div className="w-6 h-6 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
                <p>Generating patient consent-bounded AI summary...</p>
              </div>
            ) : aiResult ? (
              <div className="space-y-3 text-xs text-slate-700 leading-relaxed">
                <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 font-medium">
                  {aiResult.summary || aiResult.explanation || JSON.stringify(aiResult)}
                </div>
                {aiResult.disclaimer && (
                  <p className="text-[11px] text-slate-400 italic">
                    Disclaimer: {aiResult.disclaimer}
                  </p>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}

      <VoiceAssistant userRole="CAREGIVER" />
    </div>
  );
}

function RestrictedScopeNotice({ scope }: { scope: string }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center max-w-md mx-auto space-y-3 shadow-sm">
      <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
        <Lock className="w-6 h-6" />
      </div>
      <h3 className="font-bold text-slate-900 text-base">Permission Not Granted</h3>
      <p className="text-xs text-slate-500 leading-relaxed">
        The patient has not granted the <span className="font-mono font-bold text-slate-800">{scope}</span> permission to your caregiver account.
      </p>
    </div>
  );
}
