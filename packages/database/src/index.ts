export * from '@prisma/client';

export const UserRole = {
  PATIENT: 'PATIENT',
  DOCTOR: 'DOCTOR',
  HOSPITAL_STAFF: 'HOSPITAL_STAFF',
  HOSPITAL_ADMIN: 'HOSPITAL_ADMIN',
} as const;

export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const AppointmentStatus = {
  SCHEDULED: 'SCHEDULED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  RESCHEDULED: 'RESCHEDULED',
} as const;

export type AppointmentStatus = (typeof AppointmentStatus)[keyof typeof AppointmentStatus];

export const MedicalRecordType = {
  CONSULTATION: 'CONSULTATION',
  DIAGNOSIS: 'DIAGNOSIS',
  CLINICAL_NOTE: 'CLINICAL_NOTE',
  LAB_RESULT: 'LAB_RESULT',
  IMAGING_RESULT: 'IMAGING_RESULT',
  DISCHARGE_SUMMARY: 'DISCHARGE_SUMMARY',
  FOLLOW_UP: 'FOLLOW_UP',
} as const;

export type MedicalRecordType = (typeof MedicalRecordType)[keyof typeof MedicalRecordType];

export const DocumentCategory = {
  PRESCRIPTION: 'PRESCRIPTION',
  LAB_REPORT: 'LAB_REPORT',
  IMAGING: 'IMAGING',
  DISCHARGE_SUMMARY: 'DISCHARGE_SUMMARY',
  MEDICAL_CERTIFICATE: 'MEDICAL_CERTIFICATE',
  INSURANCE: 'INSURANCE',
  OTHER: 'OTHER',
} as const;

export type DocumentCategory = (typeof DocumentCategory)[keyof typeof DocumentCategory];

export const ConsentStatus = {
  PENDING: 'PENDING',
  ACTIVE: 'ACTIVE',
  EXPIRED: 'EXPIRED',
  REVOKED: 'REVOKED',
  DENIED: 'DENIED',
} as const;

export type ConsentStatus = (typeof ConsentStatus)[keyof typeof ConsentStatus];

export const ConsentScope = {
  PROFILE: 'PROFILE',
  APPOINTMENTS: 'APPOINTMENTS',
  PRESCRIPTIONS: 'PRESCRIPTIONS',
  MEDICAL_RECORDS: 'MEDICAL_RECORDS',
  LAB_REPORTS: 'LAB_REPORTS',
  DOCUMENTS: 'DOCUMENTS',
  INSURANCE: 'INSURANCE',
  EMERGENCY_INFORMATION: 'EMERGENCY_INFORMATION',
} as const;

export type ConsentScope = (typeof ConsentScope)[keyof typeof ConsentScope];

export const DurationType = {
  CURRENT_VISIT: 'CURRENT_VISIT',
  ONE_HOUR: '1_HOUR',
  TWENTY_FOUR_HOURS: '24_HOURS',
  CUSTOM: 'CUSTOM',
} as const;

export type DurationType = (typeof DurationType)[keyof typeof DurationType];

export const NotificationType = {
  ACCESS_REQUEST: 'ACCESS_REQUEST',
  CONSENT_APPROVED: 'CONSENT_APPROVED',
  CONSENT_REVOKED: 'CONSENT_REVOKED',
  EMERGENCY_ALERT: 'EMERGENCY_ALERT',
} as const;

export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];

export const AiOperation = {
  PATIENT_TIMELINE_SUMMARY: 'PATIENT_TIMELINE_SUMMARY',
  MEDICAL_RECORD_SUMMARY: 'MEDICAL_RECORD_SUMMARY',
  DOCUMENT_SUMMARY: 'DOCUMENT_SUMMARY',
  PRESCRIPTION_EXPLANATION: 'PRESCRIPTION_EXPLANATION',
  LAB_REPORT_EXPLANATION: 'LAB_REPORT_EXPLANATION',
  SIMPLE_LANGUAGE_EXPLANATION: 'SIMPLE_LANGUAGE_EXPLANATION',
  TRANSLATION: 'TRANSLATION',
  DOCTOR_PATIENT_SUMMARY: 'DOCTOR_PATIENT_SUMMARY',
} as const;

export type AiOperation = (typeof AiOperation)[keyof typeof AiOperation];

export const AiProviderType = {
  DEMO_AI: 'DEMO_AI',
  OPENAI: 'OPENAI',
} as const;

export type AiProviderType = (typeof AiProviderType)[keyof typeof AiProviderType];

