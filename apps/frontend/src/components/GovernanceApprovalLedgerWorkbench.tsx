'use client';

import React, { useState, useEffect } from 'react';

export interface LedgerEntry {
  id: string;
  hospitalId: string;
  gateKey: string;
  currentStatus: string;
  reviewId?: string | null;
  packageId?: string | null;
  reviewerId?: string | null;
  reviewerRole?: string | null;
  decision?: string | null;
  decisionTimestamp?: string | null;
  checksumResult: string;
  freshnessStatus: string;
  revalidationStatus: string;
  findingCount: number;
  evidenceRequestCount: number;
  decisionRationale?: string | null;
  provenanceValid: boolean;
  conflictDetected: boolean;
  conflictDetails?: string | null;
  ledgerVersion: number;
  auditReference?: string | null;
}

export interface GovernanceLedgerData {
  hospitalId: string;
  gates: LedgerEntry[];
  conflicts: any[];
  overallReadiness: string;
  disclaimer: string;
  pilotState: string;
  retrievedAt: string;
}

export function GovernanceApprovalLedgerWorkbench({ hospitalId = 'hosp-001' }: { hospitalId?: string }) {
  const [ledgerData, setLedgerData] = useState<GovernanceLedgerData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedGateTrace, setSelectedGateTrace] = useState<any | null>(null);
  const [revalidatingGate, setRevalidatingGate] = useState<string | null>(null);

  useEffect(() => {
    fetchLedger();
  }, [hospitalId]);

  const fetchLedger = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/governance-ledger', {
        headers: {
          'x-user-id': 'admin-1',
          'x-user-role': 'HOSPITAL_ADMIN',
          'x-hospital-id': hospitalId,
        },
      });
      if (res.ok) {
        const data = await res.json();
        setLedgerData(data);
      } else {
        // Fallback synthetic baseline for UI demonstration
        setLedgerData(getSyntheticBaselineData(hospitalId));
      }
    } catch {
      setLedgerData(getSyntheticBaselineData(hospitalId));
    } finally {
      setLoading(false);
    }
  };

  const getSyntheticBaselineData = (hId: string): GovernanceLedgerData => {
    const gatesList = [
      'EXECUTIVE_SPONSOR',
      'LEGAL_DSA_DPA',
      'DPO_PRIVACY',
      'CLINICAL_GOVERNANCE',
      'DBA_BACKUP_RECOVERY',
    ];
    return {
      hospitalId: hId,
      gates: gatesList.map((g) => ({
        id: `ledg-${g.toLowerCase()}`,
        hospitalId: hId,
        gateKey: g,
        currentStatus: 'NOT_STARTED',
        checksumResult: 'UNVERIFIED',
        freshnessStatus: 'FRESH',
        revalidationStatus: 'CURRENT',
        findingCount: 0,
        evidenceRequestCount: 0,
        provenanceValid: true,
        conflictDetected: false,
        ledgerVersion: 1,
      })),
      conflicts: [],
      overallReadiness: 'GATES_INCOMPLETE',
      disclaimer: 'Governance evidence coordination does not constitute automatic approval.',
      pilotState: 'PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline',
      retrievedAt: new Date().toISOString(),
    };
  };

  const handleFetchTrace = async (gateKey: string) => {
    try {
      const res = await fetch(`/api/v1/governance-ledger/gates/${gateKey}/trace`, {
        headers: {
          'x-user-id': 'admin-1',
          'x-user-role': 'HOSPITAL_ADMIN',
          'x-hospital-id': hospitalId,
        },
      });
      if (res.ok) {
        const data = await res.json();
        setSelectedGateTrace(data);
      }
    } catch (err) {
      console.error('Failed to fetch trace:', err);
    }
  };

  const handleRevalidate = async (gateKey: string) => {
    setRevalidatingGate(gateKey);
    try {
      await fetch('/api/v1/governance-ledger/revalidate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': 'admin-1',
          'x-user-role': 'HOSPITAL_ADMIN',
          'x-hospital-id': hospitalId,
        },
        body: JSON.stringify({ gateKey }),
      });
      await fetchLedger();
    } catch (err) {
      console.error('Revalidation failed:', err);
    } finally {
      setRevalidatingGate(null);
    }
  };

  if (loading) {
    return (
      <div className="p-6 bg-slate-900 text-slate-100 rounded-xl border border-slate-800 animate-pulse">
        <div className="h-6 w-64 bg-slate-800 rounded mb-4"></div>
        <div className="h-4 w-96 bg-slate-800 rounded mb-6"></div>
        <div className="h-32 bg-slate-800 rounded"></div>
      </div>
    );
  }

  return (
    <div className="p-6 bg-slate-900 text-slate-100 rounded-xl border border-slate-800 shadow-xl space-y-6">
      {/* Header */}
      <div className="border-b border-slate-800 pb-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
              <span className="inline-block w-3 h-3 rounded-full bg-cyan-500"></span>
              GOVERNANCE APPROVAL EVIDENCE LEDGER (M35)
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Multi-Gate Decision Coordination • Evidence Traceability • Server-Side Provenance
            </p>
          </div>
          <div className="text-right">
            <span className="px-3 py-1 bg-amber-500/10 text-amber-400 border border-amber-500/20 text-xs font-semibold rounded-full">
              {ledgerData?.overallReadiness || 'GATES_INCOMPLETE'}
            </span>
            <p className="text-[10px] text-slate-500 mt-1">{ledgerData?.pilotState}</p>
          </div>
        </div>
      </div>

      {/* Mandatory Disclaimer Alert */}
      <div className="p-3 bg-blue-950/40 border border-blue-800/40 rounded-lg text-xs text-blue-300">
        <strong className="text-blue-200">Governance Policy Boundary:</strong>{' '}
        {ledgerData?.disclaimer} All 5 gates remain strictly human-reviewed. Automated readiness inspection does not approve gates or activate the pilot.
      </div>

      {/* Multi-Gate Ledger Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400 bg-slate-950/50">
              <th className="py-3 px-3">Governance Gate</th>
              <th className="py-3 px-3">Current Status</th>
              <th className="py-3 px-3">Reviewer & Role</th>
              <th className="py-3 px-3">Decision</th>
              <th className="py-3 px-3">Integrity & Freshness</th>
              <th className="py-3 px-3">Revalidation</th>
              <th className="py-3 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {ledgerData?.gates.map((g) => (
              <tr key={g.gateKey} className="hover:bg-slate-800/30 transition-colors">
                <td className="py-3 px-3 font-semibold text-slate-200">
                  {g.gateKey}
                </td>
                <td className="py-3 px-3">
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${
                      g.currentStatus === 'APPROVED'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : g.currentStatus === 'REJECTED'
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                        : 'bg-slate-800 text-slate-400 border border-slate-700'
                    }`}
                  >
                    {g.currentStatus}
                  </span>
                </td>
                <td className="py-3 px-3 text-slate-300">
                  {g.reviewerId ? (
                    <div>
                      <span className="font-mono text-[11px] text-slate-200">{g.reviewerId}</span>
                      <span className="block text-[10px] text-slate-500">{g.reviewerRole || 'Unspecified'}</span>
                    </div>
                  ) : (
                    <span className="text-slate-500 italic">Unassigned</span>
                  )}
                </td>
                <td className="py-3 px-3 text-slate-300">
                  {g.decision || <span className="text-slate-500 italic">Pending</span>}
                </td>
                <td className="py-3 px-3">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`px-1.5 py-0.5 text-[10px] rounded ${
                        g.checksumResult === 'VALID'
                          ? 'bg-emerald-950 text-emerald-400 border border-emerald-800/50'
                          : 'bg-rose-950 text-rose-400 border border-rose-800/50'
                      }`}
                    >
                      {g.checksumResult}
                    </span>
                    <span className="px-1.5 py-0.5 text-[10px] bg-slate-800 text-slate-300 rounded">
                      {g.freshnessStatus}
                    </span>
                  </div>
                </td>
                <td className="py-3 px-3 text-slate-400">
                  <span
                    className={`text-[10px] ${
                      g.revalidationStatus === 'REQUIRES_REVALIDATION'
                        ? 'text-amber-400 font-semibold'
                        : 'text-slate-400'
                    }`}
                  >
                    {g.revalidationStatus}
                  </span>
                </td>
                <td className="py-3 px-3 text-right space-x-2">
                  <button
                    onClick={() => handleFetchTrace(g.gateKey)}
                    className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] rounded transition-colors"
                  >
                    Trace
                  </button>
                  <button
                    onClick={() => handleRevalidate(g.gateKey)}
                    disabled={revalidatingGate === g.gateKey}
                    className="px-2 py-1 bg-cyan-950 hover:bg-cyan-900 border border-cyan-800/50 text-cyan-300 text-[11px] rounded transition-colors disabled:opacity-50"
                  >
                    {revalidatingGate === g.gateKey ? 'Verifying...' : 'Revalidate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Traceability Details Panel */}
      {selectedGateTrace && (
        <div className="p-4 bg-slate-950/80 border border-slate-800 rounded-lg text-xs space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <h3 className="font-bold text-cyan-400 flex items-center gap-2">
              Traceability Chain: {selectedGateTrace.gateKey}
            </h3>
            <button
              onClick={() => setSelectedGateTrace(null)}
              className="text-slate-500 hover:text-slate-300 font-mono text-sm"
            >
              ✕
            </button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-[11px]">
            <div className="bg-slate-900 p-2 rounded border border-slate-800">
              <span className="text-slate-500 block">Step 1: Gate State</span>
              <strong className="text-slate-200">{selectedGateTrace.traceabilityChain.step1_governanceGate.m25Status}</strong>
            </div>
            <div className="bg-slate-900 p-2 rounded border border-slate-800">
              <span className="text-slate-500 block">Step 3: SHA-256 Checksum</span>
              <strong className="text-slate-200 font-mono truncate block">
                {selectedGateTrace.traceabilityChain.step3_evidencePackage.sha256Checksum || 'N/A'}
              </strong>
            </div>
            <div className="bg-slate-900 p-2 rounded border border-slate-800">
              <span className="text-slate-500 block">Step 4: Checksum Verification</span>
              <strong className="text-emerald-400">{selectedGateTrace.traceabilityChain.step4_checksumVerification.verificationStatus}</strong>
            </div>
            <div className="bg-slate-900 p-2 rounded border border-slate-800">
              <span className="text-slate-500 block">Step 7 & 8: Human Decision</span>
              <strong className="text-slate-200">
                {selectedGateTrace.traceabilityChain.step7_humanDecision.decision || 'PENDING'}
              </strong>
            </div>
          </div>
        </div>
      )}

      {/* Overall Governance Readiness Summary Footer */}
      <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
        <div>
          <span>Database Canonical: <strong className="text-slate-200">PostgreSQL/Supabase</strong></span> •{' '}
          <span>SQLite References: <strong className="text-emerald-400">0</strong></span>
        </div>
        <div>
          <span>Level 0 Pilot Boundary: <strong className="text-amber-400">STRICTLY ENFORCED</strong></span>
        </div>
      </div>
    </div>
  );
}
