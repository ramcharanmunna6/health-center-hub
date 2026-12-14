'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../context/AuthContext';
import { apiRequest, API_BASE_URL } from '../../../lib/api';
import {
  User,
  ShieldCheck,
  FileText,
  Calendar,
  Pill,
  QrCode,
  Activity,
  Clock,
  Lock,
  Plus,
  Download,
  Upload,
  CheckCircle2,
  X,
  AlertCircle,
  ShieldAlert,
  Edit3,
  History,
  Key,
  UserX,
  Building2,
  ArrowRightLeft,
  Share2,
  Sparkles,
  Globe,
  Bot,
  HelpCircle,
  Users,
} from 'lucide-react';
import { VoiceAssistant } from '../../../components/voice/VoiceAssistant';
import { LowLiteracyView } from '../../../components/accessibility/LowLiteracyView';
import { SmartTimelineView } from '../../../components/patient/SmartTimelineView';
import { PatientAiCompanion } from '../../../components/patient/PatientAiCompanion';
import { PatientPersonalHealthIntelligencePanel } from '../../../components/PatientPersonalHealthIntelligencePanel';

export default function PatientDashboard() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const isAuthorized = user?.role === 'PATIENT';
  const [patientData, setPatientData] = useState<any>(null);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [medicalRecords, setMedicalRecords] = useState<any[]>([]);
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  
  // Consent & Emergency & Referral & Cohort State
  const [pendingRequests, setPendingRequests] = useState<any[]>([]);
  const [activeConsents, setActiveConsents] = useState<any[]>([]);
  const [externalConsents, setExternalConsents] = useState<any[]>([]);
  const [cohortStatus, setCohortStatus] = useState<any>(null);
  const [importedRecords, setImportedRecords] = useState<any[]>([]);
  const [showGrantExtConsentModal, setShowGrantExtConsentModal] = useState(false);
  const [extOrgId, setExtOrgId] = useState('');
  const [extPurpose, setExtPurpose] = useState('Continuing treatment');
  const [extScopes, setExtScopes] = useState<string[]>(['PROFILE', 'MEDICAL_RECORDS', 'LAB_REPORTS']);
  const [extDurationDays, setExtDurationDays] = useState('30');
  const [emergencyProfile, setEmergencyProfile] = useState<any>(null);
  const [accessHistory, setAccessHistory] = useState<any[]>([]);
  const [referrals, setReferrals] = useState<any[]>([]);

  // AI State
  const [aiLanguage, setAiLanguage] = useState<'en' | 'hi' | 'te'>('en');
  const [aiTimelineResult, setAiTimelineResult] = useState<any>(null);
  const [aiItemResult, setAiItemResult] = useState<any>(null);
  const [aiHistory, setAiHistory] = useState<any[]>([]);
  const [aiLoading, setAiLoading] = useState(false);

  // Caregiver State
  const [caregivers, setCaregivers] = useState<any[]>([]);
  const [caregiverAccessHistory, setCaregiverAccessHistory] = useState<any[]>([]);
  const [selectedCaregiver, setSelectedCaregiver] = useState<any>(null);

  // Caregiver Invite Form State
  const [cgEmailOrPhone, setCgEmailOrPhone] = useState('');
  const [cgRelationship, setCgRelationship] = useState('FAMILY_MEMBER');
  const [cgInvitePreviewLink, setCgInvitePreviewLink] = useState('');
  const [cgGrantedScopes, setCgGrantedScopes] = useState<string[]>([
    'APPOINTMENTS',
    'PRESCRIPTIONS',
    'MEDICATION_REMINDERS',
  ]);
  const [cgDuration, setCgDuration] = useState('7_DAYS');
  const [cgCustomExpiresAt, setCgCustomExpiresAt] = useState('');

  const [activeTab, setActiveTab] = useState<
    'OVERVIEW' | 'AI_ASSISTANT' | 'CAREGIVER_ACCESS' | 'REFERRALS' | 'CONSENT_CENTER' | 'EMERGENCY_CARD' | 'ACCESS_HISTORY' | 'APPOINTMENTS' | 'LOCKER' | 'RECORDS' | 'PRESCRIPTIONS'
  >('OVERVIEW');
  
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState<'BOOK_APPOINTMENT' | 'UPLOAD_DOC' | 'REVIEW_REQUEST' | 'REVIEW_REFERRAL' | 'EDIT_EMERGENCY' | 'AI_EXPLANATION' | 'INVITE_CAREGIVER' | 'CAREGIVER_HISTORY' | null>(null);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Selected Request for Approval
  const [selectedRequest, setSelectedRequest] = useState<any>(null);
  const [approvedScopes, setApprovedScopes] = useState<string[]>([]);
  const [grantDuration, setGrantDuration] = useState('CURRENT_VISIT');

  // Selected Referral for Approval
  const [selectedReferral, setSelectedReferral] = useState<any>(null);
  const [referralApprovedScopes, setReferralApprovedScopes] = useState<string[]>([]);

  // Emergency Profile Edit Form
  const [editAllergies, setEditAllergies] = useState('');
  const [editConditions, setEditConditions] = useState('');
  const [editMedications, setEditMedications] = useState('');
  const [editContactName, setEditContactName] = useState('');
  const [editContactPhone, setEditContactPhone] = useState('');

  // Booking Form State
  const [selectedHospitalId, setSelectedHospitalId] = useState('');
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('Cardiology');
  const [appointmentDate, setAppointmentDate] = useState('');
  const [slotTime, setSlotTime] = useState('10:00 AM');
  const [bookingReason, setBookingReason] = useState('');

  // Document Upload State
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState('LAB_REPORT');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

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
    loadAllData();
  }, [authLoading, user, isAuthorized, router]);

  const loadAllData = async () => {
    try {
      setLoading(true);
      const [pat, appts, recs, rx, docs, hosps, docsList, reqs, consents, emg, history, refList, cgData] = await Promise.all([
        apiRequest('/v1/patients/me'),
        apiRequest('/v1/appointments'),
        apiRequest('/v1/medical-records'),
        apiRequest('/v1/prescriptions'),
        apiRequest('/v1/documents'),
        apiRequest('/v1/hospitals'),
        apiRequest('/v1/doctors'),
        apiRequest('/v1/access-requests'),
        apiRequest('/v1/consents'),
        apiRequest('/v1/patients/me/emergency-profile'),
        apiRequest('/v1/patients/me/access-history'),
        apiRequest('/v1/referrals/patient'),
        apiRequest('/v1/caregivers'),
      ]);

      setPatientData(pat);
      setAppointments(appts || []);
      setMedicalRecords(recs || []);
      setPrescriptions(rx || []);
      setDocuments(docs || []);
      setHospitals(hosps || []);
      setDoctors(docsList || []);
      setPendingRequests(reqs || []);
      setActiveConsents(consents || []);
      setEmergencyProfile(emg);
      setAccessHistory(history || []);
      setReferrals(refList || []);
      setCaregivers(cgData || []);

      if (pat?.id) {
        apiRequest(`/v1/interoperability/consents?patientId=${pat.id}`)
          .then((extCons) => setExternalConsents(extCons || []))
          .catch(() => {});
        apiRequest('/v1/interoperability/imports')
          .then((imps) => setImportedRecords(imps || []))
          .catch(() => {});
        apiRequest('/v1/interoperability/cohort')
          .then((c) => setCohortStatus(c))
          .catch(() => {});
      }
      
      if (emg) {
        setEmergencyProfile(emg.emergencyProfile);
        setEditAllergies(emg.emergencyProfile?.criticalAllergies || '');
        setEditConditions(emg.emergencyProfile?.importantConditions || '');
        setEditMedications(emg.emergencyProfile?.criticalMedications || '');
        setEditContactName(emg.emergencyProfile?.emergencyContactName || pat?.emergencyContact || '');
        setEditContactPhone(emg.emergencyProfile?.emergencyContactPhone || pat?.phone || '');
      }

      setAccessHistory(history || []);

      if (hosps && hosps.length > 0) setSelectedHospitalId(hosps[0].id);
      if (docsList && docsList.length > 0) setSelectedDoctorId(docsList[0].id);

      loadAiHistory();
    } catch (err: any) {
      setError(err.message || 'Failed to load patient health records');
    } finally {
      setLoading(false);
    }

  };

  const loadAiHistory = async () => {
    try {
      const logs = await apiRequest('/v1/ai/history');
      setAiHistory(logs || []);
    } catch (err) {
      // Non-blocking history load
    }
  };

  const handleFetchAiTimelineSummary = async (lang: 'en' | 'hi' | 'te' = aiLanguage) => {
    setAiLoading(true);
    setError('');
    try {
      const res = await apiRequest('/v1/ai/timeline-summary', {
        method: 'POST',
        body: JSON.stringify({ language: lang }),
      });
      setAiTimelineResult(res);
      loadAiHistory();
    } catch (err: any) {
      setError(err.message || 'Failed to generate AI Medical Timeline');
    } finally {
      setAiLoading(false);
    }
  };

  const handleExplainMedicalRecord = async (recordId: string, lang: 'en' | 'hi' | 'te' = aiLanguage) => {
    setAiLoading(true);
    setError('');
    try {
      const res = await apiRequest('/v1/ai/medical-record-summary', {
        method: 'POST',
        body: JSON.stringify({ recordId, language: lang }),
      });
      setAiItemResult(res);
      setModalOpen('AI_EXPLANATION');
      loadAiHistory();
    } catch (err: any) {
      setError(err.message || 'Failed to explain medical record');
    } finally {
      setAiLoading(false);
    }
  };

  const handleExplainPrescription = async (prescriptionId: string, lang: 'en' | 'hi' | 'te' = aiLanguage) => {
    setAiLoading(true);
    setError('');
    try {
      const res = await apiRequest('/v1/ai/prescription-explanation', {
        method: 'POST',
        body: JSON.stringify({ prescriptionId, language: lang }),
      });
      setAiItemResult(res);
      setModalOpen('AI_EXPLANATION');
      loadAiHistory();
    } catch (err: any) {
      setError(err.message || 'Failed to explain prescription');
    } finally {
      setAiLoading(false);
    }
  };

  const handleExplainDocument = async (documentId: string, lang: 'en' | 'hi' | 'te' = aiLanguage) => {
    setAiLoading(true);
    setError('');
    try {
      const res = await apiRequest('/v1/ai/document-summary', {
        method: 'POST',
        body: JSON.stringify({ documentId, language: lang }),
      });
      setAiItemResult(res);
      setModalOpen('AI_EXPLANATION');
      loadAiHistory();
    } catch (err: any) {
      setError(err.message || 'Failed to explain document');
    } finally {
      setAiLoading(false);
    }
  };

  const handleExplainLabReport = async (recordOrDocId: string, lang: 'en' | 'hi' | 'te' = aiLanguage) => {
    setAiLoading(true);
    setError('');
    try {
      const res = await apiRequest('/v1/ai/lab-explanation', {
        method: 'POST',
        body: JSON.stringify({ recordOrDocId, language: lang }),
      });
      setAiItemResult(res);
      setModalOpen('AI_EXPLANATION');
      loadAiHistory();
    } catch (err: any) {
      setError(err.message || 'Failed to explain lab report');
    } finally {
      setAiLoading(false);
    }
  };

  const handleInviteCaregiver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cgEmailOrPhone.trim()) {
      setError('Please provide a caregiver email address or phone number');
      return;
    }
    setError('');
    setSuccess('');
    setCgInvitePreviewLink('');
    try {
      const result = await apiRequest('/v1/caregivers/invite', {
        method: 'POST',
        body: JSON.stringify({
          email: cgEmailOrPhone.includes('@') ? cgEmailOrPhone.trim() : undefined,
          emailOrPhone: cgEmailOrPhone.trim(),
          relationshipType: cgRelationship,
          grantedScopes: cgGrantedScopes,
          duration: cgDuration,
          customExpiresAt: cgCustomExpiresAt || undefined,
        }),
      });
      if (result?.emailDelivery?.previewLink) {
        setCgInvitePreviewLink(result.emailDelivery.previewLink);
        setSuccess('Caregiver invitation created (dev preview mode). Share the activation link below.');
      } else if (result?.emailDelivery?.delivered) {
        setSuccess('Caregiver invitation email sent! Delegated access becomes active once they accept.');
      } else {
        setSuccess('Caregiver invitation created. Email delivery is not configured in this environment.');
      }
      setModalOpen(null);
      setCgEmailOrPhone('');
      loadAllData();
    } catch (err: any) {
      setError(err.message || 'Failed to send caregiver invitation');
    }
  };

  const handleRevokeCaregiverAccess = async (id: string) => {
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/v1/caregivers/${id}/revoke`, { method: 'POST' });
      setSuccess('Caregiver access revoked immediately.');
      loadAllData();
    } catch (err: any) {
      setError(err.message || 'Failed to revoke caregiver access');
    }
  };

  const handleViewCaregiverHistory = async (cg: any) => {
    setSelectedCaregiver(cg);
    try {
      const logs = await apiRequest(`/v1/caregivers/${cg.id}/history`);
      setCaregiverAccessHistory(logs || []);
      setModalOpen('CAREGIVER_HISTORY');
    } catch (err: any) {
      setError(err.message || 'Failed to load caregiver access history');
    }
  };

  const toggleCgScope = (scope: string) => {
    if (cgGrantedScopes.includes(scope)) {
      setCgGrantedScopes(cgGrantedScopes.filter((s) => s !== scope));
    } else {
      setCgGrantedScopes([...cgGrantedScopes, scope]);
    }
  };


  const pendingReferrals = referrals.filter((r) => r.status === 'PENDING_PATIENT_APPROVAL');

  const handleOpenReviewModal = (req: any) => {
    setSelectedRequest(req);
    const scopes = req.requestedScopes ? req.requestedScopes.split(',') : ['PROFILE'];
    setApprovedScopes(scopes);
    setGrantDuration(req.duration || 'CURRENT_VISIT');
    setModalOpen('REVIEW_REQUEST');
  };

  const handleOpenReviewReferralModal = (ref: any) => {
    setSelectedReferral(ref);
    const scopes = ref.requestedScopes ? ref.requestedScopes.split(',') : ['PROFILE', 'PRESCRIPTIONS', 'MEDICAL_RECORDS'];
    setReferralApprovedScopes(scopes);
    setModalOpen('REVIEW_REFERRAL');
  };

  const handleApproveConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest) return;
    setError('');
    setSuccess('');

    try {
      await apiRequest(`/v1/access-requests/${selectedRequest.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          approvedScopes,
          duration: grantDuration,
        }),
      });

      setSuccess('Access request approved! Active consent grant established.');
      setModalOpen(null);
      setSelectedRequest(null);
      loadAllData();
    } catch (err: any) {
      setError(err.message || 'Failed to approve consent request');
    }
  };

  const handleApproveReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReferral) return;
    setError('');
    setSuccess('');

    try {
      await apiRequest(`/v1/referrals/${selectedReferral.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          approvedScopes: referralApprovedScopes,
        }),
      });

      setSuccess('Inter-hospital referral approved! Approved scopes are now accessible to receiving hospital.');
      setModalOpen(null);
      setSelectedReferral(null);
      loadAllData();
    } catch (err: any) {
      setError(err.message || 'Failed to approve referral request');
    }
  };

  const handleDenyReferral = async (referralId: string) => {
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/v1/referrals/${referralId}/deny`, {
        method: 'POST',
      });
      setSuccess('Inter-hospital referral request denied.');
      loadAllData();
    } catch (err: any) {
      setError(err.message || 'Failed to deny referral request');
    }
  };

  const handleDenyConsent = async (requestId: string) => {
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/v1/access-requests/${requestId}/deny`, {
        method: 'POST',
      });
      setSuccess('Access request denied.');
      loadAllData();
    } catch (err: any) {
      setError(err.message || 'Failed to deny access request');
    }
  };

  const handleRevokeConsent = async (consentId: string) => {
    if (!confirm('Are you sure you want to revoke this active consent grant? The doctor will immediately lose access to your records.')) {
      return;
    }
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/v1/consents/${consentId}/revoke`, {
        method: 'POST',
      });
      setSuccess('Active consent grant revoked successfully.');
      loadAllData();
    } catch (err: any) {
      setError(err.message || 'Failed to revoke consent grant');
    }
  };

  const handleGrantExternalConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extOrgId) {
      setError('Please select an external hospital organization.');
      return;
    }
    if (extScopes.length === 0) {
      setError('Please select at least one data-sharing scope.');
      return;
    }
    setError('');
    setSuccess('');
    try {
      await apiRequest('/v1/interoperability/consents', {
        method: 'POST',
        body: JSON.stringify({
          patientId: patientData.id,
          externalOrganizationId: extOrgId,
          grantedScopes: extScopes,
          purpose: extPurpose || 'Continuing treatment',
          durationDays: parseInt(extDurationDays, 10) || 30,
        }),
      });
      setSuccess('External hospital data-sharing consent granted successfully.');
      setShowGrantExtConsentModal(false);
      const extCons = await apiRequest(`/v1/interoperability/consents?patientId=${patientData.id}`);
      setExternalConsents(extCons || []);
    } catch (err: any) {
      setError(err.message || 'Failed to grant external consent');
    }
  };

  const handleRevokeExternalConsent = async (consentId: string) => {
    if (!confirm('Are you sure you want to revoke external data-sharing consent for this hospital? Access will be immediately terminated server-side.')) {
      return;
    }
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/v1/interoperability/consents/${consentId}`, {
        method: 'DELETE',
      });
      setSuccess('External data-sharing consent revoked successfully.');
      const extCons = await apiRequest(`/v1/interoperability/consents?patientId=${patientData.id}`);
      setExternalConsents(extCons || []);
    } catch (err: any) {
      setError(err.message || 'Failed to revoke external consent');
    }
  };

  const handleSaveEmergencyProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    try {
      await apiRequest('/v1/patients/me/emergency-profile', {
        method: 'PATCH',
        body: JSON.stringify({
          criticalAllergies: editAllergies,
          importantConditions: editConditions,
          criticalMedications: editMedications,
          emergencyContactName: editContactName,
          emergencyContactPhone: editContactPhone,
        }),
      });

      setSuccess('Emergency Health Card details updated successfully!');
      setModalOpen(null);
      loadAllData();
    } catch (err: any) {
      setError(err.message || 'Failed to update emergency health card');
    }
  };

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    try {
      await apiRequest('/v1/appointments', {
        method: 'POST',
        body: JSON.stringify({
          doctorId: selectedDoctorId,
          hospitalId: selectedHospitalId,
          department: selectedDepartment,
          appointmentDate,
          slotTime,
          reason: bookingReason,
        }),
      });

      setSuccess('Appointment booked successfully!');
      setModalOpen(null);
      loadAllData();
    } catch (err: any) {
      setError(err.message || 'Failed to book appointment');
    }
  };

  const handleUploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setError('Please select a file to upload');
      return;
    }

    setError('');
    setSuccess('');

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('category', docCategory);
      formData.append('title', docTitle || selectedFile.name);

      const response = await fetch(`${API_BASE_URL}/v1/documents/upload`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Upload failed');

      setSuccess('Document uploaded to private Health Locker!');
      setModalOpen(null);
      setSelectedFile(null);
      setDocTitle('');
      loadAllData();
    } catch (err: any) {
      setError(err.message || 'Failed to upload document');
    }
  };

  const handleDownloadDoc = (docId: string, fileName: string) => {
    fetch(`${API_BASE_URL}/v1/documents/${docId}/download`, {
      credentials: 'include',
    })
      .then((res) => res.blob())
      .then((blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
      })
      .catch((err) => alert('Failed to download document: ' + err.message));
  };

  if (authLoading || !user || !isAuthorized || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-xs text-slate-500 font-medium">Loading your secure patient portal...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-16 bg-slate-50">
      {/* Top Banner */}
      <section className="bg-white border-b border-slate-200 py-6 sm:py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium mb-2">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
              <span>Patient Privacy &amp; Health Hub</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Welcome, {patientData?.fullName || user?.email}
            </h1>
            <p className="text-slate-500 text-xs sm:text-sm mt-1">
              Patient ID: <span className="font-mono text-slate-700 font-semibold">{patientData?.id}</span>
            </p>
          </div>

          <div className="bg-emerald-50/70 rounded-xl p-4 border border-emerald-200 text-xs space-y-1 text-slate-700">
            <div className="font-semibold text-slate-900 flex items-center justify-between space-x-4">
              <span>{patientData?.fullName}</span>
              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-semibold">
                {patientData?.bloodGroup || 'O+'}
              </span>
            </div>
            <p>Phone: {patientData?.phone}</p>
            <p className="text-[11px] text-slate-600">Emergency: {patientData?.emergencyContact || 'Not Set'}</p>
          </div>
        </div>
      </section>

      {/* Main Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 space-y-6">

        {/* Pending Inter-Hospital Referral Alert Banner */}
        {pendingReferrals.length > 0 && (
          <div className="p-5 bg-emerald-50/70 text-slate-900 rounded-xl border border-emerald-200 space-y-3">
            <div className="flex items-start justify-between">
              <div className="flex items-start space-x-3">
                <div className="p-2 rounded-lg bg-white text-emerald-700 border border-emerald-200 shrink-0 mt-0.5">
                  <ArrowRightLeft className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 text-sm">
                    {pendingReferrals.length} Pending Inter-Hospital Referral Authorization Request{pendingReferrals.length > 1 ? 's' : ''}
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    A hospital clinician has initiated a transfer referral to another hospital. You must approve record sharing before data is transferred.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              {pendingReferrals.map((ref) => (
                <div key={ref.id} className="p-4 bg-white rounded-lg border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-700">
                  <div>
                    <span className="font-semibold text-slate-900 block text-sm">
                      {ref.sendingHospital?.name} &rarr; {ref.receivingHospital?.name} ({ref.receivingDepartment})
                    </span>
                    <p className="text-slate-600 mt-0.5">
                      Clinical Reason: &ldquo;<span className="font-medium text-slate-800">{ref.clinicalReason}</span>&rdquo;
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Requested Scopes: <span className="font-mono font-semibold text-emerald-800">{ref.requestedScopes}</span>
                    </p>
                  </div>
                  <div className="flex items-center space-x-2 shrink-0">
                    <button
                      onClick={() => handleOpenReviewReferralModal(ref)}
                      className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold transition-colors"
                    >
                      Authorize Transfer
                    </button>
                    <button
                      onClick={() => handleDenyReferral(ref.id)}
                      className="px-3.5 py-2 rounded-lg bg-white border border-slate-300 hover:bg-rose-50 hover:text-rose-700 text-slate-700 font-medium transition-colors"
                    >
                      Deny
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Access Request Alert Banner */}
        {pendingRequests.length > 0 && (
          <div className="p-5 bg-amber-50 rounded-2xl border-2 border-amber-300 shadow-md space-y-3">
            <div className="flex items-start justify-between">
              <div className="flex items-start space-x-3">
                <div className="p-2 rounded-xl bg-amber-500 text-white shrink-0 mt-0.5">
                  <ShieldAlert className="w-5 h-5 animate-pulse" />
                </div>
                <div>
                  <h3 className="font-bold text-amber-900 text-sm">
                    {pendingRequests.length} Pending Doctor Access Request{pendingRequests.length > 1 ? 's' : ''}
                  </h3>
                  <p className="text-xs text-amber-800 mt-0.5">
                    A clinician has requested authorization to view your health records. You control what data is shared.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              {pendingRequests.map((req) => (
                <div key={req.id} className="p-3 bg-white rounded-xl border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-bold text-slate-900 block">
                      {req.doctor?.hospital?.name} • Dr. {req.doctor?.licenseNumber}
                    </span>
                    <p className="text-slate-600">
                      Purpose: &ldquo;<span className="font-semibold text-slate-800">{req.purpose}</span>&rdquo;
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Requested Scopes: <span className="font-mono text-amber-900 font-bold">{req.requestedScopes}</span>
                    </p>
                  </div>
                  <div className="flex items-center space-x-2 shrink-0">
                    <button
                      onClick={() => handleOpenReviewModal(req)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold hover:bg-emerald-800 transition-colors shadow-sm"
                    >
                      Review & Authorize
                    </button>
                    <button
                      onClick={() => handleDenyConsent(req.id)}
                      className="px-3 py-1.5 rounded-lg bg-slate-200 text-slate-700 font-semibold hover:bg-rose-100 hover:text-rose-700 transition-colors"
                    >
                      Deny
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Global Notifications */}
        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between text-xs text-rose-700">
            <div className="flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-500" />
              <span>{error}</span>
            </div>
            <button onClick={() => setError('')}><X className="w-4 h-4" /></button>
          </div>
        )}

        {success && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs text-emerald-800">
            <div className="flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>{success}</span>
            </div>
            <button onClick={() => setSuccess('')}><X className="w-4 h-4" /></button>
          </div>
        )}

        {/* Quick Tabs Bar */}
        <div className="flex items-center space-x-2 border-b border-slate-200 pb-2 overflow-x-auto">
          <button
            onClick={() => setActiveTab('OVERVIEW')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'OVERVIEW' ? 'bg-emerald-700 text-white shadow-sm' : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            Overview
          </button>
          <button
            onClick={() => {
              setActiveTab('AI_ASSISTANT');
              if (!aiTimelineResult) handleFetchAiTimelineSummary(aiLanguage);
            }}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors flex items-center space-x-1.5 shrink-0 ${
              activeTab === 'AI_ASSISTANT'
                ? 'bg-emerald-700 text-white'
                : 'bg-white text-emerald-800 border border-emerald-200 hover:bg-emerald-50'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Health Assistant</span>
          </button>

          <button
            onClick={() => setActiveTab('REFERRALS')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 ${
              activeTab === 'REFERRALS' ? 'bg-emerald-700 text-white shadow-sm' : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>Referrals ({referrals.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('CAREGIVER_ACCESS')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 ${
              activeTab === 'CAREGIVER_ACCESS' ? 'bg-emerald-700 text-white shadow-sm' : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Family & Caregivers ({caregivers.filter(c => c.status === 'ACTIVE').length})</span>
          </button>
          <button
            onClick={() => setActiveTab('CONSENT_CENTER')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 ${
              activeTab === 'CONSENT_CENTER' ? 'bg-emerald-700 text-white shadow-sm' : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Consent Center ({activeConsents.filter(c => c.status === 'ACTIVE').length} Active)</span>
          </button>
          <button
            onClick={() => setActiveTab('EMERGENCY_CARD')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 ${
              activeTab === 'EMERGENCY_CARD' ? 'bg-emerald-700 text-white shadow-sm' : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>Emergency Card</span>
          </button>
          <button
            onClick={() => setActiveTab('ACCESS_HISTORY')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 ${
              activeTab === 'ACCESS_HISTORY' ? 'bg-emerald-700 text-white shadow-sm' : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Access History</span>
          </button>
          <button
            onClick={() => setActiveTab('APPOINTMENTS')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 ${
              activeTab === 'APPOINTMENTS' ? 'bg-emerald-700 text-white shadow-sm' : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Appointments ({appointments.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('LOCKER')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 ${
              activeTab === 'LOCKER' ? 'bg-emerald-700 text-white shadow-sm' : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Health Locker ({documents.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('RECORDS')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 ${
              activeTab === 'RECORDS' ? 'bg-emerald-700 text-white shadow-sm' : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Medical Records ({medicalRecords.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('PRESCRIPTIONS')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center space-x-1.5 ${
              activeTab === 'PRESCRIPTIONS' ? 'bg-emerald-700 text-white shadow-sm' : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Pill className="w-3.5 h-3.5" />
            <span>Prescriptions ({prescriptions.length})</span>
          </button>
        </div>

        {/* AI HEALTH ASSISTANT TAB */}
        {activeTab === 'AI_ASSISTANT' && (
          <div className="space-y-6">
            {/* Header Banner */}
            <div className="bg-emerald-50/70 text-slate-900 rounded-xl p-6 border border-emerald-200 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-emerald-200 pb-4">
                <div className="flex items-center space-x-3">
                  <div className="p-2.5 rounded-lg bg-white text-emerald-700 border border-emerald-200">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
                      <span>Secure AI Health Assistant &amp; Intelligence</span>
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Consent-governed summaries, timeline intelligence, document insights, and simple-language explanations.
                    </p>
                  </div>
                </div>

                {/* Multilingual Selector */}
                <div className="flex items-center space-x-2 bg-white p-1.5 rounded-lg border border-slate-200">
                  <Globe className="w-4 h-4 text-emerald-700 ml-1" />
                  <button
                    onClick={() => {
                      setAiLanguage('en');
                      handleFetchAiTimelineSummary('en');
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                      aiLanguage === 'en' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    English
                  </button>
                  <button
                    onClick={() => {
                      setAiLanguage('hi');
                      handleFetchAiTimelineSummary('hi');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                      aiLanguage === 'hi' ? 'bg-emerald-600 text-white shadow' : 'text-slate-200 hover:text-white'
                    }`}
                  >
                    हिंदी (Hindi)
                  </button>
                  <button
                    onClick={() => {
                      setAiLanguage('te');
                      handleFetchAiTimelineSummary('te');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                      aiLanguage === 'te' ? 'bg-emerald-600 text-white shadow' : 'text-slate-200 hover:text-white'
                    }`}
                  >
                    తెలుగు (Telugu)
                  </button>
                </div>
              </div>

              {/* Mandatory AI Safety Disclaimer Banner */}
              <div className="p-3.5 bg-amber-500/10 rounded-xl border border-amber-500/30 text-xs text-amber-200 flex items-start space-x-2">
                <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                <span>
                  <strong>AI Safety Disclaimer:</strong> Information provided is generated by an assistant layer based strictly on your authorized synthetic health records. It is <strong>NOT a clinical diagnosis or medical decision</strong>. Always follow your direct clinician instructions.
                </span>
              </div>
            </div>

            {/* Contextual Patient AI Companion */}
            <PatientAiCompanion patientId={patientData?.id} />

            {/* Interactive Smart Patient Timeline */}
            <SmartTimelineView patientId={patientData?.id} />

            {/* AI Patient Timeline Summary Card */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-bold text-slate-900 text-base flex items-center space-x-2">
                  <Bot className="w-5 h-5 text-emerald-700" />
                  <span>AI Patient Medical Timeline & Health Summary</span>
                </h3>
                <button
                  onClick={() => handleFetchAiTimelineSummary(aiLanguage)}
                  disabled={aiLoading}
                  className="px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center space-x-1.5 transition-all shadow"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>{aiLoading ? 'Analyzing...' : 'Regenerate Summary'}</span>
                </button>
              </div>

              {aiLoading ? (
                <div className="py-12 text-center space-y-3">
                  <div className="w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
                  <p className="text-xs text-slate-500 font-medium">Data minimization in progress... Processing authorized timeline</p>
                </div>
              ) : aiTimelineResult ? (
                <div className="space-y-4">
                  <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-800 whitespace-pre-wrap font-sans leading-relaxed">
                    {aiTimelineResult.summary}
                  </div>

                  {/* Sources Used Citation Box */}
                  {aiTimelineResult.sourcesUsed?.length > 0 && (
                    <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs space-y-1">
                      <span className="font-bold text-emerald-900 block text-[11px] uppercase tracking-wider">
                        ✓ Authorized Record Sources Used:
                      </span>
                      <ul className="list-disc list-inside text-slate-700 space-y-0.5 text-[11px]">
                        {aiTimelineResult.sourcesUsed.map((src: string, idx: number) => (
                          <li key={idx}>{src}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <p className="text-[11px] text-slate-400 italic text-right">
                    Provider: {aiTimelineResult.provider} • Language: {aiTimelineResult.language}
                  </p>
                </div>
              ) : (
                <div className="py-8 text-center">
                  <button
                    onClick={() => handleFetchAiTimelineSummary(aiLanguage)}
                    className="px-5 py-2.5 bg-emerald-700 text-white font-bold text-xs rounded-xl shadow hover:bg-emerald-800 transition-all"
                  >
                    Generate AI Medical Timeline Summary
                  </button>
                </div>
              )}
            </div>

            {/* Quick Interactive AI Explainers */}
            <div className="grid md:grid-cols-3 gap-6">
              {/* Prescriptions Explainer */}
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
                <div className="flex items-center space-x-2 text-emerald-800 font-bold text-sm">
                  <Pill className="w-4 h-4 text-emerald-600" />
                  <span>Explain Prescription</span>
                </div>
                <p className="text-xs text-slate-500">
                  Get simple-language guidance on dosage, frequency, and safety precautions.
                </p>
                {prescriptions.length > 0 ? (
                  <button
                    onClick={() => handleExplainPrescription(prescriptions[0].id)}
                    disabled={aiLoading}
                    className="w-full py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl font-bold text-xs transition-colors"
                  >
                    Explain Active Prescription ({prescriptions[0].medications?.length || 0} meds)
                  </button>
                ) : (
                  <p className="text-xs text-slate-400 italic">No prescriptions recorded yet.</p>
                )}
              </div>

              {/* Document Summarizer */}
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
                <div className="flex items-center space-x-2 text-emerald-800 font-bold text-sm">
                  <FileText className="w-4 h-4 text-emerald-600" />
                  <span>Summarize Health Locker Doc</span>
                </div>
                <p className="text-xs text-slate-500">
                  Extract key findings from uploaded lab reports or discharge summaries safely.
                </p>
                {documents.length > 0 ? (
                  <button
                    onClick={() => handleExplainDocument(documents[0].id)}
                    disabled={aiLoading}
                    className="w-full py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl font-bold text-xs transition-colors"
                  >
                    Summarize &ldquo;{documents[0].title}&rdquo;
                  </button>
                ) : (
                  <p className="text-xs text-slate-400 italic">No documents uploaded yet.</p>
                )}
              </div>

              {/* Lab Report Explainer */}
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
                <div className="flex items-center space-x-2 text-emerald-800 font-bold text-sm">
                  <Activity className="w-4 h-4 text-emerald-600" />
                  <span>Explain Lab Results</span>
                </div>
                <p className="text-xs text-slate-500">
                  Understand documented lab values and reference ranges in simple terms.
                </p>
                {medicalRecords.length > 0 ? (
                  <button
                    onClick={() => handleExplainLabReport(medicalRecords[0].id)}
                    disabled={aiLoading}
                    className="w-full py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl font-bold text-xs transition-colors"
                  >
                    Explain Latest Consultation Report
                  </button>
                ) : (
                  <p className="text-xs text-slate-400 italic">No lab reports available.</p>
                )}
              </div>
            </div>

            {/* AI Transparency Audit Log */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-bold text-slate-900 text-sm flex items-center space-x-2">
                  <History className="w-4 h-4 text-emerald-700" />
                  <span>Patient AI Access Transparency Log</span>
                </h3>
                <span className="text-xs text-slate-400 font-medium">Logged on your behalf</span>
              </div>

              {aiHistory.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200">
                      <tr>
                        <th className="p-3">Timestamp</th>
                        <th className="p-3">AI Operation</th>
                        <th className="p-3">Authorized Scope</th>
                        <th className="p-3">Provider</th>
                        <th className="p-3">Language</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {aiHistory.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="p-3 font-mono text-[11px] text-slate-500">
                            {new Date(item.createdAt).toLocaleString()}
                          </td>
                          <td className="p-3 font-bold text-emerald-900">{item.operation}</td>
                          <td className="p-3 font-mono text-[11px] text-slate-700">{item.scope}</td>
                          <td className="p-3 text-slate-600">{item.provider}</td>
                          <td className="p-3 uppercase font-bold text-slate-600">{item.language}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-6 text-center">No AI interactions recorded yet.</p>
              )}
            </div>
          </div>
        )}

        {/* OVERVIEW TAB */}
        {activeTab === 'OVERVIEW' && (
          <div className="space-y-8">
            <PatientPersonalHealthIntelligencePanel patientId={patientData?.id} />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <button
                onClick={() => setActiveTab('REFERRALS')}
                className="p-5 bg-white rounded-2xl border border-emerald-100 shadow-sm hover:border-emerald-300 text-left group transition-all"
              >
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                  <ArrowRightLeft className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-800 text-sm">Inter-Hospital Referrals</h3>
                <p className="text-[11px] text-slate-500 mt-1">{referrals.length} Referrals Registered</p>
              </button>

              <button
                onClick={() => setActiveTab('CONSENT_CENTER')}
                className="p-5 bg-white rounded-2xl border border-emerald-100 shadow-sm hover:border-emerald-300 text-left group transition-all"
              >
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                  <Lock className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-800 text-sm">Consent Center</h3>
                <p className="text-[11px] text-slate-500 mt-1">{activeConsents.filter(c => c.status === 'ACTIVE').length} Active Doctor Grants</p>
              </button>

              <button
                onClick={() => setActiveTab('EMERGENCY_CARD')}
                className="p-5 bg-white rounded-2xl border border-emerald-100 shadow-sm hover:border-emerald-300 text-left group transition-all"
              >
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                  <QrCode className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-800 text-sm">Emergency Card</h3>
                <p className="text-[11px] text-slate-500 mt-1">View QR & Critical Info</p>
              </button>

              <button
                onClick={() => setModalOpen('BOOK_APPOINTMENT')}
                className="p-5 bg-white rounded-2xl border border-emerald-100 shadow-sm hover:border-emerald-300 text-left group transition-all"
              >
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                  <Calendar className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-800 text-sm">Book Visit</h3>
                <p className="text-[11px] text-slate-500 mt-1">Schedule appointment</p>
              </button>
            </div>

            {/* Upcoming Appointment & Referral Card */}
            <div className="grid md:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="font-bold text-slate-900 text-sm flex items-center space-x-2">
                    <Calendar className="w-4 h-4 text-emerald-700" />
                    <span>Upcoming Appointment</span>
                  </h3>
                  <button
                    onClick={() => setModalOpen('BOOK_APPOINTMENT')}
                    className="text-xs font-bold text-emerald-700 hover:underline flex items-center space-x-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Book New</span>
                  </button>
                </div>

                {appointments.length > 0 ? (
                  <div className="p-4 bg-emerald-50/60 rounded-xl border border-emerald-100 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 text-sm">{appointments[0].hospital?.name}</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-700 text-white font-bold text-[10px]">
                        {appointments[0].status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      Date: <span className="font-semibold text-slate-800">{new Date(appointments[0].appointmentDate).toLocaleDateString()}</span> at{' '}
                      <span className="font-semibold text-slate-800">{appointments[0].slotTime}</span>
                    </p>
                    <p className="text-xs text-slate-500">Department: {appointments[0].department}</p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 py-4 text-center">No upcoming appointments scheduled.</p>
                )}
              </div>

              {/* Latest Referral Status */}
              <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="font-bold text-slate-900 text-sm flex items-center space-x-2">
                    <ArrowRightLeft className="w-4 h-4 text-emerald-700" />
                    <span>Inter-Hospital Referrals</span>
                  </h3>
                  <button onClick={() => setActiveTab('REFERRALS')} className="text-xs font-bold text-emerald-700 hover:underline">
                    View All ({referrals.length})
                  </button>
                </div>

                {referrals.length > 0 ? (
                  <div className="space-y-2">
                    {referrals.slice(0, 2).map((ref) => (
                      <div key={ref.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs flex justify-between items-center">
                        <div>
                          <span className="font-bold text-slate-900 block">{ref.sendingHospital?.name} ➔ {ref.receivingHospital?.name}</span>
                          <span className="text-[11px] text-slate-500">Department: {ref.receivingDepartment}</span>
                        </div>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          ref.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {ref.status}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 py-4 text-center">No inter-hospital referrals recorded.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* REFERRALS TAB */}
        {activeTab === 'REFERRALS' && (
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
                <ArrowRightLeft className="w-5 h-5 text-emerald-700" />
                <span>Inter-Hospital Referrals & Data Exchange</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Hospital transfers require patient approval. You specify exact health record categories authorized for transfer.
              </p>
            </div>

            {referrals.length > 0 ? (
              <div className="space-y-4">
                {referrals.map((ref) => {
                  const isPending = ref.status === 'PENDING_PATIENT_APPROVAL';
                  const isApproved = ref.status === 'APPROVED' || ref.status === 'ACCEPTED_BY_HOSPITAL_B';

                  return (
                    <div key={ref.id} className="p-5 rounded-2xl border border-slate-200 bg-slate-50/60 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
                        <div>
                          <span className="text-xs text-emerald-800 font-bold uppercase tracking-wider block">
                            Sending: {ref.sendingHospital?.name} ➔ Receiving: {ref.receivingHospital?.name}
                          </span>
                          <h4 className="font-bold text-slate-900 text-base">Department: {ref.receivingDepartment}</h4>
                        </div>
                        <div className="flex items-center space-x-2">
                          <span className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase ${
                            ref.priority === 'EMERGENCY' ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                          }`}>
                            Priority: {ref.priority}
                          </span>
                          <span className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase ${
                            isApproved ? 'bg-emerald-700 text-white' : isPending ? 'bg-amber-500 text-white' : 'bg-slate-200 text-slate-700'
                          }`}>
                            {ref.status}
                          </span>
                        </div>
                      </div>

                      <div className="text-xs space-y-1 text-slate-700">
                        <p><strong>Clinical Reason:</strong> &ldquo;{ref.clinicalReason}&rdquo;</p>
                        <p><strong>Requested Scopes:</strong> <span className="font-mono text-slate-900 font-bold">{ref.requestedScopes}</span></p>
                        {ref.approvedScopes && (
                          <p><strong>Patient Authorized Scopes:</strong> <span className="font-mono text-emerald-800 font-bold">{ref.approvedScopes}</span></p>
                        )}
                      </div>

                      {isPending && (
                        <div className="flex items-center space-x-2 pt-2">
                          <button
                            onClick={() => handleOpenReviewReferralModal(ref)}
                            className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs transition-colors shadow-sm"
                          >
                            Authorize Record Sharing
                          </button>
                          <button
                            onClick={() => handleDenyReferral(ref.id)}
                            className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-rose-100 text-slate-700 hover:text-rose-700 font-semibold text-xs transition-colors"
                          >
                            Deny Referral
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-8 text-center">No inter-hospital referrals recorded.</p>
            )}
          </div>
        )}

        {/* CONSENT CENTER TAB */}
        {activeTab === 'CONSENT_CENTER' && (
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
                <Lock className="w-5 h-5 text-emerald-700" />
                <span>Patient Privacy & Consent Center</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                You control access to your medical records. Instantly revoke any doctor or hospital access.
              </p>
            </div>

            {/* M11.7 — Pilot Cohort & Interoperability Transparency Card */}
            <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50 border border-emerald-200 rounded-xl p-4 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span className="font-bold text-slate-800">Hospital Pilot Cohort & Interoperability Status</span>
                </div>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                  cohortStatus?.isEnrolled ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                }`}>
                  {cohortStatus?.isEnrolled ? 'ENROLLED IN PILOT COHORT' : 'NOT ENROLLED IN PILOT'}
                </span>
              </div>
              <p className="text-slate-600">
                {cohortStatus?.isEnrolled
                  ? `Your record is enrolled in the controlled interoperability pilot with ${cohortStatus?.activeHospital?.name || 'your healthcare organization'}. Data sharing strictly requires explicit M11.3 patient consent and verified identity link.`
                  : 'Your account is standard. Optional participation in hospital pilot integration programs will require explicit consent.'}
              </p>
            </div>

            {activeConsents.length > 0 ? (
              <div className="space-y-3">
                {activeConsents.map((consent) => {
                  const isExpired = consent.status === 'EXPIRED' || new Date(consent.expiresAt) < new Date();
                  const isRevoked = consent.status === 'REVOKED';
                  const isActive = consent.status === 'ACTIVE' && !isExpired;

                  return (
                    <div
                      key={consent.id}
                      className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs ${
                        isActive ? 'bg-emerald-50/50 border-emerald-200' : 'bg-slate-50 border-slate-200 opacity-80'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-slate-900 text-sm">
                            {consent.hospital?.name} • Dr. {consent.doctor?.licenseNumber}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              isActive
                                ? 'bg-emerald-700 text-white'
                                : isRevoked
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {isActive ? 'ACTIVE GRANT' : isRevoked ? 'REVOKED' : 'EXPIRED'}
                          </span>
                        </div>
                        <p className="text-slate-600">
                          Purpose: &ldquo;<span className="font-medium text-slate-800">{consent.purpose}</span>&rdquo;
                        </p>
                        <div className="flex items-center space-x-2 pt-1">
                          <span className="text-[11px] text-slate-500 font-medium">Approved Scopes:</span>
                          {consent.grantedScopes.split(',').map((sc: string) => (
                            <span key={sc} className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] text-emerald-900 font-bold">
                              {sc}
                            </span>
                          ))}
                        </div>
                        <p className="text-[11px] text-slate-400">
                          Expires At: {new Date(consent.expiresAt).toLocaleString()}
                        </p>
                      </div>

                      {isActive && (
                        <button
                          onClick={() => handleRevokeConsent(consent.id)}
                          className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold text-xs shadow-sm transition-colors shrink-0"
                        >
                          Revoke Access Immediately
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-8 text-center">No active or historical consent grants found.</p>
            )}
          </div>
        )}

        {/* FAMILY & CAREGIVER ACCESS TAB */}
        {activeTab === 'CAREGIVER_ACCESS' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900 flex items-center space-x-2">
                  <Users className="w-5 h-5 text-emerald-700" />
                  <span>Family & Caregiver Access Management</span>
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Delegate granular, patient-controlled healthcare access to family members or caregivers. You control scopes and duration.
                </p>
              </div>
              <button
                onClick={() => {
                  setError('');
                  setModalOpen('INVITE_CAREGIVER');
                }}
                className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center space-x-2 transition-all shadow shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Invite Caregiver</span>
              </button>
            </div>

            {/* Caregivers List */}
            {cgInvitePreviewLink && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1.5">
                <p className="font-semibold">Development Activation Preview Link (non-production only):</p>
                <a
                  href={cgInvitePreviewLink}
                  className="block break-all font-mono text-[11px] text-emerald-800 underline"
                >
                  {cgInvitePreviewLink}
                </a>
              </div>
            )}

            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
              <h3 className="font-bold text-slate-900 text-sm uppercase tracking-wider text-slate-500">
                My Authorized Caregivers ({caregivers.length})
              </h3>

              {caregivers.length === 0 ? (
                <div className="text-center py-10 space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center mx-auto">
                    <Users className="w-6 h-6" />
                  </div>
                  <h4 className="font-bold text-slate-900 text-sm">No Caregivers Invited Yet</h4>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    You have not delegated access to any family members or caregivers. Click &ldquo;Invite Caregiver&rdquo; to send a secure invitation.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {caregivers.map((cg) => {
                    const isActive = cg.status === 'ACTIVE';
                    const isPending = cg.status === 'PENDING';
                    const isRevoked = cg.status === 'REVOKED';
                    const isExpired = cg.status === 'EXPIRED';

                    return (
                      <div
                        key={cg.id}
                        className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs ${
                          isActive
                            ? 'bg-white border-emerald-200 shadow-sm'
                            : isPending
                            ? 'bg-amber-50/50 border-amber-200'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="space-y-1.5 max-w-xl">
                          <div className="flex items-center space-x-2">
                            <span className="font-bold text-slate-900 text-sm">
                              {cg.caregiverUser?.email || cg.invitationEmail || cg.invitationPhone || 'Caregiver User'}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              {cg.relationshipType}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                isActive
                                  ? 'bg-emerald-700 text-white'
                                  : isPending
                                  ? 'bg-amber-500 text-white'
                                  : isRevoked
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-slate-400 text-white'
                              }`}
                            >
                              {cg.status}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <span className="text-[11px] text-slate-500 font-medium">Granted Scopes:</span>
                            {cg.grantedScopes.split(',').map((sc: string) => (
                              <span
                                key={sc}
                                className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] text-slate-800 font-semibold"
                              >
                                {sc}
                              </span>
                            ))}
                          </div>

                          <p className="text-[11px] text-slate-400">
                            Invited: {new Date(cg.createdAt).toLocaleDateString()} • Expires:{' '}
                            <span className="font-semibold text-slate-600">
                              {cg.expiresAt ? new Date(cg.expiresAt).toLocaleString() : 'Until Revoked'}
                            </span>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            onClick={() => handleViewCaregiverHistory(cg)}
                            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold transition-all"
                          >
                            Access History
                          </button>

                          {(isActive || isPending || isExpired) && (
                            <button
                              onClick={() => handleRevokeCaregiverAccess(cg.id)}
                              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold transition-all shadow-sm"
                            >
                              {isPending
                                ? 'Revoke Invitation'
                                : isExpired
                                ? 'Revoke Expired'
                                : 'Revoke Access'}
                            </button>
                          )}

                          {(isExpired || isRevoked) && (
                            <button
                              onClick={() => {
                                setError('');
                                setCgEmailOrPhone(
                                  cg.caregiverUser?.email || cg.invitationEmail || cg.invitationPhone || '',
                                );
                                setCgRelationship(cg.relationshipType || 'FAMILY_MEMBER');
                                setCgGrantedScopes(
                                  cg.grantedScopes
                                    ? cg.grantedScopes.split(',').map((s: string) => s.trim()).filter(Boolean)
                                    : ['APPOINTMENTS', 'PRESCRIPTIONS', 'MEDICATION_REMINDERS'],
                                );
                                setCgDuration(cg.duration || '7_DAYS');
                                setModalOpen('INVITE_CAREGIVER');
                              }}
                              className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold transition-all shadow-sm"
                            >
                              Re-invite
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* EMERGENCY HEALTH CARD TAB */}
        {activeTab === 'EMERGENCY_CARD' && (
          <div className="space-y-6">
            <div className="bg-rose-50/70 text-slate-900 rounded-xl p-6 border border-rose-200 relative overflow-hidden">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
                <div className="space-y-3 max-w-xl">
                  <div className="flex items-center space-x-2 text-rose-700 text-xs font-semibold uppercase tracking-wider">
                    <QrCode className="w-4 h-4" />
                    <span>Official Patient Emergency Health Card</span>
                  </div>
                  <h2 className="text-2xl font-bold text-slate-900">{patientData?.fullName}</h2>
                  <div className="grid grid-cols-2 gap-4 text-xs text-slate-700 pt-2">
                    <div>
                      <span className="text-slate-500 block text-[10px] uppercase font-semibold">Blood Group</span>
                      <span className="font-bold text-rose-700 text-base">{patientData?.bloodGroup || 'O+'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[10px] uppercase font-semibold">Emergency Contact</span>
                      <span className="font-semibold text-slate-900">{emergencyProfile?.emergencyContactName || patientData?.emergencyContact} ({emergencyProfile?.emergencyContactPhone || patientData?.phone})</span>
                    </div>
                  </div>
                </div>

                {/* QR Code Container */}
                <div className="bg-white p-4 rounded-xl border border-rose-200 shadow-sm flex flex-col items-center justify-center shrink-0">
                  <div className="w-28 h-28 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-center p-2 text-slate-800 relative">
                    <QrCode className="w-full h-full text-emerald-700" />
                  </div>
                  <span className="text-[10px] font-mono font-semibold text-slate-700 mt-2">
                    ID: {patientData?.id?.substring(0, 12)}
                  </span>
                </div>
              </div>
            </div>

            {/* Emergency Profile Details & Edit */}
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-6">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Critical Medical Alerts & Allergies</h3>
                  <p className="text-xs text-slate-500">Only visible during verified clinical emergency overrides</p>
                </div>
                <button
                  onClick={() => setModalOpen('EDIT_EMERGENCY')}
                  className="px-4 py-2 rounded-xl bg-emerald-700 text-white font-bold text-xs flex items-center space-x-1.5 hover:bg-emerald-800 transition-all shadow"
                >
                  <Edit3 className="w-4 h-4" />
                  <span>Update Emergency Card</span>
                </button>
              </div>

              <div className="grid md:grid-cols-3 gap-4">
                <div className="p-4 bg-rose-50 rounded-xl border border-rose-200 space-y-1">
                  <span className="text-xs font-bold text-rose-900 block">Critical Allergies</span>
                  <p className="text-xs text-rose-800 font-medium">
                    {emergencyProfile?.criticalAllergies || 'No critical allergies recorded'}
                  </p>
                </div>

                <div className="p-4 bg-amber-50 rounded-xl border border-amber-200 space-y-1">
                  <span className="text-xs font-bold text-amber-900 block">Important Medical Conditions</span>
                  <p className="text-xs text-amber-800 font-medium">
                    {emergencyProfile?.importantConditions || 'No critical conditions recorded'}
                  </p>
                </div>

                <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 space-y-1">
                  <span className="text-xs font-bold text-emerald-900 block">Critical Medications</span>
                  <p className="text-xs text-emerald-800 font-medium">
                    {emergencyProfile?.criticalMedications || 'No critical medications recorded'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ACCESS HISTORY TAB */}
        {activeTab === 'ACCESS_HISTORY' && (
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
                <History className="w-5 h-5 text-emerald-700" />
                <span>Patient Transparency Access History</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Complete audit trail of every entity that requested, approved, revoked, or accessed your health information.
              </p>
            </div>

            {accessHistory.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-3">Timestamp</th>
                      <th className="p-3">Role</th>
                      <th className="p-3">Action</th>
                      <th className="p-3">Resource</th>
                      <th className="p-3">Audit Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {accessHistory.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-3 text-slate-400 font-mono text-[11px]">
                          {new Date(log.timestamp).toLocaleString()}
                        </td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px]">
                            {log.role}
                          </span>
                        </td>
                        <td className="p-3 font-bold text-emerald-800">{log.action}</td>
                        <td className="p-3 text-slate-600 font-mono text-[11px]">{log.resource}</td>
                        <td className="p-3 text-slate-500">{log.details || 'N/A'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-8 text-center">No access history records available.</p>
            )}
          </div>
        )}

        {/* APPOINTMENTS TAB */}
        {activeTab === 'APPOINTMENTS' && (
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Your Scheduled Appointments</h2>
                <p className="text-xs text-slate-500">Manage hospital visits and time slots</p>
              </div>
              <button
                onClick={() => setModalOpen('BOOK_APPOINTMENT')}
                className="px-4 py-2 rounded-xl bg-emerald-700 text-white font-semibold text-xs flex items-center space-x-1.5 hover:bg-emerald-800 transition-all shadow"
              >
                <Plus className="w-4 h-4" />
                <span>Book Appointment</span>
              </button>
            </div>

            {appointments.length > 0 ? (
              <div className="space-y-3">
                {appointments.map((app) => (
                  <div key={app.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-slate-900 text-sm">{app.hospital?.name}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          app.status === 'SCHEDULED' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                        }`}>
                          {app.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        Date: <span className="font-semibold">{new Date(app.appointmentDate).toLocaleDateString()}</span> • Slot: <span className="font-semibold">{app.slotTime}</span>
                      </p>
                      <p className="text-xs text-slate-500">Department: {app.department}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-8 text-center">No appointments found.</p>
            )}
          </div>
        )}

        {/* HEALTH LOCKER (DOCUMENTS) TAB */}
        {activeTab === 'LOCKER' && (
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Digital Health Locker (Encrypted Documents)</h2>
                <p className="text-xs text-slate-500">Secure private storage for lab reports, imaging, and certificates</p>
              </div>
              <button
                onClick={() => setModalOpen('UPLOAD_DOC')}
                className="px-4 py-2 rounded-xl bg-emerald-700 text-white font-semibold text-xs flex items-center space-x-1.5 hover:bg-emerald-800 transition-all shadow"
              >
                <Upload className="w-4 h-4" />
                <span>Upload Document</span>
              </button>
            </div>

            {documents.length > 0 ? (
              <div className="grid sm:grid-cols-2 gap-4">
                {documents.map((doc) => (
                  <div key={doc.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between">
                    <div className="space-y-1">
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        {doc.category}
                      </span>
                      <h4 className="font-bold text-slate-800 text-sm">{doc.title}</h4>
                      <p className="text-[11px] text-slate-400">{doc.fileName} • {(doc.size / 1024).toFixed(1)} KB</p>
                    </div>

                    <button
                      onClick={() => handleDownloadDoc(doc.id, doc.fileName)}
                      className="p-2 rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 transition-colors"
                      title="Download Private File"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-8 text-center">No documents uploaded yet.</p>
            )}
          </div>
        )}

        {/* MEDICAL RECORDS TAB */}
        {activeTab === 'RECORDS' && (
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-lg font-bold text-slate-900">Clinical Medical Records</h2>
              <p className="text-xs text-slate-500">Consultation notes, diagnoses, and lab results recorded by authorized doctors</p>
            </div>

            {medicalRecords.length > 0 ? (
              <div className="space-y-4">
                {medicalRecords.map((rec) => (
                  <div key={rec.id} className="p-5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 text-sm">{rec.title}</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                        {rec.type}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 font-medium">{rec.summary}</p>
                    {rec.clinicalNotes && (
                      <div className="p-3 bg-white rounded-lg border border-slate-200 text-xs text-slate-500 font-mono">
                        [Clinical Notes]: {rec.clinicalNotes}
                      </div>
                    )}
                    <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1">
                      <span>Hospital: {rec.hospital?.name}</span>
                      <span>{new Date(rec.recordDate).toLocaleDateString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-8 text-center">No medical records available.</p>
            )}
          </div>
        )}

        {/* PRESCRIPTIONS TAB */}
        {activeTab === 'PRESCRIPTIONS' && (
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-6">
            <div className="border-b border-slate-100 pb-4">
              <h2 className="text-lg font-bold text-slate-900">Your Prescriptions</h2>
              <p className="text-xs text-slate-500">Structured medication guidance issued by clinicians</p>
            </div>

            {prescriptions.length > 0 ? (
              <div className="space-y-6">
                {prescriptions.map((rx) => (
                  <div key={rx.id} className="p-6 rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/40 to-white shadow-sm space-y-4">
                    <div className="flex items-center justify-between border-b border-emerald-100 pb-3">
                      <div>
                        <h3 className="font-bold text-slate-900 text-base">{rx.hospital?.name}</h3>
                        <p className="text-xs text-emerald-800">Date Issued: {new Date(rx.prescriptionDate).toLocaleDateString()}</p>
                      </div>
                      {rx.followUpDate && (
                        <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 font-bold text-xs">
                          Follow-up: {new Date(rx.followUpDate).toLocaleDateString()}
                        </span>
                      )}
                    </div>

                    <div className="space-y-3">
                      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Prescribed Medications</h4>
                      <div className="grid sm:grid-cols-2 gap-3">
                        {rx.medications?.map((m: any) => (
                          <div key={m.id} className="p-3 bg-white rounded-xl border border-slate-200 text-xs space-y-1">
                            <span className="font-bold text-slate-900 block text-sm">{m.medicineName}</span>
                            <p className="text-slate-600 font-medium">{m.dosage} • {m.frequency}</p>
                            <p className="text-slate-500">Duration: {m.duration}</p>
                            {m.instructions && <p className="text-emerald-700 italic text-[11px]">{m.instructions}</p>}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-8 text-center">No prescriptions recorded.</p>
            )}
          </div>
        )}

      </div>

      {/* MODAL: REVIEW & AUTHORIZE INTER-HOSPITAL REFERRAL */}
      {modalOpen === 'REVIEW_REFERRAL' && selectedReferral && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base flex items-center space-x-2">
                <ArrowRightLeft className="w-5 h-5 text-emerald-700" />
                <span>Authorize Inter-Hospital Record Sharing</span>
              </h3>
              <button onClick={() => setModalOpen(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <form onSubmit={handleApproveReferral} className="space-y-4">
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs space-y-1">
                <p className="text-emerald-900 font-bold">
                  Transfer: {selectedReferral.sendingHospital?.name} ➔ {selectedReferral.receivingHospital?.name}
                </p>
                <p className="text-slate-600">Department: {selectedReferral.receivingDepartment}</p>
                <p className="text-slate-700 italic">&ldquo;{selectedReferral.clinicalReason}&rdquo;</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">Select Approved Record Scopes to Share</label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {['PROFILE', 'APPOINTMENTS', 'PRESCRIPTIONS', 'MEDICAL_RECORDS', 'LAB_REPORTS', 'DOCUMENTS'].map((sc) => (
                    <label key={sc} className="flex items-center space-x-2 p-2 rounded-lg border border-slate-200 bg-white">
                      <input
                        type="checkbox"
                        checked={referralApprovedScopes.includes(sc)}
                        onChange={(e) => {
                          if (e.target.checked) setReferralApprovedScopes([...referralApprovedScopes, sc]);
                          else setReferralApprovedScopes(referralApprovedScopes.filter((s) => s !== sc));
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
                Approve & Grant Inter-Hospital Transfer Access
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: REVIEW & AUTHORIZE ACCESS REQUEST */}
      {modalOpen === 'REVIEW_REQUEST' && selectedRequest && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base flex items-center space-x-2">
                <Lock className="w-5 h-5 text-emerald-700" />
                <span>Authorize Patient Consent</span>
              </h3>
              <button onClick={() => setModalOpen(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <form onSubmit={handleApproveConsent} className="space-y-4">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
                <p className="text-slate-700 font-semibold">
                  Doctor License: <span className="font-mono text-emerald-800">{selectedRequest.doctor?.licenseNumber}</span>
                </p>
                <p className="text-slate-600">Hospital: {selectedRequest.doctor?.hospital?.name}</p>
                <p className="text-slate-600 italic">&ldquo;{selectedRequest.purpose}&rdquo;</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">Select Scopes to Grant</label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {['PROFILE', 'APPOINTMENTS', 'PRESCRIPTIONS', 'MEDICAL_RECORDS', 'LAB_REPORTS', 'DOCUMENTS'].map((sc) => (
                    <label key={sc} className="flex items-center space-x-2 p-2 rounded-lg border border-slate-200 bg-white">
                      <input
                        type="checkbox"
                        checked={approvedScopes.includes(sc)}
                        onChange={(e) => {
                          if (e.target.checked) setApprovedScopes([...approvedScopes, sc]);
                          else setApprovedScopes(approvedScopes.filter((s) => s !== sc));
                        }}
                        className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                      />
                      <span className="font-mono font-bold text-slate-800">{sc}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Access Duration</label>
                <select
                  value={grantDuration}
                  onChange={(e) => setGrantDuration(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  <option value="CURRENT_VISIT">Current Visit Only (~12 Hours)</option>
                  <option value="1_HOUR">1 Hour Only</option>
                  <option value="24_HOURS">24 Hours</option>
                </select>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-emerald-700 text-white font-bold text-xs hover:bg-emerald-800 transition-all shadow"
              >
                Approve & Grant Temporary Access
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDIT EMERGENCY PROFILE */}
      {modalOpen === 'EDIT_EMERGENCY' && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base flex items-center space-x-2">
                <Edit3 className="w-5 h-5 text-emerald-700" />
                <span>Edit Emergency Health Card</span>
              </h3>
              <button onClick={() => setModalOpen(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <form onSubmit={handleSaveEmergencyProfile} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Critical Allergies</label>
                <input
                  type="text"
                  placeholder="e.g. Severe Penicillin Allergy, Latex"
                  value={editAllergies}
                  onChange={(e) => setEditAllergies(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Important Medical Conditions</label>
                <input
                  type="text"
                  placeholder="e.g. Type 1 Diabetes, Asthma"
                  value={editConditions}
                  onChange={(e) => setEditConditions(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Critical Medications</label>
                <input
                  type="text"
                  placeholder="e.g. Insulin Glargine, Epipen"
                  value={editMedications}
                  onChange={(e) => setEditMedications(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Name</label>
                  <input
                    type="text"
                    value={editContactName}
                    onChange={(e) => setEditContactName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Phone</label>
                  <input
                    type="text"
                    value={editContactPhone}
                    onChange={(e) => setEditContactPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-emerald-700 text-white font-bold text-xs hover:bg-emerald-800 transition-all shadow"
              >
                Save Emergency Health Card
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: AI EXPLANATION & SUMMARY */}
      {modalOpen === 'AI_EXPLANATION' && aiItemResult && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full p-6 space-y-4 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base flex items-center space-x-2">
                <Sparkles className="w-5 h-5 text-amber-500" />
                <span>AI Health Assistant Explanation</span>
              </h3>
              <button onClick={() => setModalOpen(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>{aiItemResult.disclaimer}</span>
            </div>

            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed max-h-96 overflow-y-auto">
              {aiItemResult.summary}
            </div>

            {aiItemResult.sourcesUsed?.length > 0 && (
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs space-y-1">
                <span className="font-bold text-emerald-900 block text-[11px] uppercase tracking-wider">
                  ✓ Source Information Used:
                </span>
                <ul className="list-disc list-inside text-slate-700 text-[11px]">
                  {aiItemResult.sourcesUsed.map((src: string, idx: number) => (
                    <li key={idx}>{src}</li>
                  ))}
                </ul>
              </div>
            )}

            <button
              onClick={() => setModalOpen(null)}
              className="w-full py-2.5 bg-slate-900 text-white rounded-xl font-bold text-xs hover:bg-slate-800 transition-all"
            >
              Close Explanation
            </button>
          </div>
        </div>
      )}

      {/* MODAL: BOOK APPOINTMENT */}

      {modalOpen === 'BOOK_APPOINTMENT' && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base">Book Hospital Appointment</h3>
              <button onClick={() => setModalOpen(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <form onSubmit={handleBookAppointment} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Select Hospital</label>
                <select
                  value={selectedHospitalId}
                  onChange={(e) => setSelectedHospitalId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  {hospitals.map((h) => (
                    <option key={h.id} value={h.id}>{h.name} ({h.code})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Select Doctor</label>
                <select
                  value={selectedDoctorId}
                  onChange={(e) => setSelectedDoctorId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      Dr. {d.user?.email} — {d.specialization} ({d.department})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={appointmentDate}
                    onChange={(e) => setAppointmentDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Slot Time</label>
                  <select
                    value={slotTime}
                    onChange={(e) => setSlotTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="09:00 AM">09:00 AM</option>
                    <option value="10:00 AM">10:00 AM</option>
                    <option value="11:30 AM">11:30 AM</option>
                    <option value="02:00 PM">02:00 PM</option>
                    <option value="04:00 PM">04:00 PM</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Reason for Visit</label>
                <input
                  type="text"
                  placeholder="e.g. Follow-up consultation"
                  value={bookingReason}
                  onChange={(e) => setBookingReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-emerald-700 text-white font-semibold text-xs hover:bg-emerald-800 transition-all shadow"
              >
                Confirm Appointment Booking
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: UPLOAD DOCUMENT */}
      {modalOpen === 'UPLOAD_DOC' && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base">Upload Document to Private Locker</h3>
              <button onClick={() => setModalOpen(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <form onSubmit={handleUploadDocument} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Document Title</label>
                <input
                  type="text"
                  placeholder="e.g. Lipid Profile 2026"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                <select
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  <option value="LAB_REPORT">Lab Report</option>
                  <option value="PRESCRIPTION">Prescription</option>
                  <option value="IMAGING">Imaging / X-Ray</option>
                  <option value="DISCHARGE_SUMMARY">Discharge Summary</option>
                  <option value="INSURANCE">Insurance Document</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Select File (PDF, PNG, JPEG, max 10MB)</label>
                <input
                  type="file"
                  required
                  accept=".pdf,.png,.jpg,.jpeg,.txt"
                  onChange={(e) => setSelectedFile(e.target.files ? e.target.files[0] : null)}
                  className="w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-emerald-700 text-white font-semibold text-xs hover:bg-emerald-800 transition-all shadow"
              >
                Upload File to Health Locker
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: INVITE CAREGIVER */}
      {modalOpen === 'INVITE_CAREGIVER' && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2">
                <Users className="w-5 h-5 text-emerald-700" />
                <h3 className="font-bold text-slate-900 text-base">Invite a Caregiver or Family Member</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setModalOpen(null);
                }}
              >
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-700"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleInviteCaregiver} className="space-y-4 text-xs">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Caregiver Email or Phone Number</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. caregiver@example.com or +15551234567"
                    value={cgEmailOrPhone}
                    onChange={(e) => setCgEmailOrPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-[#000000] placeholder:text-[#6B7280]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Relationship Type</label>
                  <select
                    value={cgRelationship}
                    onChange={(e) => setCgRelationship(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                  >
                    <option value="FAMILY_MEMBER">Family Member</option>
                    <option value="PARENT">Parent</option>
                    <option value="SPOUSE">Spouse</option>
                    <option value="CHILD">Child</option>
                    <option value="SIBLING">Sibling</option>
                    <option value="GUARDIAN">Legal Guardian</option>
                    <option value="RELATIVE">Relative</option>
                    <option value="FRIEND">Friend / Helper</option>
                    <option value="PROFESSIONAL_CAREGIVER">Professional Caregiver</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
              </div>

              {/* Scope Selector */}
              <div>
                <label className="block font-semibold text-slate-700 mb-2">
                  What health information should this caregiver access? (Select Scopes)
                </label>

                <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  {[
                    { id: 'PROFILE', label: 'Basic Profile' },
                    { id: 'APPOINTMENTS', label: 'Appointments' },
                    { id: 'PRESCRIPTIONS', label: 'Prescriptions' },
                    { id: 'MEDICATION_REMINDERS', label: 'Medication Reminders' },
                    { id: 'MEDICAL_RECORDS', label: 'Medical Records (Sensitive)' },
                    { id: 'DOCUMENTS', label: 'Documents / Health Locker (Sensitive)' },
                    { id: 'LAB_REPORTS', label: 'Lab Reports' },
                    { id: 'REFERRALS', label: 'Inter-Hospital Referrals' },
                    { id: 'INSURANCE', label: 'Insurance Info (Sensitive)' },
                    { id: 'EMERGENCY_INFORMATION', label: 'Emergency Info' },
                  ].map((s) => (
                    <label key={s.id} className="flex items-center space-x-2 p-1.5 rounded hover:bg-slate-100 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cgGrantedScopes.includes(s.id)}
                        onChange={() => toggleCgScope(s.id)}
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className="text-slate-800 font-medium">{s.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Sensitive Scope Warning Alert */}
              {(cgGrantedScopes.includes('MEDICAL_RECORDS') ||
                cgGrantedScopes.includes('DOCUMENTS') ||
                cgGrantedScopes.includes('INSURANCE')) && (
                <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 flex items-start space-x-2 text-[11px] text-amber-800">
                  <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Sensitive Scope Warning:</strong> You are authorizing this caregiver to view sensitive medical records, documents, or insurance data. You can revoke access at any time from your dashboard.
                  </span>
                </div>
              )}

              {/* Access Duration */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Access Duration (Temporary access encouraged):</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: '1_DAY', label: '1 Day' },
                    { id: '7_DAYS', label: '7 Days (Recommended)' },
                    { id: '30_DAYS', label: '30 Days' },
                    { id: 'UNTIL_REVOKED', label: 'Until Revoked' },
                  ].map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setCgDuration(d.id)}
                      className={`py-2 px-3 rounded-xl border text-center font-bold transition-all ${
                        cgDuration === d.id
                          ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-emerald-700 text-white font-semibold text-xs hover:bg-emerald-800 transition-all shadow"
              >
                Send Caregiver Invitation
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CAREGIVER HISTORY */}
      {modalOpen === 'CAREGIVER_HISTORY' && selectedCaregiver && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base">Caregiver Access History</h3>
              <button onClick={() => setModalOpen(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            {caregiverAccessHistory.length === 0 ? (
              <p className="text-slate-500 py-4 text-center">No access events recorded for this caregiver yet.</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {caregiverAccessHistory.map((log: any) => (
                  <div key={log.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                    <div className="flex items-center justify-between font-bold text-slate-800">
                      <span>{log.action}</span>
                      <span className="text-[10px] text-slate-400 font-normal">{new Date(log.timestamp).toLocaleString()}</span>
                    </div>
                    <p className="text-slate-600 text-[11px]">{log.details}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Milestone 7: Universal Voice Assistant & Accessibility Floating Overlay */}
      <VoiceAssistant userRole="PATIENT" />
    </div>
  );
}
