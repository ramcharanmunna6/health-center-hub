'use client';

import React from 'react';

export type VoiceStateUI =
  | 'IDLE'
  | 'LISTENING'
  | 'PROCESSING'
  | 'CONFIRMATION_REQUIRED'
  | 'EXECUTING'
  | 'RESPONDING'
  | 'ERROR'
  | 'UNSUPPORTED';

interface VoiceButtonProps {
  state: VoiceStateUI;
  onClick: () => void;
  ariaLabel?: string;
}

export const VoiceButton: React.FC<VoiceButtonProps> = ({
  state,
  onClick,
  ariaLabel = 'Speak to Health Hub Voice Assistant',
}) => {
  const getButtonStyles = () => {
    switch (state) {
      case 'LISTENING':
        return 'bg-red-600 text-white animate-pulse shadow-lg ring-4 ring-red-300';
      case 'PROCESSING':
        return 'bg-amber-600 text-white animate-bounce shadow-md';
      case 'CONFIRMATION_REQUIRED':
        return 'bg-purple-600 text-white ring-4 ring-purple-300 shadow-xl';
      case 'EXECUTING':
        return 'bg-emerald-600 text-white shadow-md';
      case 'ERROR':
        return 'bg-gray-700 text-red-300 border border-red-500 shadow-md';
      default:
        return 'bg-teal-600 text-white hover:bg-teal-700 shadow-md hover:shadow-lg';
    }
  };

  const getStatusText = () => {
    switch (state) {
      case 'LISTENING':
        return 'Listening...';
      case 'PROCESSING':
        return 'Understanding...';
      case 'CONFIRMATION_REQUIRED':
        return 'Confirmation Required';
      case 'EXECUTING':
        return 'Executing...';
      case 'RESPONDING':
        return 'Speaking...';
      case 'ERROR':
        return 'Error';
      default:
        return 'Speak to Health Hub';
    }
  };

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-semibold transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 ${getButtonStyles()}`}
    >
      <svg
        className={`w-5 h-5 ${state === 'LISTENING' ? 'animate-pulse' : ''}`}
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2"
          d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
        ></path>
      </svg>
      <span>{getStatusText()}</span>
    </button>
  );
};
