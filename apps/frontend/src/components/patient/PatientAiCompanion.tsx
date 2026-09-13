import React, { useState } from 'react';
import { Bot, Send, ShieldAlert, Sparkles, HelpCircle, FileText, Globe } from 'lucide-react';

interface AiResponse {
  summary: string;
  disclaimer: string;
  language: string;
  sourcesUsed: string[];
  structuredHighlights?: {
    keyFindings?: string[];
    questionsForDoctor?: string[];
  };
  provider: string;
}

interface PatientAiCompanionProps {
  patientId?: string;
}

export const PatientAiCompanion: React.FC<PatientAiCompanionProps> = ({ patientId }) => {
  const [prompt, setPrompt] = useState('');
  const [language, setLanguage] = useState<'en' | 'hi' | 'te'>('en');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<AiResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const presetQuestions = [
    'Explain my active prescription schedule in plain language',
    'Summarize my recent consultations and diagnostic findings',
    'What follow-up questions should I ask my doctor during my next visit?',
  ];

  const handleAsk = async (textPrompt: string) => {
    if (!textPrompt.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/v1/ai/companion', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          prompt: textPrompt,
          patientId,
          language,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || 'AI Companion service unavailable');
      }

      const data = await res.json();
      setResponse(data);
    } catch (err: any) {
      setError(err.message || 'Failed to generate AI response');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 backdrop-blur-xl shadow-2xl space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-gradient-to-tr from-emerald-500/20 to-teal-500/20 border border-emerald-500/30 rounded-xl text-emerald-400">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              Contextual Patient AI Companion
              <span className="text-xs bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded-full font-mono">
                Read-Only Assistant
              </span>
            </h3>
            <p className="text-xs text-slate-400">
              Answers questions strictly based on your authorized medical records & documents.
            </p>
          </div>
        </div>

        {/* Language Selector */}
        <div className="flex items-center gap-2 bg-slate-800/80 border border-slate-700/60 rounded-xl p-1 w-fit">
          <Globe className="w-4 h-4 text-slate-400 ml-2" />
          {(['en', 'hi', 'te'] as const).map((lang) => (
            <button
              key={lang}
              onClick={() => setLanguage(lang)}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all ${
                language === lang
                  ? 'bg-emerald-500 text-slate-950 font-bold shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {lang === 'en' ? 'English' : lang === 'hi' ? 'हिंदी' : 'తెలుగు'}
            </button>
          ))}
        </div>
      </div>

      {/* Preset Quick Actions */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Suggested Queries:</p>
        <div className="flex flex-wrap gap-2">
          {presetQuestions.map((q, idx) => (
            <button
              key={idx}
              onClick={() => {
                setPrompt(q);
                handleAsk(q);
              }}
              className="text-xs bg-slate-800/60 hover:bg-slate-800 text-slate-300 border border-slate-700/60 hover:border-emerald-500/40 px-3 py-2 rounded-xl transition-all text-left"
            >
              ✨ {q}
            </button>
          ))}
        </div>
      </div>

      {/* Prompt Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleAsk(prompt);
        }}
        className="flex items-center gap-2"
      >
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ask a question about your documented prescriptions, labs, or appointments..."
          className="flex-1 bg-slate-950 border border-slate-800 focus:border-emerald-500/50 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none transition-colors"
        />
        <button
          type="submit"
          disabled={loading || !prompt.trim()}
          className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold px-5 py-3 rounded-xl transition-all flex items-center gap-2 text-sm shadow-lg shadow-emerald-500/20"
        >
          {loading ? (
            <div className="w-4 h-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
          ) : (
            <>
              Ask AI <Send className="w-4 h-4" />
            </>
          )}
        </button>
      </form>

      {/* Error Message */}
      {error && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 text-sm flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* AI Response Display */}
      {response && (
        <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-5 space-y-4">
          {/* Disclaimer Banner */}
          <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg text-amber-300 text-xs flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <strong>Safety Disclaimer:</strong> {response.disclaimer}
            </div>
          </div>

          {/* Response Text */}
          <div className="prose prose-invert max-w-none text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
            {response.summary}
          </div>

          {/* Source Citations */}
          {response.sourcesUsed && response.sourcesUsed.length > 0 && (
            <div className="pt-3 border-t border-slate-800/80">
              <p className="text-xs font-semibold text-slate-400 flex items-center gap-1.5 mb-2">
                <FileText className="w-3.5 h-3.5 text-emerald-400" />
                Verified Authorized Record Sources:
              </p>
              <div className="flex flex-wrap gap-2">
                {response.sourcesUsed.map((src, i) => (
                  <span key={i} className="text-xs bg-slate-900 text-slate-300 border border-slate-800 px-2.5 py-1 rounded-md font-mono">
                    {src}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
