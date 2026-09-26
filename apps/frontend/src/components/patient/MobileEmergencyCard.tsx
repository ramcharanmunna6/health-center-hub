'use client';

import React from 'react';
import { ShieldAlert, PhoneCall, AlertTriangle, Lock } from 'lucide-react';
import { useOffline } from '../../context/OfflineContext';

interface EmergencyContact {
  name: string;
  relationship: string;
  phone: string;
}

interface MobileEmergencyCardProps {
  patientName?: string;
  bloodGroup?: string;
  allergies?: string[];
  emergencyContacts?: EmergencyContact[];
}

export const MobileEmergencyCard: React.FC<MobileEmergencyCardProps> = ({
  patientName = 'Patient (Active Session)',
  bloodGroup = 'O positive',
  allergies = ['Penicillin'],
  emergencyContacts = [
    { name: 'Primary Guardian / Caregiver', relationship: 'Caregiver', phone: '+1 (555) 019-2831' },
  ],
}) => {
  const { isOffline } = useOffline();

  return (
    <section
      aria-label="Offline Mobile Emergency Card"
      className="bg-slate-900 text-slate-100 p-5 rounded-2xl border border-red-500/30 shadow-xl max-w-lg mx-auto space-y-4"
    >
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <div className="flex items-center space-x-2">
          <div className="w-9 h-9 rounded-xl bg-red-600 flex items-center justify-center text-white shadow-md">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-red-400">Emergency Medical Card</h2>
            <span className="text-[10px] text-slate-400 font-medium block">
              Advisory Offline Card • Scope M3 Policy
            </span>
          </div>
        </div>
        {isOffline && (
          <span className="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-1 rounded border border-amber-500/30 font-semibold">
            Offline Mode
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700/60">
          <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">Patient Name</span>
          <span className="font-extrabold text-slate-200 mt-0.5 block">{patientName}</span>
        </div>

        <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700/60">
          <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">Blood Group</span>
          <span className="font-extrabold text-red-400 mt-0.5 block text-sm">{bloodGroup}</span>
        </div>
      </div>

      {/* Allergies Summary */}
      <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700/60 text-xs">
        <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold flex items-center space-x-1">
          <AlertTriangle className="w-3 h-3 text-amber-400" />
          <span>Known Critical Allergies</span>
        </span>
        <div className="flex flex-wrap gap-1.5 mt-2">
          {allergies.map((allergy, idx) => (
            <span
              key={idx}
              className="bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded text-[11px] font-semibold border border-amber-500/30"
            >
              {allergy}
            </span>
          ))}
        </div>
      </div>

      {/* Primary Emergency Contact */}
      <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700/60 text-xs space-y-2">
        <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold block">
          Primary Emergency Contact
        </span>
        {emergencyContacts.map((contact, idx) => (
          <div key={idx} className="flex items-center justify-between pt-1">
            <div>
              <span className="font-bold text-slate-200 block">{contact.name}</span>
              <span className="text-[10px] text-slate-400">{contact.relationship}</span>
            </div>
            <a
              href={`tel:${contact.phone}`}
              className="min-h-[44px] min-w-[44px] px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl flex items-center space-x-1.5 text-xs transition-colors"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Call</span>
            </a>
          </div>
        ))}
      </div>

      {/* Explicit Safety & Privacy Disclaimer */}
      <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex items-start space-x-2 text-[11px] text-slate-400">
        <Lock className="w-4 h-4 text-teal-400 flex-shrink-0 mt-0.5" />
        <p className="leading-snug">
          <strong className="text-slate-300">Safety Notice:</strong> Full medical history, active prescriptions, and detailed clinical notes are restricted and require live server authentication.
        </p>
      </div>
    </section>
  );
};
