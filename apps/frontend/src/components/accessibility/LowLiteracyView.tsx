'use client';

import React from 'react';
import { useRouter } from 'next/navigation';

interface LowLiteracyViewProps {
  userRole?: string;
  onSpeakLabel?: (text: string) => void;
}

export const LowLiteracyView: React.FC<LowLiteracyViewProps> = ({
  userRole = 'patient',
  onSpeakLabel,
}) => {
  const router = useRouter();

  const handleNav = (target: string, label: string) => {
    if (onSpeakLabel) {
      onSpeakLabel(label);
    }
    router.push(target);
  };

  const navItems = [
    {
      id: 'appointments',
      title: 'Appointments',
      nativeTitle: 'ఆపాయింట్‌మెంట్లు / अपॉइंटमेंट',
      icon: '📅',
      color: 'bg-emerald-600 hover:bg-emerald-700 text-white',
      target: `/dashboard/${userRole.toLowerCase()}?tab=appointments`,
    },
    {
      id: 'prescriptions',
      title: 'Prescriptions & Medicines',
      nativeTitle: 'మందుల జాబితా / दवाइयां',
      icon: '💊',
      color: 'bg-blue-600 hover:bg-blue-700 text-white',
      target: `/dashboard/${userRole.toLowerCase()}?tab=prescriptions`,
    },
    {
      id: 'records',
      title: 'Health Records',
      nativeTitle: 'ఆరోగ్య నివేదికలు / मेडिकल रिकॉर्ड',
      icon: '📋',
      color: 'bg-purple-600 hover:bg-purple-700 text-white',
      target: `/dashboard/${userRole.toLowerCase()}?tab=records`,
    },
    {
      id: 'locker',
      title: 'My Documents',
      nativeTitle: 'నా పత్రాలు / दस्तावेज',
      icon: '📁',
      color: 'bg-amber-600 hover:bg-amber-700 text-white',
      target: `/dashboard/${userRole.toLowerCase()}?tab=documents`,
    },
    {
      id: 'emergency',
      title: 'Emergency Contact',
      nativeTitle: 'అత్యవసరం / आपातकालीन',
      icon: '🚨',
      color: 'bg-red-600 hover:bg-red-700 text-white',
      target: `/dashboard/${userRole.toLowerCase()}?tab=emergency`,
    },
    {
      id: 'help',
      title: 'Voice Help',
      nativeTitle: 'వాయిస్ సహాయం / आवाज सहायता',
      icon: '🎙',
      color: 'bg-teal-600 hover:bg-teal-700 text-white',
      target: `#voice-help`,
    },
  ];

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="bg-slate-900 text-white p-6 rounded-2xl shadow-xl flex items-center justify-between border border-slate-800">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-teal-400">
            Easy Accessibility Mode
          </h1>
          <p className="text-slate-300 text-sm mt-1 font-medium">
            Large buttons, clear icons, and spoken audio labels for hands-free healthcare navigation.
          </p>
        </div>
        <span className="text-4xl">♿</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => handleNav(item.target, item.title)}
            aria-label={`${item.title} - ${item.nativeTitle}`}
            className={`p-6 rounded-2xl flex flex-col items-center justify-center text-center space-y-3 font-bold transition-all transform hover:scale-105 active:scale-95 shadow-lg border border-white/10 min-h-[160px] cursor-pointer focus:outline-none focus:ring-4 focus:ring-teal-400 ${item.color}`}
          >
            <span className="text-5xl">{item.icon}</span>
            <div className="space-y-1">
              <span className="text-xl block font-extrabold">{item.title}</span>
              <span className="text-xs block opacity-90 font-normal">{item.nativeTitle}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
