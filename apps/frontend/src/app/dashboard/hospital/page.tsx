'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../context/AuthContext';
import { apiRequest } from '../../../lib/api';
import { Building2, Users, Stethoscope, Clock, ShieldCheck, Activity, Calendar, Lock, ArrowRightLeft, Sparkles } from 'lucide-react';
import { HospitalOperationsDashboard } from '../../../components/hospital/HospitalOperationsDashboard';
import { HospitalOperationsIntelligenceDashboard } from '../../../components/HospitalOperationsIntelligenceDashboard';
import { InteroperabilityExchangeDashboard } from '../../../components/InteroperabilityExchangeDashboard';

export default function HospitalDashboard() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const isAuthorized = user?.role === 'HOSPITAL_STAFF' || user?.role === 'HOSPITAL_ADMIN';
  const [hospitalData, setHospitalData] = useState<any>(null);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [incomingReferrals, setIncomingReferrals] = useState<any[]>([]);
  const [outgoingReferrals, setOutgoingReferrals] = useState<any[]>([]);
  const [aiLogs, setAiLogs] = useState<any[]>([]);
  // M11.1 — Integration Management State
  const [integrations, setIntegrations] = useState<any[]>([]);
  const [integrationLoading, setIntegrationLoading] = useState(false);
  const [integrationError, setIntegrationError] = useState('');
  const [newIntName, setNewIntName] = useState('');
  const [newIntType, setNewIntType] = useState('OTHER');
  const [createIntLoading, setCreateIntLoading] = useState(false);
  const [testResults, setTestResults] = useState<Record<string, any>>({});
  const [testLoading, setTestLoading] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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
    loadHospitalData();
  }, [authLoading, user, isAuthorized, router]);

  const loadHospitalData = async () => {
    try {
      setLoading(true);
      const hospitalId = user.staff?.hospitalId;
      const fetchHospital = hospitalId
        ? apiRequest(`/v1/hospitals/${hospitalId}`)
        : apiRequest('/v1/hospitals').then((res) => res[0]);

      const [hospRes, apptsRes, logsRes, incRef, outRef, aiHist] = await Promise.all([
        fetchHospital,
        apiRequest('/v1/appointments'),
        apiRequest('/v1/audit-logs'),
        apiRequest('/v1/referrals/incoming'),
        apiRequest('/v1/referrals/outgoing'),
        apiRequest('/v1/ai/history').catch(() => []),
      ]);

      setHospitalData(hospRes);
      setAppointments(apptsRes || []);
      setAuditLogs(logsRes || []);
      setIncomingReferrals(incRef || []);
      setOutgoingReferrals(outRef || []);
      setAiLogs(aiHist || []);

      // M11.1 — Load integrations for HOSPITAL_ADMIN
      if (user?.role === 'HOSPITAL_ADMIN' && hospitalId) {
        try {
          const ints = await apiRequest(`/v1/interoperability/integrations?hospitalId=${hospitalId}`);
          setIntegrations(Array.isArray(ints) ? ints : []);
        } catch {
          setIntegrations([]);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load hospital operational dashboard');
    } finally {
      setLoading(false);
    }
  };


  if (authLoading || !user || !isAuthorized || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-xs text-slate-500 font-medium">Loading hospital operational center...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-16 bg-slate-50">
      {/* Header Banner */}
      <section className="bg-white border-b border-slate-200 py-6 sm:py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium mb-2">
              <Building2 className="w-3.5 h-3.5 text-emerald-700" />
              <span>Hospital Operational &amp; Interoperability Center</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              {hospitalData?.name || 'Central City Hospital'}
            </h1>
            <p className="text-slate-600 text-xs sm:text-sm mt-1">
              Hospital Code: <span className="font-mono text-emerald-800 font-semibold">{hospitalData?.code}</span> &bull; {hospitalData?.address}
            </p>
          </div>

          <div className="bg-emerald-50/70 rounded-xl p-4 border border-emerald-200 text-xs space-y-1 text-slate-700">
            <div className="font-semibold text-slate-900 flex items-center space-x-2">
              <Users className="w-4 h-4 text-emerald-700" />
              <span>{user?.role === 'HOSPITAL_ADMIN' ? 'Hospital Administrator' : 'Hospital Staff'}</span>
            </div>
            <p className="text-emerald-800 font-medium">Status: Operational &amp; Interoperable</p>
          </div>
        </div>
      </section>

      {/* Main Operational Body */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 space-y-8">

        {/* Clinical Privacy Notice */}
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs text-emerald-900">
          <div className="flex items-center space-x-2">
            <Lock className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              <strong>Interoperability & Clinical Privacy Enforcement:</strong> Hospital administrative staff track inter-hospital transfer logistics, but individual clinical record contents require patient consent authorization.
            </span>
          </div>
          <span className="px-2.5 py-1 bg-emerald-700 text-white rounded font-bold text-[10px]">
            Consent Gate Active
          </span>
        </div>

        {/* Milestone 54: Advanced Interoperability & Healthcare Data Exchange */}
        <InteroperabilityExchangeDashboard />

        {/* Milestone 53: Advanced Hospital Operations & Resource Intelligence */}
        <HospitalOperationsIntelligenceDashboard />

        {/* Milestone 8: Real-Time Operational Intelligence Dashboard */}
        <HospitalOperationsDashboard />
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-bold uppercase tracking-wider">Appointments</span>
              <Calendar className="w-4 h-4 text-emerald-700" />
            </div>
            <span className="text-2xl font-extrabold text-slate-900">{appointments.length}</span>
          </div>

          <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-bold uppercase tracking-wider">Incoming Referrals</span>
              <ArrowRightLeft className="w-4 h-4 text-emerald-700" />
            </div>
            <span className="text-2xl font-extrabold text-slate-900">{incomingReferrals.length}</span>
          </div>

          <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-bold uppercase tracking-wider">Outgoing Transfers</span>
              <ArrowRightLeft className="w-4 h-4 text-emerald-700" />
            </div>
            <span className="text-2xl font-extrabold text-slate-900">{outgoingReferrals.length}</span>
          </div>

          <div className="p-5 bg-white rounded-xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider">AI Access Events</span>
              <Sparkles className="w-4 h-4 text-emerald-700" />
            </div>
            <span className="text-2xl font-bold text-slate-900">{aiLogs.length}</span>
          </div>

          <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-bold uppercase tracking-wider">Audit Log Events</span>
              <Clock className="w-4 h-4 text-emerald-700" />
            </div>
            <span className="text-2xl font-extrabold text-slate-900">{auditLogs.length}</span>
          </div>
        </div>


        {/* M11.1 — Integration Management Panel (Hospital Admin Only) */}
        {user?.role === 'HOSPITAL_ADMIN' && (
          <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4" id="m11-integration-panel">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="font-bold text-slate-900 text-base flex items-center space-x-2">
                <Activity className="w-5 h-5 text-emerald-700" />
                <span>M11.1 — Integration Management</span>
                <span className="ml-2 px-2 py-0.5 text-[10px] font-bold bg-blue-100 text-blue-700 rounded">DEMO Environment</span>
              </h2>
              <span className="text-xs text-slate-400">Synthetic data only · No real hospital connections</span>
            </div>

            {/* Create Integration Form */}
            <div className="bg-slate-50 rounded-xl p-4 space-y-3 border border-slate-200">
              <p className="text-xs font-semibold text-slate-700">Register New DEMO Integration</p>
              <div className="flex gap-2 flex-wrap">
                <input
                  id="new-integration-name"
                  type="text"
                  placeholder="Integration name (e.g. Central City HIS Demo)"
                  value={newIntName}
                  onChange={(e) => setNewIntName(e.target.value)}
                  className="flex-1 min-w-[200px] border border-slate-300 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <select
                  id="new-integration-type"
                  value={newIntType}
                  onChange={(e) => setNewIntType(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="OTHER">OTHER</option>
                  <option value="FHIR">FHIR</option>
                  <option value="HIS">HIS</option>
                  <option value="EMR">EMR</option>
                </select>
                <button
                  id="create-integration-btn"
                  disabled={createIntLoading || !newIntName.trim()}
                  onClick={async () => {
                    if (!newIntName.trim() || !user?.staff?.hospitalId) return;
                    setCreateIntLoading(true);
                    setIntegrationError('');
                    try {
                      await apiRequest('/v1/interoperability/integrations', {
                        method: 'POST',
                        body: JSON.stringify({
                          hospitalId: user.staff.hospitalId,
                          name: newIntName.trim(),
                          integrationType: newIntType,
                          adapterType: 'DEMO',
                          environment: 'DEMO',
                        }),
                      });
                      const ints = await apiRequest(`/v1/interoperability/integrations?hospitalId=${user.staff.hospitalId}`);
                      setIntegrations(Array.isArray(ints) ? ints : []);
                      setNewIntName('');
                    } catch (err: any) {
                      setIntegrationError(err.message || 'Failed to create integration');
                    } finally {
                      setCreateIntLoading(false);
                    }
                  }}
                  className="px-4 py-2 bg-emerald-700 text-white text-xs font-bold rounded-lg hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {createIntLoading ? 'Creating...' : 'Create'}
                </button>
              </div>
              {integrationError && <p className="text-xs text-red-600 font-semibold">{integrationError}</p>}
            </div>

            {/* Integrations List */}
            {integrations.length > 0 ? (
              <div className="space-y-3">
                {integrations.map((int) => (
                  <div key={int.id} className="border border-slate-200 rounded-xl p-4 space-y-2 bg-white">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-800">{int.name}</p>
                        <p className="text-[11px] text-slate-500 font-mono">
                          Type: {int.integrationType} · Adapter: {int.adapterType} · Env: {int.environment}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          int.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-800' :
                          int.status === 'PENDING' ? 'bg-amber-100 text-amber-800' :
                          int.status === 'REVOKED' ? 'bg-red-100 text-red-800' :
                          int.status === 'APPROVED' || int.status === 'TESTING' ? 'bg-blue-100 text-blue-800' :
                          'bg-slate-100 text-slate-700'
                        }`}>
                          {int.status}
                        </span>
                        {['APPROVED', 'TESTING', 'ACTIVE'].includes(int.status) && (
                          <button
                            id={`test-connection-${int.id}`}
                            disabled={testLoading[int.id]}
                            onClick={async () => {
                              setTestLoading((prev) => ({ ...prev, [int.id]: true }));
                              setTestResults((prev) => ({ ...prev, [int.id]: null }));
                              try {
                                const res = await apiRequest(`/v1/interoperability/integrations/${int.id}/test`, {
                                  method: 'POST',
                                  body: JSON.stringify({ hospitalId: user?.staff?.hospitalId }),
                                });
                                setTestResults((prev) => ({ ...prev, [int.id]: res }));
                              } catch (err: any) {
                                setTestResults((prev) => ({ ...prev, [int.id]: { error: err.message } }));
                              } finally {
                                setTestLoading((prev) => ({ ...prev, [int.id]: false }));
                              }
                            }}
                            className="px-3 py-1 bg-blue-600 text-white text-[10px] font-bold rounded hover:bg-blue-700 disabled:opacity-50 transition-colors"
                          >
                            {testLoading[int.id] ? 'Testing...' : 'Test Connection'}
                          </button>
                        )}
                      </div>
                    </div>
                    {testResults[int.id] && (
                      <div className={`text-[11px] px-3 py-2 rounded font-mono ${
                        testResults[int.id]?.error ? 'bg-red-50 text-red-700 border border-red-200' :
                        'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      }`}>
                        {testResults[int.id]?.error ? (
                          <span>⚠ {testResults[int.id].error}</span>
                        ) : (
                          <span>✓ {testResults[int.id]?.testResult?.status} — {testResults[int.id]?.testResult?.message}</span>
                        )}
                      </div>
                    )}
                    {int.onboardingChecklist && (
                      <div className="text-[10px] text-slate-500 flex gap-3">
                        <span className={int.onboardingChecklist.integrationApproved ? 'text-emerald-600' : 'text-slate-400'}>
                          {int.onboardingChecklist.integrationApproved ? '✓' : '○'} Approved
                        </span>
                        <span className={int.onboardingChecklist.testingPassed ? 'text-emerald-600' : 'text-slate-400'}>
                          {int.onboardingChecklist.testingPassed ? '✓' : '○'} Testing
                        </span>
                        <span className={int.onboardingChecklist.pilotActive ? 'text-emerald-600 font-bold' : 'text-slate-400'}>
                          {int.onboardingChecklist.pilotActive ? '✓ ACTIVE' : '○ Inactive'}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 text-center py-4">No integrations registered. Create a DEMO integration above.</p>
            )}
          </div>
        )}

        {/* Inter-Hospital Referrals Tracking */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="font-bold text-slate-900 text-base flex items-center space-x-2">
              <ArrowRightLeft className="w-5 h-5 text-emerald-700" />
              <span>Hospital-to-Hospital Interoperability Referrals</span>
            </h2>
            <span className="text-xs text-slate-400 font-semibold">{incomingReferrals.length + outgoingReferrals.length} Total Exchanges</span>
          </div>

          {incomingReferrals.length > 0 || outgoingReferrals.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3">Type</th>
                    <th className="p-3">Patient</th>
                    <th className="p-3">Sending Hospital</th>
                    <th className="p-3">Receiving Hospital</th>
                    <th className="p-3">Department</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {incomingReferrals.map((ref) => (
                    <tr key={ref.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3 font-bold text-emerald-800">INCOMING</td>
                      <td className="p-3 font-semibold text-slate-800">{ref.patient?.fullName}</td>
                      <td className="p-3 text-slate-600">{ref.sendingHospital?.name}</td>
                      <td className="p-3 text-slate-600">{hospitalData?.name}</td>
                      <td className="p-3 font-semibold text-slate-700">{ref.receivingDepartment}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          ref.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {ref.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {outgoingReferrals.map((ref) => (
                    <tr key={ref.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3 font-bold text-slate-700">OUTGOING</td>
                      <td className="p-3 font-semibold text-slate-800">{ref.patient?.fullName}</td>
                      <td className="p-3 text-slate-600">{hospitalData?.name}</td>
                      <td className="p-3 text-slate-600">{ref.receivingHospital?.name}</td>
                      <td className="p-3 font-semibold text-slate-700">{ref.receivingDepartment}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          ref.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {ref.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-6 text-center">No inter-hospital referrals recorded.</p>
          )}
        </div>

        {/* Hospital Appointment Schedule Overview */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="font-bold text-slate-900 text-base flex items-center space-x-2">
              <Calendar className="w-5 h-5 text-emerald-700" />
              <span>Hospital Appointment Schedule</span>
            </h2>
            <span className="text-xs text-slate-400 font-semibold">{appointments.length} Appointments</span>
          </div>

          {appointments.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3">Patient</th>
                    <th className="p-3">Department</th>
                    <th className="p-3">Appointment Date</th>
                    <th className="p-3">Slot Time</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {appointments.map((app) => (
                    <tr key={app.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3 font-semibold text-slate-800">{app.patient?.fullName || 'Patient'}</td>
                      <td className="p-3 text-slate-600">{app.department}</td>
                      <td className="p-3 text-slate-600">{new Date(app.appointmentDate).toLocaleDateString()}</td>
                      <td className="p-3 font-mono font-bold text-slate-700">{app.slotTime}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          app.status === 'SCHEDULED' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                        }`}>
                          {app.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-6 text-center">No appointments registered in the hospital schedule.</p>
          )}
        </div>

        {/* M11.4 — Patient Identity Matching & Linking Widget */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="font-bold text-slate-900 text-base flex items-center space-x-2">
                <Users className="w-5 h-5 text-emerald-700" />
                <span>Patient Identity Matching & Cross-Hospital Linking (M11.4)</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Deterministic matching engine evaluates incoming external identity attributes against canonical records.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
              Identity Only (No Clinical Data)
            </span>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.target as HTMLFormElement;
              const name = (form.elements.namedItem('matchName') as HTMLInputElement).value;
              const phone = (form.elements.namedItem('matchPhone') as HTMLInputElement).value;
              const email = (form.elements.namedItem('matchEmail') as HTMLInputElement).value;
              const dob = (form.elements.namedItem('matchDob') as HTMLInputElement).value;
              const extSys = (form.elements.namedItem('matchExtSys') as HTMLInputElement).value;
              const extId = (form.elements.namedItem('matchExtId') as HTMLInputElement).value;

              try {
                const res = await apiRequest('/v1/interoperability/identity/match', {
                  method: 'POST',
                  body: JSON.stringify({
                    hospitalId: hospitalData?.id || user.staff?.hospitalId || 'hosp-1',
                    fullName: name,
                    phone,
                    email,
                    dateOfBirth: dob,
                    externalSystem: extSys,
                    externalPatientId: extId,
                  }),
                });
                alert(`Match Result:\nConfidence: ${res.confidence}\nScore: ${res.score}/100\nMatched Patient: ${res.matchedPatientName || 'None'}\nSignals: ${res.signals?.join(', ')}`);
              } catch (err: any) {
                alert(`Match error: ${err.message}`);
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
          >
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Full Name</label>
              <input name="matchName" placeholder="e.g. John Doe" className="w-full p-2 border rounded-xl" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Phone Number</label>
              <input name="matchPhone" placeholder="e.g. +1 555-1234" className="w-full p-2 border rounded-xl" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Email Address</label>
              <input name="matchEmail" placeholder="e.g. john@example.com" className="w-full p-2 border rounded-xl" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Date of Birth</label>
              <input name="matchDob" type="date" className="w-full p-2 border rounded-xl" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">External System</label>
              <input name="matchExtSys" placeholder="e.g. ST_JUDE_HIS" className="w-full p-2 border rounded-xl" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">External Patient ID</label>
              <input name="matchExtId" placeholder="e.g. PAT-9901" className="w-full p-2 border rounded-xl" />
            </div>
            <div className="sm:col-span-3 pt-2">
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs shadow-sm transition-colors"
              >
                Evaluate Patient Candidate Match
              </button>
            </div>
          </form>
        </div>

        {/* M11.5 — Secure FHIR Import Pipeline */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="font-bold text-slate-900 text-base flex items-center space-x-2">
                <ArrowRightLeft className="w-5 h-5 text-emerald-700" />
                <span>M11.5 Secure FHIR R4 Import Center</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Import external FHIR data into Health Center Hub. Pipeline enforces: Identity Link &rarr; Consent &rarr; Scope &rarr; 512KB Limit &rarr; Safe Mapping &rarr; Transactional Persistence.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
              Strict Security Enforcement
            </span>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.target as HTMLFormElement;
              const targetPatientId = (form.elements.namedItem('impTargetPatientId') as HTMLInputElement).value;
              const externalPatientId = (form.elements.namedItem('impExtPatientId') as HTMLInputElement).value;
              const integrationId = (form.elements.namedItem('impIntegrationId') as HTMLInputElement).value;
              const purpose = (form.elements.namedItem('impPurpose') as HTMLInputElement).value;

              try {
                const hospId = hospitalData?.id || user?.staff?.hospitalId || 'hosp-1';
                // Step 1: Create request
                const reqRes = await apiRequest('/v1/interoperability/imports', {
                  method: 'POST',
                  body: JSON.stringify({
                    hospitalId: hospId,
                    integrationId: integrationId || undefined,
                    targetPatientId,
                    externalPatientId,
                    purpose: purpose || 'Continuing treatment',
                    requestedResources: ['Patient', 'Observation', 'DiagnosticReport', 'MedicationRequest'],
                    requestedScopes: ['PROFILE', 'MEDICAL_RECORDS', 'LAB_REPORTS', 'PRESCRIPTIONS'],
                  }),
                });

                // Step 2: Execute pipeline
                const execRes = await apiRequest(`/v1/interoperability/imports/${reqRes.id}/execute`, {
                  method: 'POST',
                  body: JSON.stringify({}),
                });

                alert(
                  `FHIR Import Pipeline Complete:\nStatus: ${execRes.status}\nImported Count: ${execRes.importedCount}\nRejected Count: ${execRes.rejectedCount}\nTotal Resources: ${execRes.resourceCount}`,
                );
              } catch (err: any) {
                alert(`Import Pipeline Error:\n${err.message}`);
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs"
          >
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Target Patient ID</label>
              <input name="impTargetPatientId" required placeholder="e.g. pat-1" className="w-full p-2 border rounded-xl" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">External Patient ID</label>
              <input name="impExtPatientId" required placeholder="e.g. EXT-PAT-1001" className="w-full p-2 border rounded-xl" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Integration ID (Optional)</label>
              <input name="impIntegrationId" placeholder="Leave empty for DEMO default" className="w-full p-2 border rounded-xl" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Purpose of Use</label>
              <input name="impPurpose" defaultValue="Continuing treatment" className="w-full p-2 border rounded-xl" />
            </div>
            <div className="sm:col-span-2 pt-2">
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs shadow-sm transition-colors"
              >
                Execute Secure FHIR Import Pipeline
              </button>
            </div>
          </form>
        </div>

        {/* M11.6 — Secure FHIR Export Pipeline */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="font-bold text-slate-900 text-base flex items-center space-x-2">
                <Sparkles className="w-5 h-5 text-emerald-700" />
                <span>M11.6 — Secure FHIR R4 Export Center</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Export authorized patient records to external hospital with identity link, consent verification, and data minimization
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
              FHIR R4 Export Pipeline
            </span>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const sourcePatientId = (form.elements.namedItem('expSourcePatientId') as HTMLInputElement).value;
              const targetOrgId = (form.elements.namedItem('expTargetOrgId') as HTMLInputElement).value;
              const integrationId = (form.elements.namedItem('expIntegrationId') as HTMLInputElement).value;
              const purpose = (form.elements.namedItem('expPurpose') as HTMLInputElement).value;

              try {
                // Step 1: Create request
                const reqRes = await apiRequest('/v1/interoperability/exports', {
                  method: 'POST',
                  body: JSON.stringify({
                    patientId: sourcePatientId,
                    targetOrganizationId: targetOrgId,
                    integrationId: integrationId || undefined,
                    purpose: purpose || 'Continuing care',
                    requestedScopes: ['PROFILE', 'MEDICAL_RECORDS', 'LAB_REPORTS', 'PRESCRIPTIONS', 'DOCUMENTS'],
                  }),
                });

                // Step 2: Validate
                await apiRequest(`/v1/interoperability/exports/${reqRes.id}/validate`, {
                  method: 'POST',
                });

                // Step 3: Prepare
                const prepRes = await apiRequest(`/v1/interoperability/exports/${reqRes.id}/prepare`, {
                  method: 'POST',
                });

                // Step 4: Execute
                const execRes = await apiRequest(`/v1/interoperability/exports/${reqRes.id}/execute`, {
                  method: 'POST',
                  body: JSON.stringify({}),
                });

                alert(
                  `FHIR Export Pipeline Complete:\nStatus: ${execRes.status}\nDelivered Receipt: ${execRes.receiptId}\nResource Count: ${execRes.resourceCount}\nTarget Org: ${targetOrgId}`,
                );
              } catch (err: any) {
                alert(`Export Pipeline Error:\n${err.message}`);
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs"
          >
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Source Patient ID</label>
              <input name="expSourcePatientId" required placeholder="e.g. pat-1" className="w-full p-2 border rounded-xl" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Target Organization ID</label>
              <input name="expTargetOrgId" required placeholder="e.g. hosp-2" className="w-full p-2 border rounded-xl" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Integration ID (Optional)</label>
              <input name="expIntegrationId" placeholder="Leave empty for DEMO default" className="w-full p-2 border rounded-xl" />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Purpose of Use</label>
              <input name="expPurpose" defaultValue="Continuing care" className="w-full p-2 border rounded-xl" />
            </div>
            <div className="sm:col-span-2 pt-2">
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs shadow-sm transition-colors"
              >
                Execute Secure FHIR Export Pipeline
              </button>
            </div>
          </form>
        </div>

        {/* Real-time Audit Trail */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="font-bold text-slate-900 text-base flex items-center space-x-2">
                <ShieldCheck className="w-5 h-5 text-emerald-700" />
                <span>Real-Time Audit Trail & Security Events</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">Metadata-only logging of user logins, appointments, inter-hospital referrals, and consent actions</p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
              Metadata Only (No Clinical Leakage)
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3">Timestamp</th>
                  <th className="p-3">Actor</th>
                  <th className="p-3">Role</th>
                  <th className="p-3">Action</th>
                  <th className="p-3">Resource</th>
                  <th className="p-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-3 text-slate-400 font-mono text-[11px]">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="p-3 font-semibold text-slate-800">
                      {log.user?.email || log.actorId || 'System'}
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
        </div>

      </div>
    </div>
  );
}
