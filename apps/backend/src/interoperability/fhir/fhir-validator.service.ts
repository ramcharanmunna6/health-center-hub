import { Injectable, BadRequestException, Optional } from '@nestjs/common';
import { AnyFhirResource, FhirResourceType } from './fhir-r4.types';
import { FhirResourceTypeRegistry, SUPPORTED_RESOURCE_TYPES } from './fhir-resource-type.registry';
import { FhirVersionService } from './fhir-version.service';

export interface FhirFieldError {
  path: string;
  message: string;
}

export interface FhirValidationResult {
  code: string;
  isValid: boolean;
  resourceType?: string;
  resourceId?: string;
  errors: FhirFieldError[];
  warnings: string[];
}

@Injectable()
export class FhirValidatorService {
  private readonly registry: FhirResourceTypeRegistry;
  private readonly versionService: FhirVersionService;

  constructor(
    @Optional() registry?: FhirResourceTypeRegistry,
    @Optional() versionService?: FhirVersionService,
  ) {
    this.registry = registry || new FhirResourceTypeRegistry();
    this.versionService = versionService || new FhirVersionService();
  }

  /**
   * Validate a FHIR resource payload safely and return structured validation errors.
   */
  validateResource(payload: any): FhirValidationResult {
    const errors: FhirFieldError[] = [];
    const warnings: string[] = [];

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return {
        code: 'FHIR_VALIDATION_FAILED',
        isValid: false,
        errors: [{ path: '$', message: 'Invalid payload: must be a non-null JSON object.' }],
        warnings: [],
      };
    }

    if (!payload.resourceType || typeof payload.resourceType !== 'string') {
      errors.push({ path: 'resourceType', message: 'Missing or invalid "resourceType" field.' });
      return {
        code: 'FHIR_VALIDATION_FAILED',
        isValid: false,
        errors,
        warnings,
      };
    }

    const resourceTypeStr = String(payload.resourceType).trim();
    if (!this.registry.isSupported(resourceTypeStr)) {
      errors.push({
        path: 'resourceType',
        message: `Unsupported FHIR resource type "${resourceTypeStr}". Supported types: ${SUPPORTED_RESOURCE_TYPES.join(', ')}`,
      });
      return {
        code: 'UNSUPPORTED_RESOURCE_TYPE',
        isValid: false,
        resourceType: resourceTypeStr,
        errors,
        warnings,
      };
    }

    const resourceType = resourceTypeStr as FhirResourceType;

    // Check optional id
    if (payload.id !== undefined && (typeof payload.id !== 'string' || payload.id.trim() === '')) {
      errors.push({ path: 'id', message: 'Optional field "id" must be a non-empty string if provided.' });
    }

    // Check meta.versionId if provided
    if (payload.meta?.versionId && !this.versionService.isSupportedVersion(payload.meta.versionId)) {
      warnings.push(`Resource specifies version "${payload.meta.versionId}", expected "R4".`);
    }

    // Specific resource rules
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

    const isValid = errors.length === 0;

    return {
      code: isValid ? 'FHIR_VALIDATION_SUCCESS' : 'FHIR_VALIDATION_FAILED',
      isValid,
      resourceType,
      resourceId: payload.id,
      errors,
      warnings,
    };
  }

  /**
   * Enforce validation or throw structured BadRequestException
   */
  assertValidResource(payload: any): AnyFhirResource {
    const result = this.validateResource(payload);
    if (!result.isValid) {
      const errorSummaries = result.errors.map((e) => `${e.path}: ${e.message}`).join('; ');
      throw new BadRequestException({
        code: 'FHIR_VALIDATION_FAILED',
        message: `FHIR resource validation failed: ${errorSummaries}`,
        resourceType: result.resourceType,
        errors: result.errors,
        warnings: result.warnings,
      });
    }
    return payload as AnyFhirResource;
  }

  private validateReferenceField(refObj: any, path: string, errors: FhirFieldError[]) {
    if (!refObj || typeof refObj !== 'object') {
      errors.push({ path, message: `Field "${path}" requires a valid reference object.` });
      return;
    }
    if (!refObj.reference || typeof refObj.reference !== 'string') {
      errors.push({ path: `${path}.reference`, message: `Field "${path}.reference" must contain a valid string reference.` });
    }
  }

  private validatePatient(payload: any, errors: FhirFieldError[], warnings: string[]) {
    if (payload.name !== undefined && !Array.isArray(payload.name)) {
      errors.push({ path: 'name', message: 'Patient "name" must be an array.' });
    }
    if (payload.telecom !== undefined && !Array.isArray(payload.telecom)) {
      errors.push({ path: 'telecom', message: 'Patient "telecom" must be an array.' });
    }
    if (payload.gender !== undefined && !['male', 'female', 'other', 'unknown'].includes(payload.gender)) {
      warnings.push(`Non-standard gender value "${payload.gender}".`);
    }
  }

  private validatePractitioner(payload: any, errors: FhirFieldError[], warnings: string[]) {
    if (payload.name !== undefined && !Array.isArray(payload.name)) {
      errors.push({ path: 'name', message: 'Practitioner "name" must be an array.' });
    }
    if (payload.telecom !== undefined && !Array.isArray(payload.telecom)) {
      errors.push({ path: 'telecom', message: 'Practitioner "telecom" must be an array.' });
    }
  }

  private validateOrganization(payload: any, errors: FhirFieldError[], warnings: string[]) {
    if (payload.name !== undefined && typeof payload.name !== 'string') {
      errors.push({ path: 'name', message: 'Organization "name" must be a string.' });
    }
  }

  private validateEncounter(payload: any, errors: FhirFieldError[], warnings: string[]) {
    this.validateReferenceField(payload.subject, 'subject', errors);
    if (payload.status === undefined) {
      errors.push({ path: 'status', message: 'Encounter requires a "status" field.' });
    }
  }

  private validateObservation(payload: any, errors: FhirFieldError[], warnings: string[]) {
    this.validateReferenceField(payload.subject, 'subject', errors);
    if (!payload.code || typeof payload.code !== 'object') {
      errors.push({ path: 'code', message: 'Observation requires a valid "code" object.' });
    }
    if (payload.status === undefined) {
      errors.push({ path: 'status', message: 'Observation requires a "status" field.' });
    }
  }

  private validateDiagnosticReport(payload: any, errors: FhirFieldError[], warnings: string[]) {
    this.validateReferenceField(payload.subject, 'subject', errors);
    if (!payload.code || typeof payload.code !== 'object') {
      errors.push({ path: 'code', message: 'DiagnosticReport requires a valid "code" object.' });
    }
    if (payload.status === undefined) {
      errors.push({ path: 'status', message: 'DiagnosticReport requires a "status" field.' });
    }
  }

  private validateMedicationRequest(payload: any, errors: FhirFieldError[], warnings: string[]) {
    this.validateReferenceField(payload.subject, 'subject', errors);
    if (payload.status === undefined) {
      errors.push({ path: 'status', message: 'MedicationRequest requires a "status" field.' });
    }
    if (payload.intent === undefined) {
      errors.push({ path: 'intent', message: 'MedicationRequest requires an "intent" field.' });
    }
  }

  private validateDocumentReference(payload: any, errors: FhirFieldError[], warnings: string[]) {
    this.validateReferenceField(payload.subject, 'subject', errors);
    if (!Array.isArray(payload.content) || payload.content.length === 0) {
      errors.push({ path: 'content', message: 'DocumentReference requires a non-empty "content" array.' });
    }
    if (payload.status === undefined) {
      errors.push({ path: 'status', message: 'DocumentReference requires a "status" field.' });
    }
  }

  private validateAppointment(payload: any, errors: FhirFieldError[], warnings: string[]) {
    if (!Array.isArray(payload.participant) || payload.participant.length === 0) {
      errors.push({ path: 'participant', message: 'Appointment requires a non-empty "participant" array.' });
    }
    if (payload.status === undefined) {
      errors.push({ path: 'status', message: 'Appointment requires a "status" field.' });
    }
  }

  private validateConsent(payload: any, errors: FhirFieldError[], warnings: string[]) {
    this.validateReferenceField(payload.patient, 'patient', errors);
    if (payload.status === undefined) {
      errors.push({ path: 'status', message: 'Consent requires a "status" field.' });
    }
    if (!payload.scope || typeof payload.scope !== 'object') {
      errors.push({ path: 'scope', message: 'Consent requires a "scope" object.' });
    }
  }
}
