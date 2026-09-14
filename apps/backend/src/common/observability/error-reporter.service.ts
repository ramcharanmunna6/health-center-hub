import { Injectable, Logger } from '@nestjs/common';

export interface ErrorContext {
  service?: string;
  action?: string;
  route?: string;
  userId?: string; // Hashed or generic identifier only
  hospitalId?: string;
  statusCode?: number;
  [key: string]: any;
}

export interface SanitizedError {
  message: string;
  category: string;
  context: Record<string, any>;
  timestamp: string;
}

@Injectable()
export class ErrorReporterService {
  private readonly logger = new Logger('ErrorReporter');
  private isExternalReporterEnabled = false;

  constructor() {
    this.isExternalReporterEnabled =
      process.env.ENABLE_EXTERNAL_ERROR_REPORTER === 'true' &&
      !!process.env.SENTRY_DSN;
  }

  /**
   * Capture and sanitize an error before logging or reporting
   */
  captureException(error: Error | any, context: ErrorContext = {}): SanitizedError {
    const sanitizedContext = this.sanitizeContext(context);
    const safeMessage = this.sanitizeMessage(error?.message || String(error));
    const errorCategory = this.categorizeError(error, context);

    const sanitizedReport: SanitizedError = {
      message: safeMessage,
      category: errorCategory,
      context: sanitizedContext,
      timestamp: new Date().toISOString(),
    };

    // Log locally using NestJS Logger (PHI/secret safe)
    this.logger.error(
      `[${errorCategory}] ${safeMessage}`,
      JSON.stringify(sanitizedContext),
    );

    // Optional external dispatch (Sentry/provider agnostic abstraction)
    if (this.isExternalReporterEnabled) {
      this.dispatchExternal(sanitizedReport, error);
    }

    return sanitizedReport;
  }

  /**
   * Capture a informational or warning log message safely
   */
  captureMessage(
    message: string,
    level: 'info' | 'warn' | 'error' = 'info',
    context: ErrorContext = {},
  ): SanitizedError {
    const sanitizedContext = this.sanitizeContext(context);
    const safeMessage = this.sanitizeMessage(message);

    const report: SanitizedError = {
      message: safeMessage,
      category: level.toUpperCase(),
      context: sanitizedContext,
      timestamp: new Date().toISOString(),
    };

    if (level === 'warn') {
      this.logger.warn(`[WARN] ${safeMessage}`, JSON.stringify(sanitizedContext));
    } else if (level === 'error') {
      this.logger.error(`[ERROR] ${safeMessage}`, JSON.stringify(sanitizedContext));
    } else {
      this.logger.log(`[INFO] ${safeMessage}`, JSON.stringify(sanitizedContext));
    }

    return report;
  }

  /**
   * Categorize error without exposing details
   */
  categorizeError(error: any, context: ErrorContext): string {
    if (error?.status === 401 || context?.statusCode === 401) return 'AUTHENTICATION_ERROR';
    if (error?.status === 403 || context?.statusCode === 403) return 'AUTHORIZATION_DENIAL';
    if (error?.status === 404 || context?.statusCode === 404) return 'RESOURCE_NOT_FOUND';
    if (error?.status === 400 || context?.statusCode === 400) return 'BAD_REQUEST';
    if (error?.name === 'PrismaClientKnownRequestError' || error?.message?.includes('prisma')) {
      return 'DATABASE_ERROR';
    }
    if (context?.route?.includes('/fhir') || error?.message?.includes('FHIR')) {
      return 'FHIR_INTEGRATION_ERROR';
    }
    if (context?.route?.includes('/ai') || error?.message?.includes('AI')) {
      return 'AI_SERVICE_ERROR';
    }
    if (context?.route?.includes('/voice') || error?.message?.includes('voice')) {
      return 'VOICE_SERVICE_ERROR';
    }
    return 'INTERNAL_SERVER_ERROR';
  }

  /**
   * Sanitize error message to strip secrets, PHI patterns, connection strings, JWTs
   */
  sanitizeMessage(message: string): string {
    if (!message) return 'Unknown error';

    let clean = message;
    // Strip connection strings & passwords
    clean = clean.replace(/postgres(ql)?:\/\/[^@]+@/gi, 'postgresql://[REDACTED]@');
    clean = clean.replace(/(password|token|secret|key|authorization)=[^&\s]+/gi, '$1=[REDACTED]');
    // Strip Bearer JWT tokens
    clean = clean.replace(/Bearer\s+[A-Za-z0-9-_=]+\.[A-Za-z0-9-_=]+\.?[A-Za-z0-9-_.+/=]*/g, 'Bearer [REDACTED]');
    // Strip generic JWT tokens
    clean = clean.replace(/eyJ[A-Za-z0-9-_=]+\.[A-Za-z0-9-_=]+\.?[A-Za-z0-9-_.+/=]*/g, '[REDACTED_JWT]');

    return clean;
  }

  /**
   * Sanitize context object ensuring no PHI, PII, auth headers, raw records or secrets are attached
   */
  sanitizeContext(context: Record<string, any>): Record<string, any> {
    const forbiddenKeys = [
      'password',
      'secret',
      'jwt',
      'authorization',
      'authHeader',
      'token',
      'apiKey',
      'databaseUrl',
      'directUrl',
      'ssn',
      'dob',
      'medicalRecord',
      'prescription',
      'diagnosis',
      'prompt',
      'audio',
      'fhirPayload',
      'body',
    ];

    const cleanContext: Record<string, any> = {};

    for (const key of Object.keys(context)) {
      const lowerKey = key.toLowerCase();
      const isForbidden = forbiddenKeys.some((fk) => lowerKey.includes(fk));
      const isObj = typeof context[key] === 'object' && context[key] !== null;

      if (isForbidden || isObj) {
        cleanContext[key] = isObj ? '[REDACTED_OBJECT]' : '[REDACTED]';
      } else {
        cleanContext[key] = context[key];
      }
    }

    return cleanContext;
  }

  /**
   * Optional provider-agnostic external dispatcher (Sentry placeholder)
   */
  private dispatchExternal(report: SanitizedError, _rawError: any): void {
    // In production/pilot with Sentry SDK initialized, report would be sent via Sentry.captureException()
    // Here we ensure it only transmits sanitized context
  }
}
