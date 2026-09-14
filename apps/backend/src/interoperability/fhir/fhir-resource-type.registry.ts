import { Injectable, BadRequestException } from '@nestjs/common';
import { FhirResourceType } from './fhir-r4.types';

export enum FhirResourceTypeEnum {
  PATIENT = 'Patient',
  PRACTITIONER = 'Practitioner',
  ORGANIZATION = 'Organization',
  ENCOUNTER = 'Encounter',
  OBSERVATION = 'Observation',
  DIAGNOSTIC_REPORT = 'DiagnosticReport',
  MEDICATION_REQUEST = 'MedicationRequest',
  DOCUMENT_REFERENCE = 'DocumentReference',
  APPOINTMENT = 'Appointment',
  CONSENT = 'Consent',
}

export const SUPPORTED_RESOURCE_TYPES: FhirResourceType[] = Object.values(FhirResourceTypeEnum) as FhirResourceType[];

@Injectable()
export class FhirResourceTypeRegistry {
  /**
   * Check if a resource type string is supported by Health Center Hub
   */
  isSupported(resourceType: string): boolean {
    if (!resourceType || typeof resourceType !== 'string') {
      return false;
    }
    return (SUPPORTED_RESOURCE_TYPES as string[]).includes(resourceType.trim());
  }

  /**
   * Get array of all supported FHIR resource types
   */
  getAllSupported(): FhirResourceType[] {
    return [...SUPPORTED_RESOURCE_TYPES];
  }

  /**
   * Safely assert that a resource type is supported.
   * Throws a structured BadRequestException if unsupported or malformed.
   */
  assertSupported(resourceType: string): FhirResourceType {
    if (!this.isSupported(resourceType)) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_FHIR_RESOURCE_TYPE',
        message: `FHIR resource type "${resourceType}" is not supported. Supported resources: ${SUPPORTED_RESOURCE_TYPES.join(', ')}`,
        resourceType,
      });
    }
    return resourceType as FhirResourceType;
  }
}
