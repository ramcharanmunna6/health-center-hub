import { Injectable, BadRequestException } from '@nestjs/common';
import { AnyFhirResource, FhirResourceType } from './fhir-r4.types';

export const SUPPORTED_FHIR_RESOURCES: FhirResourceType[] = [
  'Patient',
  'Practitioner',
  'Organization',
  'Encounter',
  'Observation',
  'DiagnosticReport',
  'MedicationRequest',
  'DocumentReference',
  'Appointment',
  'Consent',
];

export interface FhirValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  resourceType?: string;
  resourceId?: string;
}

@Injectable()
export class FhirValidatorService {
  /**
   * Validate a FHIR resource payload safely
   */
  validateResource(payload: any): FhirValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!payload || typeof payload !== 'object') {
      return {
        isValid: false,
        errors: ['Invalid payload: must be a non-null JSON object.'],
        warnings: [],
      };
    }

    if (!payload.resourceType || typeof payload.resourceType !== 'string') {
      errors.push('Missing or invalid "resourceType" field.');
      return { isValid: false, errors, warnings };
    }

    const resourceType = payload.resourceType as FhirResourceType;
    if (!SUPPORTED_FHIR_RESOURCES.includes(resourceType)) {
      errors.push(
        `Unsupported FHIR resource type "${payload.resourceType}". Supported types: ${SUPPORTED_FHIR_RESOURCES.join(', ')}`,
      );
      return { isValid: false, errors, warnings, resourceType: payload.resourceType };
    }

    // Generic structural validation
    if (payload.id && typeof payload.id !== 'string') {
      errors.push('Optional field "id" must be a string if present.');
    }

    // Specific resource checks
    switch (resourceType) {
      case 'Patient':
        this.validatePatient(payload, errors, warnings);
        break;
      case 'Practitioner':
        this.validatePractitioner(payload, errors, warnings);
        break;
      case 'Organization':
        this.validateOrganization(payload, errors, warnings);
        break;
      case 'Encounter':
        this.validateEncounter(payload, errors, warnings);
        break;
      case 'Observation':
        this.validateObservation(payload, errors, warnings);
        break;
      case 'DiagnosticReport':
        this.validateDiagnosticReport(payload, errors, warnings);
        break;
      case 'MedicationRequest':
        this.validateMedicationRequest(payload, errors, warnings);
        break;
      case 'DocumentReference':
        this.validateDocumentReference(payload, errors, warnings);
        break;
      case 'Appointment':
        this.validateAppointment(payload, errors, warnings);
        break;
      case 'Consent':
        this.validateConsent(payload, errors, warnings);
        break;
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      resourceType,
      resourceId: payload.id,
    };
  }

  /**
   * Enforce validation or throw BadRequestException
   */
  assertValidResource(payload: any): AnyFhirResource {
    const result = this.validateResource(payload);
    if (!result.isValid) {
      throw new BadRequestException({
        code: 'FHIR_VALIDATION_FAILED',
        message: `FHIR resource validation failed: ${result.errors.join('; ')}`,
        errors: result.errors,
        warnings: result.warnings,
      });
    }
    return payload as AnyFhirResource;
  }

  private validatePatient(payload: any, errors: string[], warnings: string[]) {
    if (payload.name && !Array.isArray(payload.name)) {
      errors.push('Patient "name" must be an array.');
    }
    if (payload.gender && !['male', 'female', 'other', 'unknown'].includes(payload.gender)) {
      warnings.push(`Non-standard gender value "${payload.gender}".`);
    }
  }

  private validatePractitioner(payload: any, errors: string[], warnings: string[]) {
    if (payload.name && !Array.isArray(payload.name)) {
      errors.push('Practitioner "name" must be an array.');
    }
  }

  private validateOrganization(payload: any, errors: string[], warnings: string[]) {
    if (payload.name && typeof payload.name !== 'string') {
      errors.push('Organization "name" must be a string.');
    }
  }

  private validateEncounter(payload: any, errors: string[], warnings: string[]) {
    if (!payload.subject || typeof payload.subject !== 'object') {
      errors.push('Encounter requires a valid "subject" reference object.');
    }
  }

  private validateObservation(payload: any, errors: string[], warnings: string[]) {
    if (!payload.subject || typeof payload.subject !== 'object') {
      errors.push('Observation requires a valid "subject" reference object.');
    }
    if (!payload.code) {
      errors.push('Observation requires a "code" field.');
    }
  }

  private validateDiagnosticReport(payload: any, errors: string[], warnings: string[]) {
    if (!payload.subject || typeof payload.subject !== 'object') {
      errors.push('DiagnosticReport requires a valid "subject" reference object.');
    }
    if (!payload.code) {
      errors.push('DiagnosticReport requires a "code" field.');
    }
  }

  private validateMedicationRequest(payload: any, errors: string[], warnings: string[]) {
    if (!payload.subject || typeof payload.subject !== 'object') {
      errors.push('MedicationRequest requires a valid "subject" reference object.');
    }
  }

  private validateDocumentReference(payload: any, errors: string[], warnings: string[]) {
    if (!payload.subject || typeof payload.subject !== 'object') {
      errors.push('DocumentReference requires a valid "subject" reference object.');
    }
    if (!Array.isArray(payload.content) || payload.content.length === 0) {
      errors.push('DocumentReference requires a non-empty "content" array.');
    }
  }

  private validateAppointment(payload: any, errors: string[], warnings: string[]) {
    if (!Array.isArray(payload.participant) || payload.participant.length === 0) {
      errors.push('Appointment requires a non-empty "participant" array.');
    }
  }

  private validateConsent(payload: any, errors: string[], warnings: string[]) {
    if (!payload.patient || typeof payload.patient !== 'object') {
      errors.push('Consent requires a valid "patient" reference object.');
    }
  }
}
