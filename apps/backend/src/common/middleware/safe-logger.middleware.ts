import { Injectable, NestMiddleware, Logger, Optional } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { MetricsService } from '../observability/metrics.service';

/**
 * M13.2 Safe Operational Logger & Telemetry Middleware
 *
 * Logs HTTP request details in standard or structured JSON format while automatically
 * redacting sensitive headers, tokens, passwords, and credentials.
 * Connects directly to MetricsService to track operational HTTP statistics.
 */
@Injectable()
export class SafeLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  constructor(@Optional() private readonly metricsService?: MetricsService) {}

  use(req: Request, res: Response, next: NextFunction) {
    const { method, originalUrl } = req;
    const startTime = Date.now();

    res.on('finish', () => {
      const { statusCode } = res;
      const responseTime = Date.now() - startTime;
      const requestId = (req as any).requestId || req.headers?.['x-request-id'] || 'N/A';

      // Redact query params if password/token/key is present
      const safeUrl = this.redactUrl(originalUrl);

      // Record to MetricsService if available
      if (this.metricsService) {
        this.metricsService.recordHttpRequest(method, safeUrl, statusCode, responseTime);
      }

      const isJsonFormat = process.env.LOG_FORMAT === 'json';

      if (isJsonFormat) {
        const jsonLog = {
          timestamp: new Date().toISOString(),
          level: statusCode >= 500 ? 'ERROR' : statusCode >= 400 ? 'WARN' : 'INFO',
          service: 'health-center-hub-backend',
          environment: process.env.NODE_ENV || 'development',
          requestId,
          method,
          url: safeUrl,
          statusCode,
          durationMs: responseTime,
        };
        this.logger.log(JSON.stringify(jsonLog));
      } else {
        this.logger.log(`[ReqID: ${requestId}] ${method} ${safeUrl} ${statusCode} - ${responseTime}ms`);
      }
    });

    next();
  }

  /**
   * Redact query params containing sensitive keywords
   */
  private redactUrl(url: string): string {
    if (!url) return url;
    return url.replace(/(token|password|secret|key|authorization|jwt)=[^&]+/gi, '$1=[REDACTED]');
  }
}
