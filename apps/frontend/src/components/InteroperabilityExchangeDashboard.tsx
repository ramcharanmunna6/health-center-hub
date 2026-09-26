'use client';

import React, { useState, useEffect } from 'react';
import { apiRequest } from '../lib/api';
import {
  ArrowRightLeft,
  Activity,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Sparkles,
  FileCode,
  Search,
  RefreshCw,
  Eye,
  Lock,
  RotateCcw,
  Check,
  XCircle,
  Database,
  UserCheck,
} from 'lucide-react';

export const InteroperabilityExchangeDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<
    | 'overview'
    | 'requests'
    | 'consent'
    | 'integrations'
    | 'identity'
    | 'history'
    | 'validation'
    | 'duplicates'
    | 'provenance'
    | 'readiness'
    | 'ai'
  >('overview');

  const [timeWindow, setTimeWindow] = useState<'24H' | '7D' | '30D' | '90D'>('7D');
  const [overview, setOverview] = useState<any>(null);
  const [requests, setRequests] = useState<any[]>([]);
  const [provenance, setProvenance] = useState<any>(null);
  const [readiness, setReadiness] = useState<any>(null);
  const [identitySafety, setIdentitySafety] = useState<any>(null);
  const [aiExplanation, setAiExplanation] = useState<any>(null);
  const [selectedRequestId, setSelectedRequestId] = useState<string>('');
  
  // Duplicate Checker State
  const [dupResourceType, setDupResourceType] = useState('Observation');
  const [dupPayloadText, setDupPayloadText] = useState('{\n  "resourceType": "Observation",\n  "status": "final",\n  "code": { "text": "Glucose" }\n}');
  const [dupCheckResult, setDupCheckResult] = useState<any>(null);
  const [dupLoading, setDupLoading] = useState(false);

  const [loading, setLoading] = useState(true);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    loadAllExchangeData();
  }, [timeWindow]);

  const loadAllExchangeData = async () => {
    setLoading(true);
    setError('');
    try {
      const [ovData, reqData, provData, readData] = await Promise.all([
        apiRequest(`/api/v1/interoperability-exchange/overview?timeWindow=${timeWindow}`).catch(() => null),
        apiRequest('/api/v1/interoperability-exchange/requests').catch(() => ({ requests: [] })),
        apiRequest('/api/v1/interoperability-exchange/provenance').catch(() => null),
        apiRequest('/api/v1/interoperability-exchange/readiness').catch(() => null),
      ]);

      setOverview(ovData);
      setRequests(reqData?.requests || []);
      setProvenance(provData);
      setReadiness(readData);
    } catch (err: any) {
      setError(err.message || 'Failed to load interoperability exchange data');
    } finally {
      setLoading(false);
    }
  };

  const handleDuplicateCheck = async () => {
    setDupLoading(true);
    setDupCheckResult(null);
    try {
      let parsed = {};
      try {
        parsed = JSON.parse(dupPayloadText);
      } catch {
        parsed = { rawText: dupPayloadText };
      }

      const res = await apiRequest('/api/v1/interoperability-exchange/duplicate-check', {
        method: 'POST',
        body: JSON.stringify({
          resourceType: dupResourceType,
          payload: parsed,
        }),
      });
      setDupCheckResult(res);
    } catch (err: any) {
      setDupCheckResult({ error: err.message || 'Duplicate check failed' });
    } finally {
      setDupLoading(false);
    }
  };

  const handleFetchAiExplanation = async (reqId: string) => {
    setAiLoading(true);
    try {
      const data = await apiRequest('/api/v1/interoperability-exchange/ai-explanation', {
        method: 'POST',
        body: JSON.stringify({ requestId: reqId }),
      });
      setAiExplanation(data);
    } catch (err: any) {
      setAiExplanation({
        mandatoryTag: '[AI-GENERATED — HUMAN REVIEW REQUIRED]',
        explanationText: `AI explanation failed to generate: ${err.message}. Reverting to deterministic telemetry.`,
      });
    } finally {
      setAiLoading(false);
    }
  };

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case 'COMPLETED':
      case 'AUTHORIZED':
      case 'READY':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300';
      case 'PENDING':
      case 'VALIDATING':
      case 'PROCESSING':
      case 'REVIEW_REQUIRED':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'FAILED':
      case 'REJECTED':
      case 'BLOCKED':
        return 'bg-red-100 text-red-800 border-red-300';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-300';
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl p-8 border border-slate-200 shadow-sm text-center space-y-3">
        <div className="w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
        <p className="text-xs font-semibold text-slate-600">Loading Advanced Interoperability & Data Exchange Layer...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-slate-900 text-white rounded-2xl p-6 border border-slate-800 shadow-lg space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <div className="flex items-center space-x-2 text-emerald-400 text-xs font-semibold mb-1">
              <ArrowRightLeft className="w-4 h-4" />
              <span>M54 — Advanced Interoperability & Healthcare Data Exchange</span>
            </div>
            <h2 className="text-xl font-extrabold text-white">
              Interoperability Data Exchange Console
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Patient-controlled sharing, FHIR R4 validation, identity matching safety, provenance & exchange monitoring
            </p>
          </div>

          <div className="flex items-center gap-3">
            {readiness && (
              <div className={`px-3 py-1.5 rounded-xl border text-xs font-bold ${getStatusBadgeClass(readiness.overallReadiness)}`}>
                Readiness: {readiness.overallReadiness}
              </div>
            )}
            <select
              value={timeWindow}
              onChange={(e) => setTimeWindow(e.target.value as any)}
              className="bg-slate-800 border border-slate-700 text-slate-200 text-xs rounded-xl px-3 py-1.5 font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="24H">24 Hours</option>
              <option value="7D">7 Days</option>
              <option value="30D">30 Days</option>
              <option value="90D">90 Days</option>
            </select>
            <button
              onClick={loadAllExchangeData}
              className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex gap-1 overflow-x-auto pt-2 border-t border-slate-800 text-xs">
          {[
            { id: 'overview', label: 'Overview', icon: Activity },
            { id: 'requests', label: 'Exchange Requests', icon: ArrowRightLeft },
            { id: 'consent', label: 'Patient Consent', icon: ShieldCheck },
            { id: 'integrations', label: 'Integrations', icon: Lock },
            { id: 'identity', label: 'Identity Safety', icon: UserCheck },
            { id: 'history', label: 'Import/Export History', icon: Clock },
            { id: 'validation', label: 'FHIR Validation', icon: FileCode },
            { id: 'duplicates', label: 'Duplicate Review', icon: Database },
            { id: 'provenance', label: 'Exchange Provenance', icon: CheckCircle2 },
            { id: 'readiness', label: 'Exchange Readiness', icon: Check },
            { id: 'ai', label: 'AI Exchange Explanation', icon: Sparkles },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3 py-2 rounded-lg font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  activeTab === tab.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-xl">
          {error}
        </div>
      )}

      {/* Tab 1: Overview */}
      {activeTab === 'overview' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-1">
              <div className="flex justify-between items-center text-slate-500">
                <span className="text-xs font-bold uppercase tracking-wider">Total Exchanges</span>
                <ArrowRightLeft className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-2xl font-extrabold text-slate-900">{overview.totalExchanges}</p>
              <p className="text-[11px] text-slate-400">Time window: {overview.timeWindow}</p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-1">
              <div className="flex justify-between items-center text-slate-500">
                <span className="text-xs font-bold uppercase tracking-wider">Completed</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-2xl font-extrabold text-emerald-600">{overview.completedExchanges}</p>
              <p className="text-[11px] text-slate-400">Successful data transfers</p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-1">
              <div className="flex justify-between items-center text-slate-500">
                <span className="text-xs font-bold uppercase tracking-wider">Failed / Rejected</span>
                <AlertTriangle className="w-4 h-4 text-red-500" />
              </div>
              <p className="text-2xl font-extrabold text-red-600">{overview.failedExchanges}</p>
              <p className="text-[11px] text-slate-400">Blocked by consent or validation</p>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-1">
              <div className="flex justify-between items-center text-slate-500">
                <span className="text-xs font-bold uppercase tracking-wider">Pending</span>
                <Clock className="w-4 h-4 text-amber-500" />
              </div>
              <p className="text-2xl font-extrabold text-amber-600">{overview.pendingExchanges}</p>
              <p className="text-[11px] text-slate-400">Awaiting processing</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-600" />
                Import Stream Velocity
              </h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between p-2 bg-slate-50 rounded-lg">
                  <span className="text-slate-600 font-semibold">Total Imports Requested:</span>
                  <span className="font-extrabold text-slate-900">{overview.imports?.total || 0}</span>
                </div>
                <div className="flex justify-between p-2 bg-slate-50 rounded-lg">
                  <span className="text-slate-600 font-semibold">Completed Imports:</span>
                  <span className="font-extrabold text-emerald-600">{overview.imports?.completed || 0}</span>
                </div>
                <div className="flex justify-between p-2 bg-slate-50 rounded-lg">
                  <span className="text-slate-600 font-semibold">Failed Imports:</span>
                  <span className="font-extrabold text-red-600">{overview.imports?.failed || 0}</span>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Export Stream Velocity
              </h3>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between p-2 bg-slate-50 rounded-lg">
                  <span className="text-slate-600 font-semibold">Total Exports Requested:</span>
                  <span className="font-extrabold text-slate-900">{overview.exports?.total || 0}</span>
                </div>
                <div className="flex justify-between p-2 bg-slate-50 rounded-lg">
                  <span className="text-slate-600 font-semibold">Completed Exports:</span>
                  <span className="font-extrabold text-emerald-600">{overview.exports?.completed || 0}</span>
                </div>
                <div className="flex justify-between p-2 bg-slate-50 rounded-lg">
                  <span className="text-slate-600 font-semibold">Failed Exports:</span>
                  <span className="font-extrabold text-red-600">{overview.exports?.failed || 0}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Exchange Requests */}
      {activeTab === 'requests' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ArrowRightLeft className="w-4 h-4 text-emerald-600" />
              Unified Patient Exchange Requests ({requests.length})
            </h3>
            <span className="text-xs text-slate-500 font-semibold">Patient-Controlled Sharing Center</span>
          </div>

          {requests.length === 0 ? (
            <p className="text-xs text-slate-500 italic py-4 text-center">No active exchange requests found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="p-3">Direction</th>
                    <th className="p-3">Source / Destination</th>
                    <th className="p-3">Requested Scopes</th>
                    <th className="p-3">Purpose</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Created At</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {requests.map((req) => (
                    <tr key={req.exchangeId} className="hover:bg-slate-50 transition-colors">
                      <td className="p-3 font-bold">
                        <span className={`px-2 py-0.5 rounded text-[10px] ${req.direction === 'IMPORT' ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'}`}>
                          {req.direction}
                        </span>
                      </td>
                      <td className="p-3 font-semibold text-slate-800">
                        {req.requestingOrganization} → {req.destinationOrganization}
                      </td>
                      <td className="p-3 text-slate-600 font-mono">
                        {req.requestedScopes?.join(', ') || 'PROFILE'}
                      </td>
                      <td className="p-3 text-slate-600">{req.purpose}</td>
                      <td className="p-3">
                        <span className={`px-2.5 py-1 rounded-full border text-[10px] font-bold ${getStatusBadgeClass(req.status)}`}>
                          {req.status}
                        </span>
                      </td>
                      <td className="p-3 text-slate-400 text-[11px]">
                        {new Date(req.createdAt).toLocaleString()}
                      </td>
                      <td className="p-3 text-right space-x-2">
                        <button
                          onClick={() => {
                            setSelectedRequestId(req.exchangeId);
                            setActiveTab('ai');
                            handleFetchAiExplanation(req.exchangeId);
                          }}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold transition-colors"
                        >
                          Explain
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 8: Duplicate & Conflict Review */}
      {activeTab === 'duplicates' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Database className="w-4 h-4 text-emerald-600" />
            Deterministic Duplicate & Conflict Detection Engine
          </h3>
          <p className="text-xs text-slate-500">
            Computes SHA-256 data checksums and compares against existing FHIR record provenances to prevent duplicate insertions.
          </p>

          <div className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="flex gap-4 items-center">
              <label className="text-xs font-bold text-slate-700">FHIR Resource Type:</label>
              <select
                value={dupResourceType}
                onChange={(e) => setDupResourceType(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-semibold focus:ring-2 focus:ring-emerald-500"
              >
                <option value="Observation">Observation</option>
                <option value="DiagnosticReport">DiagnosticReport</option>
                <option value="MedicationRequest">MedicationRequest</option>
                <option value="DocumentReference">DocumentReference</option>
                <option value="Appointment">Appointment</option>
              </select>
            </div>

            <textarea
              rows={5}
              value={dupPayloadText}
              onChange={(e) => setDupPayloadText(e.target.value)}
              className="w-full font-mono text-xs border border-slate-300 rounded-xl p-3 focus:ring-2 focus:ring-emerald-500"
              placeholder="Paste FHIR JSON payload..."
            />

            <button
              onClick={handleDuplicateCheck}
              disabled={dupLoading}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl disabled:opacity-50 transition-colors"
            >
              {dupLoading ? 'Evaluating Checksum...' : 'Run Duplicate & Conflict Check'}
            </button>
          </div>

          {dupCheckResult && (
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-900 text-white text-xs space-y-2 font-mono">
              <p className="font-bold text-emerald-400">Match Classification Result:</p>
              <p>Match Type: <span className="font-bold text-amber-300">{dupCheckResult.matchType}</span></p>
              <p>SHA-256 Checksum: <span className="text-slate-400">{dupCheckResult.dataHash}</span></p>
              <p>Explanation: {dupCheckResult.explanation}</p>
              <p>Requires Human Review: {dupCheckResult.requiresHumanReview ? 'YES' : 'NO'}</p>
            </div>
          )}
        </div>
      )}

      {/* Tab 9: Provenance */}
      {activeTab === 'provenance' && provenance && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            Exchange Provenance Audit Trail ({provenance.provenanceRecordsCount || 0})
          </h3>
          <p className="text-xs text-slate-500">
            Immutable lineage logs recording source hospital, external resource reference, SHA-256 checksum, and correlation tokens.
          </p>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="p-3">Source Hospital</th>
                  <th className="p-3">Resource Type</th>
                  <th className="p-3">External Resource ID</th>
                  <th className="p-3">SHA-256 Checksum</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Imported At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                {provenance.records?.map((rec: any) => (
                  <tr key={rec.id} className="hover:bg-slate-50">
                    <td className="p-3 font-bold font-sans text-slate-800">{rec.sourceOrganization}</td>
                    <td className="p-3 font-semibold text-slate-700">{rec.resourceType}</td>
                    <td className="p-3 text-slate-500">{rec.externalResourceId}</td>
                    <td className="p-3 text-slate-400 font-mono text-[10px]">{rec.dataHash?.substring(0, 16)}...</td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-bold text-[10px]">
                        {rec.importStatus}
                      </span>
                    </td>
                    <td className="p-3 text-slate-400">{new Date(rec.importedAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 11: AI Exchange Explanation */}
      {activeTab === 'ai' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              Advisory AI Exchange Explanation
            </h3>
            <span className="px-2.5 py-1 bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold rounded-lg">
              Human Review Required
            </span>
          </div>

          <p className="text-xs text-slate-500">
            Provides plain-language summary of exchange request states, consent implications, and validation errors. AI outputs remain strictly advisory.
          </p>

          {aiExplanation ? (
            <div className="bg-slate-900 text-white rounded-2xl p-5 border border-slate-800 space-y-3 font-mono text-xs">
              <div className="p-2 bg-amber-900/50 border border-amber-700 text-amber-200 rounded-xl font-bold text-[11px]">
                {aiExplanation.mandatoryTag || '[AI-GENERATED — HUMAN REVIEW REQUIRED]'}
              </div>
              <pre className="whitespace-pre-wrap font-sans text-slate-200 leading-relaxed">
                {aiExplanation.explanationText}
              </pre>
            </div>
          ) : (
            <p className="text-xs text-slate-500 italic py-4">Select an exchange request from the "Exchange Requests" tab and click "Explain" to generate an advisory AI breakdown.</p>
          )}
        </div>
      )}
    </div>
  );
};
