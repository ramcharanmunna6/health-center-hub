import React, { useState, useEffect } from 'react';
import { PilotGovernanceDashboard } from './PilotGovernanceDashboard';
import { PilotOperationsDashboard } from './PilotOperationsDashboard';
import { PilotDecisionDashboard } from './PilotDecisionDashboard';

interface HospitalIntegration {
  id: string;
  name: string;
  adapterType: string;
  baseUrl?: string;
  status: 'PENDING' | 'UNDER_REVIEW' | 'APPROVED' | 'TESTING' | 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
  createdAt: string;
  onboardingChecklist?: {
    hospitalVerified: boolean;
    integrationApproved: boolean;
    testingPassed: boolean;
    pilotActive: boolean;
  };
}

interface OperationalAnalytics {
  connectedHospitals: number;
  activeIntegrations: number;
  fhirImports: number;
  activeExternalConsents: number;
  totalAuditEvents: number;
  featureFlags: {
    FHIR_IMPORT_ENABLED: boolean;
    FHIR_EXPORT_ENABLED: boolean;
    EXTERNAL_DATA_EXCHANGE_ENABLED: boolean;
    PILOT_MODE: boolean;
  };
}

export const HospitalInteroperabilityCenter: React.FC<{ hospitalId: string }> = ({ hospitalId }) => {
  const [integrations, setIntegrations] = useState<HospitalIntegration[]>([]);
  const [analytics, setAnalytics] = useState<OperationalAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [showNewIntegrationModal, setShowNewIntegrationModal] = useState(false);
  const [newIntegrationName, setNewIntegrationName] = useState('');
  const [adapterType, setAdapterType] = useState('SIMULATED');

  useEffect(() => {
    fetchData();
  }, [hospitalId]);

  const fetchData = async () => {
    setLoading(true);
    try {
      // Demo dataset fallback when backend API is mocked
      setIntegrations([
        {
          id: 'int-001',
          name: 'St Jude Primary HIS Adapter',
          adapterType: 'SIMULATED',
          baseUrl: 'https://his.stjude-hospital.org/fhir',
          status: 'ACTIVE',
          createdAt: new Date(Date.now() - 86400000 * 14).toISOString(),
          onboardingChecklist: {
            hospitalVerified: true,
            integrationApproved: true,
            testingPassed: true,
            pilotActive: true,
          },
        },
        {
          id: 'int-002',
          name: 'Central Lab FHIR Gateway',
          adapterType: 'FHIR_R4',
          baseUrl: 'https://fhir.centrallab.org/r4',
          status: 'TESTING',
          createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
          onboardingChecklist: {
            hospitalVerified: true,
            integrationApproved: true,
            testingPassed: true,
            pilotActive: false,
          },
        },
      ]);

      setAnalytics({
        connectedHospitals: 3,
        activeIntegrations: 2,
        fhirImports: 124,
        activeExternalConsents: 45,
        totalAuditEvents: 382,
        featureFlags: {
          FHIR_IMPORT_ENABLED: true,
          FHIR_EXPORT_ENABLED: true,
          EXTERNAL_DATA_EXCHANGE_ENABLED: true,
          PILOT_MODE: true,
        },
      });
    } catch (err) {
      console.error('Failed to load hospital interoperability dashboard', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateIntegration = (e: React.FormEvent) => {
    e.preventDefault();
    const newInt: HospitalIntegration = {
      id: `int-${Date.now()}`,
      name: newIntegrationName,
      adapterType,
      baseUrl: 'https://api.hospital-partner.org/fhir',
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      onboardingChecklist: {
        hospitalVerified: true,
        integrationApproved: false,
        testingPassed: false,
        pilotActive: false,
      },
    };
    setIntegrations([newInt, ...integrations]);
    setShowNewIntegrationModal(false);
    setNewIntegrationName('');
  };

  return (
    <div className="hospital-interop-center p-6 bg-slate-900 text-slate-100 rounded-xl shadow-2xl border border-slate-800">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 pb-4 border-b border-slate-800 gap-4">
        <div>
          <h2 className="text-2xl font-bold text-sky-400 flex items-center gap-2">
            <span>🏥</span> Hospital Interoperability & Integration Center
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Manage hospital integration adapters, FHIR R4 gateways, identity matching logs, and pilot analytics.
          </p>
        </div>
        <button
          onClick={() => setShowNewIntegrationModal(true)}
          className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg font-medium shadow transition flex items-center gap-2"
        >
          <span>+</span> Register New Integration
        </button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-400">Loading hospital interoperability portal...</div>
      ) : (
        <div className="space-y-8">
          {/* M18 / M20 / M21 Controlled Pilot Governance, Operations & Decision Dashboards */}
          <div className="mb-6 space-y-6">
            <PilotGovernanceDashboard hospitalId={hospitalId} />
            <PilotOperationsDashboard hospitalId={hospitalId} />
            <PilotDecisionDashboard hospitalId={hospitalId} />
          </div>

          {/* Operational Metrics Cards */}
          {analytics && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                <span className="text-xs text-slate-400 uppercase font-semibold">Active Integrations</span>
                <p className="text-3xl font-extrabold text-sky-400 mt-1">{analytics.activeIntegrations}</p>
              </div>
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                <span className="text-xs text-slate-400 uppercase font-semibold">FHIR Imports</span>
                <p className="text-3xl font-extrabold text-emerald-400 mt-1">{analytics.fhirImports}</p>
              </div>
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                <span className="text-xs text-slate-400 uppercase font-semibold">Active Consents</span>
                <p className="text-3xl font-extrabold text-indigo-400 mt-1">{analytics.activeExternalConsents}</p>
              </div>
              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800">
                <span className="text-xs text-slate-400 uppercase font-semibold">Audit Trail Events</span>
                <p className="text-3xl font-extrabold text-purple-400 mt-1">{analytics.totalAuditEvents}</p>
              </div>
            </div>
          )}

          {/* Integrations Table */}
          <div className="bg-slate-950 p-6 rounded-xl border border-slate-800">
            <h3 className="text-lg font-semibold text-slate-200 mb-4 flex items-center gap-2">
              <span>🔌</span> Integration Adapters & Onboarding Verification Lifecycle
            </h3>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-xs uppercase">
                    <th className="py-3 px-4">Integration Name</th>
                    <th className="py-3 px-4">Adapter Type</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Onboarding Verification Checklist</th>
                    <th className="py-3 px-4">Registered Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {integrations.map((int) => (
                    <tr key={int.id} className="hover:bg-slate-900/60 transition">
                      <td className="py-3 px-4 font-semibold text-slate-100">{int.name}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-300">{int.adapterType}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-xs px-2.5 py-1 rounded-full font-bold ${
                            int.status === 'ACTIVE'
                              ? 'bg-emerald-900/60 text-emerald-300 border border-emerald-700'
                              : int.status === 'TESTING'
                              ? 'bg-sky-900/60 text-sky-300 border border-sky-700'
                              : 'bg-amber-900/60 text-amber-300 border border-amber-700'
                          }`}
                        >
                          {int.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <div className="flex gap-2">
                          <span
                            className={`px-2 py-0.5 rounded ${
                              int.onboardingChecklist?.hospitalVerified
                                ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                                : 'bg-slate-900 text-slate-500'
                            }`}
                          >
                            Hospital Verified
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded ${
                              int.onboardingChecklist?.integrationApproved
                                ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                                : 'bg-slate-900 text-slate-500'
                            }`}
                          >
                            Approved
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded ${
                              int.onboardingChecklist?.testingPassed
                                ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                                : 'bg-slate-900 text-slate-500'
                            }`}
                          >
                            Tested
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-400 text-xs">
                        {new Date(int.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* New Integration Modal */}
      {showNewIntegrationModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-700 rounded-xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="text-lg font-bold text-sky-400 mb-4">Register New Integration Gateway</h3>
            <form onSubmit={handleCreateIntegration} className="space-y-4 text-sm">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Integration Name</label>
                <input
                  type="text"
                  placeholder="e.g. St Jude FHIR Adapter"
                  value={newIntegrationName}
                  onChange={(e) => setNewIntegrationName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded p-2.5 text-slate-100"
                  required
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Adapter Type</label>
                <select
                  value={adapterType}
                  onChange={(e) => setAdapterType(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded p-2.5 text-slate-100"
                >
                  <option value="SIMULATED">SIMULATED (Development / Pilot Test)</option>
                  <option value="FHIR_R4">FHIR R4 Gateway</option>
                  <option value="CUSTOM_HIS">Custom Hospital HIS Adapter</option>
                </select>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowNewIntegrationModal(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded font-medium"
                >
                  Submit Registration Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
