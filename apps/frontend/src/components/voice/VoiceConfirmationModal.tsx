'use client';

import React from 'react';

interface VoiceConfirmationModalProps {
  isOpen: boolean;
  actionName: string;
  promptMessage: string;
  details?: Record<string, any>;
  onConfirm: () => void;
  onCancel: () => void;
  isLoading?: boolean;
}

export const VoiceConfirmationModal: React.FC<VoiceConfirmationModalProps> = ({
  isOpen,
  actionName,
  promptMessage,
  details,
  onConfirm,
  onCancel,
  isLoading = false,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-4 animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-5 border border-slate-200 text-slate-800">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-3">
          <div className="w-10 h-10 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-lg">
            🎙
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base">Confirm Voice Action</h3>
            <span className="text-xs text-purple-700 font-semibold uppercase tracking-wider">
              {actionName}
            </span>
          </div>
        </div>

        <p className="text-slate-700 font-medium text-base leading-relaxed bg-purple-50/60 p-3.5 rounded-xl border border-purple-100">
          "{promptMessage}"
        </p>

        {details && Object.keys(details).length > 0 && (
          <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs space-y-1">
            <span className="font-semibold text-slate-500 uppercase tracking-wider block mb-1">
              Action Details:
            </span>
            {Object.entries(details).map(([key, val]) => (
              <div key={key} className="flex justify-between py-0.5">
                <span className="text-slate-500">{key}:</span>
                <span className="font-mono text-slate-800 font-medium">{String(val)}</span>
              </div>
            ))}
          </div>
        )}

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors focus:outline-none focus:ring-2 focus:ring-slate-400"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className="flex-1 py-2.5 px-4 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold transition-all shadow-md hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2 flex items-center justify-center gap-2"
          >
            {isLoading ? (
              <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
            ) : (
              'Confirm Action'
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
