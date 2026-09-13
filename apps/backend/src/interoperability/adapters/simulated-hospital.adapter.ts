import { Injectable } from '@nestjs/common';
import { IntegrationAdapter, IntegrationAuthCredentials } from './integration-adapter.interface';
import { AnyFhirResource, FhirPatientResource, FhirDiagnosticReportResource } from '../fhir/fhir-r4.types';

@Injectable()
export class SimulatedHospitalAdapter implements IntegrationAdapter {
  readonly adapterType = 'SIMULATED';

  async authenticate(credentials: IntegrationAuthCredentials): Promise<boolean> {
    // Synthetic authentication simulation for dev/testing
    if (credentials.apiKey === 'invalid-key') {
      return false;
    }
    return true;
  }

  async lookupPatient(
    hospitalId: string,
    query: { externalId?: string; phone?: string; email?: string; dob?: string },
  ): Promise<AnyFhirResource | null> {
    const extId = query.externalId || 'SIM-PAT-001';
    const patientResource: FhirPatientResource = {
      resourceType: 'Patient',
      id: extId,
      meta: {
        lastUpdated: new Date().toISOString(),
        source: 'SimulatedHospitalHIS',
      },
      identifier: [
        { system: 'urn:simulated-hospital:patient-id', value: extId },
      ],
      active: true,
      name: [{ use: 'official', text: 'Jane Doe', family: 'Doe', given: ['Jane'] }],
      gender: 'female',
      birthDate: query.dob || '1990-05-15',
      telecom: [{ system: 'phone', value: query.phone || '+1-555-0199' }],
    };

    return patientResource;
  }

  async fetchData(
    hospitalId: string,
    patientId: string,
    resourceType: string,
  ): Promise<AnyFhirResource[]> {
    if (resourceType === 'DiagnosticReport') {
      const report: FhirDiagnosticReportResource = {
        resourceType: 'DiagnosticReport',
        id: `SIM-LAB-${Date.now()}`,
        meta: {
          lastUpdated: new Date().toISOString(),
          source: 'SimulatedHospitalHIS',
        },
        status: 'final',
        code: { text: 'Comprehensive Metabolic Panel (CMP)' },
        subject: { reference: `Patient/${patientId}` },
        effectiveDateTime: new Date().toISOString(),
        conclusion: 'All laboratory parameters within normal physiological limits.',
      };
      return [report];
    }

    return [];
  }

  async submitData(
    hospitalId: string,
    resource: AnyFhirResource,
  ): Promise<{ success: boolean; externalId: string }> {
    const extId = `SIM-ACK-${resource.resourceType.toUpperCase()}-${Date.now()}`;
    return {
      success: true,
      externalId: extId,
    };
  }

  handleError(error: any): { code: string; message: string } {
    return {
      code: 'SIMULATED_ADAPTER_ERROR',
      message: error?.message || 'Simulated adapter encountered an operational anomaly.',
    };
  }
}
