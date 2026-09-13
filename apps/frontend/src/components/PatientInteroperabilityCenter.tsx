import React, { useState, useEffect } from 'react';

interface ExternalConsent {
  id: string;
  externalOrganizationId: string;
  externalHospital?: { name: string; code: string };
  grantedScopes: string;
  purpose: string;
  status: 'ACTIVE' | 'EXPIRED' | 'REVOKED' | 'DENIED';
  grantedAt: string;
  expiresAt: string;
}

interface ImportedProvenance {
  id: string;
  resourceType: string;
  sourceOrganization: { name: string };
  externalResourceId: string;
  importedAt: string;
  importStatus: string;
}

export const PatientInteroperabilityCenter: React.FC<{ patientId: string }> = ({ patientId }) => {
  const [consents, setConsents] = useState<ExternalConsent[]>([]);
  const [provenances, setProvenances] = useState<ImportedProvenance[]>([]);
  const [loading, setLoading] = useState(true);
  const [showGrantModal, setShowGrantModal] = useState(false);
  const [targetOrgId, setTargetOrgId] = useState('');
  const [selectedScopes, setSelectedScopes] = useState<string[]>(['LAB_REPORTS', 'PRESCRIPTIONS']);
  const [purpose, setPurpose] = useState('Continuing Medical Treatment');

  useEffect(() => {
    fetchData();
  }, [patientId]);

  const fetchData = async () => {
    setLoading(true);
    try {
      // Demo dataset fallback when backend API is mocked
      setConsents([
        {
          id: 'c-ext-101',
          externalOrganizationId: 'hosp-b-id',
          externalHospital: { name: 'St Jude General Hospital', code: 'STJUDE' },
          grantedScopes: 'LAB_REPORTS,PRESCRIPTIONS',
          purpose: 'Continuing Medical Treatment',
          status: 'ACTIVE',
          grantedAt: new Date(Date.now() - 86400000 * 5).toISOString(),
          expiresAt: new Date(Date.now() + 86400000 * 25).toISOString(),
        },
      ]);

      setProvenances([
        {
          id: 'prov-001',
          resourceType: 'DiagnosticReport',
          sourceOrganization: { name: 'St Jude General Hospital' },
          externalResourceId: 'STJ-LAB-9921',
          importedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
          importStatus: 'COMPLETED',
        },
        {
          id: 'prov-002',
          resourceType: 'MedicationRequest',
          sourceOrganization: { name: 'Central City Clinic' },
          externalResourceId: 'CCC-RX-8812',
          importedAt: new Date(Date.now() - 86400000 * 10).toISOString(),
          importStatus: 'COMPLETED',
        },
      ]);
    } catch (err) {
      console.error('Failed to load interoperability data', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRevoke = async (consentId: string) => {
    setConsents((prev) =>
      prev.map((c) => (c.id === consentId ? { ...c, status: 'REVOKED' } : c)),
    );
  };

  const handleGrantConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    const newConsent: ExternalConsent = {
      id: `c-ext-${Date.now()}`,
      externalOrganizationId: targetOrgId || 'hosp-c-id',
      externalHospital: { name: targetOrgId || 'City Memorial Hospital', code: 'CMH' },
      grantedScopes: selectedScopes.join(','),
      purpose,
      status: 'ACTIVE',
      grantedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 86400000 * 30).toISOString(),
    };
    setConsents([newConsent, ...consents]);
    setShowGrantModal(false);
  };

  return (
    <div className="interop-center p-6 bg-slate-900 text-slate-100 rounded-xl shadow-2xl border border-slate-800">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 pb-4 border-b border-slate-800 gap-4">
        <div>
          <h2 className="text-2xl font-bold text-emerald-400 flex items-center gap-2">
            <span>🌐</span> Patient Interoperability & External Data Center
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Manage your connected hospital networks, external data sharing consent, and imported medical records with complete privacy control.
          </p>
        </div>
        <button
          onClick={() => setShowGrantModal(true)}
          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-medium shadow transition flex items-center gap-2"
        >
          <span>+</span> Grant External Sharing Consent
        </button>
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-400">Loading your interoperability portal...</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Active Sharing Consents */}
          <div className="bg-slate-950 p-6 rounded-xl border border-slate-800">
            <h3 className="text-lg font-semibold text-slate-200 mb-4 flex items-center gap-2">
              <span>🔐</span> Connected Hospitals & External Consents
            </h3>

            {consents.length === 0 ? (
              <p className="text-sm text-slate-400">No external hospital consents currently configured.</p>
            ) : (
              <div className="space-y-4">
                {consents.map((consent) => (
                  <div
                    key={consent.id}
                    className="p-4 rounded-lg bg-slate-900 border border-slate-800 flex flex-col justify-between gap-3"
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <h4 className="font-semibold text-slate-100">
                          {consent.externalHospital?.name || consent.externalOrganizationId}
                        </h4>
                        <span className="text-xs font-mono text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-800/40">
                          {consent.externalHospital?.code || 'EXTERNAL_ORG'}
                        </span>
                      </div>
                      <span
                        className={`text-xs px-2.5 py-1 rounded-full font-bold ${
                          consent.status === 'ACTIVE'
                            ? 'bg-emerald-900/60 text-emerald-300 border border-emerald-700'
                            : 'bg-rose-900/60 text-rose-300 border border-rose-700'
                        }`}
                      >
                        {consent.status}
                      </span>
                    </div>

                    <div className="text-xs text-slate-300 space-y-1">
                      <p>
                        <strong className="text-slate-400">Granted Scopes:</strong>{' '}
                        {consent.grantedScopes.split(',').join(', ')}
                      </p>
                      <p>
                        <strong className="text-slate-400">Purpose:</strong> {consent.purpose}
                      </p>
                      <p className="text-slate-400">
                        Expires: {new Date(consent.expiresAt).toLocaleDateString()}
                      </p>
                    </div>

                    {consent.status === 'ACTIVE' && (
                      <div className="pt-2 border-t border-slate-800/60 flex justify-end">
                        <button
                          onClick={() => handleRevoke(consent.id)}
                          className="px-3 py-1 bg-rose-900/40 hover:bg-rose-900/80 text-rose-300 text-xs font-medium rounded border border-rose-800 transition"
                        >
                          Revoke Access Immediately
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* External Data Provenance */}
          <div className="bg-slate-950 p-6 rounded-xl border border-slate-800">
            <h3 className="text-lg font-semibold text-slate-200 mb-4 flex items-center gap-2">
              <span>📋</span> Imported External Health Records & Provenance
            </h3>

            {provenances.length === 0 ? (
              <p className="text-sm text-slate-400">No external records imported yet.</p>
            ) : (
              <div className="space-y-4">
                {provenances.map((prov) => (
                  <div
                    key={prov.id}
                    className="p-4 rounded-lg bg-slate-900 border border-slate-800 flex justify-between items-center"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-100">{prov.resourceType}</span>
                        <span className="text-xs bg-slate-800 px-2 py-0.5 rounded text-slate-300">
                          {prov.externalResourceId}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        Source:{' '}
                        <strong className="text-slate-300">{prov.sourceOrganization.name}</strong>
                      </p>
                      <p className="text-xs text-slate-500">
                        Imported: {new Date(prov.importedAt).toLocaleString()}
                      </p>
                    </div>
                    <span className="text-xs font-semibold px-2 py-1 rounded bg-emerald-950 text-emerald-400 border border-emerald-800">
                      VERIFIED PROVENANCE
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal for Granting External Consent */}
      {showGrantModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-700 rounded-xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="text-lg font-bold text-emerald-400 mb-4">Grant External Sharing Consent</h3>
            <form onSubmit={handleGrantConsent} className="space-y-4 text-sm">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Target Organization / Hospital Name</label>
                <input
                  type="text"
                  placeholder="e.g. City Memorial Hospital"
                  value={targetOrgId}
                  onChange={(e) => setTargetOrgId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded p-2.5 text-slate-100"
                  required
                />
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Select Data Scopes</label>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {['LAB_REPORTS', 'PRESCRIPTIONS', 'MEDICAL_RECORDS', 'DOCUMENTS', 'APPOINTMENTS'].map(
                    (scope) => (
                      <label key={scope} className="flex items-center gap-2 text-slate-300 bg-slate-950 p-2 rounded border border-slate-800">
                        <input
                          type="checkbox"
                          checked={selectedScopes.includes(scope)}
                          onChange={(e) => {
                            if (e.target.checked) setSelectedScopes([...selectedScopes, scope]);
                            else setSelectedScopes(selectedScopes.filter((s) => s !== scope));
                          }}
                        />
                        {scope}
                      </label>
                    ),
                  )}
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">Clinical Purpose</label>
                <input
                  type="text"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded p-2.5 text-slate-100"
                  required
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowGrantModal(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-300 rounded font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded font-medium"
                >
                  Authorize Sharing
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
