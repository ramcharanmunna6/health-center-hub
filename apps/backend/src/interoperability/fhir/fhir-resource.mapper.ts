import { Injectable, Optional } from '@nestjs/common';
import {
  AnyFhirResource,
  FhirPatientResource,
  FhirPractitionerResource,
  FhirOrganizationResource,
  FhirEncounterResource,
  FhirObservationResource,
  FhirDiagnosticReportResource,
  FhirMedicationRequestResource,
  FhirDocumentReferenceResource,
  FhirAppointmentResource,
  FhirConsentResource,
} from './fhir-r4.types';
import { FhirReferenceBuilder } from './references/fhir-reference.builder';
import { FhirIdentifierBuilder } from './identifiers/fhir-identifier.builder';
import { FHIR_VERSION } from './fhir-version.service';

export interface MapperOptions {
  lastUpdated?: string;
  sourceSystem?: string;
}

const DEFAULT_SOURCE = 'HealthCenterHub';
const STATIC_DETERMINISTIC_TIMESTAMP = '2026-01-01T00:00:00.000Z';

@Injectable()
export class FhirResourceMapper {
  private readonly refBuilder: FhirReferenceBuilder;
  private readonly idBuilder: FhirIdentifierBuilder;

  constructor(
    @Optional() refBuilder?: FhirReferenceBuilder,
    @Optional() idBuilder?: FhirIdentifierBuilder,
  ) {
    this.refBuilder = refBuilder || new FhirReferenceBuilder();
    this.idBuilder = idBuilder || new FhirIdentifierBuilder();
  }

  private resolveTimestamp(dateInput?: Date | string | null, fallback?: string): string {
    if (!dateInput) {
      return fallback || STATIC_DETERMINISTIC_TIMESTAMP;
    }
    if (dateInput instanceof Date) {
      return dateInput.toISOString();
    }
    const str = String(dateInput);
    try {
      const parsed = new Date(str);
      if (!isNaN(parsed.getTime())) {
        return parsed.toISOString();
      }
    } catch {
      // Fallthrough
    }
    return str || fallback || STATIC_DETERMINISTIC_TIMESTAMP;
  }

  /**
   * Convert Internal Patient model to FHIR Patient resource.
   * Deterministic: uses patient.updatedAt or options.lastUpdated if provided.
   */
  toFhirPatient(
    patient: {
      id: string;
      fullName: string;
      dateOfBirth: Date | string;
      gender: string;
      phone: string;
      address?: string | null;
      updatedAt?: Date | string | null;
      createdAt?: Date | string | null;
    },
    options?: MapperOptions,
  ): FhirPatientResource {
    const nameParts = (patient.fullName || '').trim().split(/\s+/);
    const givenName = nameParts.length > 1 ? nameParts.slice(0, -1).join(' ') : nameParts[0] || 'Unknown';
    const familyName = nameParts.length > 1 ? nameParts[nameParts.length - 1] : 'Unknown';

    let gender: 'male' | 'female' | 'other' | 'unknown' = 'unknown';
    const g = (patient.gender || '').toLowerCase();
    if (g === 'male' || g === 'm') gender = 'male';
    else if (g === 'female' || g === 'f') gender = 'female';
    else if (g === 'other') gender = 'other';

    const lastUpdated = options?.lastUpdated || this.resolveTimestamp(patient.updatedAt || patient.createdAt);
    const birthDateStr = this.resolveTimestamp(patient.dateOfBirth).split('T')[0];

    return {
      resourceType: 'Patient',
      id: patient.id,
      meta: {
        versionId: FHIR_VERSION,
        lastUpdated,
        source: options?.sourceSystem || DEFAULT_SOURCE,
      },
      identifier: [this.idBuilder.buildInternalIdentifier('Patient', patient.id)],
      active: true,
      name: [
        {
          use: 'official',
          text: patient.fullName,
          given: [givenName],
          family: familyName,
        },
      ],
      gender,
      birthDate: birthDateStr,
      telecom: [
        {
          system: 'phone',
          value: patient.phone,
          use: 'mobile',
        },
      ],
      address: patient.address ? [{ text: patient.address }] : [],
    };
  }

  /**
   * Convert Internal Doctor model to FHIR Practitioner.
   * Deterministic. Excludes auth details, password hashes, secrets.
   */
  toFhirPractitioner(
    doctor: {
      id: string;
      user?: { email?: string } | null;
      specialization: string;
      licenseNumber: string;
      department: string;
      updatedAt?: Date | string | null;
      createdAt?: Date | string | null;
    },
    options?: MapperOptions,
  ): FhirPractitionerResource {
    const lastUpdated = options?.lastUpdated || this.resolveTimestamp(doctor.updatedAt || doctor.createdAt);

    const identifiers = [
      this.idBuilder.buildInternalIdentifier('Practitioner', doctor.id),
    ];
    if (doctor.licenseNumber) {
      identifiers.push(this.idBuilder.buildExternalIdentifier('urn:license-number', doctor.licenseNumber));
    }

    return {
      resourceType: 'Practitioner',
      id: doctor.id,
      meta: {
        versionId: FHIR_VERSION,
        lastUpdated,
        source: options?.sourceSystem || DEFAULT_SOURCE,
      },
      identifier: identifiers,
      active: true,
      telecom: doctor.user?.email
        ? [{ system: 'email', value: doctor.user.email }]
        : [],
    };
  }

  /**
   * Convert Internal Hospital model to FHIR Organization.
   * Deterministic. Excludes authConfig, integration credentials, secrets.
   */
  toFhirOrganization(
    hospital: {
      id: string;
      name: string;
      code: string;
      address: string;
      phone: string;
      email: string;
      updatedAt?: Date | string | null;
      createdAt?: Date | string | null;
    },
    options?: MapperOptions,
  ): FhirOrganizationResource {
    const lastUpdated = options?.lastUpdated || this.resolveTimestamp(hospital.updatedAt || hospital.createdAt);

    return {
      resourceType: 'Organization',
      id: hospital.id,
      meta: {
        versionId: FHIR_VERSION,
        lastUpdated,
        source: options?.sourceSystem || DEFAULT_SOURCE,
      },
      identifier: [
        this.idBuilder.buildInternalIdentifier('Organization', hospital.id),
        this.idBuilder.buildExternalIdentifier('urn:hospital-code', hospital.code),
      ],
      active: true,
      name: hospital.name,
      telecom: [
        { system: 'phone', value: hospital.phone },
        { system: 'email', value: hospital.email },
      ],
      address: [{ text: hospital.address }],
    };
  }

  /**
   * Convert Internal MedicalRecord / Visit to FHIR Encounter.
   */
  toFhirEncounter(
    record: {
      id: string;
      patientId: string;
      doctorId: string;
      hospitalId: string;
      type: string;
      recordDate: Date | string;
      updatedAt?: Date | string | null;
    },
    options?: MapperOptions,
  ): FhirEncounterResource {
    const recordIso = this.resolveTimestamp(record.recordDate);
    const lastUpdated = options?.lastUpdated || this.resolveTimestamp(record.updatedAt || record.recordDate);

    return {
      resourceType: 'Encounter',
      id: record.id,
      meta: {
        versionId: FHIR_VERSION,
        lastUpdated,
        source: options?.sourceSystem || DEFAULT_SOURCE,
      },
      identifier: [this.idBuilder.buildInternalIdentifier('Encounter', record.id)],
      status: 'finished',
      class: { code: record.type, display: record.type },
      subject: this.refBuilder.buildReference('Patient', record.patientId),
      participant: [{ individual: this.refBuilder.buildReference('Practitioner', record.doctorId) }],
      serviceProvider: this.refBuilder.buildReference('Organization', record.hospitalId),
      period: { start: recordIso },
    };
  }

  /**
   * Convert Internal MedicalRecord (Lab/Observation) to FHIR Observation.
   */
  toFhirObservation(
    record: {
      id: string;
      patientId: string;
      title: string;
      summary: string;
      recordDate: Date | string;
      updatedAt?: Date | string | null;
    },
    options?: MapperOptions,
  ): FhirObservationResource {
    const recordIso = this.resolveTimestamp(record.recordDate);
    const lastUpdated = options?.lastUpdated || this.resolveTimestamp(record.updatedAt || record.recordDate);

    return {
      resourceType: 'Observation',
      id: record.id,
      meta: {
        versionId: FHIR_VERSION,
        lastUpdated,
        source: options?.sourceSystem || DEFAULT_SOURCE,
      },
      identifier: [this.idBuilder.buildInternalIdentifier('Observation', record.id)],
      status: 'final',
      code: { text: record.title },
      subject: this.refBuilder.buildReference('Patient', record.patientId),
      effectiveDateTime: recordIso,
      valueString: record.summary,
    };
  }

  /**
   * Convert Internal MedicalRecord (Lab Report) to FHIR DiagnosticReport.
   */
  toFhirDiagnosticReport(
    record: {
      id: string;
      patientId: string;
      title: string;
      summary: string;
      clinicalNotes?: string | null;
      recordDate: Date | string;
      updatedAt?: Date | string | null;
    },
    options?: MapperOptions,
  ): FhirDiagnosticReportResource {
    const recordIso = this.resolveTimestamp(record.recordDate);
    const lastUpdated = options?.lastUpdated || this.resolveTimestamp(record.updatedAt || record.recordDate);

    return {
      resourceType: 'DiagnosticReport',
      id: record.id,
      meta: {
        versionId: FHIR_VERSION,
        lastUpdated,
        source: options?.sourceSystem || DEFAULT_SOURCE,
      },
      identifier: [this.idBuilder.buildInternalIdentifier('DiagnosticReport', record.id)],
      status: 'final',
      code: { text: record.title },
      subject: this.refBuilder.buildReference('Patient', record.patientId),
      effectiveDateTime: recordIso,
      conclusion: `${record.summary}${record.clinicalNotes ? ' — ' + record.clinicalNotes : ''}`,
    };
  }

  /**
   * Convert Internal Prescription to FHIR MedicationRequest.
   */
  toFhirMedicationRequest(
    prescription: {
      id: string;
      patientId: string;
      doctorId: string;
      prescriptionDate: Date | string;
      updatedAt?: Date | string | null;
      medications?: Array<{
        medicineName: string;
        dosage: string;
        frequency: string;
        duration: string;
        instructions?: string | null;
      }>;
    },
    options?: MapperOptions,
  ): FhirMedicationRequestResource {
    const medNames = (prescription.medications || [])
      .map((m) => `${m.medicineName} ${m.dosage} (${m.frequency}, ${m.duration})`)
      .join('; ');

    const dateIso = this.resolveTimestamp(prescription.prescriptionDate);
    const lastUpdated = options?.lastUpdated || this.resolveTimestamp(prescription.updatedAt || prescription.prescriptionDate);

    return {
      resourceType: 'MedicationRequest',
      id: prescription.id,
      meta: {
        versionId: FHIR_VERSION,
        lastUpdated,
        source: options?.sourceSystem || DEFAULT_SOURCE,
      },
      identifier: [this.idBuilder.buildInternalIdentifier('MedicationRequest', prescription.id)],
      status: 'active',
      intent: 'order',
      medicationCodeableConcept: { text: medNames || 'Medication Order' },
      subject: this.refBuilder.buildReference('Patient', prescription.patientId),
      authoredOn: dateIso,
      requester: this.refBuilder.buildReference('Practitioner', prescription.doctorId),
    };
  }

  /**
   * Convert Internal Document to FHIR DocumentReference.
   * NEVER exposes storageKey, private file paths, or signed URLs.
   */
  toFhirDocumentReference(
    doc: {
      id: string;
      patientId: string;
      category: string;
      title: string;
      fileName: string;
      mimeType: string;
      storageKey?: string;
      createdAt: Date | string;
      updatedAt?: Date | string | null;
    },
    options?: MapperOptions,
  ): FhirDocumentReferenceResource {
    const dateIso = this.resolveTimestamp(doc.createdAt);
    const lastUpdated = options?.lastUpdated || this.resolveTimestamp(doc.updatedAt || doc.createdAt);

    return {
      resourceType: 'DocumentReference',
      id: doc.id,
      meta: {
        versionId: FHIR_VERSION,
        lastUpdated,
        source: options?.sourceSystem || DEFAULT_SOURCE,
      },
      identifier: [this.idBuilder.buildInternalIdentifier('DocumentReference', doc.id)],
      status: 'current',
      subject: this.refBuilder.buildReference('Patient', doc.patientId),
      type: { text: doc.category },
      description: doc.title,
      date: dateIso,
      content: [
        {
          attachment: {
            contentType: doc.mimeType,
            title: doc.fileName,
            size: (doc as any).size,
            // Uses standard abstract URN, NOT private storage keys or file paths
            url: `urn:healthcenterhub:document-storage:${doc.id}`,
          },
        },
      ],
    };
  }

  /**
   * Convert Internal Appointment to FHIR Appointment.
   */
  toFhirAppointment(
    apt: {
      id: string;
      patientId: string;
      doctorId: string;
      appointmentDate: Date | string;
      slotTime: string;
      status: string;
      reason?: string | null;
      updatedAt?: Date | string | null;
      createdAt?: Date | string | null;
    },
    options?: MapperOptions,
  ): FhirAppointmentResource {
    let status: 'proposed' | 'pending' | 'booked' | 'arrived' | 'fulfilled' | 'cancelled' = 'booked';
    const s = (apt.status || '').toUpperCase();
    if (s === 'SCHEDULED') status = 'booked';
    else if (s === 'CHECKED_IN') status = 'arrived';
    else if (s === 'COMPLETED') status = 'fulfilled';
    else if (s === 'CANCELLED') status = 'cancelled';

    const dateStr = this.resolveTimestamp(apt.appointmentDate).split('T')[0];
    const startIso = `${dateStr}T${apt.slotTime || '09:00'}:00.000Z`;
    const lastUpdated = options?.lastUpdated || this.resolveTimestamp(apt.updatedAt || apt.createdAt || apt.appointmentDate);

    return {
      resourceType: 'Appointment',
      id: apt.id,
      meta: {
        versionId: FHIR_VERSION,
        lastUpdated,
        source: options?.sourceSystem || DEFAULT_SOURCE,
      },
      identifier: [this.idBuilder.buildInternalIdentifier('Appointment', apt.id)],
      status,
      serviceCategory: apt.reason ? [{ text: apt.reason }] : [],
      start: startIso,
      participant: [
        { actor: this.refBuilder.buildReference('Patient', apt.patientId), status: 'accepted' },
        { actor: this.refBuilder.buildReference('Practitioner', apt.doctorId), status: 'accepted' },
      ],
    };
  }

  /**
   * Convert Internal Consent / ExternalConsent to FHIR Consent.
   */
  toFhirConsent(
    consent: {
      id: string;
      patientId: string;
      grantedScopes: string;
      purpose: string;
      status: string;
      grantedAt: Date | string;
      expiresAt: Date | string;
      updatedAt?: Date | string | null;
    },
    options?: MapperOptions,
  ): FhirConsentResource {
    let fhirStatus: 'draft' | 'proposed' | 'active' | 'rejected' | 'inactive' | 'entered-in-error' = 'active';
    if (consent.status === 'REVOKED' || consent.status === 'EXPIRED') {
      fhirStatus = 'inactive';
    } else if (consent.status === 'DENIED') {
      fhirStatus = 'rejected';
    }

    const grantedIso = this.resolveTimestamp(consent.grantedAt);
    const expiresIso = this.resolveTimestamp(consent.expiresAt);
    const lastUpdated = options?.lastUpdated || this.resolveTimestamp(consent.updatedAt || consent.grantedAt);

    return {
      resourceType: 'Consent',
      id: consent.id,
      meta: {
        versionId: FHIR_VERSION,
        lastUpdated,
        source: options?.sourceSystem || DEFAULT_SOURCE,
      },
      identifier: [this.idBuilder.buildInternalIdentifier('Consent', consent.id)],
      status: fhirStatus,
      scope: { text: consent.grantedScopes },
      category: [{ text: 'Patient Healthcare Information Sharing' }],
      patient: this.refBuilder.buildReference('Patient', consent.patientId),
      dateTime: grantedIso,
      provision: {
        type: consent.status === 'ACTIVE' ? 'permit' : 'deny',
        period: {
          start: grantedIso,
          end: expiresIso,
        },
        purpose: [{ display: consent.purpose, code: 'TREAT' }],
      },
    };
  }
}
