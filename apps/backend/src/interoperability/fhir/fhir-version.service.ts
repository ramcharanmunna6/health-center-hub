import { Injectable } from '@nestjs/common';

export const FHIR_VERSION = 'R4';
export const FHIR_VERSION_EXACT = '4.0.1';
export const FHIR_VERSION_URL = 'http://hl7.org/fhir/R4';

export interface FhirVersionMetadata {
  version: string;
  exactVersion: string;
  url: string;
  supportedResourcesCount: number;
  complianceStatement: string;
}

@Injectable()
export class FhirVersionService {
  /**
   * Returns central FHIR version information for Health Center Hub
   */
  getVersionInfo(): FhirVersionMetadata {
    return {
      version: FHIR_VERSION,
      exactVersion: FHIR_VERSION_EXACT,
      url: FHIR_VERSION_URL,
      supportedResourcesCount: 10,
      complianceStatement:
        'Health Center Hub supports FHIR Release 4 (v4.0.1) for a defined subset of 10 clinical and administrative resources.',
    };
  }

  /**
   * Validate if a given version string matches the supported FHIR version
   */
  isSupportedVersion(versionStr?: string): boolean {
    if (!versionStr) return true; // Default to current version if omitted
    const v = versionStr.trim().toUpperCase();
    return v === FHIR_VERSION || v === 'R4' || v === '4.0.1' || v === '4.0';
  }
}
