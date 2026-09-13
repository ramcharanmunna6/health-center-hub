import { AnyFhirResource } from '../fhir/fhir-r4.types';

export interface IntegrationAuthCredentials {
  apiKey?: string;
  clientId?: string;
  clientSecret?: string;
  token?: string;
  endpointUrl?: string;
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
}
