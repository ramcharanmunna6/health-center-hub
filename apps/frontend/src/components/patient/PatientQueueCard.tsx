'use client';

import React, { useState, useEffect } from 'react';
import { apiRequest } from '../../lib/api';
import { Ticket, Clock, Users, CheckCircle2, AlertCircle } from 'lucide-react';

interface PatientQueueCardProps {
  appointmentId: string;
  departmentName?: string;
  doctorName?: string;
  initialStatus?: string;
  onCheckedIn?: () => void;
}

export const PatientQueueCard: React.FC<PatientQueueCardProps> = ({
  appointmentId,
  departmentName,
  doctorName,
  initialStatus = 'SCHEDULED',
  onCheckedIn,
}) => {
  const [tokenInfo, setTokenInfo] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isCheckedIn, setIsCheckedIn] = useState(initialStatus === 'CHECKED_IN');

  useEffect(() => {
    if (isCheckedIn) {
      fetchTokenDetails();
    }
  }, [isCheckedIn]);

  const fetchTokenDetails = async () => {
    try {
      const data = await apiRequest(`/api/v1/queues/token/${appointmentId}`);
      setTokenInfo(data);
    } catch (err: any) {
      console.error('Failed to fetch patient queue token details', err);
    }
  };

  const handleCheckIn = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest('/api/v1/queues/check-in', {
        method: 'POST',
        body: JSON.stringify({ appointmentId }),
      });
      setIsCheckedIn(true);
      setTokenInfo({
        tokenNumber: res.tokenNumber,
        status: res.status,
        peopleAhead: 0,
        estimatedWaitMinutes: res.estimatedWaitMinutes,
      });
      if (onCheckedIn) onCheckedIn();
    } catch (err: any) {
      setError(err.message || 'Failed to check in');
    } finally {
      setLoading(false);
    }
  };

  if (!isCheckedIn) {
    return (
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
        <div>
          <span className="text-xs font-bold text-teal-600 uppercase tracking-wider block">
            {departmentName || 'General Consultation'}
          </span>
          <h4 className="font-bold text-slate-900 text-sm">
            {doctorName ? `Dr. ${doctorName}` : 'Appointment'}
          </h4>
          <span className="text-xs text-slate-400">Arrived at hospital? Check in to join queue.</span>
        </div>
        <button
          type="button"
          onClick={handleCheckIn}
          disabled={loading}
          className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs transition-all shadow-md focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 flex items-center gap-1.5"
        >
          {loading ? (
            <span className="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
          ) : (
            'Check In Now'
          )}
        </button>
        {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
      </div>
    );
  }

  return (
    <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-white p-5 rounded-2xl shadow-xl border border-slate-700 space-y-4">
      <div className="flex items-center justify-between border-b border-slate-700/80 pb-3">
        <div className="flex items-center gap-2">
          <Ticket className="w-5 h-5 text-teal-400" />
          <span className="text-xs font-bold text-teal-300 uppercase tracking-wider">Queue Token</span>
        </div>
        <span
          className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
            tokenInfo?.status === 'CALLED'
              ? 'bg-purple-500 text-white animate-pulse'
              : tokenInfo?.status === 'IN_SERVICE'
              ? 'bg-blue-500 text-white'
              : 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
          }`}
        >
          {tokenInfo?.status || 'WAITING'}
        </span>
      </div>

      <div className="flex items-center justify-between">
        <div>
          <span className="text-xs text-slate-400 block font-medium">Your Token Number</span>
          <span className="text-4xl font-black text-white font-mono tracking-tight">
            {tokenInfo?.tokenNumber || '---'}
          </span>
        </div>

        <div className="text-right space-y-1">
          <div className="flex items-center gap-1 text-slate-300 text-xs justify-end">
            <Users className="w-3.5 h-3.5 text-amber-400" />
            <span>People Ahead: <strong>{tokenInfo?.peopleAhead ?? 0}</strong></span>
          </div>
          <div className="flex items-center gap-1 text-slate-300 text-xs justify-end">
            <Clock className="w-3.5 h-3.5 text-teal-400" />
            <span>Est. Wait: <strong>~{tokenInfo?.estimatedWaitMinutes ?? 15} min</strong></span>
          </div>
        </div>
      </div>

      {tokenInfo?.status === 'CALLED' && (
        <div className="bg-purple-950/80 text-purple-200 p-3 rounded-xl border border-purple-800 text-xs flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-purple-400 shrink-0" />
          <span>Your token is called! Please proceed to the doctor office.</span>
        </div>
      )}
    </div>
  );
};
