import { Injectable } from '@nestjs/common';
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

@Injectable()
export class FhirResourceMapper {
  /**
   * Convert Internal Patient model to FHIR Patient resource
   */
  toFhirPatient(patient: {
    id: string;
    fullName: string;
    dateOfBirth: Date | string;
    gender: string;
    phone: string;
    address?: string | null;
  }): FhirPatientResource {
    const nameParts = (patient.fullName || '').split(' ');
    const givenName = nameParts.slice(0, -1).join(' ') || nameParts[0] || 'Unknown';
    const familyName = nameParts.length > 1 ? nameParts[nameParts.length - 1] : 'Unknown';

    let gender: 'male' | 'female' | 'other' | 'unknown' = 'unknown';
    const g = (patient.gender || '').toLowerCase();
    if (g === 'male' || g === 'm') gender = 'male';
    else if (g === 'female' || g === 'f') gender = 'female';
    else if (g === 'other') gender = 'other';

    return {
      resourceType: 'Patient',
      id: patient.id,
      meta: {
        lastUpdated: new Date().toISOString(),
        source: 'HealthCenterHub',
      },
      identifier: [
        {
          system: 'urn:healthcenterhub:patient-id',
          value: patient.id,
        },
      ],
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
      birthDate:
        patient.dateOfBirth instanceof Date
          ? patient.dateOfBirth.toISOString().split('T')[0]
          : String(patient.dateOfBirth).split('T')[0],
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
   * Convert Internal Doctor model to FHIR Practitioner
   */
  toFhirPractitioner(doctor: {
    id: string;
    user?: { email?: string };
    specialization: string;
    licenseNumber: string;
    department: string;
  }): FhirPractitionerResource {
    return {
      resourceType: 'Practitioner',
      id: doctor.id,
      meta: {
        lastUpdated: new Date().toISOString(),
        source: 'HealthCenterHub',
      },
      identifier: [
        { system: 'urn:healthcenterhub:doctor-id', value: doctor.id },
        { system: 'urn:license-number', value: doctor.licenseNumber },
      ],
      active: true,
      telecom: doctor.user?.email
        ? [{ system: 'email', value: doctor.user.email }]
        : [],
    };
  }

  /**
   * Convert Internal Hospital model to FHIR Organization
   */
  toFhirOrganization(hospital: {
    id: string;
    name: string;
    code: string;
    address: string;
    phone: string;
    email: string;
  }): FhirOrganizationResource {
    return {
      resourceType: 'Organization',
      id: hospital.id,
      meta: {
        lastUpdated: new Date().toISOString(),
        source: 'HealthCenterHub',
      },
      identifier: [
        { system: 'urn:healthcenterhub:hospital-id', value: hospital.id },
        { system: 'urn:hospital-code', value: hospital.code },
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
   * Convert Internal MedicalRecord / Visit to FHIR Encounter
   */
  toFhirEncounter(record: {
    id: string;
    patientId: string;
    doctorId: string;
    hospitalId: string;
    type: string;
    recordDate: Date | string;
  }): FhirEncounterResource {
    return {
      resourceType: 'Encounter',
      id: record.id,
      meta: { lastUpdated: new Date().toISOString(), source: 'HealthCenterHub' },
      identifier: [{ system: 'urn:healthcenterhub:encounter-id', value: record.id }],
      status: 'finished',
      class: { code: record.type, display: record.type },
      subject: { reference: `Patient/${record.patientId}` },
      participant: [{ individual: { reference: `Practitioner/${record.doctorId}` } }],
      serviceProvider: { reference: `Organization/${record.hospitalId}` },
      period: {
        start:
          record.recordDate instanceof Date
            ? record.recordDate.toISOString()
            : String(record.recordDate),
      },
    };
  }

  /**
   * Convert Internal MedicalRecord (Lab/Observation) to FHIR Observation
   */
  toFhirObservation(record: {
    id: string;
    patientId: string;
    title: string;
    summary: string;
    recordDate: Date | string;
  }): FhirObservationResource {
    return {
      resourceType: 'Observation',
      id: record.id,
      meta: { lastUpdated: new Date().toISOString(), source: 'HealthCenterHub' },
      identifier: [{ system: 'urn:healthcenterhub:observation-id', value: record.id }],
      status: 'final',
      code: { text: record.title },
      subject: { reference: `Patient/${record.patientId}` },
      effectiveDateTime:
        record.recordDate instanceof Date
          ? record.recordDate.toISOString()
          : String(record.recordDate),
      valueString: record.summary,
    };
  }

  /**
   * Convert Internal MedicalRecord (Lab Report) to FHIR DiagnosticReport
   */
  toFhirDiagnosticReport(record: {
    id: string;
    patientId: string;
    title: string;
    summary: string;
    clinicalNotes?: string | null;
    recordDate: Date | string;
  }): FhirDiagnosticReportResource {
    return {
      resourceType: 'DiagnosticReport',
      id: record.id,
      meta: { lastUpdated: new Date().toISOString(), source: 'HealthCenterHub' },
      identifier: [{ system: 'urn:healthcenterhub:diagnostic-report-id', value: record.id }],
      status: 'final',
      code: { text: record.title },
      subject: { reference: `Patient/${record.patientId}` },
      effectiveDateTime:
        record.recordDate instanceof Date
          ? record.recordDate.toISOString()
          : String(record.recordDate),
      conclusion: `${record.summary}${record.clinicalNotes ? ' — ' + record.clinicalNotes : ''}`,
    };
  }

  /**
   * Convert Internal Prescription to FHIR MedicationRequest
   */
  toFhirMedicationRequest(prescription: {
    id: string;
    patientId: string;
    doctorId: string;
    prescriptionDate: Date | string;
    medications?: Array<{
      medicineName: string;
      dosage: string;
      frequency: string;
      duration: string;
      instructions?: string | null;
    }>;
  }): FhirMedicationRequestResource {
    const medNames = (prescription.medications || [])
      .map((m) => `${m.medicineName} ${m.dosage} (${m.frequency}, ${m.duration})`)
      .join('; ');

    return {
      resourceType: 'MedicationRequest',
      id: prescription.id,
      meta: { lastUpdated: new Date().toISOString(), source: 'HealthCenterHub' },
      identifier: [{ system: 'urn:healthcenterhub:medication-request-id', value: prescription.id }],
      status: 'active',
      intent: 'order',
      medicationCodeableConcept: { text: medNames || 'Medication Order' },
      subject: { reference: `Patient/${prescription.patientId}` },
      authoredOn:
        prescription.prescriptionDate instanceof Date
          ? prescription.prescriptionDate.toISOString()
          : String(prescription.prescriptionDate),
      requester: { reference: `Practitioner/${prescription.doctorId}` },
    };
  }

  /**
   * Convert Internal Document to FHIR DocumentReference
   */
  toFhirDocumentReference(doc: {
    id: string;
    patientId: string;
    category: string;
    title: string;
    fileName: string;
    mimeType: string;
    storageKey: string;
    createdAt: Date | string;
  }): FhirDocumentReferenceResource {
    return {
      resourceType: 'DocumentReference',
      id: doc.id,
      meta: { lastUpdated: new Date().toISOString(), source: 'HealthCenterHub' },
      identifier: [{ system: 'urn:healthcenterhub:document-id', value: doc.id }],
      status: 'current',
      subject: { reference: `Patient/${doc.patientId}` },
      type: { text: doc.category },
      description: doc.title,
      date:
        doc.createdAt instanceof Date ? doc.createdAt.toISOString() : String(doc.createdAt),
      content: [
        {
          attachment: {
            contentType: doc.mimeType,
            title: doc.fileName,
            url: `urn:healthcenterhub:storage:${doc.id}`,
          },
        },
      ],
    };
  }

  /**
   * Convert Internal Appointment to FHIR Appointment
   */
  toFhirAppointment(apt: {
    id: string;
    patientId: string;
    doctorId: string;
    appointmentDate: Date | string;
    slotTime: string;
    status: string;
    reason?: string | null;
  }): FhirAppointmentResource {
    let status: 'proposed' | 'pending' | 'booked' | 'arrived' | 'fulfilled' | 'cancelled' = 'booked';
    const s = (apt.status || '').toUpperCase();
    if (s === 'SCHEDULED') status = 'booked';
    else if (s === 'CHECKED_IN') status = 'arrived';
    else if (s === 'COMPLETED') status = 'fulfilled';
    else if (s === 'CANCELLED') status = 'cancelled';

    const dateStr =
      apt.appointmentDate instanceof Date
        ? apt.appointmentDate.toISOString().split('T')[0]
        : String(apt.appointmentDate).split('T')[0];

    const startIso = `${dateStr}T${apt.slotTime || '09:00'}:00.000Z`;

    return {
      resourceType: 'Appointment',
      id: apt.id,
      meta: { lastUpdated: new Date().toISOString(), source: 'HealthCenterHub' },
      identifier: [{ system: 'urn:healthcenterhub:appointment-id', value: apt.id }],
      status,
      serviceCategory: apt.reason ? [{ text: apt.reason }] : [],
      start: startIso,
      participant: [
        { actor: { reference: `Patient/${apt.patientId}` }, status: 'accepted' },
        { actor: { reference: `Practitioner/${apt.doctorId}` }, status: 'accepted' },
      ],
    };
  }

  /**
   * Convert Internal Consent / ExternalConsent to FHIR Consent
   */
  toFhirConsent(consent: {
    id: string;
    patientId: string;
    grantedScopes: string;
    purpose: string;
    status: string;
    grantedAt: Date | string;
    expiresAt: Date | string;
  }): FhirConsentResource {
    let fhirStatus: 'draft' | 'proposed' | 'active' | 'rejected' | 'inactive' | 'entered-in-error' =
      'active';
    if (consent.status === 'REVOKED' || consent.status === 'EXPIRED') {
      fhirStatus = 'inactive';
    } else if (consent.status === 'DENIED') {
      fhirStatus = 'rejected';
    }

    return {
      resourceType: 'Consent',
      id: consent.id,
      meta: { lastUpdated: new Date().toISOString(), source: 'HealthCenterHub' },
      identifier: [{ system: 'urn:healthcenterhub:consent-id', value: consent.id }],
      status: fhirStatus,
      scope: { text: consent.grantedScopes },
      category: [{ text: 'Patient Healthcare Information Sharing' }],
      patient: { reference: `Patient/${consent.patientId}` },
      dateTime:
        consent.grantedAt instanceof Date
          ? consent.grantedAt.toISOString()
          : String(consent.grantedAt),
      provision: {
        type: consent.status === 'ACTIVE' ? 'permit' : 'deny',
        period: {
          start:
            consent.grantedAt instanceof Date
              ? consent.grantedAt.toISOString()
              : String(consent.grantedAt),
          end:
            consent.expiresAt instanceof Date
              ? consent.expiresAt.toISOString()
              : String(consent.expiresAt),
        },
        purpose: [{ display: consent.purpose, code: 'TREAT' }],
      },
    };
  }
}
