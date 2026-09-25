import {
  Injectable,
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { MetricsService } from '../observability/metrics.service';

export interface RateLimitOptions {
  maxRequests: number;
  windowMs: number;
}

export const RATE_LIMIT_KEY = 'rate_limit';

@Injectable()
export class RateLimiterGuard implements CanActivate {
  private readonly logger = new Logger(RateLimiterGuard.name);
  private readonly hits: Map<string, number[]> = new Map();

  constructor(
    private readonly reflector: Reflector,
    private readonly metricsService: MetricsService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const options = this.reflector.getAllAndOverride<RateLimitOptions>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]) || { maxRequests: 100, windowMs: 60 * 1000 };

    const req = context.switchToHttp().getRequest();
    const ip = req.ip || req.headers['x-forwarded-for'] || '127.0.0.1';
    const userId = req.user?.id || req.headers['x-user-id'] || ip;
    const key = `${userId}:${req.path}`;

    const now = Date.now();
    const windowStart = now - options.windowMs;

    let timestamps = this.hits.get(key) || [];
    timestamps = timestamps.filter((ts) => ts > windowStart);

    if (timestamps.length >= options.maxRequests) {
      this.logger.warn(`Rate limit exceeded for key [${key}] on path [${req.path}]`);
      this.metricsService.recordHttpRequest(req.method, req.path, 429, 0);
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          errorCode: 'RATE_LIMIT_EXCEEDED',
          message: 'Rate limit exceeded. Please wait before retrying.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    timestamps.push(now);
    this.hits.set(key, timestamps);

    // Periodic cleanup if map grows large
    if (this.hits.size > 10000) {
      for (const [k, tsList] of this.hits.entries()) {
        if (tsList.every((ts) => ts <= windowStart)) {
          this.hits.delete(k);
        }
      }
    }

    return true;
  }
}
