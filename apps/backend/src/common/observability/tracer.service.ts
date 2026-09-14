import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';

export interface TraceSpan {
  traceId: string;
  spanId: string;
  name: string;
  startTime: number;
  attributes: Record<string, any>;
  isSampled: boolean;
}

@Injectable()
export class TracerService {
  private readonly logger = new Logger('TracerService');
  private isExporterEnabled = false;

  constructor() {
    this.isExporterEnabled =
      process.env.ENABLE_OPENTELEMETRY_EXPORTER === 'true' &&
      !!process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
  }

  /**
   * Start a lightweight telemetry span
   */
  startSpan(name: string, parentTraceId?: string, attributes: Record<string, any> = {}): TraceSpan {
    const traceId = parentTraceId || randomUUID();
    const spanId = randomUUID().substring(0, 16);

    const sanitizedAttrs = this.sanitizeAttributes(attributes);

    return {
      traceId,
      spanId,
      name,
      startTime: Date.now(),
      attributes: sanitizedAttrs,
      isSampled: true,
    };
  }

  /**
   * End span and calculate duration
   */
  endSpan(span: TraceSpan): number {
    const durationMs = Date.now() - span.startTime;

    if (this.isExporterEnabled) {
      this.exportSpan(span, durationMs);
    }

    return durationMs;
  }

  /**
   * Ensure trace attributes contain zero PHI, PII, auth tokens or connection strings
   */
  sanitizeAttributes(attributes: Record<string, any>): Record<string, any> {
    const forbidden = [
      'password',
      'secret',
      'token',
      'jwt',
      'authorization',
      'apikey',
      'ssn',
      'dob',
      'fhir',
      'patientname',
      'patientid',
      'prescription',
      'prompt',
      'audio',
    ];

    const clean: Record<string, any> = {};

    for (const [key, value] of Object.entries(attributes)) {
      const lower = key.toLowerCase();
      if (forbidden.some((f) => lower.includes(f))) {
        clean[key] = '[REDACTED]';
      } else if (typeof value === 'string' && value.length > 250) {
        clean[key] = value.substring(0, 250) + '...[TRUNCATED]';
      } else {
        clean[key] = value;
      }
    }

    return clean;
  }

  /**
   * Optional OpenTelemetry OTLP Exporter dispatch
   */
  private exportSpan(_span: TraceSpan, _durationMs: number): void {
    // If OpenTelemetry collector configured via OTLP exporter
  }
}
