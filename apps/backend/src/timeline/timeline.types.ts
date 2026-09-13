export enum TimelineEventType {
  APPOINTMENT = 'APPOINTMENT',
  CONSULTATION = 'CONSULTATION',
  MEDICAL_RECORD = 'MEDICAL_RECORD',
  PRESCRIPTION = 'PRESCRIPTION',
  LAB_REPORT = 'LAB_REPORT',
  DOCUMENT = 'DOCUMENT',
  REFERRAL = 'REFERRAL',
  EMERGENCY_EVENT = 'EMERGENCY_EVENT',
}

export interface TimelineEvent {
  id: string;
  patientId: string;
  eventType: TimelineEventType;
  eventDate: Date;
  title: string;
  summary: string;
  sourceType: string;
  sourceId: string;
  hospitalId?: string;
  hospitalName?: string;
  doctorId?: string;
  doctorName?: string;
  metadata?: Record<string, any>;
  authorizedScope: string;
}

export interface TimelineFilterQuery {
  patientId?: string;
  filterType?: string; // ALL | APPOINTMENT | PRESCRIPTION | MEDICAL_RECORD | LAB_REPORT | DOCUMENT | REFERRAL
  startDate?: string;
  endDate?: string;
}
