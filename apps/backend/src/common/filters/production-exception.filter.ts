import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import * as crypto from 'crypto';
import { ErrorReporterService } from '../observability/error-reporter.service';
import { EnvironmentSafetyService } from '../environment-safety.service';

@Catch()
export class ProductionExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProductionExceptionFilter.name);

  constructor(
    private readonly errorReporter: ErrorReporterService,
    private readonly envSafety: EnvironmentSafetyService,
  ) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const correlationId =
      (request.headers['x-correlation-id'] as string) ||
      `corr-err-${crypto.randomBytes(6).toString('hex')}`;

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'An internal server error occurred';
    let errorCode = 'INTERNAL_SERVER_ERROR';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const resPayload: any = exception.getResponse();
      if (typeof resPayload === 'string') {
        message = resPayload;
      } else if (typeof resPayload === 'object' && resPayload !== null) {
        message = resPayload.message || exception.message;
        errorCode = resPayload.error || resPayload.errorCode || 'HTTP_ERROR';
      }
    }

    // Capture & sanitize detailed error server-side
    const rawErrorMsg = exception instanceof Error ? exception.message : String(exception);
    const sanitizedMsg = this.envSafety.redactSecrets(rawErrorMsg);

    this.errorReporter.captureException(exception, {
      service: 'ProductionExceptionFilter',
      route: request.url,
      method: request.method,
      statusCode: status,
      correlationId,
    });

    // In production/pilot or for 500 errors, suppress stack traces, SQL, and internal paths
    const isProdOrPilot = ['PRODUCTION', 'PILOT'].includes(this.envSafety.getEnvironment());
    if (status >= 500 || isProdOrPilot) {
      // Ensure safe production output with zero leaks
      return response.status(status).json({
        statusCode: status,
        errorCode,
        message: status >= 500 ? 'An internal server error occurred' : sanitizedMsg,
        correlationId,
        timestamp: new Date().toISOString(),
      });
    }

    // Safe sanitized client response for 4xx errors
    return response.status(status).json({
      statusCode: status,
      errorCode,
      message: sanitizedMsg,
      correlationId,
      timestamp: new Date().toISOString(),
    });
  }
}
