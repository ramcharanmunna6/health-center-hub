'use client';

import React, { useState, useEffect } from 'react';
import { apiRequest } from '../lib/api';
import { 
  Building2, Activity, Users, Clock, AlertTriangle, Sparkles, 
  Bed, ShieldAlert, TrendingUp, BarChart2, Search, CheckCircle2, RefreshCw 
} from 'lucide-react';

export const HospitalOperationsIntelligenceDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'overview' | 'departments' | 'queues' | 'capacity' | 'workload' | 'resources' | 'bottlenecks' | 'alerts' | 'trends' | 'ai'>('overview');
  
  const [overview, setOverview] = useState<any>(null);
  const [departments, setDepartments] = useState<any[]>([]);
  const [queues, setQueues] = useState<any>(null);
  const [capacityWindow, setCapacityWindow] = useState<'24H' | '7D' | '30D' | '90D'>('7D');
  const [capacity, setCapacity] = useState<any>(null);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [resources, setResources] = useState<any>(null);
  const [bottlenecks, setBottlenecks] = useState<any>(null);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [trendsWindow, setTrendsWindow] = useState<'24H' | '7D' | '30D' | '90D'>('7D');
  const [trends, setTrends] = useState<any>(null);
  const [pressure, setPressure] = useState<any>(null);
  const [aiSummary, setAiSummary] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any>(null);

  const [loading, setLoading] = useState(true);
  const [aiLoading, setAiLoading] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    loadAllOperationalData();
  }, []);

  useEffect(() => {
    loadCapacity(capacityWindow);
  }, [capacityWindow]);

  useEffect(() => {
    loadTrends(trendsWindow);
  }, [trendsWindow]);

  const loadAllOperationalData = async () => {
    setLoading(true);
    setError('');
    try {
      const [
        ovData,
        deptData,
        qData,
        docData,
        resData,
        bnData,
        altData,
        pressData
      ] = await Promise.all([
        apiRequest('/api/v1/hospital-operations/overview').catch(() => null),
        apiRequest('/api/v1/hospital-operations/departments').catch(() => []),
        apiRequest('/api/v1/hospital-operations/queues').catch(() => null),
        apiRequest('/api/v1/hospital-operations/doctors').catch(() => []),
        apiRequest('/api/v1/hospital-operations/resources').catch(() => null),
        apiRequest('/api/v1/hospital-operations/bottlenecks').catch(() => null),
        apiRequest('/api/v1/hospital-operations/alerts').catch(() => []),
        apiRequest('/api/v1/hospital-operations/pressure').catch(() => null),
      ]);

      setOverview(ovData);
      setDepartments(deptData || []);
      setQueues(qData);
      setDoctors(docData || []);
      setResources(resData);
      setBottlenecks(bnData);
      setAlerts(altData || []);
      setPressure(pressData);
    } catch (err: any) {
      setError(err.message || 'Failed to load operational intelligence data');
    } finally {
      setLoading(false);
    }
  };

  const loadCapacity = async (window: string) => {
    try {
      const data = await apiRequest(`/api/v1/hospital-operations/capacity?window=${window}`);
      setCapacity(data);
    } catch (err) {
      setCapacity(null);
    }
  };

  const loadTrends = async (window: string) => {
    try {
      const data = await apiRequest(`/api/v1/hospital-operations/trends?window=${window}`);
      setTrends(data);
    } catch (err) {
      setTrends(null);
    }
  };

  const fetchAiSummary = async () => {
    setAiLoading(true);
    try {
      const data = await apiRequest('/api/v1/hospital-operations/ai-summary', {
        method: 'POST',
        body: JSON.stringify({ focusDepartmentId: undefined, query: 'Summarize hospital workload bottlenecks and queue pressure' }),
      });
      setAiSummary(data);
    } catch (err: any) {
      setAiSummary({
        disclaimer: '[AI-GENERATED — HUMAN REVIEW REQUIRED]',
        summary: 'AI summary failed to generate. Reverting to deterministic operational metrics.',
        status: 'FAILED',
      });
    } finally {
      setAiLoading(false);
    }
  };

  const executeSearch = async () => {
    if (!searchQuery.trim()) return;
    setSearchLoading(true);
    try {
      const data = await apiRequest(`/api/v1/hospital-operations/search?query=${encodeURIComponent(searchQuery)}`);
      setSearchResults(data);
    } catch (err: any) {
      setSearchResults(null);
    } finally {
      setSearchLoading(false);
    }
  };

  const getPressureBadgeClass = (state: string) => {
    switch (state) {
      case 'NORMAL':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'ATTENTION_REQUIRED':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'HIGH_PRESSURE':
        return 'bg-orange-100 text-orange-800 border-orange-300';
      case 'CRITICAL_PRESSURE':
        return 'bg-red-100 text-red-800 border-red-300';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-300';
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-slate-200 shadow-sm text-center space-y-3">
        <div className="w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
        <p className="text-xs font-semibold text-slate-600">Loading Hospital Operations & Resource Intelligence Layer...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-slate-900 text-white rounded-2xl p-6 border border-slate-800 shadow-lg space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center space-x-2 text-emerald-400 text-xs font-semibold mb-1">
              <Building2 className="w-4 h-4" />
              <span>M53 — Advanced Hospital Operations & Resource Intelligence</span>
            </div>
            <h2 className="text-xl font-extrabold text-white">
              Hospital Operations Command Center
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Real-time operational snapshot, queue pressure, workload, resource utilization & advisory intelligence
            </p>
          </div>

          <div className="flex items-center gap-3">
            {pressure && (
              <div className={`px-3 py-1.5 rounded-xl border text-xs font-bold ${getPressureBadgeClass(pressure.overallState)}`}>
                Pressure State: {pressure.overallState}
              </div>
            )}
            <button
              onClick={loadAllOperationalData}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh Data
            </button>
          </div>
        </div>

        {/* Operational Search Bar */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search departments, resources, staff, or queues..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && executeSearch()}
              className="w-full bg-slate-800 border border-slate-700 rounded-xl pl-9 pr-4 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <button
            onClick={executeSearch}
            disabled={searchLoading}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl disabled:opacity-50 transition-colors"
          >
            {searchLoading ? 'Searching...' : 'Search'}
          </button>
        </div>

        {searchResults && (
          <div className="bg-slate-800 p-4 rounded-xl text-xs space-y-2 border border-slate-700">
            <p className="font-bold text-emerald-400">Search Results for "{searchResults.query}":</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <p className="font-semibold text-slate-300">Departments ({searchResults.results?.departments?.length || 0}):</p>
                <ul className="text-slate-400 list-disc list-inside">
                  {searchResults.results?.departments?.map((d: any) => (
                    <li key={d.id}>{d.name} ({d.code})</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-slate-300">Resources ({searchResults.results?.resources?.length || 0}):</p>
                <ul className="text-slate-400 list-disc list-inside">
                  {searchResults.results?.resources?.map((r: any) => (
                    <li key={r.id}>{r.resourceName} ({r.resourceType})</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-slate-300">Staff ({searchResults.results?.staff?.length || 0}):</p>
                <ul className="text-slate-400 list-disc list-inside">
                  {searchResults.results?.staff?.map((s: any) => (
                    <li key={s.id}>{s.name} ({s.role})</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex gap-1 overflow-x-auto pt-2 border-t border-slate-800 text-xs">
          {[
            { id: 'overview', label: 'Overview', icon: Building2 },
            { id: 'departments', label: 'Departments', icon: Activity },
            { id: 'queues', label: 'Queues & Wait Times', icon: Clock },
            { id: 'capacity', label: 'Appointment Capacity', icon: BarChart2 },
            { id: 'workload', label: 'Staff Workload', icon: Users },
            { id: 'resources', label: 'Beds & Resources', icon: Bed },
            { id: 'bottlenecks', label: 'Bottlenecks', icon: AlertTriangle },
            { id: 'alerts', label: 'Alerts', icon: ShieldAlert },
            { id: 'trends', label: 'Trends', icon: TrendingUp },
            { id: 'ai', label: 'AI Operational Summary', icon: Sparkles },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3 py-2 rounded-lg font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  activeTab === tab.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-xl">
          {error}
        </div>
      )}

      {/* Tab 1: Overview */}
      {activeTab === 'overview' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-1">
              <div className="flex justify-between items-center text-slate-500">
                <span className="text-xs font-bold uppercase tracking-wider">Active Departments</span>
                <Building2 className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-2xl font-extrabold text-slate-900">{overview.activeDepartments}</p>
              <p className="text-[11px] text-slate-400">Configured in hospital</p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-1">
              <div className="flex justify-between items-center text-slate-500">
                <span className="text-xs font-bold uppercase tracking-wider">Today's Appointments</span>
                <Activity className="w-4 h-4 text-blue-600" />
              </div>
              <p className="text-2xl font-extrabold text-slate-900">{overview.todaysAppointments}</p>
              <p className="text-[11px] text-slate-400">{overview.checkedInPatients} checked in</p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-1">
              <div className="flex justify-between items-center text-slate-500">
                <span className="text-xs font-bold uppercase tracking-wider">Waiting Patients</span>
                <Clock className="w-4 h-4 text-amber-600" />
              </div>
              <p className="text-2xl font-extrabold text-amber-600">{overview.waitingPatients}</p>
              <p className="text-[11px] text-slate-400">Queue Pressure: <span className="font-bold">{overview.currentQueuePressure}</span></p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-1">
              <div className="flex justify-between items-center text-slate-500">
                <span className="text-xs font-bold uppercase tracking-wider">Bed Utilization</span>
                <Bed className="w-4 h-4 text-purple-600" />
              </div>
              <p className="text-2xl font-extrabold text-slate-900">
                {overview.resourceUtilization?.utilizationPercentage !== null ? `${overview.resourceUtilization?.utilizationPercentage}%` : 'N/A'}
              </p>
              <p className="text-[11px] text-slate-400">
                {overview.availableBeds} beds available
              </p>
            </div>
          </div>

          {/* Operational Bottleneck Quick Overview */}
          {bottlenecks && (
            <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                  Operational Bottleneck Status
                </h3>
                <span className={`px-2.5 py-1 rounded text-[10px] font-bold ${getPressureBadgeClass(bottlenecks.overallStatus)}`}>
                  Status: {bottlenecks.overallStatus}
                </span>
              </div>
              {bottlenecks.detectedBottlenecks?.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {bottlenecks.detectedBottlenecks.map((bn: any, idx: number) => (
                    <div key={idx} className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1 text-xs">
                      <div className="flex justify-between items-center font-bold text-slate-800">
                        <span>{bn.category}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] ${
                          bn.severity === 'CRITICAL' ? 'bg-red-100 text-red-800' :
                          bn.severity === 'HIGH' ? 'bg-orange-100 text-orange-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {bn.severity}
                        </span>
                      </div>
                      <p className="text-slate-600">{bn.explanation}</p>
                      <p className="text-[10px] text-slate-400 font-mono">
                        Metric: {bn.sourceMetric} = {bn.observedValue} (Threshold: {bn.thresholdUsed})
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 italic">No operational bottlenecks detected under standard operational thresholds.</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Departments */}
      {activeTab === 'departments' && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <h3 className="font-bold text-slate-900 text-base">Department Operational Visibility</h3>
          {departments.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3">Department</th>
                    <th className="p-3">Code</th>
                    <th className="p-3">Appointments</th>
                    <th className="p-3">Checked-In</th>
                    <th className="p-3">Waiting</th>
                    <th className="p-3">Avg / Max Wait</th>
                    <th className="p-3">Doctors Scheduled/Active</th>
                    <th className="p-3">Workload Indicator</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {departments.map((d: any) => (
                    <tr key={d.departmentId} className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-900">{d.departmentName}</td>
                      <td className="p-3 font-mono text-slate-500">{d.departmentCode}</td>
                      <td className="p-3 font-semibold">{d.appointmentCount}</td>
                      <td className="p-3 font-semibold text-emerald-700">{d.checkedInCount}</td>
                      <td className="p-3 font-semibold text-amber-700">{d.waitingCount}</td>
                      <td className="p-3 font-mono">{d.avgWaitMinutes}m / {d.longestWaitMinutes}m</td>
                      <td className="p-3 font-mono">{d.scheduledDoctorCount} / {d.activeDoctorCount}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          d.workloadIndicator === 'WORKLOAD_HIGH' ? 'bg-orange-100 text-orange-800' :
                          d.workloadIndicator === 'WORKLOAD_MODERATE' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                        }`}>
                          {d.workloadIndicator}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-slate-500">No department data available.</p>
          )}
        </div>
      )}

      {/* Tab 3: Queues */}
      {activeTab === 'queues' && queues && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="font-bold text-slate-900 text-base">Queue & Waiting-Time Intelligence</h3>
            <span className="px-2.5 py-1 bg-amber-100 text-amber-800 rounded font-bold text-xs">
              Pressure: {queues.departmentQueuePressure}
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Active Queue Size</span>
              <p className="text-2xl font-extrabold text-slate-900">{queues.currentQueueSize}</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Completed Tokens</span>
              <p className="text-2xl font-extrabold text-emerald-700">{queues.completedTokens}</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Average Waiting Time</span>
              <p className="text-2xl font-extrabold text-blue-700">{queues.estimatedWaitingTimeMinutes} min</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Longest Current Wait</span>
              <p className="text-2xl font-extrabold text-amber-700">{queues.longestWaitMinutes} min</p>
            </div>
          </div>

          <div className="pt-2 text-xs text-slate-500 flex justify-between items-center">
            <span>Throughput Rate: <strong>{queues.queueThroughputPerHour} tokens/hr</strong></span>
            <span>Historical Trend: <strong className="text-slate-800">{queues.historicalTrend}</strong></span>
          </div>
        </div>
      )}

      {/* Tab 4: Capacity */}
      {activeTab === 'capacity' && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="font-bold text-slate-900 text-base">Appointment & Operational Capacity Intelligence</h3>
            <div className="flex gap-1">
              {(['24H', '7D', '30D', '90D'] as const).map((w) => (
                <button
                  key={w}
                  onClick={() => setCapacityWindow(w)}
                  className={`px-3 py-1 rounded text-xs font-bold ${
                    capacityWindow === w ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>

          {capacity ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 uppercase">Total Scheduled</span>
                  <p className="text-2xl font-extrabold text-slate-900">{capacity.scheduledAppointments}</p>
                </div>
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 uppercase">Completed</span>
                  <p className="text-2xl font-extrabold text-emerald-700">{capacity.completedAppointments}</p>
                </div>
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 uppercase">Cancelled / No-Show</span>
                  <p className="text-2xl font-extrabold text-red-600">{capacity.cancelledAppointments} / {capacity.noShowAppointments}</p>
                </div>
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 uppercase">Utilization Rate</span>
                  <p className="text-2xl font-extrabold text-blue-700">
                    {capacity.utilizationPercentage !== null ? `${capacity.utilizationPercentage}%` : 'INSUFFICIENT_DATA'}
                  </p>
                </div>
              </div>

              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs flex justify-between">
                <span>Total Slot Capacity: <strong>{capacity.occupiedSlots} / {capacity.availableSlots + capacity.occupiedSlots}</strong></span>
                <span>Capacity Pressure: <strong className="text-slate-800">{capacity.appointmentPressure}</strong></span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Loading capacity metrics for {capacityWindow}...</p>
          )}
        </div>
      )}

      {/* Tab 5: Workload */}
      {activeTab === 'workload' && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="font-bold text-slate-900 text-base">Doctor & Staff Operational Workload Indicators</h3>
            <p className="text-xs text-slate-500 mt-1">
              Displays operational task volume neutrally (WORKLOAD_LOW, MODERATE, HIGH). Strictly non-punitive; no performance ranking.
            </p>
          </div>

          {doctors.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3">Doctor / Staff ID</th>
                    <th className="p-3">Specialization</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Appointments Today</th>
                    <th className="p-3">Completed Consultations</th>
                    <th className="p-3">Workload State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {doctors.map((d: any) => (
                    <tr key={d.doctorId} className="hover:bg-slate-50">
                      <td className="p-3 font-mono font-bold text-slate-900">{d.doctorId}</td>
                      <td className="p-3 font-semibold">{d.specialization}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          d.isScheduled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                        }`}>
                          {d.isScheduled ? 'ACTIVE' : 'OFF_SCHEDULE'}
                        </span>
                      </td>
                      <td className="p-3 font-semibold">{d.appointmentsCount}</td>
                      <td className="p-3 text-emerald-700 font-semibold">{d.completedConsultations}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          d.workloadIndicator === 'WORKLOAD_HIGH' ? 'bg-orange-100 text-orange-800' :
                          d.workloadIndicator === 'WORKLOAD_MODERATE' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                        }`}>
                          {d.workloadIndicator}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-slate-500">No doctor workload entries registered.</p>
          )}
        </div>
      )}

      {/* Tab 6: Resources */}
      {activeTab === 'resources' && resources && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="font-bold text-slate-900 text-base">Beds & Operational Resources</h3>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Total Beds/Resources</span>
              <p className="text-2xl font-extrabold text-slate-900">{resources.totalBeds}</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Available</span>
              <p className="text-2xl font-extrabold text-emerald-700">{resources.availableBeds}</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Occupied</span>
              <p className="text-2xl font-extrabold text-blue-700">{resources.occupiedBeds}</p>
            </div>
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[11px] font-bold text-slate-500 uppercase">Utilization</span>
              <p className="text-2xl font-extrabold text-purple-700">
                {resources.utilizationPercentage !== null ? `${resources.utilizationPercentage}%` : 'INSUFFICIENT_DATA'}
              </p>
            </div>
          </div>

          {resources.resourceList?.length > 0 && (
            <div className="overflow-x-auto pt-2">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200">
                  <tr>
                    <th className="p-3">Resource Name</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Capacity</th>
                    <th className="p-3">Available</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {resources.resourceList.map((r: any) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="p-3 font-bold text-slate-900">{r.resourceName}</td>
                      <td className="p-3 font-mono">{r.resourceType}</td>
                      <td className="p-3 font-semibold">{r.capacity}</td>
                      <td className="p-3 font-semibold text-emerald-700">{r.availableCount}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          r.status === 'AVAILABLE' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'
                        }`}>
                          {r.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 7: Bottlenecks */}
      {activeTab === 'bottlenecks' && bottlenecks && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex justify-between items-center border-b border-slate-100 pb-3">
            <h3 className="font-bold text-slate-900 text-base">Deterministic Bottleneck Detection Engine</h3>
            <span className={`px-3 py-1 rounded text-xs font-bold ${getPressureBadgeClass(bottlenecks.overallStatus)}`}>
              Overall Status: {bottlenecks.overallStatus}
            </span>
          </div>

          {bottlenecks.detectedBottlenecks?.length > 0 ? (
            <div className="space-y-3">
              {bottlenecks.detectedBottlenecks.map((b: any, idx: number) => (
                <div key={idx} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
                  <div className="flex justify-between items-center font-bold text-slate-900">
                    <span className="text-sm">{b.category}</span>
                    <span className={`px-2.5 py-0.5 rounded text-[10px] ${
                      b.severity === 'CRITICAL' ? 'bg-red-100 text-red-800 font-extrabold' :
                      b.severity === 'HIGH' ? 'bg-orange-100 text-orange-800 font-bold' : 'bg-amber-100 text-amber-800 font-bold'
                    }`}>
                      {b.severity}
                    </span>
                  </div>
                  <p className="text-slate-700">{b.explanation}</p>
                  <div className="flex justify-between text-[11px] text-slate-500 font-mono pt-1 border-t border-slate-200">
                    <span>Source: {b.sourceMetric}</span>
                    <span>Observed: {b.observedValue} (Threshold: {b.thresholdUsed})</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">No operational bottlenecks detected under current thresholds.</p>
          )}
        </div>
      )}

      {/* Tab 8: Alerts */}
      {activeTab === 'alerts' && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <h3 className="font-bold text-slate-900 text-base">Operational Alert Aggregation</h3>
          {alerts.length > 0 ? (
            <div className="space-y-3">
              {alerts.map((a: any, idx: number) => (
                <div key={idx} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1 text-xs">
                  <div className="flex justify-between items-center font-bold text-slate-900">
                    <span>[{a.category}] {a.source}</span>
                    <span className={`px-2 py-0.5 rounded text-[10px] ${
                      a.severity === 'CRITICAL' ? 'bg-red-100 text-red-800' :
                      a.severity === 'HIGH' ? 'bg-orange-100 text-orange-800' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {a.severity}
                    </span>
                  </div>
                  <p className="text-slate-700">{a.explanation}</p>
                  <div className="flex justify-between text-[10px] text-slate-400 font-mono pt-1">
                    <span>Scope: {a.affectedScope}</span>
                    <span>Time: {new Date(a.timestamp).toLocaleTimeString()}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">No active operational alerts.</p>
          )}
        </div>
      )}

      {/* Tab 9: Trends */}
      {activeTab === 'trends' && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="font-bold text-slate-900 text-base">Bounded Operational Trends</h3>
            <div className="flex gap-1">
              {(['24H', '7D', '30D', '90D'] as const).map((w) => (
                <button
                  key={w}
                  onClick={() => setTrendsWindow(w)}
                  className={`px-3 py-1 rounded text-xs font-bold ${
                    trendsWindow === w ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>

          {trends ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-xs">
                <span className="font-bold text-slate-500 uppercase">Appointment Volume</span>
                <p className="text-xl font-extrabold text-slate-900">{trends.metrics?.appointmentVolume?.classification}</p>
                <p className="text-slate-600">{trends.metrics?.appointmentVolume?.explanation}</p>
              </div>

              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-xs">
                <span className="font-bold text-slate-500 uppercase">Queue Volume</span>
                <p className="text-xl font-extrabold text-slate-900">{trends.metrics?.queueVolume?.classification}</p>
                <p className="text-slate-600">{trends.metrics?.queueVolume?.explanation}</p>
              </div>

              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-xs">
                <span className="font-bold text-slate-500 uppercase">WaitingTime Trend</span>
                <p className="text-xl font-extrabold text-slate-900">{trends.metrics?.waitingTimeTrend?.classification}</p>
                <p className="text-slate-600">{trends.metrics?.waitingTimeTrend?.explanation}</p>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Loading trend data...</p>
          )}
        </div>
      )}

      {/* Tab 10: AI Operational Summary */}
      {activeTab === 'ai' && (
        <div className="bg-slate-900 text-white rounded-2xl p-6 border border-slate-800 shadow-xl space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-emerald-400" />
              <h3 className="font-bold text-base text-white">Advisory AI Operational Summary</h3>
            </div>
            <button
              onClick={fetchAiSummary}
              disabled={aiLoading}
              className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl disabled:opacity-50 transition-colors"
            >
              {aiLoading ? 'Generating...' : 'Generate AI Summary'}
            </button>
          </div>

          <div className="p-3 bg-emerald-950/80 border border-emerald-800 rounded-xl text-xs font-bold text-emerald-300">
            [AI-GENERATED — HUMAN REVIEW REQUIRED]
          </div>

          {aiSummary ? (
            <div className="p-4 bg-slate-800 rounded-xl border border-slate-700 space-y-3 text-xs leading-relaxed text-slate-200">
              <p className="whitespace-pre-line">{aiSummary.summary}</p>
              <div className="border-t border-slate-700 pt-2 flex justify-between text-[11px] text-slate-400">
                <span>Operational Context: {aiSummary.contextUsed?.activeDepartments} departments, {aiSummary.contextUsed?.todaysAppointments} appointments</span>
                <span className="italic">Minimization: Aggregated counts only</span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400 italic">
              Click "Generate AI Summary" to synthesize operational bottlenecks, queue pressure, and capacity insights safely.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
