import { Injectable } from '@nestjs/common';

export interface WebhookPayloadParams {
  eventType: string;
  incidentId: string;
  ruleId: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL' | string;
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED' | string;
  hospitalId?: string;
  correlationId?: string;
  safeSummary: string;
}

export interface SanitizedWebhookPayload {
  eventType: string;
  incidentId: string;
  ruleId: string;
  severity: string;
  status: string;
  hospitalReference: string;
  correlationId: string;
  timestamp: string;
  safeSummary: string;
  system: string;
}

@Injectable()
export class PayloadSanitizerService {
  /**
   * Construct a sanitized, PHI-free, secret-free webhook payload
   */
  sanitizePayload(params: WebhookPayloadParams): SanitizedWebhookPayload {
    const cleanSummary = this.sanitizeText(params.safeSummary);

    return {
      eventType: params.eventType,
      incidentId: params.incidentId,
      ruleId: params.ruleId,
      severity: params.severity,
      status: params.status,
      hospitalReference: params.hospitalId ? `HOSPITAL_${params.hospitalId.substring(0, 8)}` : 'PLATFORM_WIDE',
      correlationId: params.correlationId || 'N/A',
      timestamp: new Date().toISOString(),
      safeSummary: cleanSummary,
      system: 'health-center-hub-backend',
    };
  }

  /**
   * Deep sanitize arbitrary text to strip secrets, connection strings, JWTs, emails, and phone numbers
   */
  sanitizeText(input: string): string {
    if (!input || typeof input !== 'string') return '';

    let clean = input;

    // Strip connection strings & passwords
    clean = clean.replace(/postgres(ql)?:\/\/[^@]+@/gi, 'postgresql://[REDACTED]@');
    clean = clean.replace(/(password|token|secret|key|authorization)=[^&\s]+/gi, '$1=[REDACTED]');

    // Strip Bearer JWT tokens
    clean = clean.replace(/Bearer\s+[A-Za-z0-9-_=]+\.[A-Za-z0-9-_=]+\.?[A-Za-z0-9-_.+/=]*/g, 'Bearer [REDACTED]');
    clean = clean.replace(/eyJ[A-Za-z0-9-_=]+\.[A-Za-z0-9-_=]+\.?[A-Za-z0-9-_.+/=]*/g, '[REDACTED_JWT]');

    // Strip Emails
    clean = clean.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]');

    // Strip Phone numbers
    clean = clean.replace(/\+?[0-9]{1,4}?[-.\s]?\(?[0-9]{1,3}?\)?[-.\s]?[0-9]{3,4}[-.\s]?[0-9]{3,4}/g, '[REDACTED_PHONE]');

    return clean;
  }
}
