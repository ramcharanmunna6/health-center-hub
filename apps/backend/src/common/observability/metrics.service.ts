import { Injectable } from '@nestjs/common';

export interface RouteMetric {
  method: string;
  route: string;
  count: number;
  errorCount: number;
  totalDurationMs: number;
}

export interface MetricsSummary {
  timestamp: string;
  uptimeSeconds: number;
  http: {
    totalRequests: number;
    totalErrors: number;
    errorRatePercentage: number;
    averageLatencyMs: number;
    statusCodeCounts: Record<string, number>;
  };
  security: {
    authSuccessCount: number;
    authFailureCount: number;
    authorizationDenialCount: number;
    consentDenialCount: number;
    emergencyAccessEventCount: number;
  };
  interoperability: {
    fhirImportCount: number;
    fhirExportCount: number;
    fhirFailureCount: number;
    integrationHealthEvents: number;
  };
  aiVoice: {
    aiRequestCount: number;
    aiAuthorizationDenials: number;
    voiceRequestCount: number;
    voiceAuthorizationDenials: number;
  };
  database: {
    queryCount: number;
    errorCount: number;
  };
}

@Injectable()
export class MetricsService {
  private startTime = Date.now();

  // Metrics counters
  private totalRequests = 0;
  private totalErrors = 0;
  private totalDurationMs = 0;
  private statusCodes: Record<string, number> = {};
  private routeMetrics: Map<string, RouteMetric> = new Map();

  // Security counters
  private authSuccesses = 0;
  private authFailures = 0;
  private authorizationDenials = 0;
  private consentDenials = 0;
  private emergencyEvents = 0;

  // Interoperability counters
  private fhirImports = 0;
  private fhirExports = 0;
  private fhirFailures = 0;
  private integrationHealthEvents = 0;

  // AI / Voice counters
  private aiRequests = 0;
  private aiDenials = 0;
  private voiceRequests = 0;
  private voiceDenials = 0;

  // Database counters
  private dbQueryCount = 0;
  private dbErrorCount = 0;

  /**
   * Record HTTP request metric safely
   */
  recordHttpRequest(method: string, route: string, statusCode: number, durationMs: number): void {
    this.totalRequests++;
    this.totalDurationMs += durationMs;

    const statusKey = `${Math.floor(statusCode / 100)}xx`;
    this.statusCodes[statusKey] = (this.statusCodes[statusKey] || 0) + 1;

    if (statusCode >= 400) {
      this.totalErrors++;
    }

    const routeKey = `${method.toUpperCase()} ${this.sanitizeRoute(route)}`;
    const existing = this.routeMetrics.get(routeKey) || {
      method: method.toUpperCase(),
      route: this.sanitizeRoute(route),
      count: 0,
      errorCount: 0,
      totalDurationMs: 0,
    };

    existing.count++;
    existing.totalDurationMs += durationMs;
    if (statusCode >= 400) existing.errorCount++;
    this.routeMetrics.set(routeKey, existing);
  }

  /**
   * Record authentication success or failure
   */
  recordAuthAttempt(status: 'success' | 'failure'): void {
    if (status === 'success') {
      this.authSuccesses++;
    } else {
      this.authFailures++;
    }
  }

  /**
   * Record authorization denial
   */
  recordAuthorizationDenial(_role?: string, _resource?: string): void {
    this.authorizationDenials++;
  }

  /**
   * Record consent denial
   */
  recordConsentDenial(): void {
    this.consentDenials++;
  }

  /**
   * Record FHIR operation
   */
  recordFhirOperation(operation: 'import' | 'export', status: 'success' | 'failed' | 'rejected'): void {
    if (operation === 'import') this.fhirImports++;
    if (operation === 'export') this.fhirExports++;
    if (status === 'failed' || status === 'rejected') this.fhirFailures++;
  }

  /**
   * Record integration health event
   */
  recordIntegrationHealthEvent(): void {
    this.integrationHealthEvents++;
  }

  /**
   * Record emergency access event
   */
  recordEmergencyAccess(): void {
    this.emergencyEvents++;
  }

  /**
   * Record AI request and telemetry privacy
   */
  recordAiRequest(status: 'success' | 'denied' | 'error'): void {
    this.aiRequests++;
    if (status === 'denied') this.aiDenials++;
  }

  /**
   * Record Voice request and telemetry privacy
   */
  recordVoiceRequest(status: 'success' | 'denied' | 'error'): void {
    this.voiceRequests++;
    if (status === 'denied') this.voiceDenials++;
  }

  /**
   * Record Database query execution safely
   */
  recordDatabaseQuery(success: boolean): void {
    this.dbQueryCount++;
    if (!success) this.dbErrorCount++;
  }

  /**
   * Get operational summary object (PHI-sanitized)
   */
  getMetricsSummary(_hospitalId?: string): MetricsSummary {
    const uptimeSeconds = Math.floor((Date.now() - this.startTime) / 1000);
    const avgLatency = this.totalRequests > 0 ? Math.round(this.totalDurationMs / this.totalRequests) : 0;
    const errorRate = this.totalRequests > 0 ? Math.round((this.totalErrors / this.totalRequests) * 100) : 0;

    return {
      timestamp: new Date().toISOString(),
      uptimeSeconds,
      http: {
        totalRequests: this.totalRequests,
        totalErrors: this.totalErrors,
        errorRatePercentage: errorRate,
        averageLatencyMs: avgLatency,
        statusCodeCounts: { ...this.statusCodes },
      },
      security: {
        authSuccessCount: this.authSuccesses,
        authFailureCount: this.authFailures,
        authorizationDenialCount: this.authorizationDenials,
        consentDenialCount: this.consentDenials,
        emergencyAccessEventCount: this.emergencyEvents,
      },
      interoperability: {
        fhirImportCount: this.fhirImports,
        fhirExportCount: this.fhirExports,
        fhirFailureCount: this.fhirFailures,
        integrationHealthEvents: this.integrationHealthEvents,
      },
      aiVoice: {
        aiRequestCount: this.aiRequests,
        aiAuthorizationDenials: this.aiDenials,
        voiceRequestCount: this.voiceRequests,
        voiceAuthorizationDenials: this.voiceDenials,
      },
      database: {
        queryCount: this.dbQueryCount,
        errorCount: this.dbErrorCount,
      },
    };
  }

  /**
   * Get Prometheus-compatible exposition format text
   */
  getPrometheusMetrics(): string {
    const summary = this.getMetricsSummary();

    const lines: string[] = [
      '# HELP http_requests_total Total number of HTTP requests processed',
      '# TYPE http_requests_total counter',
      `http_requests_total ${summary.http.totalRequests}`,
      '',
      '# HELP http_errors_total Total number of HTTP 4xx/5xx requests',
      '# TYPE http_errors_total counter',
      `http_errors_total ${summary.http.totalErrors}`,
      '',
      '# HELP http_request_duration_avg_ms Average HTTP request latency in milliseconds',
      '# TYPE http_request_duration_avg_ms gauge',
      `http_request_duration_avg_ms ${summary.http.averageLatencyMs}`,
      '',
      '# HELP auth_attempts_total Total authentication attempts',
      '# TYPE auth_attempts_total counter',
      `auth_attempts_total{status="success"} ${summary.security.authSuccessCount}`,
      `auth_attempts_total{status="failure"} ${summary.security.authFailureCount}`,
      '',
      '# HELP authorization_denials_total Total RBAC authorization denials',
      '# TYPE authorization_denials_total counter',
      `authorization_denials_total ${summary.security.authorizationDenialCount}`,
      '',
      '# HELP fhir_operations_total Total FHIR interoperability requests',
      '# TYPE fhir_operations_total counter',
      `fhir_operations_total{type="import"} ${summary.interoperability.fhirImportCount}`,
      `fhir_operations_total{type="export"} ${summary.interoperability.fhirExportCount}`,
      `fhir_operations_total{status="failed"} ${summary.interoperability.fhirFailureCount}`,
      '',
      '# HELP ai_voice_requests_total Total AI and Voice operational requests',
      '# TYPE ai_voice_requests_total counter',
      `ai_voice_requests_total{type="ai"} ${summary.aiVoice.aiRequestCount}`,
      `ai_voice_requests_total{type="voice"} ${summary.aiVoice.voiceRequestCount}`,
      `ai_voice_denials_total{type="ai"} ${summary.aiVoice.aiAuthorizationDenials}`,
      `ai_voice_denials_total{type="voice"} ${summary.aiVoice.voiceAuthorizationDenials}`,
      '',
      '# HELP database_operations_total Total database queries executed',
      '# TYPE database_operations_total counter',
      `database_operations_total{status="success"} ${summary.database.queryCount - summary.database.errorCount}`,
      `database_operations_total{status="error"} ${summary.database.errorCount}`,
      '',
      '# HELP application_uptime_seconds Total process uptime in seconds',
      '# TYPE application_uptime_seconds counter',
      `application_uptime_seconds ${summary.uptimeSeconds}`,
    ];

    return lines.join('\n');
  }

  /**
   * Sanitize route paths to prevent route parameter explosions
   */
  private sanitizeRoute(route: string): string {
    if (!route) return '/';
    // Replace UUIDs and numerical IDs with placeholders
    return route
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id')
      .replace(/\/[0-9]+\b/g, '/:id');
  }
}
