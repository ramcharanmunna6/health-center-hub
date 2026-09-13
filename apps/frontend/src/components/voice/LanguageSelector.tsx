'use client';

import React from 'react';

export type SupportedLang = 'en' | 'hi' | 'te';

interface LanguageSelectorProps {
  currentLanguage: SupportedLang;
  onLanguageChange: (lang: SupportedLang) => void;
}

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  currentLanguage,
  onLanguageChange,
}) => {
  const languages: { code: SupportedLang; label: string; nativeLabel: string }[] = [
    { code: 'en', label: 'English', nativeLabel: 'English' },
    { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
    { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు' },
  ];

  return (
    <div className="inline-flex rounded-lg bg-slate-800 p-1 border border-slate-700 shadow-inner">
      {languages.map((lang) => {
        const isActive = currentLanguage === lang.code;
        return (
          <button
            key={lang.code}
            type="button"
            onClick={() => onLanguageChange(lang.code)}
            aria-pressed={isActive}
            className={`px-3 py-1 rounded-md text-xs font-semibold transition-all duration-150 ${
              isActive
                ? 'bg-teal-600 text-white shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-slate-700/60'
            }`}
          >
            {lang.nativeLabel}
          </button>
        );
      })}
    </div>
  );
};
