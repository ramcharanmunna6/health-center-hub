import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

/**
 * M13.1 Safe Operational Logger Middleware
 *
 * Logs request details while automatically redacting sensitive headers,
 * tokens, passwords, and credentials.
 */
@Injectable()
export class SafeLoggerMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction) {
    const { method, originalUrl } = req;
    const startTime = Date.now();

    res.on('finish', () => {
      const { statusCode } = res;
      const responseTime = Date.now() - startTime;
      const requestId = (req as any).requestId || 'N/A';

      // Redact query params if password/token is present
      const safeUrl = this.redactUrl(originalUrl);

      this.logger.log(`[ReqID: ${requestId}] ${method} ${safeUrl} ${statusCode} - ${responseTime}ms`);
    });

    next();
  }

  private redactUrl(url: string): string {
    if (!url) return url;
    return url.replace(/(token|password|secret|key)=[^&]+/gi, '$1=[REDACTED]');
  }
}
