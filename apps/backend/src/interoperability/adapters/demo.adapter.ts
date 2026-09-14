import { Injectable } from '@nestjs/common';
import { IntegrationAdapter, IntegrationAuthCredentials } from './integration-adapter.interface';
import { AnyFhirResource } from '../fhir/fhir-r4.types';

/**
 * M11.1 — Demo Integration Adapter
 *
 * A safe, synthetic-data-only adapter for development and controlled pilot use.
 * This adapter NEVER contacts any external system.
 * All responses are deterministic synthetic data suitable for testing and demo.
 *
 * Future adapters (e.g. FhirR4Adapter, HisAdapter) will implement the same
 * IntegrationAdapter interface and be registered in the AdapterRegistryService.
 */
@Injectable()
export class DemoIntegrationAdapter implements IntegrationAdapter {
  readonly adapterType = 'DEMO';

  /**
   * Simulates successful authentication using synthetic credentials.
   * In demo mode, any credentials except explicitly invalid ones succeed.
   * Real credentials must NEVER be stored or passed for DEMO adapters.
   */
  async authenticate(credentials: IntegrationAuthCredentials): Promise<boolean> {
    // Synthetic-only: reject obviously invalid demo keys
    if (credentials.apiKey === 'invalid-key' || credentials.apiKey === 'REJECT') {
      return false;
    }
    return true; // Demo: all other credentials succeed
  }

  /**
   * Returns synthetic patient data. Does NOT query any real hospital system.
   */
  async lookupPatient(
    _hospitalId: string,
    query: { externalId?: string; phone?: string; email?: string; dob?: string },
  ): Promise<AnyFhirResource | null> {
    const syntheticId = query.externalId || 'DEMO-PAT-001';
    return {
      resourceType: 'Patient',
      id: syntheticId,
      meta: {
        lastUpdated: new Date().toISOString(),
        source: 'DemoIntegrationAdapter:Synthetic',
      },
      identifier: [{ system: 'urn:demo-integration:patient-id', value: syntheticId }],
      active: true,
      name: [{ use: 'official', text: 'Demo Patient', family: 'Patient', given: ['Demo'] }],
      gender: 'unknown',
      birthDate: query.dob || '1990-01-01',
      telecom: [{ system: 'phone', value: query.phone || '+0-000-000-0000' }],
    };
  }

  /**
   * Returns synthetic FHIR resource data. Does NOT import real clinical data.
   */
  async fetchData(
    _hospitalId: string,
    patientId: string,
    resourceType: string,
  ): Promise<AnyFhirResource[]> {
    if (resourceType === 'DiagnosticReport') {
      return [
        {
          resourceType: 'DiagnosticReport',
          id: `DEMO-LAB-${Date.now()}`,
          meta: {
            lastUpdated: new Date().toISOString(),
            source: 'DemoIntegrationAdapter:Synthetic',
          },
          status: 'final',
          code: { text: 'Demo Metabolic Panel (Synthetic Data Only)' },
          subject: { reference: `Patient/${patientId}` },
          effectiveDateTime: new Date().toISOString(),
          conclusion:
            'SYNTHETIC DATA: All parameters within normal range. This is a demo record only — not real clinical data.',
        },
      ];
    }
    return [];
  }

  /**
   * Simulates data submission. Does NOT send data to any external system.
   */
  async submitData(
    _hospitalId: string,
    resource: AnyFhirResource,
  ): Promise<{ success: boolean; externalId: string }> {
    const extId = `DEMO-ACK-${resource.resourceType.toUpperCase()}-${Date.now()}`;
    return {
      success: true,
      externalId: extId,
    };
  }

  /**
   * Handles errors safely without exposing internal infrastructure details.
   */
  handleError(error: any): { code: string; message: string } {
    return {
      code: 'DEMO_ADAPTER_ERROR',
      message:
        error?.message || 'Demo adapter encountered a synthetic operational anomaly.',
    };
  }

  /**
   * M11.1 — Safe connection test.
   * Returns a deterministic CONNECTED result without any network call.
   */
  async testConnection(): Promise<{ status: 'CONNECTED'; adapterType: string; message: string; timestamp: string }> {
    return {
      status: 'CONNECTED',
      adapterType: this.adapterType,
      message: 'Demo adapter connection test successful. No external system was contacted.',
      timestamp: new Date().toISOString(),
    };
  }
}
