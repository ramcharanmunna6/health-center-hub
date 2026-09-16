export enum VoiceLanguage {
  ENGLISH = 'en',
  HINDI = 'hi',
  TELUGU = 'te',
}

export enum VoiceState {
  IDLE = 'IDLE',
  LISTENING = 'LISTENING',
  PROCESSING = 'PROCESSING',
  CONFIRMATION_REQUIRED = 'CONFIRMATION_REQUIRED',
  EXECUTING = 'EXECUTING',
  RESPONDING = 'RESPONDING',
  ERROR = 'ERROR',
  UNSUPPORTED = 'UNSUPPORTED',
}

export enum VoiceIntent {
  // Navigation
  OPEN_DASHBOARD = 'OPEN_DASHBOARD',
  OPEN_APPOINTMENTS = 'OPEN_APPOINTMENTS',
  OPEN_HEALTH_LOCKER = 'OPEN_HEALTH_LOCKER',
  OPEN_PRESCRIPTIONS = 'OPEN_PRESCRIPTIONS',
  OPEN_MEDICAL_RECORDS = 'OPEN_MEDICAL_RECORDS',
  OPEN_REFERRALS = 'OPEN_REFERRALS',
  OPEN_CAREGIVERS = 'OPEN_CAREGIVERS',
  OPEN_NOTIFICATIONS = 'OPEN_NOTIFICATIONS',
  OPEN_CONSENT_CENTER = 'OPEN_CONSENT_CENTER',

  // Information Retrieval
  SHOW_NEXT_APPOINTMENT = 'SHOW_NEXT_APPOINTMENT',
  SHOW_PRESCRIPTIONS = 'SHOW_PRESCRIPTIONS',
  SHOW_MEDICATIONS = 'SHOW_MEDICATIONS',
  SHOW_REFERRALS = 'SHOW_REFERRALS',
  SHOW_PENDING_REQUESTS = 'SHOW_PENDING_REQUESTS',
  SHOW_ACCESS_HISTORY = 'SHOW_ACCESS_HISTORY',

  // Sensitive Actions
  FIND_APPOINTMENT = 'FIND_APPOINTMENT',
  BOOK_APPOINTMENT = 'BOOK_APPOINTMENT',
  CANCEL_APPOINTMENT = 'CANCEL_APPOINTMENT',
  RESCHEDULE_APPOINTMENT = 'RESCHEDULE_APPOINTMENT',

  // Consent & Sharing
  APPROVE_CONSENT = 'APPROVE_CONSENT',
  REVOKE_CONSENT = 'REVOKE_CONSENT',
  CONFIRM_IDENTITY_LINK = 'CONFIRM_IDENTITY_LINK',
  SHARE_HEALTH_RECORD = 'SHARE_HEALTH_RECORD',
  INVITE_CAREGIVER = 'INVITE_CAREGIVER',

  // Healthcare Explanation & AI
  EXPLAIN_PRESCRIPTION = 'EXPLAIN_PRESCRIPTION',
  EXPLAIN_DOCUMENT = 'EXPLAIN_DOCUMENT',
  SUMMARIZE_RECORD = 'SUMMARIZE_RECORD',
  TRANSLATE_INFORMATION = 'TRANSLATE_INFORMATION',

  // Caregiver Specific
  SHOW_PEOPLE_I_HELP = 'SHOW_PEOPLE_I_HELP',
  SHOW_DEPENDENT_APPOINTMENT = 'SHOW_DEPENDENT_APPOINTMENT',
  SHOW_DEPENDENT_PRESCRIPTION = 'SHOW_DEPENDENT_PRESCRIPTION',

  // Hospital Operations Specific
  SHOW_DEPARTMENT_QUEUE = 'SHOW_DEPARTMENT_QUEUE',
  SHOW_HOSPITAL_RESOURCES = 'SHOW_HOSPITAL_RESOURCES',
  SHOW_MY_QUEUE_TOKEN = 'SHOW_MY_QUEUE_TOKEN',

  // Clinical Vitals & RPM Specific
  SHOW_MY_LAST_VITALS = 'SHOW_MY_LAST_VITALS',
  SHOW_MY_SAFETY_ALERTS = 'SHOW_MY_SAFETY_ALERTS',

  // Clinical Co-Pilot & Care Plan Specific
  SHOW_MY_CARE_PLAN = 'SHOW_MY_CARE_PLAN',
  SHOW_MY_NEXT_CARE_TASK = 'SHOW_MY_NEXT_CARE_TASK',
  SHOW_CONSULTATION_SUMMARY = 'SHOW_CONSULTATION_SUMMARY',

  // Governance Risk & Early Warning Specific
  SHOW_GOVERNANCE_EARLY_WARNINGS = 'SHOW_GOVERNANCE_EARLY_WARNINGS',
  SHOW_CRITICAL_EARLY_WARNINGS = 'SHOW_CRITICAL_EARLY_WARNINGS',
  SHOW_GATE_EARLY_WARNINGS = 'SHOW_GATE_EARLY_WARNINGS',
  SHOW_RISK_TRAJECTORY = 'SHOW_RISK_TRAJECTORY',
  SHOW_EVIDENCE_EXPIRY_WARNINGS = 'SHOW_EVIDENCE_EXPIRY_WARNINGS',
  SHOW_REVALIDATION_WARNINGS = 'SHOW_REVALIDATION_WARNINGS',
  SHOW_SLA_WARNINGS = 'SHOW_SLA_WARNINGS',
  SHOW_FREEZE_WARNINGS = 'SHOW_FREEZE_WARNINGS',

  // Emergency & Utility
  SHOW_EMERGENCY_PROFILE = 'SHOW_EMERGENCY_PROFILE',
  HELP = 'HELP',
  UNKNOWN = 'UNKNOWN',
}

export interface VoiceCommandEntity {
  name: string;
  value: any;
}

export interface VoiceCommand {
  intent: VoiceIntent;
  entities: Record<string, any>;
  confidence: number;
  language: VoiceLanguage;
  requiresConfirmation: boolean;
  rawTranscript: string;
  requestedAction?: string;
  confirmationMessage?: string;
  missingEntities?: string[];
}

export interface VoiceResponse {
  state: VoiceState;
  intent: VoiceIntent;
  spokenResponse: string;
  displayText: string;
  language: VoiceLanguage;
  requiresConfirmation: boolean;
  confirmationToken?: string;
  confirmationDetails?: {
    action: string;
    details: Record<string, any>;
    prompt: string;
  };
  navigationTarget?: string;
  data?: any;
  error?: string;
}

export interface ConfirmationTokenPayload {
  tokenId: string;
  userId: string;
  role: string;
  intent: VoiceIntent;
  actionDetails: Record<string, any>;
  createdAt: number;
  expiresAt: number;
}
