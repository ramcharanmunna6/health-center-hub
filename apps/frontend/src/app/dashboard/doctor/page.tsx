'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../context/AuthContext';
import { apiRequest } from '../../../lib/api';
import {
  Stethoscope,
  Building2,
  UserCheck,
  ShieldAlert,
  FileText,
  PlusCircle,
  Search,
  CheckCircle2,
  Calendar,
  Pill,
  X,
  Plus,
  Trash2,
  AlertCircle,
  Lock,
  Key,
  Shield,
  QrCode,
  Activity,
  ArrowRightLeft,
  Eye,
  Share2,
  Sparkles,
  Bot,
} from 'lucide-react';
import { DoctorAiWorkspace } from '../../../components/doctor/DoctorAiWorkspace';
import { DoctorClinicalWorkspacePanel } from '../../../components/DoctorClinicalWorkspacePanel';

export default function DoctorDashboard() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const isAuthorized = user?.role === 'DOCTOR';
  const [doctorData, setDoctorData] = useState<any>(null);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [medicalRecords, setMedicalRecords] = useState<any[]>([]);
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [myRequests, setMyRequests] = useState<any[]>([]);
  const [hospitals, setHospitals] = useState<any[]>([]);
  
  // Inter-Hospital Referrals State
  const [incomingReferrals, setIncomingReferrals] = useState<any[]>([]);
  const [outgoingReferrals, setOutgoingReferrals] = useState<any[]>([]);
  const [sharedRecordsData, setSharedRecordsData] = useState<any>(null);

  // AI Clinical Overview State
  const [aiClinicalResult, setAiClinicalResult] = useState<any>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiTargetPatientId, setAiTargetPatientId] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [modalOpen, setModalOpen] = useState<
    'ADD_RECORD' | 'CREATE_PRESCRIPTION' | 'REQUEST_ACCESS' | 'EMERGENCY_OVERRIDE' | 'CREATE_REFERRAL' | 'VIEW_SHARED_RECORDS' | 'AI_CLINICAL_SUMMARY' | null
  >(null);


  // Referral Form State
  const [refPatientId, setRefPatientId] = useState('');
  const [refReceivingHospitalId, setRefReceivingHospitalId] = useState('');
  const [refReceivingDept, setRefReceivingDept] = useState('Neurological Sciences');
  const [refPriority, setRefPriority] = useState('ROUTINE');
  const [refReason, setRefReason] = useState('');
  const [refScopes, setRefScopes] = useState<string[]>(['PROFILE', 'PRESCRIPTIONS', 'MEDICAL_RECORDS']);

  // Access Request Form State
  const [requestPatientId, setRequestPatientId] = useState('');
  const [requestPurpose, setRequestPurpose] = useState('');
  const [requestedScopes, setRequestedScopes] = useState<string[]>(['PROFILE', 'PRESCRIPTIONS', 'MEDICAL_RECORDS']);
  const [requestDuration, setRequestDuration] = useState('CURRENT_VISIT');

  // Emergency Access Override State
  const [emergencyPatientId, setEmergencyPatientId] = useState('');
  const [emergencyReason, setEmergencyReason] = useState('');
  const [emergencyResult, setEmergencyResult] = useState<any>(null);

  // Medical Record Form State
  const [recordPatientId, setRecordPatientId] = useState('');
  const [recordType, setRecordType] = useState('CONSULTATION');
  const [recordTitle, setRecordTitle] = useState('');
  const [recordSummary, setRecordSummary] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');

  // Prescription Form State
  const [rxPatientId, setRxPatientId] = useState('');
  const [rxFollowUp, setRxFollowUp] = useState('');
  const [rxNotes, setRxNotes] = useState('');
  const [medications, setMedications] = useState([
    { medicineName: '', dosage: '', frequency: 'Twice daily', duration: '7 days', instructions: '' },
  ]);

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
    loadDoctorData();
  }, [authLoading, user, isAuthorized, router]);

  const loadDoctorData = async () => {
    try {
      setLoading(true);
      const [doc, appts, recs, rx, reqs, hosps, incRef, outRef] = await Promise.all([
        apiRequest('/v1/doctors/me'),
        apiRequest('/v1/appointments'),
        apiRequest('/v1/medical-records'),
        apiRequest('/v1/prescriptions'),
        apiRequest('/v1/access-requests'),
        apiRequest('/v1/hospitals'),
        apiRequest('/v1/referrals/incoming'),
        apiRequest('/v1/referrals/outgoing'),
      ]);

      setDoctorData(doc);
      setAppointments(appts || []);
      setMedicalRecords(recs || []);
      setPrescriptions(rx || []);
      setMyRequests(reqs || []);
      setHospitals(hosps || []);
      setIncomingReferrals(incRef || []);
      setOutgoingReferrals(outRef || []);

      if (appts && appts.length > 0) {
        const firstPat = appts[0].patient?.id || '';
        setRecordPatientId(firstPat);
        setRxPatientId(firstPat);
        setRequestPatientId(firstPat);
        setEmergencyPatientId(firstPat);
        setRefPatientId(firstPat);
        setAiTargetPatientId(firstPat);
      }

      if (hosps && hosps.length > 0) {
        const otherHosp = hosps.find((h: any) => h.id !== doc?.hospitalId) || hosps[0];
        setRefReceivingHospitalId(otherHosp.id);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load doctor clinical dashboard');
    } finally {
      setLoading(false);
    }
  };

  const handleFetchDoctorPatientAiSummary = async (patientId: string) => {
    if (!patientId) {
      setError('Please select a valid patient with active consent.');
      return;
    }
    setAiLoading(true);
    setError('');
    try {
      const res = await apiRequest('/v1/ai/doctor-patient-summary', {
        method: 'POST',
        body: JSON.stringify({ patientId }),
      });
      setAiClinicalResult(res);
      setModalOpen('AI_CLINICAL_SUMMARY');
    } catch (err: any) {
      setError(err.message || 'Failed to generate AI Patient Clinical Summary. Note: Active patient consent scope required.');
    } finally {
      setAiLoading(false);
    }
  };


  const handleCreateReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    try {
      await apiRequest('/v1/referrals', {
        method: 'POST',
        body: JSON.stringify({
          patientId: refPatientId,
          receivingHospitalId: refReceivingHospitalId,
          receivingDepartment: refReceivingDept,
          priority: refPriority,
          clinicalReason: refReason,
          requestedScopes: refScopes,
        }),
      });

      setSuccess('Inter-hospital referral created! Patient notified to authorize data sharing.');
      setModalOpen(null);
      setRefReason('');
      loadDoctorData();
    } catch (err: any) {
      setError(err.message || 'Failed to create inter-hospital referral');
    }
  };

  const handleInspectSharedRecords = async (referralId: string) => {
    setError('');
    try {
      const data = await apiRequest(`/v1/referrals/${referralId}/shared-records`);
      setSharedRecordsData(data);
      setModalOpen('VIEW_SHARED_RECORDS');
    } catch (err: any) {
      setError(err.message || 'Failed to fetch referral shared records. Patient authorization required.');
    }
  };

  const handleUpdateReferralStatus = async (referralId: string, status: string) => {
    try {
      await apiRequest(`/v1/referrals/${referralId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setSuccess(`Referral status updated to ${status}`);
      loadDoctorData();
    } catch (err: any) {
      setError(err.message || 'Failed to update referral status');
    }
  };

  const handleCreateAccessRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    try {
      await apiRequest('/v1/access-requests', {
        method: 'POST',
        body: JSON.stringify({
          patientId: requestPatientId,
          purpose: requestPurpose,
          requestedScopes,
          duration: requestDuration,
        }),
      });

      setSuccess('Patient access request sent! Patient will receive in-app authorization prompt.');
      setModalOpen(null);
      setRequestPurpose('');
      loadDoctorData();
    } catch (err: any) {
      setError(err.message || 'Failed to request patient access');
    }
  };

  const handleTriggerEmergencyOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emergencyPatientId) {
      setError('Please select a patient for emergency access override');
      return;
    }
    if (!emergencyReason.trim()) {
      setError('Clinical reason is mandatory for emergency access overrides');
      return;
    }

    setError('');
    setSuccess('');
    setEmergencyResult(null);

    try {
      const result = await apiRequest('/v1/emergency-access', {
        method: 'POST',
        body: JSON.stringify({
          patientId: emergencyPatientId,
          reason: emergencyReason,
        }),
      });

      setEmergencyResult(result);
      setSuccess('Emergency access authorized. High-priority audit log registered.');
      loadDoctorData();
    } catch (err: any) {
      setError(err.message || 'Emergency override failed');
    }
  };

  const handleUpdateStatus = async (appointmentId: string, status: string) => {
    try {
      await apiRequest(`/v1/appointments/${appointmentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setSuccess(`Appointment status updated to ${status}`);
      loadDoctorData();
    } catch (err: any) {
      setError(err.message || 'Failed to update status');
    }
  };

  const handleAddMedicalRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    try {
      await apiRequest('/v1/medical-records', {
        method: 'POST',
        body: JSON.stringify({
          patientId: recordPatientId,
          type: recordType,
          title: recordTitle,
          summary: recordSummary,
          clinicalNotes,
        }),
      });

      setSuccess('Medical record successfully logged!');
      setModalOpen(null);
      setRecordTitle('');
      setRecordSummary('');
      setClinicalNotes('');
      loadDoctorData();
    } catch (err: any) {
      setError(err.message || 'Failed to add medical record. Note: Patient consent scope required.');
    }
  };

  const handleAddMedicationRow = () => {
    setMedications([
      ...medications,
      { medicineName: '', dosage: '', frequency: 'Twice daily', duration: '7 days', instructions: '' },
    ]);
  };

  const handleRemoveMedicationRow = (index: number) => {
    setMedications(medications.filter((_, i) => i !== index));
  };

  const handleMedicationChange = (index: number, field: string, value: string) => {
    const updated = [...medications];
    (updated[index] as any)[field] = value;
    setMedications(updated);
  };

  const handleCreatePrescription = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    try {
      await apiRequest('/v1/prescriptions', {
        method: 'POST',
        body: JSON.stringify({
          patientId: rxPatientId,
          followUpDate: rxFollowUp || undefined,
          notes: rxNotes,
          medications,
        }),
      });

      setSuccess('Prescription issued successfully!');
      setModalOpen(null);
      setMedications([{ medicineName: '', dosage: '', frequency: 'Twice daily', duration: '7 days', instructions: '' }]);
      loadDoctorData();
    } catch (err: any) {
      setError(err.message || 'Failed to issue prescription. Note: Patient consent scope required.');
    }
  };

  if (authLoading || !user || !isAuthorized || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-xs text-slate-500 font-medium">Loading clinical portal...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-16 bg-slate-50">
      {/* Banner */}
      <section className="bg-white border-b border-slate-200 py-6 sm:py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium mb-2">
              <Stethoscope className="w-3.5 h-3.5 text-emerald-700" />
              <span>Clinical Consultation &amp; Interoperability Portal</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Welcome, Dr. {doctorData?.user?.email?.split('@')[0]}
            </h1>
            <p className="text-slate-600 text-xs sm:text-sm mt-1">
              {doctorData?.specialization} &bull; Department of {doctorData?.department}
            </p>
          </div>

          <div className="bg-emerald-50/70 rounded-xl p-4 border border-emerald-200 text-xs space-y-1 text-slate-700">
            <div className="font-semibold text-slate-900 flex items-center space-x-2">
              <Building2 className="w-4 h-4 text-emerald-700" />
              <span>{doctorData?.hospital?.name || 'Central City Hospital'}</span>
            </div>
            <p>License: {doctorData?.licenseNumber}</p>
            <p className="text-emerald-800 font-medium">Status: Authorized Clinician</p>
          </div>
        </div>
      </section>

      {/* Main Doctor Dashboard */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 space-y-8">

        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex justify-between">
            <span>{error}</span>
            <button onClick={() => setError('')}><X className="w-4 h-4" /></button>
          </div>
        )}

        {success && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex justify-between">
            <span>{success}</span>
            <button onClick={() => setSuccess('')}><X className="w-4 h-4" /></button>
          </div>
        )}

        {/* M52 Doctor Clinical Workflow Intelligence Workspace */}
        <DoctorClinicalWorkspacePanel />

        {/* Doctor Quick Actions Bar */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <button
            onClick={() => {
              if (appointments.length > 0) {
                handleFetchDoctorPatientAiSummary(appointments[0].patient?.id);
              } else {
                setError('No assigned patients found to generate AI Overview');
              }
            }}
            className="p-5 bg-emerald-50/70 border border-emerald-200 text-slate-900 rounded-xl hover:bg-emerald-50 transition-colors text-left flex flex-col justify-between"
          >
            <div className="w-10 h-10 rounded-lg bg-white border border-emerald-200 text-emerald-700 flex items-center justify-center mb-3">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-slate-900">AI Patient Overview</h3>
              <p className="text-[11px] text-slate-600 mt-0.5">Consent-bounded summary</p>
            </div>
          </button>

          <button
            onClick={() => setModalOpen('CREATE_REFERRAL')}
            className="p-5 bg-white border border-slate-200 text-slate-900 rounded-xl hover:border-emerald-300 transition-colors text-left flex flex-col justify-between"
          >
            <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mb-3">
              <ArrowRightLeft className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-slate-900">Create Referral</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Inter-hospital patient transfer</p>
            </div>
          </button>

          <button
            onClick={() => {
              setEmergencyResult(null);
              setModalOpen('EMERGENCY_OVERRIDE');
            }}
            className="p-5 bg-rose-50/70 border border-rose-200 text-slate-900 rounded-xl hover:bg-rose-50 transition-colors text-left flex flex-col justify-between"
          >
            <div className="w-10 h-10 rounded-lg bg-white border border-rose-200 text-rose-700 flex items-center justify-center mb-3">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-sm text-rose-900">Emergency Access</h3>
              <p className="text-[11px] text-rose-700 mt-0.5">Clinical emergency override</p>
            </div>
          </button>

          <button
            onClick={() => setModalOpen('CREATE_PRESCRIPTION')}
            className="p-5 bg-white border border-slate-200 rounded-2xl shadow-sm hover:border-emerald-300 transition-all text-left flex flex-col justify-between"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3">
              <Pill className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Issue Prescription</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Multi-medicine guidance</p>
            </div>
          </button>

          <button
            onClick={() => setModalOpen('ADD_RECORD')}
            className="p-5 bg-white border border-slate-200 rounded-2xl shadow-sm hover:border-emerald-300 transition-all text-left flex flex-col justify-between"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Add Medical Record</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">Log clinical notes & diagnosis</p>
            </div>
          </button>
        </div>

        {/* Incoming Inter-Hospital Referrals Section */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="font-bold text-slate-900 text-base flex items-center space-x-2">
              <ArrowRightLeft className="w-5 h-5 text-emerald-700" />
              <span>Incoming Inter-Hospital Referrals Queue</span>
            </h2>
            <span className="text-xs text-slate-400 font-semibold">{incomingReferrals.length} Incoming Transfers</span>
          </div>

          {incomingReferrals.length > 0 ? (
            <div className="space-y-3">
              {incomingReferrals.map((ref) => {
                const isApproved = ref.status === 'APPROVED' || ref.status === 'ACCEPTED_BY_HOSPITAL_B';

                return (
                  <div key={ref.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-slate-900 text-sm">Patient: {ref.patient?.fullName}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          isApproved ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {ref.status}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                          Priority: {ref.priority}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        Sending Hospital: <span className="font-semibold text-slate-800">{ref.sendingHospital?.name}</span> • Department: <span className="font-semibold text-slate-800">{ref.receivingDepartment}</span>
                      </p>
                      <p className="text-xs text-slate-500 italic">&ldquo;{ref.clinicalReason}&rdquo;</p>
                    </div>

                    <div className="flex items-center space-x-2 shrink-0">
                      {isApproved && (
                        <button
                          onClick={() => handleInspectSharedRecords(ref.id)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 transition-colors flex items-center space-x-1 shadow-sm"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Shared Records</span>
                        </button>
                      )}
                      {ref.status === 'APPROVED' && (
                        <button
                          onClick={() => handleUpdateReferralStatus(ref.id, 'ACCEPTED_BY_HOSPITAL_B')}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-bold hover:bg-slate-900 transition-colors"
                        >
                          Accept Referral
                        </button>
                      )}
                      {ref.status === 'ACCEPTED_BY_HOSPITAL_B' && (
                        <button
                          onClick={() => handleUpdateReferralStatus(ref.id, 'COMPLETED')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold hover:bg-emerald-200 transition-colors"
                        >
                          Mark Completed
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-6 text-center">No incoming inter-hospital referrals pending.</p>
          )}
        </div>

        {/* Appointment Queue Grid */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="font-bold text-slate-900 text-base flex items-center space-x-2">
              <Calendar className="w-5 h-5 text-emerald-700" />
              <span>Assigned Patient Appointment Queue</span>
            </h2>
            <span className="text-xs text-slate-400 font-semibold">{appointments.length} Total Appointments</span>
          </div>

          {appointments.length > 0 ? (
            <div className="space-y-3">
              {appointments.map((app) => (
                <div key={app.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="font-bold text-slate-900 text-sm">{app.patient?.fullName}</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        {app.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Date: <span className="font-semibold text-slate-700">{new Date(app.appointmentDate).toLocaleDateString()}</span> • Slot: <span className="font-semibold text-slate-700">{app.slotTime}</span>
                    </p>
                    <p className="text-xs text-slate-500">Blood Group: {app.patient?.bloodGroup || 'O+'} • Phone: {app.patient?.phone}</p>
                  </div>

                  <div className="flex items-center space-x-2">
                    {app.status === 'SCHEDULED' && (
                      <>
                        <button
                          onClick={() => handleUpdateStatus(app.id, 'COMPLETED')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition-colors"
                        >
                          Mark Completed
                        </button>
                        <button
                          onClick={() => handleUpdateStatus(app.id, 'CANCELLED')}
                          className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-semibold hover:bg-rose-100 transition-colors"
                        >
                          Cancel
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-8 text-center">No assigned appointments scheduled for today.</p>
          )}
        </div>

      </div>

      {/* MODAL: CREATE INTER-HOSPITAL REFERRAL */}
      {modalOpen === 'CREATE_REFERRAL' && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base flex items-center space-x-2">
                <ArrowRightLeft className="w-5 h-5 text-emerald-700" />
                <span>Create Inter-Hospital Referral</span>
              </h3>
              <button onClick={() => setModalOpen(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <form onSubmit={handleCreateReferral} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Select Patient</label>
                <select
                  value={refPatientId}
                  onChange={(e) => setRefPatientId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  {appointments.map((a) => (
                    <option key={a.patient?.id} value={a.patient?.id}>
                      {a.patient?.fullName} ({a.patient?.id})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Receiving Hospital</label>
                <select
                  value={refReceivingHospitalId}
                  onChange={(e) => setRefReceivingHospitalId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  {hospitals.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Receiving Department</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Neurological Sciences"
                    value={refReceivingDept}
                    onChange={(e) => setRefReceivingDept(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
                  <select
                    value={refPriority}
                    onChange={(e) => setRefPriority(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="ROUTINE">ROUTINE</option>
                    <option value="URGENT">URGENT</option>
                    <option value="EMERGENCY">EMERGENCY</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Clinical Reason / Transfer Summary</label>
                <textarea
                  required
                  rows={2}
                  placeholder="Specialized diagnostic workup and consultation required..."
                  value={refReason}
                  onChange={(e) => setRefReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                ></textarea>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">Requested Record Scopes</label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {['PROFILE', 'APPOINTMENTS', 'PRESCRIPTIONS', 'MEDICAL_RECORDS', 'LAB_REPORTS', 'DOCUMENTS'].map((sc) => (
                    <label key={sc} className="flex items-center space-x-2 p-2 rounded-lg border border-slate-200 bg-white">
                      <input
                        type="checkbox"
                        checked={refScopes.includes(sc)}
                        onChange={(e) => {
                          if (e.target.checked) setRefScopes([...refScopes, sc]);
                          else setRefScopes(refScopes.filter((s) => s !== sc));
                        }}
                        className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                      />
                      <span className="font-mono font-bold text-slate-800">{sc}</span>
                    </label>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-emerald-700 text-white font-bold text-xs hover:bg-emerald-800 transition-all shadow"
              >
                Initiate Inter-Hospital Referral
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: VIEW SHARED RECORDS */}
      {modalOpen === 'VIEW_SHARED_RECORDS' && sharedRecordsData && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base flex items-center space-x-2">
                <Eye className="w-5 h-5 text-emerald-700" />
                <span>Patient Shared Records (Referral Authorized)</span>
              </h3>
              <button onClick={() => setModalOpen(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 text-xs space-y-1">
              <p className="font-bold text-emerald-900">Patient: {sharedRecordsData.patientInfo?.fullName}</p>
              <p className="text-slate-600">Blood Group: {sharedRecordsData.patientInfo?.bloodGroup} • Phone: {sharedRecordsData.patientInfo?.phone}</p>
              <div className="flex items-center space-x-2 pt-1">
                <span className="font-bold text-slate-700">Patient Approved Scopes:</span>
                {sharedRecordsData.approvedScopes?.map((sc: string) => (
                  <span key={sc} className="px-2 py-0.5 rounded bg-white border border-emerald-300 font-mono text-[10px] font-bold text-emerald-900">
                    {sc}
                  </span>
                ))}
              </div>
            </div>

            <div className="space-y-4 max-h-96 overflow-y-auto pr-1">
              {/* Prescriptions */}
              {sharedRecordsData.prescriptions?.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-bold text-xs uppercase text-slate-700 tracking-wider">Prescriptions</h4>
                  {sharedRecordsData.prescriptions.map((rx: any) => (
                    <div key={rx.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
                      <span className="font-bold text-slate-900 block">{new Date(rx.prescriptionDate).toLocaleDateString()}</span>
                      {rx.medications?.map((m: any) => (
                        <p key={m.id} className="text-slate-700">{m.medicineName} — {m.dosage} ({m.frequency})</p>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              {/* Medical Records */}
              {sharedRecordsData.medicalRecords?.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-bold text-xs uppercase text-slate-700 tracking-wider">Medical Records</h4>
                  {sharedRecordsData.medicalRecords.map((rec: any) => (
                    <div key={rec.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
                      <span className="font-bold text-slate-900 block">{rec.title} ({rec.type})</span>
                      <p className="text-slate-600">{rec.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={() => setModalOpen(null)}
              className="w-full py-2.5 bg-slate-900 text-white rounded-xl font-bold text-xs"
            >
              Close Shared Records Viewer
            </button>
          </div>
        </div>
      )}

      {/* MODAL: REQUEST PATIENT ACCESS */}
      {modalOpen === 'REQUEST_ACCESS' && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base flex items-center space-x-2">
                <Lock className="w-5 h-5 text-emerald-700" />
                <span>Request Patient Access Consent</span>
              </h3>
              <button onClick={() => setModalOpen(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <form onSubmit={handleCreateAccessRequest} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Select Patient</label>
                <select
                  value={requestPatientId}
                  onChange={(e) => setRequestPatientId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  {appointments.map((a) => (
                    <option key={a.patient?.id} value={a.patient?.id}>
                      {a.patient?.fullName} ({a.patient?.id})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Clinical Purpose / Reason</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Pre-surgery consultation & medication review"
                  value={requestPurpose}
                  onChange={(e) => setRequestPurpose(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">Requested Scopes</label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {['PROFILE', 'APPOINTMENTS', 'PRESCRIPTIONS', 'MEDICAL_RECORDS', 'LAB_REPORTS', 'DOCUMENTS'].map((sc) => (
                    <label key={sc} className="flex items-center space-x-2 p-2 rounded-lg border border-slate-200 bg-white">
                      <input
                        type="checkbox"
                        checked={requestedScopes.includes(sc)}
                        onChange={(e) => {
                          if (e.target.checked) setRequestedScopes([...requestedScopes, sc]);
                          else setRequestedScopes(requestedScopes.filter((s) => s !== sc));
                        }}
                        className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                      />
                      <span className="font-mono font-bold text-slate-800">{sc}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Requested Duration</label>
                <select
                  value={requestDuration}
                  onChange={(e) => setRequestDuration(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  <option value="CURRENT_VISIT">Current Visit (~12 Hours)</option>
                  <option value="1_HOUR">1 Hour</option>
                  <option value="24_HOURS">24 Hours</option>
                </select>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-emerald-700 text-white font-bold text-xs hover:bg-emerald-800 transition-all shadow"
              >
                Send Access Request to Patient
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EMERGENCY OVERRIDE */}
      {modalOpen === 'EMERGENCY_OVERRIDE' && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-rose-200 shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-rose-100 pb-3">
              <h3 className="font-bold text-rose-900 text-base flex items-center space-x-2">
                <ShieldAlert className="w-5 h-5 text-rose-600" />
                <span>Emergency Access Override</span>
              </h3>
              <button onClick={() => setModalOpen(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 space-y-1">
              <p className="font-semibold">Warning: Controlled Clinical Emergency Override</p>
              <p>
                This action will bypass normal consent to retrieve essential emergency information only (Allergies, Conditions, Medications, Contact). A high-priority audit log & patient notification will be generated immediately.
              </p>
            </div>

            {!emergencyResult ? (
              <form onSubmit={handleTriggerEmergencyOverride} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Select Patient</label>
                  <select
                    value={emergencyPatientId}
                    onChange={(e) => setEmergencyPatientId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    {appointments.map((a) => (
                      <option key={a.patient?.id} value={a.patient?.id}>
                        {a.patient?.fullName} ({a.patient?.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mandatory Clinical Reason / Justification</label>
                  <textarea
                    required
                    rows={3}
                    placeholder="e.g. Patient unconscious in ER trauma ward; immediate blood group and allergy lookup required."
                    value={emergencyReason}
                    onChange={(e) => setEmergencyReason(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-rose-200 text-xs"
                  ></textarea>
                </div>

                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-rose-700 text-white font-bold text-xs hover:bg-rose-800 transition-all shadow"
                >
                  Authorize Emergency Override
                </button>
              </form>
            ) : (
              <div className="space-y-4 pt-2">
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2 text-xs">
                  <div className="flex items-center justify-between border-b border-emerald-200 pb-2">
                    <span className="font-bold text-emerald-900">Patient: {emergencyResult.patientInfo?.fullName}</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-700 text-white font-bold text-[10px]">
                      {emergencyResult.patientInfo?.bloodGroup}
                    </span>
                  </div>

                  <div className="space-y-1 text-slate-700 pt-1">
                    <p><strong>Critical Allergies:</strong> {emergencyResult.emergencyProfile?.criticalAllergies}</p>
                    <p><strong>Important Conditions:</strong> {emergencyResult.emergencyProfile?.importantConditions}</p>
                    <p><strong>Critical Medications:</strong> {emergencyResult.emergencyProfile?.criticalMedications}</p>
                    <p><strong>Emergency Contact:</strong> {emergencyResult.emergencyProfile?.emergencyContactName} ({emergencyResult.emergencyProfile?.emergencyContactPhone})</p>
                  </div>
                </div>

                <button
                  onClick={() => setModalOpen(null)}
                  className="w-full py-2.5 bg-slate-900 text-white rounded-xl font-bold text-xs"
                >
                  Close Emergency Result
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: ADD MEDICAL RECORD */}
      {modalOpen === 'ADD_RECORD' && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base">Add Clinical Medical Record</h3>
              <button onClick={() => setModalOpen(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <form onSubmit={handleAddMedicalRecord} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Select Patient</label>
                <select
                  value={recordPatientId}
                  onChange={(e) => setRecordPatientId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  {appointments.map((a) => (
                    <option key={a.patient?.id} value={a.patient?.id}>
                      {a.patient?.fullName} (Appt: {a.slotTime})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Record Type</label>
                  <select
                    value={recordType}
                    onChange={(e) => setRecordType(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="CONSULTATION">Consultation</option>
                    <option value="DIAGNOSIS">Diagnosis</option>
                    <option value="CLINICAL_NOTE">Clinical Note</option>
                    <option value="LAB_RESULT">Lab Result</option>
                    <option value="DISCHARGE_SUMMARY">Discharge Summary</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Cardiovascular Assessment"
                    value={recordTitle}
                    onChange={(e) => setRecordTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Summary</label>
                <textarea
                  required
                  rows={2}
                  placeholder="Patient reports stable energy levels..."
                  value={recordSummary}
                  onChange={(e) => setRecordSummary(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                ></textarea>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Detailed Clinical Notes (Optional)</label>
                <textarea
                  rows={3}
                  placeholder="Electrocardiogram shows normal sinus rhythm..."
                  value={clinicalNotes}
                  onChange={(e) => setClinicalNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                ></textarea>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-emerald-700 text-white font-semibold text-xs hover:bg-emerald-800 transition-all shadow"
              >
                Save Medical Record
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE PRESCRIPTION */}
      {modalOpen === 'CREATE_PRESCRIPTION' && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base">Create Structured Prescription</h3>
              <button onClick={() => setModalOpen(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <form onSubmit={handleCreatePrescription} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Select Patient</label>
                  <select
                    value={rxPatientId}
                    onChange={(e) => setRxPatientId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    {appointments.map((a) => (
                      <option key={a.patient?.id} value={a.patient?.id}>
                        {a.patient?.fullName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Follow-up Date (Optional)</label>
                  <input
                    type="date"
                    value={rxFollowUp}
                    onChange={(e) => setRxFollowUp(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              {/* Dynamic Multi-Medicine List */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Prescribed Medicines</h4>
                  <button
                    type="button"
                    onClick={handleAddMedicationRow}
                    className="text-xs font-bold text-emerald-700 flex items-center space-x-1 hover:underline"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Medicine</span>
                  </button>
                </div>

                {medications.map((med, idx) => (
                  <div key={idx} className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2 relative">
                    {medications.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMedicationRow(idx)}
                        className="absolute top-2 right-2 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div className="sm:col-span-2">
                        <input
                          type="text"
                          required
                          placeholder="Medicine Name (e.g. Atorvastatin)"
                          value={med.medicineName}
                          onChange={(e) => handleMedicationChange(idx, 'medicineName', e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                        />
                      </div>
                      <div>
                        <input
                          type="text"
                          required
                          placeholder="Dosage (e.g. 10 mg)"
                          value={med.dosage}
                          onChange={(e) => handleMedicationChange(idx, 'dosage', e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                        />
                      </div>
                      <div>
                        <input
                          type="text"
                          required
                          placeholder="Duration (e.g. 30 days)"
                          value={med.duration}
                          onChange={(e) => handleMedicationChange(idx, 'duration', e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={med.frequency}
                        onChange={(e) => handleMedicationChange(idx, 'frequency', e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                      >
                        <option value="Once daily (Morning)">Once daily (Morning)</option>
                        <option value="Once daily (Evening)">Once daily (Evening)</option>
                        <option value="Twice daily">Twice daily</option>
                        <option value="Thrice daily">Thrice daily</option>
                        <option value="As needed">As needed</option>
                      </select>

                      <input
                        type="text"
                        placeholder="Instructions (e.g. Take after food)"
                        value={med.instructions}
                        onChange={(e) => handleMedicationChange(idx, 'instructions', e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Prescription Notes</label>
                <textarea
                  rows={2}
                  placeholder="Take medications with meals. Hydrate adequately."
                  value={rxNotes}
                  onChange={(e) => setRxNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                ></textarea>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-emerald-700 text-white font-semibold text-xs hover:bg-emerald-800 transition-all shadow"
              >
                Save & Issue Prescription
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: AI PATIENT CLINICAL OVERVIEW */}
      {modalOpen === 'AI_CLINICAL_SUMMARY' && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base flex items-center space-x-2">
                <Sparkles className="w-5 h-5 text-amber-500" />
                <span>Doctor AI Patient Clinical Overview</span>
              </h3>
              <button onClick={() => setModalOpen(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between">
              <span><strong>Consent Enforcement:</strong> AI payload is strictly compiled from scopes authorized under active patient consent.</span>
              <span className="px-2 py-0.5 rounded bg-emerald-700 text-white font-bold text-[10px]">Consent Active</span>
            </div>

            {aiTargetPatientId ? (
              <DoctorAiWorkspace patientId={aiTargetPatientId} />
            ) : aiLoading ? (
              <div className="py-12 text-center space-y-3">
                <div className="w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
                <p className="text-xs text-slate-500 font-medium">Data minimization engine active... Compiling consent-bounded summary</p>
              </div>
            ) : aiClinicalResult ? (
              <div className="space-y-4">
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed max-h-96 overflow-y-auto">
                  {aiClinicalResult.summary}
                </div>

                {aiClinicalResult.sourcesUsed?.length > 0 && (
                  <div className="p-3 bg-slate-100 rounded-xl text-xs space-y-1">
                    <span className="font-bold text-slate-800 block text-[11px]">Authorized Consent Scopes Used:</span>
                    <ul className="list-disc list-inside text-slate-600 text-[11px]">
                      {aiClinicalResult.sourcesUsed.map((src: string, idx: number) => (
                        <li key={idx}>{src}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-6 text-center">No clinical summary available.</p>
            )}

            <button
              onClick={() => setModalOpen(null)}
              className="w-full py-2.5 bg-slate-900 text-white rounded-xl font-bold text-xs"
            >
              Close Clinical Overview
            </button>
          </div>
        </div>
      )}

    </div>
  );
}

