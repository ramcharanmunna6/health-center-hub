import React, { useState, useEffect } from 'react';
import { Calendar, FileText, Pill, Activity, ArrowUpRight, Filter, AlertCircle, ShieldCheck } from 'lucide-react';

export interface TimelineEvent {
  id: string;
  patientId: string;
  eventType: 'APPOINTMENT' | 'CONSULTATION' | 'MEDICAL_RECORD' | 'PRESCRIPTION' | 'LAB_REPORT' | 'DOCUMENT' | 'REFERRAL';
  eventDate: string;
  title: string;
  summary: string;
  sourceType: string;
  sourceId: string;
  hospitalName?: string;
  doctorName?: string;
  metadata?: Record<string, any>;
  authorizedScope: string;
}

interface SmartTimelineViewProps {
  patientId?: string;
}

export const SmartTimelineView: React.FC<SmartTimelineViewProps> = ({ patientId }) => {
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<string>('ALL');

  useEffect(() => {
    fetchTimeline();
  }, [patientId, activeFilter]);

  const fetchTimeline = async () => {
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('token');
      const params = new URLSearchParams();
      if (patientId) params.append('patientId', patientId);
      if (activeFilter !== 'ALL') params.append('filterType', activeFilter);

      const res = await fetch(`/api/v1/timeline?${params.toString()}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!res.ok) {
        throw new Error('Failed to load patient medical timeline');
      }

      const data = await res.json();
      setEvents(data);
    } catch (err: any) {
      setError(err.message || 'Error fetching timeline');
    } finally {
      setLoading(false);
    }
  };

  const getEventBadge = (type: string) => {
    switch (type) {
      case 'APPOINTMENT':
        return { label: 'Appointment', color: 'bg-blue-500/10 text-blue-400 border-blue-500/30', icon: Calendar };
      case 'PRESCRIPTION':
        return { label: 'Prescription', color: 'bg-purple-500/10 text-purple-400 border-purple-500/30', icon: Pill };
      case 'LAB_REPORT':
        return { label: 'Lab Report', color: 'bg-amber-500/10 text-amber-400 border-amber-500/30', icon: Activity };
      case 'REFERRAL':
        return { label: 'Referral Transfer', color: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30', icon: ArrowUpRight };
      case 'DOCUMENT':
        return { label: 'Health Locker', color: 'bg-teal-500/10 text-teal-400 border-teal-500/30', icon: FileText };
      default:
        return { label: 'Consultation', color: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30', icon: FileText };
    }
  };

  const filterCategories = [
    { key: 'ALL', label: 'All Events' },
    { key: 'APPOINTMENT', label: 'Appointments' },
    { key: 'PRESCRIPTION', label: 'Prescriptions' },
    { key: 'LAB_REPORT', label: 'Lab Reports' },
    { key: 'DOCUMENT', label: 'Health Locker' },
    { key: 'REFERRAL', label: 'Referrals' },
  ];

  return (
    <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 backdrop-blur-xl shadow-2xl space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-400" />
            Smart Patient Healthcare Timeline
          </h2>
          <p className="text-sm text-slate-400">
            Chronological read model aggregating appointments, records, lab findings & transfers.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-lg w-fit">
          <ShieldCheck className="w-4 h-4" />
          Strict Consent Scope Isolated
        </div>
      </div>

      {/* Filter Badges */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
        <Filter className="w-4 h-4 text-slate-400 shrink-0" />
        {filterCategories.map((cat) => (
          <button
            key={cat.key}
            onClick={() => setActiveFilter(cat.key)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all shrink-0 border ${
              activeFilter === cat.key
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-lg shadow-emerald-500/10'
                : 'bg-slate-800/60 text-slate-400 border-slate-700/50 hover:bg-slate-800 hover:text-white'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Loading & Error States */}
      {loading && (
        <div className="py-12 text-center text-slate-400 space-y-3">
          <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm">Aggregating timeline events across authorized consent scopes...</p>
        </div>
      )}

      {error && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 flex items-center gap-3 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Timeline Stream */}
      {!loading && !error && (
        <div className="space-y-4 relative before:absolute before:inset-0 before:left-4 before:w-0.5 before:bg-slate-800">
          {events.length === 0 ? (
            <div className="py-12 text-center text-slate-500 text-sm">
              No authorized healthcare events found for this filter scope.
            </div>
          ) : (
            events.map((evt) => {
              const badge = getEventBadge(evt.eventType);
              const Icon = badge.icon;
              return (
                <div key={evt.id} className="relative pl-10 group">
                  {/* Timeline Dot */}
                  <div className="absolute left-2.5 top-3.5 -translate-x-1/2 w-3 h-3 rounded-full bg-slate-700 group-hover:bg-emerald-400 transition-colors ring-4 ring-slate-900" />

                  {/* Card Container */}
                  <div className="bg-slate-800/50 border border-slate-700/50 hover:border-slate-600 rounded-xl p-4 transition-all duration-200 hover:shadow-xl hover:shadow-emerald-500/5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border ${badge.color}`}>
                          <Icon className="w-3.5 h-3.5" />
                          {badge.label}
                        </span>
                        <span className="text-xs text-slate-400">
                          {new Date(evt.eventDate).toLocaleDateString(undefined, {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <span className="text-[10px] uppercase font-mono tracking-wider px-2 py-0.5 rounded bg-slate-900 text-slate-400 border border-slate-800">
                        Scope: {evt.authorizedScope}
                      </span>
                    </div>

                    <div>
                      <h4 className="text-base font-semibold text-white group-hover:text-emerald-400 transition-colors">
                        {evt.title}
                      </h4>
                      <p className="text-sm text-slate-300 mt-1 leading-relaxed">{evt.summary}</p>
                    </div>

                    {(evt.hospitalName || evt.doctorName) && (
                      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400 pt-2 border-t border-slate-800/60">
                        {evt.hospitalName && <span>Hospital: <strong className="text-slate-200">{evt.hospitalName}</strong></span>}
                        {evt.doctorName && <span>Doctor: <strong className="text-slate-200">{evt.doctorName}</strong></span>}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
