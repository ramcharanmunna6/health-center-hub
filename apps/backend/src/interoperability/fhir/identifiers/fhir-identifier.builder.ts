import { Injectable } from '@nestjs/common';
import { FhirIdentifier } from '../fhir-r4.types';

export const SYSTEM_PATIENT_ID = 'urn:healthcenterhub:patient-id';
export const SYSTEM_DOCTOR_ID = 'urn:healthcenterhub:doctor-id';
export const SYSTEM_HOSPITAL_ID = 'urn:healthcenterhub:hospital-id';
export const SYSTEM_ENCOUNTER_ID = 'urn:healthcenterhub:encounter-id';
export const SYSTEM_OBSERVATION_ID = 'urn:healthcenterhub:observation-id';
export const SYSTEM_DIAGNOSTIC_REPORT_ID = 'urn:healthcenterhub:diagnostic-report-id';
export const SYSTEM_MEDICATION_REQUEST_ID = 'urn:healthcenterhub:medication-request-id';
export const SYSTEM_DOCUMENT_ID = 'urn:healthcenterhub:document-id';
export const SYSTEM_APPOINTMENT_ID = 'urn:healthcenterhub:appointment-id';
export const SYSTEM_CONSENT_ID = 'urn:healthcenterhub:consent-id';

@Injectable()
export class FhirIdentifierBuilder {
  /**
   * Build a structured FHIR identifier with system namespace and value
   */
  buildIdentifier(system: string, value: string, use: string = 'official'): FhirIdentifier {
    return {
      system,
      value: String(value).trim(),
      use,
    };
  }

  /**
   * Build internal system identifier for Health Center Hub resources
   */
  buildInternalIdentifier(resourceType: string, internalId: string): FhirIdentifier {
    const systemMap: Record<string, string> = {
      Patient: SYSTEM_PATIENT_ID,
      Practitioner: SYSTEM_DOCTOR_ID,
      Organization: SYSTEM_HOSPITAL_ID,
      Encounter: SYSTEM_ENCOUNTER_ID,
      Observation: SYSTEM_OBSERVATION_ID,
      DiagnosticReport: SYSTEM_DIAGNOSTIC_REPORT_ID,
      MedicationRequest: SYSTEM_MEDICATION_REQUEST_ID,
      DocumentReference: SYSTEM_DOCUMENT_ID,
      Appointment: SYSTEM_APPOINTMENT_ID,
      Consent: SYSTEM_CONSENT_ID,
    };

    const system = systemMap[resourceType] || `urn:healthcenterhub:${resourceType.toLowerCase()}-id`;
    return this.buildIdentifier(system, internalId, 'official');
  }

  /**
   * Build external system identifier (e.g., license numbers, hospital code, national health ID)
   */
  buildExternalIdentifier(system: string, value: string, use: string = 'secondary'): FhirIdentifier {
    return this.buildIdentifier(system, value, use);
  }
}
