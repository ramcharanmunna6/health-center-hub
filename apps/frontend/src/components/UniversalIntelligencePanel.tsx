'use client';

import React, { useState } from 'react';
import { apiRequest } from '../lib/api';
import {
  Sparkles,
  Mic,
  Volume2,
  ShieldCheck,
  Globe,
  EyeOff,
  BookOpen,
  HelpCircle,
  AlertCircle,
  CheckCircle2,
  Send,
  Loader2,
  FileText,
  Activity,
  UserCheck,
  RefreshCw,
} from 'lucide-react';

export interface UniversalIntelligencePanelProps {
  userRole?: 'PATIENT' | 'DOCTOR' | 'CAREGIVER' | 'HOSPITAL_STAFF' | 'HOSPITAL_ADMIN' | 'SYSTEM_ADMIN';
  patientId?: string;
  hospitalId?: string;
}

export const UniversalIntelligencePanel: React.FC<UniversalIntelligencePanelProps> = ({
  userRole = 'PATIENT',
  patientId,
  hospitalId,
}) => {
  const [activeDomain, setActiveDomain] = useState<
    'PATIENT' | 'CLINICAL' | 'HOSPITAL_OPERATIONS' | 'INTEROPERABILITY' | 'GOVERNANCE' | 'GENERAL_NAVIGATION'
  >(userRole === 'DOCTOR' ? 'CLINICAL' : userRole === 'HOSPITAL_STAFF' || userRole === 'HOSPITAL_ADMIN' ? 'HOSPITAL_OPERATIONS' : 'PATIENT');

  const [prompt, setPrompt] = useState('');
  const [language, setLanguage] = useState<'en' | 'hi' | 'te'>('en');
  const [lowLiteracyMode, setLowLiteracyMode] = useState(false);
  const [privacyMode, setPrivacyMode] = useState(false);

  // Voice Recording State
  const [isListening, setIsListening] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');

  // Results State
  const [loading, setLoading] = useState(false);
  const [aiResponse, setAiResponse] = useState<any>(null);
  const [voiceResponse, setVoiceResponse] = useState<any>(null);
  const [error, setError] = useState('');

  const handleProcessAiQuery = async (queryPrompt?: string) => {
    const textToSubmit = queryPrompt || prompt;
    if (!textToSubmit.trim()) return;

    setLoading(true);
    setError('');
    setAiResponse(null);

    try {
      const data = await apiRequest('/v1/ai/orchestrated', {
        method: 'POST',
        body: JSON.stringify({
          domain: activeDomain,
          prompt: textToSubmit,
          patientId,
          hospitalId,
          language,
          lowLiteracyMode,
          privacyMode,
        }),
      });

      setAiResponse(data);
    } catch (err: any) {
      setError(err.message || 'AI assistant request failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSimulateVoiceCommand = async () => {
    const textToSubmit = prompt || (language === 'hi' ? 'मेरी दवाइयां दिखाएं' : language === 'te' ? 'నా ఔషధాలు చూడండి' : 'Show my medications');
    setIsListening(true);
    setLoading(true);
    setError('');
    setVoiceResponse(null);

    setTimeout(async () => {
      setIsListening(false);
      try {
        const data = await apiRequest('/v1/voice/command', {
          method: 'POST',
          body: JSON.stringify({
            transcript: textToSubmit,
            language,
            useDemoProvider: true,
            privacyMode,
          }),
        });
        setVoiceResponse(data);
        setVoiceTranscript(textToSubmit);
      } catch (err: any) {
        setError(err.message || 'Voice command parsing failed');
      } finally {
        setLoading(false);
      }
    }, 800);
  };

  const getUncertaintyBadgeClass = (level?: string) => {
    switch (level) {
      case 'HIGH_CONFIDENCE':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'MODERATE_CONFIDENCE':
        return 'bg-blue-100 text-blue-800 border-blue-300';
      case 'LOW_CONFIDENCE':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'INSUFFICIENT_DATA':
        return 'bg-red-100 text-red-800 border-red-300';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-300';
    }
  };

  return (
    <div className="w-full bg-slate-900/90 backdrop-blur-md text-white rounded-2xl border border-slate-800 p-6 shadow-2xl space-y-6">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-600/30 border border-indigo-500/40 rounded-xl text-indigo-400">
            <Sparkles className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight bg-gradient-to-r from-indigo-300 to-sky-300 bg-clip-text text-transparent">
              Universal Intelligence Hub
            </h2>
            <p className="text-xs text-slate-400">
              Role: <span className="font-semibold text-slate-200">{userRole}</span> • Secure Multilingual AI & Voice Assistant
            </p>
          </div>
        </div>

        {/* Global Controls: Language, Privacy, Low-Literacy */}
        <div className="flex items-center gap-2">
          {/* Language Selector */}
          <div className="flex items-center bg-slate-800/80 border border-slate-700 rounded-lg p-1 text-xs">
            <Globe className="w-3.5 h-3.5 text-slate-400 ml-1.5 mr-1" />
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as any)}
              className="bg-transparent text-slate-200 border-none outline-none focus:ring-0 text-xs py-1 pr-2 font-medium"
            >
              <option value="en" className="bg-slate-900 text-white">English (EN)</option>
              <option value="hi" className="bg-slate-900 text-white">हिंदी (HI)</option>
              <option value="te" className="bg-slate-900 text-white">తెలుగు (TE)</option>
            </select>
          </div>

          {/* Privacy Mode Toggle */}
          <button
            onClick={() => setPrivacyMode(!privacyMode)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              privacyMode
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-slate-200'
            }`}
            title="Suppress PHI aloud and mask patient names"
          >
            <EyeOff className="w-3.5 h-3.5" />
            <span>Privacy Mode</span>
          </button>

          {/* Low-Literacy Toggle */}
          <button
            onClick={() => setLowLiteracyMode(!lowLiteracyMode)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              lowLiteracyMode
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-slate-200'
            }`}
            title="Simplified language and large actionable layout"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Low-Literacy</span>
          </button>
        </div>
      </div>

      {/* Domain Selection Tabs */}
      <div className="flex overflow-x-auto gap-2 pb-2 scrollbar-none">
        {(
          [
            { id: 'PATIENT', label: 'Patient Companion', roles: ['PATIENT', 'CAREGIVER', 'DOCTOR'] },
            { id: 'CLINICAL', label: 'Clinical Copilot', roles: ['DOCTOR', 'CAREGIVER'] },
            { id: 'HOSPITAL_OPERATIONS', label: 'Hospital Operations', roles: ['HOSPITAL_STAFF', 'HOSPITAL_ADMIN', 'DOCTOR'] },
            { id: 'INTEROPERABILITY', label: 'Interoperability AI', roles: ['HOSPITAL_STAFF', 'HOSPITAL_ADMIN', 'DOCTOR'] },
            { id: 'GOVERNANCE', label: 'Governance AI', roles: ['HOSPITAL_ADMIN', 'SYSTEM_ADMIN'] },
            { id: 'GENERAL_NAVIGATION', label: 'Navigation', roles: ['PATIENT', 'DOCTOR', 'CAREGIVER', 'HOSPITAL_STAFF', 'HOSPITAL_ADMIN', 'SYSTEM_ADMIN'] },
          ] as const
        )
          .filter((d) => (d.roles as readonly string[]).includes(userRole))
          .map((domain) => (
            <button
              key={domain.id}
              onClick={() => setActiveDomain(domain.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all border ${
                activeDomain === domain.id
                  ? 'bg-indigo-600 text-white border-indigo-400 shadow-lg shadow-indigo-600/30'
                  : 'bg-slate-800/60 text-slate-400 border-slate-700/80 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {domain.label}
            </button>
          ))}
      </div>

      {/* Query Input & Voice Buttons */}
      <div className="space-y-3">
        <div className="relative">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleProcessAiQuery()}
            placeholder={
              language === 'hi'
                ? 'अपना प्रश्न यहां टाइप करें या आवाज का उपयोग करें...'
                : language === 'te'
                ? 'మీ ప్రశ్నను ఇక్కడ టైప్ చేయండి లేదా వాయిస్ ఉపయోగించండి...'
                : `Ask ${activeDomain.toLowerCase().replace('_', ' ')} AI assistant or enter voice command...`
            }
            className="w-full bg-slate-950/80 border border-slate-700/80 rounded-xl py-3.5 pl-4 pr-24 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
          />
          <div className="absolute right-2 top-2 flex items-center gap-1.5">
            <button
              onClick={handleSimulateVoiceCommand}
              disabled={loading}
              className={`p-2 rounded-lg border transition-colors ${
                isListening
                  ? 'bg-red-500 text-white border-red-400 animate-bounce'
                  : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700 hover:text-white'
              }`}
              title="Speak or simulate voice command"
            >
              <Mic className="w-4 h-4" />
            </button>
            <button
              onClick={() => handleProcessAiQuery()}
              disabled={loading || !prompt.trim()}
              className="p-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg border border-indigo-400/30 transition-colors"
              title="Submit AI Query"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Quick Sample Prompts */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span className="text-slate-500 font-medium">Quick Prompts:</span>
          {activeDomain === 'PATIENT' && (
            <>
              <button onClick={() => handleProcessAiQuery('Explain my health timeline')} className="px-2.5 py-1 bg-slate-800/80 hover:bg-slate-700 rounded-md text-slate-300 border border-slate-700">Timeline Summary</button>
              <button onClick={() => handleProcessAiQuery('Show my prescriptions')} className="px-2.5 py-1 bg-slate-800/80 hover:bg-slate-700 rounded-md text-slate-300 border border-slate-700">Prescriptions</button>
              <button onClick={() => handleProcessAiQuery('Show my vital trends')} className="px-2.5 py-1 bg-slate-800/80 hover:bg-slate-700 rounded-md text-slate-300 border border-slate-700">Vitals Trend</button>
            </>
          )}
          {activeDomain === 'HOSPITAL_OPERATIONS' && (
            <>
              <button onClick={() => handleProcessAiQuery('Explain department queue pressure')} className="px-2.5 py-1 bg-slate-800/80 hover:bg-slate-700 rounded-md text-slate-300 border border-slate-700">Queue Pressure</button>
              <button onClick={() => handleProcessAiQuery('Show waiting times')} className="px-2.5 py-1 bg-slate-800/80 hover:bg-slate-700 rounded-md text-slate-300 border border-slate-700">Wait Times</button>
            </>
          )}
          {activeDomain === 'INTEROPERABILITY' && (
            <>
              <button onClick={() => handleProcessAiQuery('Show exchange status and FHIR validation')} className="px-2.5 py-1 bg-slate-800/80 hover:bg-slate-700 rounded-md text-slate-300 border border-slate-700">Exchange Status</button>
              <button onClick={() => handleProcessAiQuery('Show identity match safety')} className="px-2.5 py-1 bg-slate-800/80 hover:bg-slate-700 rounded-md text-slate-300 border border-slate-700">Identity Safety</button>
            </>
          )}
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="p-4 bg-red-950/80 border border-red-700/80 rounded-xl text-red-200 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Voice Parsing Result */}
      {voiceResponse && (
        <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-xl space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-300 flex items-center gap-1.5">
              <Mic className="w-3.5 h-3.5 text-sky-400" /> Voice Command Parsed ({voiceResponse.language || 'en'})
            </span>
            <span className="px-2 py-0.5 bg-sky-950 text-sky-300 border border-sky-800 rounded text-[10px] uppercase">
              Intent: {voiceResponse.intent}
            </span>
          </div>
          <div className="text-xs text-slate-300 bg-slate-900 p-2.5 rounded border border-slate-800">
            <p><span className="text-slate-500">Spoken Response:</span> {voiceResponse.spokenResponse}</p>
            <p className="mt-1"><span className="text-slate-500">Display Text:</span> {voiceResponse.displayText}</p>
          </div>
        </div>
      )}

      {/* AI Orchestrated Response Box */}
      {aiResponse && (
        <div className="p-5 bg-slate-950/90 border border-slate-800 rounded-xl space-y-4">
          {/* Mandatory Disclaimer Tag Banner */}
          <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{aiResponse.mandatoryDisclaimer}</span>
            </div>
            <div className={`px-2.5 py-0.5 text-[10px] font-semibold border rounded-full ${getUncertaintyBadgeClass(aiResponse.uncertaintyLevel)}`}>
              {aiResponse.uncertaintyLevel || 'HIGH_CONFIDENCE'}
            </div>
          </div>

          {/* Response Text */}
          <div className="text-sm text-slate-200 leading-relaxed font-sans whitespace-pre-line bg-slate-900/60 p-4 rounded-lg border border-slate-800">
            {aiResponse.textResponse}
          </div>

          {/* Sources Used */}
          {aiResponse.sources && aiResponse.sources.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
              <span className="text-xs font-semibold text-slate-400 flex items-center gap-1">
                <FileText className="w-3.5 h-3.5 text-indigo-400" /> Source Data References:
              </span>
              <div className="flex flex-wrap gap-2">
                {aiResponse.sources.map((s: any, idx: number) => (
                  <span key={idx} className="px-2.5 py-1 bg-slate-800 text-slate-300 text-[11px] rounded border border-slate-700">
                    {s.category} {s.referenceId ? `(${s.referenceId})` : ''}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Response Metadata Footer */}
          <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-800/60">
            <span>Domain: <strong className="text-slate-400">{aiResponse.domain}</strong> • Context: <strong className="text-slate-400">{aiResponse.contextCategory}</strong></span>
            <span>Generated: {new Date(aiResponse.generatedAt).toLocaleTimeString()}</span>
          </div>
        </div>
      )}
    </div>
  );
};
