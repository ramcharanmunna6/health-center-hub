'use client';

import React, { useState, useEffect } from 'react';
import { apiRequest } from '../../lib/api';
import { Users, PhoneCall, Play, CheckCircle, Clock } from 'lucide-react';

export const DoctorQueueView: React.FC = () => {
  const [queues, setQueues] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    fetchQueue();
  }, []);

  const fetchQueue = async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/api/v1/queues');
      setQueues(data || []);
    } catch (err) {
      console.error('Failed to load doctor queue', err);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStatus = async (queueId: string, status: string) => {
    setUpdatingId(queueId);
    try {
      await apiRequest(`/api/v1/queues/${queueId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await fetchQueue();
    } catch (err) {
      console.error(`Failed to update queue status to ${status}`, err);
    } finally {
      setUpdatingId(null);
    }
  };

  if (loading) {
    return (
      <div className="p-6 text-center text-slate-500 flex items-center justify-center gap-2">
        <span className="inline-block w-4 h-4 border-2 border-teal-500 border-t-transparent rounded-full animate-spin"></span>
        Loading Patient Queue...
      </div>
    );
  }

  const waitingList = queues.filter((q) => q.status === 'WAITING');
  const calledList = queues.filter((q) => q.status === 'CALLED' || q.status === 'IN_SERVICE');
  const completedList = queues.filter((q) => q.status === 'COMPLETED');

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-bold text-slate-900 text-lg">Today's Patient Queue</h2>
          <p className="text-xs text-slate-500">Call waiting patients in order of arrival and priority.</p>
        </div>
        <button
          type="button"
          onClick={fetchQueue}
          className="text-xs px-3 py-1.5 rounded-lg border border-slate-300 font-semibold text-slate-700 hover:bg-slate-50"
        >
          Refresh Queue
        </button>
      </div>

      {/* Queue Summary Chips */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl text-amber-900">
          <span className="text-xs font-bold uppercase tracking-wider block">Waiting</span>
          <span className="text-2xl font-black">{waitingList.length}</span>
        </div>
        <div className="bg-purple-50 border border-purple-200 p-4 rounded-xl text-purple-900">
          <span className="text-xs font-bold uppercase tracking-wider block">Called / In Service</span>
          <span className="text-2xl font-black">{calledList.length}</span>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-xl text-emerald-900">
          <span className="text-xs font-bold uppercase tracking-wider block">Completed</span>
          <span className="text-2xl font-black">{completedList.length}</span>
        </div>
      </div>

      {/* Active Patients Queue Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 font-bold text-xs text-slate-700 uppercase tracking-wider">
          Active Patient Tokens
        </div>

        {queues.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-sm">
            No active queue entries found for today.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {queues.map((item) => (
              <div key={item.id} className="p-4 flex items-center justify-between hover:bg-slate-50/60">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-black text-lg text-slate-900">{item.tokenNumber}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        item.priority === 'EMERGENCY'
                          ? 'bg-red-100 text-red-800 border border-red-200 animate-pulse'
                          : item.priority === 'PRIORITY'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {item.priority}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        item.status === 'CALLED'
                          ? 'bg-purple-100 text-purple-800'
                          : item.status === 'IN_SERVICE'
                          ? 'bg-blue-100 text-blue-800'
                          : item.status === 'COMPLETED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Patient: <strong>{item.patient?.fullName || 'Anonymous Token'}</strong> • Arrived:{' '}
                    {new Date(item.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {item.status === 'WAITING' && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(item.id, 'CALLED')}
                      disabled={updatingId === item.id}
                      className="px-3 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs transition-all shadow-sm flex items-center gap-1"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      Call Patient
                    </button>
                  )}

                  {item.status === 'CALLED' && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(item.id, 'IN_SERVICE')}
                      disabled={updatingId === item.id}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition-all shadow-sm flex items-center gap-1"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Start Service
                    </button>
                  )}

                  {item.status === 'IN_SERVICE' && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(item.id, 'COMPLETED')}
                      disabled={updatingId === item.id}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-all shadow-sm flex items-center gap-1"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      Complete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
