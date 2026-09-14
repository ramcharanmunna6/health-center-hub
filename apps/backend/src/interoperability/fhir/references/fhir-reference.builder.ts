import { Injectable, BadRequestException } from '@nestjs/common';
import { FhirReference, FhirResourceType } from '../fhir-r4.types';
import { SUPPORTED_RESOURCE_TYPES } from '../fhir-resource-type.registry';

@Injectable()
export class FhirReferenceBuilder {
  /**
   * Safely build a FHIR reference object
   */
  buildReference(resourceType: FhirResourceType | string, id: string, display?: string): FhirReference {
    if (!resourceType || typeof resourceType !== 'string') {
      throw new BadRequestException('Invalid reference: resourceType is required.');
    }
    if (!id || typeof id !== 'string' || id.trim() === '') {
      throw new BadRequestException('Invalid reference: id is required.');
    }

    const cleanType = resourceType.trim();
    const cleanId = id.trim();

    // Prevent path traversal or unsafe characters in reference IDs
    if (!/^[a-zA-Z0-9\-_]+$/.test(cleanId)) {
      throw new BadRequestException(`Invalid reference ID format: "${cleanId}" contains invalid characters.`);
    }

    const ref: FhirReference = {
      reference: `${cleanType}/${cleanId}`,
      type: cleanType,
    };

    if (display && typeof display === 'string') {
      ref.display = display.trim();
    }

    return ref;
  }

  /**
   * Validate a reference string or object format (e.g. "Patient/abc-123")
   */
  validateReference(ref: any): { isValid: boolean; error?: string } {
    if (!ref) {
      return { isValid: false, error: 'Reference object or string is missing.' };
    }

    const refString = typeof ref === 'string' ? ref : ref.reference;
    if (!refString || typeof refString !== 'string') {
      return { isValid: false, error: 'Reference string is missing or invalid.' };
    }

    // Check standard pattern ResourceType/id
    const parts = refString.split('/');
    if (parts.length !== 2) {
      return { isValid: false, error: `Invalid reference format "${refString}". Expected "ResourceType/id".` };
    }

    const [type, id] = parts;
    if (!(SUPPORTED_RESOURCE_TYPES as string[]).includes(type)) {
      return { isValid: false, error: `Unsupported target resource type "${type}" in reference.` };
    }

    if (!id || !/^[a-zA-Z0-9\-_]+$/.test(id)) {
      return { isValid: false, error: `Invalid ID component in reference "${refString}".` };
    }

    return { isValid: true };
  }
}
