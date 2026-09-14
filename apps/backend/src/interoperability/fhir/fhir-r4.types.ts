// FHIR Release 4 (R4) Resource Interfaces for Health Center Hub Interoperability

export type FhirResourceType =
  | 'Patient'
  | 'Practitioner'
  | 'Organization'
  | 'Encounter'
  | 'Observation'
  | 'DiagnosticReport'
  | 'MedicationRequest'
  | 'DocumentReference'
  | 'Appointment'
  | 'Consent';

export interface FhirIdentifier {
  system?: string;
  value: string;
  use?: string;
}

export interface FhirCoding {
  system?: string;
  code?: string;
  display?: string;
}

export interface FhirCodeableConcept {
  coding?: FhirCoding[];
  text?: string;
}

export interface FhirReference {
  reference?: string; // e.g. "Patient/123"
  display?: string;
  type?: string;
}

export interface FhirPeriod {
  start?: string;
  end?: string;
}

export interface FhirHumanName {
  use?: string;
  text?: string;
  family?: string;
  given?: string[];
}

export interface FhirTelecom {
  system?: 'phone' | 'email' | 'other';
  value?: string;
  use?: string;
}

export interface FhirAddress {
  text?: string;
  city?: string;
  country?: string;
}

export interface FhirBaseResource {
  resourceType: FhirResourceType;
  id?: string;
  meta?: {
    versionId?: string;
    lastUpdated?: string;
    source?: string;
  };
  identifier?: FhirIdentifier[];
}

export interface FhirPatientResource extends FhirBaseResource {
  resourceType: 'Patient';
  active?: boolean;
  name?: FhirHumanName[];
  telecom?: FhirTelecom[];
  gender?: 'male' | 'female' | 'other' | 'unknown';
  birthDate?: string; // YYYY-MM-DD
  address?: FhirAddress[];
}

export interface FhirPractitionerResource extends FhirBaseResource {
  resourceType: 'Practitioner';
  active?: boolean;
  name?: FhirHumanName[];
  telecom?: FhirTelecom[];
}

export interface FhirOrganizationResource extends FhirBaseResource {
  resourceType: 'Organization';
  active?: boolean;
  name?: string;
  telecom?: FhirTelecom[];
  address?: FhirAddress[];
}

export interface FhirEncounterResource extends FhirBaseResource {
  resourceType: 'Encounter';
  status: 'planned' | 'arrived' | 'triaged' | 'in-progress' | 'onleave' | 'finished' | 'cancelled';
  class?: FhirCoding;
  subject: FhirReference;
  participant?: Array<{ individual?: FhirReference }>;
  period?: FhirPeriod;
  serviceProvider?: FhirReference;
}

export interface FhirObservationResource extends FhirBaseResource {
  resourceType: 'Observation';
  status: 'registered' | 'preliminary' | 'final' | 'amended';
  code: FhirCodeableConcept;
  subject: FhirReference;
  effectiveDateTime?: string;
  valueString?: string;
  valueQuantity?: {
    value?: number;
    unit?: string;
  };
}

export interface FhirDiagnosticReportResource extends FhirBaseResource {
  resourceType: 'DiagnosticReport';
  status: 'registered' | 'partial' | 'preliminary' | 'final';
  code: FhirCodeableConcept;
  subject: FhirReference;
  effectiveDateTime?: string;
  conclusion?: string;
  result?: FhirReference[];
}

export interface FhirMedicationRequestResource extends FhirBaseResource {
  resourceType: 'MedicationRequest';
  status: 'active' | 'on-hold' | 'cancelled' | 'completed';
  intent: 'order' | 'proposal' | 'plan';
  medicationCodeableConcept?: FhirCodeableConcept;
  subject: FhirReference;
  authoredOn?: string;
  requester?: FhirReference;
  dosageInstruction?: Array<{
    text?: string;
    timing?: { repeat?: { duration?: string } };
  }>;
}

export interface FhirDocumentReferenceResource extends FhirBaseResource {
  resourceType: 'DocumentReference';
  status: 'current' | 'superseded' | 'entered-in-error';
  subject: FhirReference;
  type?: FhirCodeableConcept;
  description?: string;
  date?: string;
  content: Array<{
    attachment: {
      contentType?: string;
      url?: string; // storage identifier
      title?: string;
      size?: number;
    };
  }>;
}

export interface FhirAppointmentResource extends FhirBaseResource {
  resourceType: 'Appointment';
  status: 'proposed' | 'pending' | 'booked' | 'arrived' | 'fulfilled' | 'cancelled';
  serviceCategory?: FhirCodeableConcept[];
  start?: string;
  end?: string;
  participant: Array<{
    actor: FhirReference;
    status: 'accepted' | 'declined' | 'tentative' | 'needs-action';
  }>;
}

export interface FhirConsentResource extends FhirBaseResource {
  resourceType: 'Consent';
  status: 'draft' | 'proposed' | 'active' | 'rejected' | 'inactive' | 'entered-in-error';
  scope: FhirCodeableConcept;
  category: FhirCodeableConcept[];
  patient: FhirReference;
  organization?: FhirReference[];
  dateTime?: string;
  provision?: {
    type?: 'deny' | 'permit';
    period?: FhirPeriod;
    purpose?: FhirCoding[];
  };
}

export type AnyFhirResource =
  | FhirPatientResource
  | FhirPractitionerResource
  | FhirOrganizationResource
  | FhirEncounterResource
  | FhirObservationResource
  | FhirDiagnosticReportResource
  | FhirMedicationRequestResource
  | FhirDocumentReferenceResource
  | FhirAppointmentResource
  | FhirConsentResource;
