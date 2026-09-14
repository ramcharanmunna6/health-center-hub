import { AnyFhirResource } from '../fhir/fhir-r4.types';

export interface IntegrationAuthCredentials {
  apiKey?: string;
  clientId?: string;
  clientSecret?: string;
  token?: string;
  endpointUrl?: string;
}

export interface AdapterHealthCheckResult {
  status: 'HEALTHY' | 'DEGRADED' | 'UNHEALTHY' | 'DISABLED';
  details?: any;
  timestamp: string;
}

export interface AdapterCapabilitiesResult {
  supportedResources: string[];
  supportedOperations: string[];
  fhirVersion: string;
  authMethods: string[];
}

export interface IntegrationAdapter {
  readonly adapterType: string;

  authenticate(credentials: IntegrationAuthCredentials): Promise<boolean>;

  lookupPatient(
    hospitalId: string,
    query: { externalId?: string; phone?: string; email?: string; dob?: string },
  ): Promise<AnyFhirResource | null>;

  fetchData(
    hospitalId: string,
    patientId: string,
    resourceType: string,
  ): Promise<AnyFhirResource[]>;

  submitData(
    hospitalId: string,
    resource: AnyFhirResource,
  ): Promise<{ success: boolean; externalId: string }>;

  handleError(error: any): { code: string; message: string };

  testConnection?(
    credentials?: IntegrationAuthCredentials,
    baseUrl?: string,
  ): Promise<{ status: 'CONNECTED' | 'FAILED' | 'UNREACHABLE'; adapterType: string; message: string; timestamp: string }>;

  healthCheck?(
    credentials?: IntegrationAuthCredentials,
    baseUrl?: string,
  ): Promise<AdapterHealthCheckResult>;

  capabilities?(): Promise<AdapterCapabilitiesResult>;

  importPatientData?(
    hospitalId: string,
    patientId: string,
    resourceTypes?: string[],
  ): Promise<AnyFhirResource[]>;

  exportPatientData?(
    hospitalId: string,
    patientId: string,
    resources: AnyFhirResource[],
  ): Promise<{ success: boolean; exportedCount: number }>;
}

