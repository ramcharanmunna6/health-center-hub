'use client';

import React, { useState, useEffect, useRef } from 'react';
import { VoiceButton, VoiceStateUI } from './VoiceButton';
import { VoiceTranscript } from './VoiceTranscript';
import { VoiceConfirmationModal } from './VoiceConfirmationModal';
import { LanguageSelector, SupportedLang } from './LanguageSelector';
import { SpeechService } from '../../services/speech.service';
import { useRouter } from 'next/navigation';

interface VoiceAssistantProps {
  userRole?: string;
  token?: string;
}

export const VoiceAssistant: React.FC<VoiceAssistantProps> = ({
  userRole = 'PATIENT',
  token,
}) => {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [state, setState] = useState<VoiceStateUI>('IDLE');
  const [language, setLanguage] = useState<SupportedLang>('en');
  const [privacyMode, setPrivacyMode] = useState(true);
  const [useDemoFallback, setUseDemoFallback] = useState(false);

  const [transcript, setTranscript] = useState('');
  const [intent, setIntent] = useState<string | undefined>();
  const [displayText, setDisplayText] = useState<string | undefined>();
  const [spokenResponse, setSpokenResponse] = useState<string | undefined>();
  const [error, setError] = useState<string | undefined>();

  // Confirmation State
  const [isConfirmationOpen, setIsConfirmationOpen] = useState(false);
  const [confirmationToken, setConfirmationToken] = useState<string | null>(null);
  const [confirmationDetails, setConfirmationDetails] = useState<any>(null);
  const [isExecutingConfirm, setIsExecutingConfirm] = useState(false);

  const speechServiceRef = useRef<SpeechService | null>(null);

  useEffect(() => {
    speechServiceRef.current = new SpeechService();
    if (!speechServiceRef.current.isSupported()) {
      setUseDemoFallback(true);
    }
  }, []);

  const handleLanguageChange = (lang: SupportedLang) => {
    setLanguage(lang);
    if (speechServiceRef.current) {
      speechServiceRef.current.setLanguage(lang);
    }
  };

  const handleTogglePrivacyMode = () => {
    const next = !privacyMode;
    setPrivacyMode(next);
    if (speechServiceRef.current) {
      speechServiceRef.current.setPrivacyMode(next);
    }
  };

  const startListening = () => {
    setError(undefined);
    setTranscript('');
    setIntent(undefined);
    setDisplayText(undefined);
    setSpokenResponse(undefined);

    if (useDemoFallback || !speechServiceRef.current?.isSupported()) {
      // Demo speech prompt fallback
      const demoTranscript = prompt(
        'Voice Assistant (Demo Mode)\n\nEnter spoken command (e.g. "show my next appointment", "cancel my appointment", " show prescriptions"):',
        'show my next appointment',
      );

      if (demoTranscript) {
        setTranscript(demoTranscript);
        processTranscript(demoTranscript);
      }
      return;
    }

    setState('LISTENING');
    speechServiceRef.current.startListening(
      (text, isFinal) => {
        setTranscript(text);
        if (isFinal) {
          processTranscript(text);
        }
      },
      (errText) => {
        setState('ERROR');
        setError(errText);
      },
      () => {
        if (state === 'LISTENING') {
          setState('IDLE');
        }
      },
    );
  };

  const processTranscript = async (rawTranscript: string) => {
    setState('PROCESSING');

    try {
      const response = await fetch('/api/v1/voice/command', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          transcript: rawTranscript,
          language,
          useDemoProvider: useDemoFallback,
        }),
      });

      if (!response.ok) {
        const errJson = await response.json();
        throw new Error(errJson.message || 'Voice command failed');
      }

      const data = await response.json();
      setIntent(data.intent);
      setDisplayText(data.displayText);
      setSpokenResponse(data.spokenResponse);

      if (data.navigationTarget) {
        router.push(data.navigationTarget);
      }

      if (data.requiresConfirmation && data.confirmationToken) {
        setState('CONFIRMATION_REQUIRED');
        setConfirmationToken(data.confirmationToken);
        setConfirmationDetails(data.confirmationDetails);
        setIsConfirmationOpen(true);
      } else {
        setState('RESPONDING');
        if (data.spokenResponse && speechServiceRef.current) {
          speechServiceRef.current.speak(data.spokenResponse, false, language);
        }
      }
    } catch (err: any) {
      setState('ERROR');
      setError(err.message || 'Failed to process voice command');
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmationToken) return;

    setIsExecutingConfirm(true);
    setState('EXECUTING');

    try {
      const response = await fetch('/api/v1/voice/confirm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ confirmationToken }),
      });

      if (!response.ok) {
        const errJson = await response.json();
        throw new Error(errJson.message || 'Action confirmation failed');
      }

      const data = await response.json();
      setDisplayText(data.displayText);
      setSpokenResponse(data.spokenResponse);
      setState('RESPONDING');
      setIsConfirmationOpen(false);

      if (data.spokenResponse && speechServiceRef.current) {
        speechServiceRef.current.speak(data.spokenResponse, false, language);
      }
    } catch (err: any) {
      setState('ERROR');
      setError(err.message || 'Action confirmation failed');
    } finally {
      setIsExecutingConfirm(false);
    }
  };

  return (
    <>
      {/* Floating Microphone Trigger */}
      <div className="fixed bottom-6 right-6 z-40">
        <VoiceButton state={state} onClick={() => setIsOpen(!isOpen)} />
      </div>

      {/* Slide-out Voice Drawer */}
      {isOpen && (
        <div className="fixed bottom-20 right-6 z-40 w-96 max-w-[calc(100vw-3rem)] bg-slate-900 text-white rounded-2xl shadow-2xl border border-slate-800 p-5 space-y-4 animate-slideUp">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <span className="text-xl">🎙</span>
              <h2 className="font-bold text-white text-base">Health Hub Voice Assistant</h2>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-slate-400 hover:text-white p-1 rounded-lg transition-colors text-sm"
              aria-label="Close Voice Assistant"
            >
              ✕
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <LanguageSelector currentLanguage={language} onLanguageChange={handleLanguageChange} />

            <button
              type="button"
              onClick={handleTogglePrivacyMode}
              className={`text-xs px-2.5 py-1 rounded-md font-semibold border transition-all ${
                privacyMode
                  ? 'bg-emerald-950 text-emerald-300 border-emerald-800'
                  : 'bg-slate-800 text-slate-400 border-slate-700'
              }`}
              title="Privacy Mode: Ask before speaking sensitive health info aloud"
            >
              {privacyMode ? '🔒 Privacy On' : '🔓 Privacy Off'}
            </button>
          </div>

          <div className="flex justify-center py-2">
            <VoiceButton state={state} onClick={startListening} />
          </div>

          <VoiceTranscript
            transcript={transcript}
            intent={intent}
            displayText={displayText}
            spokenResponse={spokenResponse}
            error={error}
          />
        </div>
      )}

      {/* Sensitive Action Confirmation Modal */}
      <VoiceConfirmationModal
        isOpen={isConfirmationOpen}
        actionName={confirmationDetails?.action || 'Action'}
        promptMessage={confirmationDetails?.prompt || 'Are you sure you want to execute this action?'}
        details={confirmationDetails?.details}
        onConfirm={handleConfirmAction}
        onCancel={() => {
          setIsConfirmationOpen(false);
          setState('IDLE');
        }}
        isLoading={isExecutingConfirm}
      />
    </>
  );
};
