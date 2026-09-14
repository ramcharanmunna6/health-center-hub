import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';

@Controller('v1/health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly envSafety: EnvironmentSafetyService,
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
      return {
        status: 'ready',
        database: 'connected',
        timestamp: new Date().toISOString(),
        version: '1.0.0-pilot',
      };
    } catch (err: any) {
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
    } catch {
      dbStatus = 'disconnected';
    }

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
      configuration: configSummary,
    };
  }
}
