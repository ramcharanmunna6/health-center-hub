'use client';

import React from 'react';

interface VoiceTranscriptProps {
  transcript: string;
  intent?: string;
  spokenResponse?: string;
  displayText?: string;
  error?: string;
}

export const VoiceTranscript: React.FC<VoiceTranscriptProps> = ({
  transcript,
  intent,
  spokenResponse,
  displayText,
  error,
}) => {
  if (!transcript && !displayText && !error) return null;

  return (
    <div className="bg-slate-900 text-slate-100 p-4 rounded-xl shadow-inner border border-slate-800 space-y-3 font-sans text-sm">
      {transcript && (
        <div className="space-y-1">
          <span className="text-xs uppercase tracking-wider text-teal-400 font-bold">You Said:</span>
          <p className="text-slate-200 bg-slate-800/70 p-2.5 rounded-lg border border-slate-700/60 font-medium">
            "{transcript}"
          </p>
        </div>
      )}

      {intent && (
        <div className="flex items-center justify-between text-xs text-slate-400 border-t border-slate-800 pt-2">
          <span>Detected Intent:</span>
          <span className="bg-teal-950 text-teal-300 px-2 py-0.5 rounded font-mono font-semibold">
            {intent}
          </span>
        </div>
      )}

      {(displayText || spokenResponse) && (
        <div className="space-y-1 border-t border-slate-800 pt-2">
          <span className="text-xs uppercase tracking-wider text-blue-400 font-bold">Health Hub:</span>
          <p className="text-slate-100 bg-slate-800/90 p-2.5 rounded-lg border border-slate-700 font-normal">
            {displayText || spokenResponse}
          </p>
        </div>
      )}

      {error && (
        <div className="bg-red-950/80 text-red-300 p-2.5 rounded-lg border border-red-800/60 text-xs">
          <strong>Error:</strong> {error}
        </div>
      )}
    </div>
  );
};
