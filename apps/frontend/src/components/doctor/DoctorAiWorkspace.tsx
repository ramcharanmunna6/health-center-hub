import React, { useState, useEffect } from 'react';
import { Stethoscope, AlertTriangle, CheckCircle, ShieldCheck, RefreshCw, FileText, AlertOctagon } from 'lucide-react';

interface MedicationAlert {
  id: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  title: string;
  description: string;
  recommendation: string;
  affectedMedication?: string;
}

interface DuplicateTestAlert {
  id: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  title: string;
  details: string;
  recommendation: string;
}

interface DoctorAiWorkspaceProps {
  patientId: string;
}

export const DoctorAiWorkspace: React.FC<DoctorAiWorkspaceProps> = ({ patientId }) => {
  const [summary, setSummary] = useState<any>(null);
  const [medAlerts, setMedAlerts] = useState<MedicationAlert[]>([]);
  const [testAlerts, setTestAlerts] = useState<DuplicateTestAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (patientId) loadClinicalData();
  }, [patientId]);

  const loadClinicalData = async () => {
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('token');

      const [aiRes, safetyRes] = await Promise.all([
        fetch('/api/v1/ai/doctor-assistant', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ patientId }),
        }),
        fetch(`/api/v1/clinical/safety-summary?patientId=${patientId}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      if (!aiRes.ok) {
        throw new Error('Doctor AI Assistant workspace requires active patient consent');
      }

      const aiData = await aiRes.json();
      setSummary(aiData);

      if (safetyRes.ok) {
        const safetyData = await safetyRes.json();
        setMedAlerts(safetyData.medicationAlerts || []);
        setTestAlerts(safetyData.duplicateTestAlerts || []);
      }
    } catch (err: any) {
      setError(err.message || 'Error loading doctor AI clinical workspace');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 backdrop-blur-xl shadow-2xl space-y-6">
      {/* Workspace Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-cyan-500/10 border border-cyan-500/30 rounded-xl text-cyan-400">
            <Stethoscope className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              Doctor AI Clinical Workspace
              <span className="text-xs bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 px-2 py-0.5 rounded-full font-mono">
                Consent Authorized
              </span>
            </h3>
            <p className="text-xs text-slate-400">
              Synthesized clinical history & deterministic medication/lab safety engine.
            </p>
          </div>
        </div>

        <button
          onClick={loadClinicalData}
          disabled={loading}
          className="flex items-center gap-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-3 py-2 rounded-xl transition-all w-fit"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Clinical View
        </button>
      </div>

      {loading && (
        <div className="py-12 text-center text-slate-400 space-y-3">
          <div className="w-8 h-8 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm">Synthesizing clinical overview & evaluating safety rules...</p>
        </div>
      )}

      {error && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 text-sm flex items-center gap-2">
          <AlertOctagon className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!loading && !error && (
        <div className="space-y-6">
          {/* Clinical Safety Engine Alerts */}
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Deterministic Safety Engine Status
            </h4>

            {medAlerts.length === 0 && testAlerts.length === 0 ? (
              <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-300 text-xs flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>No duplicate active prescriptions or redundant lab test warnings flagged.</span>
              </div>
            ) : (
              <div className="space-y-2">
                {medAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className={`p-4 rounded-xl border text-xs space-y-1 ${
                      alert.severity === 'HIGH'
                        ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                        : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span className="flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4" />
                        [{alert.severity}] {alert.title}
                      </span>
                    </div>
                    <p className="text-slate-300">{alert.description}</p>
                    <p className="font-semibold text-emerald-400">Recommendation: {alert.recommendation}</p>
                  </div>
                ))}

                {testAlerts.map((alert) => (
                  <div key={alert.id} className="p-4 bg-amber-500/10 border border-amber-500/30 text-amber-300 rounded-xl text-xs space-y-1">
                    <div className="flex items-center justify-between font-bold">
                      <span className="flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-400" />
                        [Duplicate Test] {alert.title}
                      </span>
                    </div>
                    <p className="text-slate-300">{alert.details}</p>
                    <p className="font-semibold text-emerald-400">Recommendation: {alert.recommendation}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* AI Clinical Summary */}
          {summary && (
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="p-3 bg-cyan-500/10 border border-cyan-500/20 rounded-lg text-cyan-300 text-xs">
                <strong>Clinician Disclaimer:</strong> {summary.disclaimer}
              </div>

              <div className="prose prose-invert max-w-none text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
                {summary.summary}
              </div>

              {summary.sourcesUsed && summary.sourcesUsed.length > 0 && (
                <div className="pt-3 border-t border-slate-800">
                  <p className="text-xs font-semibold text-slate-400 flex items-center gap-1.5 mb-2">
                    <FileText className="w-3.5 h-3.5 text-cyan-400" />
                    Consent-Granted Sources Analyzed:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {summary.sourcesUsed.map((src: string, i: number) => (
                      <span key={i} className="text-xs bg-slate-900 text-slate-400 border border-slate-800 px-2.5 py-1 rounded-md font-mono">
                        {src}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
