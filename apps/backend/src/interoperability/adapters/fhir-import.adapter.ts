import { Injectable, BadRequestException } from '@nestjs/common';

export interface ConnectionValidationResult {
  connected: boolean;
  details?: string;
  environment?: string;
}

export interface FhirImportAdapter {
  validateConnection(config: any): Promise<ConnectionValidationResult>;
  fetchPatientBundle(externalPatientId: string, requestedResources: string[]): Promise<any>;
}

/**
 * DEMO FHIR Import Adapter (M11.5)
 * Operates 100% locally with synthetic FHIR R4 payloads.
 * Strictly performs NO external network calls.
 */
@Injectable()
export class DemoFhirImportAdapter implements FhirImportAdapter {
  async validateConnection(config: any): Promise<ConnectionValidationResult> {
    return {
      connected: true,
      details: 'Demo Adapter connected locally to synthetic FHIR R4 repository.',
      environment: config?.environment || 'DEMO',
    };
  }

  async fetchPatientBundle(externalPatientId: string, requestedResources: string[] = []): Promise<any> {
    const resources: any[] = [];
    const includeAll = requestedResources.length === 0 || requestedResources.includes('ALL');

    // 1. Patient Context (Metadata Context Only)
    if (includeAll || requestedResources.includes('Patient')) {
      resources.push({
        resourceType: 'Patient',
        id: `patient-${externalPatientId}`,
        identifier: [
          {
            system: 'http://hospital.example.org/patients',
            value: externalPatientId,
          },
        ],
        name: [{ family: 'Doe', given: ['Jane'] }],
        gender: 'female',
        birthDate: '1990-05-15',
      });
    }

    // 2. Observation (Lab Panel)
    if (includeAll || requestedResources.includes('Observation')) {
      resources.push({
        resourceType: 'Observation',
        id: `obs-hb-${externalPatientId}`,
        status: 'final',
        category: [
          {
            coding: [
              {
                system: 'http://terminology.hl7.org/CodeSystem/observation-category',
                code: 'laboratory',
                display: 'Laboratory',
              },
            ],
          },
        ],
        code: {
          text: 'Hemoglobin A1c panel',
          coding: [{ system: 'http://loinc.org', code: '4548-4', display: 'Hgb A1c MFr Bld' }],
        },
        subject: { reference: `Patient/patient-${externalPatientId}` },
        effectiveDateTime: new Date().toISOString(),
        valueQuantity: { value: 5.7, unit: '%', system: 'http://unitsofmeasure.org', code: '%' },
      });
    }

    // 3. DiagnosticReport
    if (includeAll || requestedResources.includes('DiagnosticReport')) {
      resources.push({
        resourceType: 'DiagnosticReport',
        id: `diag-cbc-${externalPatientId}`,
        status: 'final',
        code: {
          text: 'Complete Blood Count (CBC) Panel',
          coding: [{ system: 'http://loinc.org', code: '58410-2', display: 'CBC panel' }],
        },
        subject: { reference: `Patient/patient-${externalPatientId}` },
        effectiveDateTime: new Date().toISOString(),
        conclusion: 'Normal blood count within standard reference ranges.',
      });
    }

    // 4. MedicationRequest
    if (includeAll || requestedResources.includes('MedicationRequest')) {
      resources.push({
        resourceType: 'MedicationRequest',
        id: `med-amox-${externalPatientId}`,
        status: 'active',
        intent: 'order',
        medicationCodeableConcept: {
          text: 'Amoxicillin 500mg Oral Capsule',
          coding: [{ system: 'http://www.nlm.nih.gov/research/uil/rxnorm', code: '308182' }],
        },
        subject: { reference: `Patient/patient-${externalPatientId}` },
        authoredOn: new Date().toISOString(),
      });
    }

    // 5. DocumentReference (Metadata Only - Safe Synthetic Attachment)
    if (includeAll || requestedResources.includes('DocumentReference')) {
      resources.push({
        resourceType: 'DocumentReference',
        id: `doc-discharge-${externalPatientId}`,
        status: 'current',
        docStatus: 'final',
        type: {
          text: 'Discharge Summary Note',
          coding: [{ system: 'http://loinc.org', code: '18842-5', display: 'Discharge summary' }],
        },
        subject: { reference: `Patient/patient-${externalPatientId}` },
        date: new Date().toISOString(),
        description: 'Hospital Discharge Summary Document Metadata',
        content: [
          {
            attachment: {
              contentType: 'application/pdf',
              title: 'discharge_summary.pdf',
              size: 2048,
            },
          },
        ],
      });
    }

    // 6. Appointment
    if (includeAll || requestedResources.includes('Appointment')) {
      resources.push({
        resourceType: 'Appointment',
        id: `appt-followup-${externalPatientId}`,
        status: 'booked',
        serviceCategory: [{ text: 'Cardiology Follow-up Consultation' }],
        start: new Date(Date.now() + 86400000 * 3).toISOString(),
        participant: [
          {
            actor: { reference: `Patient/patient-${externalPatientId}` },
            status: 'accepted',
          },
        ],
      });
    }

    return {
      resourceType: 'Bundle',
      id: `bundle-${externalPatientId}-${Date.now()}`,
      type: 'collection',
      entry: resources.map((r) => ({ resource: r })),
    };
  }
}
