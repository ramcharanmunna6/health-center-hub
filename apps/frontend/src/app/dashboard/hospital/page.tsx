'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { apiRequest } from '../../../lib/api';
import { Building2, Users, Stethoscope, Clock, ShieldCheck, Activity, Calendar, Lock, ArrowRightLeft, Sparkles } from 'lucide-react';
import { HospitalOperationsDashboard } from '../../../components/hospital/HospitalOperationsDashboard';

export default function HospitalDashboard() {
  const { user, loading: authLoading } = useAuth();
  const [hospitalData, setHospitalData] = useState<any>(null);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [incomingReferrals, setIncomingReferrals] = useState<any[]>([]);
  const [outgoingReferrals, setOutgoingReferrals] = useState<any[]>([]);
  const [aiLogs, setAiLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user && (user.role === 'HOSPITAL_STAFF' || user.role === 'HOSPITAL_ADMIN')) {
      loadHospitalData();
    }
  }, [user]);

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
    } catch (err: any) {
      setError(err.message || 'Failed to load hospital operational dashboard');
    } finally {
      setLoading(false);
    }
  };


  if (authLoading || loading) {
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
      <section className="bg-gradient-to-r from-emerald-900 to-slate-900 text-white py-10 px-4 sm:px-6 lg:px-8 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 text-emerald-400 text-xs font-semibold mb-1">
              <Building2 className="w-4 h-4" />
              <span>Hospital Operational & Interoperability Center</span>
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight">
              {hospitalData?.name || 'Central City Hospital'}
            </h1>
            <p className="text-slate-300 text-sm mt-1">
              Hospital Code: <span className="font-mono text-emerald-400 font-bold">{hospitalData?.code}</span> • {hospitalData?.address}
            </p>
          </div>

          <div className="bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-white/10 text-xs space-y-1 text-slate-200">
            <div className="font-bold text-white flex items-center space-x-2">
              <Users className="w-4 h-4 text-emerald-400" />
              <span>{user?.role === 'HOSPITAL_ADMIN' ? 'Hospital Administrator' : 'Hospital Staff'}</span>
            </div>
            <p>Status: OPERATIONAL & INTEROPERABLE</p>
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

          <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-bold uppercase tracking-wider">AI Access Events</span>
              <Sparkles className="w-4 h-4 text-amber-500 animate-pulse" />
            </div>
            <span className="text-2xl font-extrabold text-slate-900">{aiLogs.length}</span>
          </div>

          <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-sm">
            <div className="flex items-center justify-between text-slate-500 mb-2">
              <span className="text-xs font-bold uppercase tracking-wider">Audit Log Events</span>
              <Clock className="w-4 h-4 text-emerald-700" />
            </div>
            <span className="text-2xl font-extrabold text-slate-900">{auditLogs.length}</span>
          </div>
        </div>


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
