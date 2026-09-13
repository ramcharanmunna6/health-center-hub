'use client';

import React, { useState, useEffect } from 'react';
import { apiRequest } from '../../lib/api';
import { Activity, Clock, Users, Building2, AlertTriangle, Sparkles, CheckCircle2, Shield } from 'lucide-react';

export const HospitalOperationsDashboard: React.FC = () => {
  const [metrics, setMetrics] = useState<any>(null);
  const [queues, setQueues] = useState<any[]>([]);
  const [resources, setResources] = useState<any[]>([]);
  const [aiInsight, setAiInsight] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [metricsData, queueData, resourceData] = await Promise.all([
        apiRequest('/api/v1/operations/dashboard'),
        apiRequest('/api/v1/queues'),
        apiRequest('/api/v1/resources'),
      ]);
      setMetrics(metricsData);
      setQueues(queueData || []);
      setResources(resourceData || []);
    } catch (err) {
      console.error('Failed to load operational metrics', err);
    } finally {
      setLoading(false);
    }
  };

  const handleFetchAiInsights = async () => {
    setAiLoading(true);
    try {
      const res = await apiRequest('/api/v1/ai/operational-insights', { method: 'POST' });
      setAiInsight(res);
    } catch (err) {
      console.error('Failed to generate operational AI insights', err);
    } finally {
      setAiLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-slate-500 flex items-center justify-center gap-2">
        <span className="inline-block w-5 h-5 border-2 border-teal-500 border-t-transparent rounded-full animate-spin"></span>
        Loading Hospital Operations Data...
      </div>
    );
  }

  const today = metrics?.todayMetrics || {};
  const resMetrics = metrics?.resourceMetrics || {};

  return (
    <div className="space-y-6">
      {/* Overview Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <div className="flex justify-between items-center text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Today's Appointments</span>
            <Activity className="w-5 h-5 text-teal-600" />
          </div>
          <p className="text-3xl font-extrabold text-slate-900">{today.totalAppointmentsToday || 0}</p>
          <span className="text-xs text-slate-400 font-medium">{today.checkedInCount || 0} checked in</span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <div className="flex justify-between items-center text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Waiting Queue</span>
            <Users className="w-5 h-5 text-amber-600" />
          </div>
          <p className="text-3xl font-extrabold text-amber-600">{today.waitingCount || 0}</p>
          <span className="text-xs text-slate-400 font-medium">Avg Wait: ~{today.avgWaitMinutes || 15} mins</span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <div className="flex justify-between items-center text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">In Consultation</span>
            <Clock className="w-5 h-5 text-blue-600" />
          </div>
          <p className="text-3xl font-extrabold text-blue-600">{today.inConsultationCount || 0}</p>
          <span className="text-xs text-slate-400 font-medium">{today.completedCount || 0} completed today</span>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2">
          <div className="flex justify-between items-center text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Bed Occupancy</span>
            <Building2 className="w-5 h-5 text-purple-600" />
          </div>
          <p className="text-3xl font-extrabold text-slate-900">{resMetrics.bedOccupancyRate || 0}%</p>
          <span className="text-xs text-slate-400 font-medium">
            {resMetrics.availableBeds || 0} of {resMetrics.totalBeds || 0} beds available
          </span>
        </div>
      </div>

      {/* Operational AI Insights Section */}
      <div className="bg-slate-900 text-white rounded-2xl p-6 shadow-xl border border-slate-800 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-teal-400" />
            <h3 className="font-bold text-base text-white">AI Operational Intelligence</h3>
            <span className="text-[10px] bg-teal-950 text-teal-300 px-2 py-0.5 rounded font-mono border border-teal-800">
              Aggregate Data Only
            </span>
          </div>
          <button
            type="button"
            onClick={handleFetchAiInsights}
            disabled={aiLoading}
            className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs transition-all shadow-sm focus:outline-none focus:ring-2 focus:ring-teal-400 flex items-center gap-1.5"
          >
            {aiLoading ? (
              <span className="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
            ) : (
              'Analyze Operations'
            )}
          </button>
        </div>

        {aiInsight ? (
          <div className="space-y-3 bg-slate-800/80 p-4 rounded-xl border border-slate-700/60 text-sm">
            <p className="text-slate-200 whitespace-pre-line leading-relaxed font-normal">
              {aiInsight.insights}
            </p>
            <div className="border-t border-slate-700/60 pt-2 flex items-center justify-between text-xs text-slate-400">
              <span>Reasoning Metrics: {JSON.stringify(aiInsight.metricsReasoning)}</span>
              <span className="text-slate-500 italic">No patient PII sent</span>
            </div>
          </div>
        ) : (
          <p className="text-slate-400 text-xs italic">
            Click "Analyze Operations" to generate aggregate workload bottlenecks and bed occupancy recommendations.
          </p>
        )}
      </div>

      {/* Department Workload Breakdown */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
        <h3 className="font-bold text-slate-900 text-base">Department Workload Breakdown</h3>

        {metrics?.departmentWorkload?.length === 0 ? (
          <p className="text-slate-500 text-sm">No active departments configured yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3">Department</th>
                  <th className="p-3">Code</th>
                  <th className="p-3">Waiting Patients</th>
                  <th className="p-3">Est. Queue Delay</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {metrics?.departmentWorkload?.map((dept: any) => (
                  <tr key={dept.departmentId} className="hover:bg-slate-50/60">
                    <td className="p-3 font-bold text-slate-900">{dept.departmentName}</td>
                    <td className="p-3 font-mono">{dept.departmentCode}</td>
                    <td className="p-3">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full font-bold text-[11px] ${
                          dept.waitingCount > 5
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {dept.waitingCount} waiting
                      </span>
                    </td>
                    <td className="p-3 text-slate-500">~{dept.estimatedDelayMinutes} min</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
