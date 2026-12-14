'use client';

import React, { useState, useEffect } from 'react';
import { Eye, Type, Lock, Volume2, ShieldAlert } from 'lucide-react';
import { PrivacyModeManager } from '../../lib/privacyMode';
import { speakToScreenReader } from '../../lib/accessibility';

interface AccessibilityToolbarProps {
  onLowLiteracyToggle?: (enabled: boolean) => void;
  isLowLiteracy?: boolean;
}

export const AccessibilityToolbar: React.FC<AccessibilityToolbarProps> = ({
  onLowLiteracyToggle,
  isLowLiteracy = false,
}) => {
  const [highContrast, setHighContrast] = useState<boolean>(false);
  const [fontSize, setFontSize] = useState<'normal' | 'large' | 'xlarge'>('normal');
  const [privacyMode, setPrivacyMode] = useState<boolean>(false);

  useEffect(() => {
    setPrivacyMode(PrivacyModeManager.isPrivacyModeEnabled());
  }, []);

  const toggleHighContrast = () => {
    const next = !highContrast;
    setHighContrast(next);
    if (next) {
      document.documentElement.classList.add('high-contrast-mode');
      speakToScreenReader('High contrast mode enabled');
    } else {
      document.documentElement.classList.remove('high-contrast-mode');
      speakToScreenReader('High contrast mode disabled');
    }
  };

  const cycleFontSize = () => {
    if (fontSize === 'normal') {
      setFontSize('large');
      document.documentElement.style.fontSize = '18px';
      speakToScreenReader('Font size set to large');
    } else if (fontSize === 'large') {
      setFontSize('xlarge');
      document.documentElement.style.fontSize = '20px';
      speakToScreenReader('Font size set to extra large');
    } else {
      setFontSize('normal');
      document.documentElement.style.fontSize = '16px';
      speakToScreenReader('Font size reset to normal');
    }
  };

  const togglePrivacy = () => {
    const next = !privacyMode;
    setPrivacyMode(next);
    PrivacyModeManager.setPrivacyMode(next);
  };

  return (
    <aside
      aria-label="Accessibility Toolbar"
      className="bg-slate-50 text-slate-700 border-b border-slate-200 px-4 py-1.5 text-xs"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center space-x-2 font-medium text-slate-600">
          <Eye className="w-3.5 h-3.5 text-emerald-700" />
          <span>Accessibility & Privacy</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* High Contrast Toggle */}
          <button
            type="button"
            onClick={toggleHighContrast}
            aria-pressed={highContrast}
            aria-label="Toggle High Contrast Mode"
            className={`min-h-[44px] min-w-[44px] px-2.5 py-1 rounded-md border font-medium flex items-center space-x-1.5 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-400 ${
              highContrast
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Contrast</span>
          </button>

          {/* Font Size Cycle */}
          <button
            type="button"
            onClick={cycleFontSize}
            aria-label={`Change font size (currently ${fontSize})`}
            className="min-h-[44px] min-w-[44px] px-2.5 py-1 rounded-md bg-white text-slate-700 border border-slate-200 font-medium flex items-center space-x-1.5 hover:bg-slate-100 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-400"
          >
            <Type className="w-3.5 h-3.5" />
            <span className="capitalize">Text: {fontSize}</span>
          </button>

          {/* Privacy Mode Toggle */}
          <button
            type="button"
            onClick={togglePrivacy}
            aria-pressed={privacyMode}
            aria-label="Toggle Privacy Mode"
            className={`min-h-[44px] min-w-[44px] px-2.5 py-1 rounded-md border font-medium flex items-center space-x-1.5 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-400 ${
              privacyMode
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Privacy: {privacyMode ? 'ON' : 'OFF'}</span>
          </button>

          {/* Low Literacy Mode Toggle */}
          {onLowLiteracyToggle && (
            <button
              type="button"
              onClick={() => onLowLiteracyToggle(!isLowLiteracy)}
              aria-pressed={isLowLiteracy}
              aria-label="Toggle Easy View Low Literacy Mode"
              className={`min-h-[44px] min-w-[44px] px-2.5 py-1 rounded-md border font-medium flex items-center space-x-1.5 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-400 ${
                isLowLiteracy
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Easy View</span>
            </button>
          )}

          {/* Announce Screen Reader Test */}
          <button
            type="button"
            onClick={() => speakToScreenReader('Accessibility toolbar active. All accessibility features enabled.')}
            aria-label="Test screen reader speech announcement"
            className="min-h-[44px] min-w-[44px] px-2.5 py-1 rounded-md bg-white text-slate-600 border border-slate-200 hover:bg-slate-100 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-400"
            title="Screen Reader Test"
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
};
