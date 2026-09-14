import { Controller, Get, ServiceUnavailableException, Header, UseGuards, Req, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { MetricsService } from '../common/observability/metrics.service';
import { ErrorReporterService } from '../common/observability/error-reporter.service';

@Controller('v1/health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly envSafety: EnvironmentSafetyService,
    private readonly metricsService: MetricsService,
    private readonly errorReporter: ErrorReporterService,
  ) {}

  @Get()
  getHealth() {
    return {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      version: '1.0.0-pilot',
    };
  }

  @Get('ready')
  async getReadiness() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      this.metricsService.recordDatabaseQuery(true);
      return {
        status: 'ready',
        database: 'connected',
        timestamp: new Date().toISOString(),
        version: '1.0.0-pilot',
      };
    } catch (err: any) {
      this.metricsService.recordDatabaseQuery(false);
      this.errorReporter.captureException(err, { service: 'HealthController', action: 'getReadiness' });
      throw new ServiceUnavailableException({
        status: 'not_ready',
        database: 'disconnected',
        message: 'Database connectivity health check failed',
      });
    }
  }

  @Get('details')
  async getDetails() {
    const configSummary = this.envSafety.getSafeConfigSummary();
    let dbStatus = 'disconnected';

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      dbStatus = 'connected';
      this.metricsService.recordDatabaseQuery(true);
    } catch (err) {
      dbStatus = 'disconnected';
      this.metricsService.recordDatabaseQuery(false);
    }

    const metricsSummary = this.metricsService.getMetricsSummary();

    return {
      status: dbStatus === 'connected' ? 'healthy' : 'degraded',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      version: '1.0.0-pilot',
      database: {
        status: dbStatus,
        provider: 'postgresql',
        canonical: true,
      },
      metricsSummary,
      configuration: configSummary,
      governance: {
        baselineTag: 'm16-pilot-preparation-complete',
        firstPatientGateStatus: 'NOT_VERIFIED', // Human sign-offs required prior to real patient activation
        overallPilotStatus: 'PILOT ACTIVATION BLOCKED',
        complianceCertification: 'NONE_CLAIMED',
        realPatientData: 'NONE',
        externalConnectivity: 'DISABLED_BY_DEFAULT',
      },
    };
  }

  @Get('metrics')
  getOperationalMetrics() {
    return this.metricsService.getMetricsSummary();
  }

  @Get('prometheus')
  @Header('Content-Type', 'text/plain; version=0.0.4')
  getPrometheusMetrics() {
    return this.metricsService.getPrometheusMetrics();
  }
}
