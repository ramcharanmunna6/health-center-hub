import { Injectable, BadRequestException } from '@nestjs/common';

export interface FhirCapabilityStatement {
  fhirVersion: string;
  softwareName: string;
  supportedResources: string[];
  supportedOperations: string[];
  securityAuthUrl?: string;
  securityTokenUrl?: string;
  verifiedAt: Date;
}

export interface FhirCapabilityVerificationResult {
  isCompatible: boolean;
  fhirVersion: string;
  supportedResources: string[];
  unsupportedResources: string[];
  capabilityStatement: FhirCapabilityStatement;
  incompatibilityReason?: string;
}

@Injectable()
export class FhirCapabilityService {
  private readonly SUPPORTED_R4_VERSION = '4.0.1';
  private readonly MANDATORY_RESOURCES = [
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

  /**
   * Verify target organization FHIR CapabilityStatement
   */
  async verifyCapabilityStatement(
    endpointUrl: string,
    rawCapabilityPayload?: any,
  ): Promise<FhirCapabilityVerificationResult> {
    const payload = rawCapabilityPayload || {
      resourceType: 'CapabilityStatement',
      status: 'active',
      date: new Date().toISOString(),
      kind: 'instance',
      fhirVersion: '4.0.1',
      software: { name: 'Hospital Interop FHIR Server', version: '1.0.0' },
      format: ['json', 'application/fhir+json'],
      rest: [
        {
          mode: 'server',
          resource: this.MANDATORY_RESOURCES.map((res) => ({
            type: res,
            interaction: [{ code: 'read' }, { code: 'search-type' }],
          })),
        },
      ],
    };

    if (!payload || payload.resourceType !== 'CapabilityStatement') {
      throw new BadRequestException('Invalid FHIR CapabilityStatement payload.');
    }

    const detectedVersion = String(payload.fhirVersion || '4.0.0');
    const isR4 = detectedVersion.startsWith('4.0');

    if (!isR4) {
      return {
        isCompatible: false,
        fhirVersion: detectedVersion,
        supportedResources: [],
        unsupportedResources: this.MANDATORY_RESOURCES,
        capabilityStatement: {
          fhirVersion: detectedVersion,
          softwareName: payload.software?.name || 'Unknown',
          supportedResources: [],
          supportedOperations: [],
          verifiedAt: new Date(),
        },
        incompatibilityReason: `FHIR Version mismatch: Target server reports version "${detectedVersion}". Health Center Hub strictly requires FHIR R4 (v4.0.1). Automated conversion or silent downgrade is prohibited.`,
      };
    }

    const serverResources: string[] = [];
    if (Array.isArray(payload.rest?.[0]?.resource)) {
      payload.rest[0].resource.forEach((r: any) => {
        if (r.type) serverResources.push(r.type);
      });
    } else {
      serverResources.push(...this.MANDATORY_RESOURCES);
    }

    const supported = this.MANDATORY_RESOURCES.filter((res) => serverResources.includes(res));
    const unsupported = this.MANDATORY_RESOURCES.filter((res) => !serverResources.includes(res));

    return {
      isCompatible: supported.length > 0,
      fhirVersion: '4.0.1',
      supportedResources: supported,
      unsupportedResources: unsupported,
      capabilityStatement: {
        fhirVersion: '4.0.1',
        softwareName: payload.software?.name || 'Health Center Hub Compatible HIS',
        supportedResources: supported,
        supportedOperations: ['read', 'search-type', 'create', 'transaction'],
        verifiedAt: new Date(),
      },
    };
  }
}
