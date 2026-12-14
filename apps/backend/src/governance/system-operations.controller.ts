import {
  Controller,
  Get,
  Query,
  ForbiddenException,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { MetricsService } from '../common/observability/metrics.service';
import { DeploymentReadinessService } from './deployment-readiness.service';
import { GovernanceDisasterRecoveryService } from './governance-disaster-recovery.service';
import { ReleaseCandidateHardeningService } from './release-candidate-hardening.service';

@ApiTags('System Operations')
@Controller('v1/system')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.HOSPITAL_ADMIN)
@ApiBearerAuth()
export class SystemOperationsController {
  constructor(
    private readonly envSafety: EnvironmentSafetyService,
    private readonly metricsService: MetricsService,
    private readonly readinessService: DeploymentReadinessService,
    private readonly drService: GovernanceDisasterRecoveryService,
    private readonly rcService: ReleaseCandidateHardeningService,
  ) {}

  private isHttpRequestObject(req: any): boolean {
    return (
      req !== null &&
      typeof req === 'object' &&
      ('user' in req || 'headers' in req || 'method' in req || 'ip' in req)
    );
  }

  private assertHospitalAdminRole(role?: string): void {
    if (!role || role.toUpperCase() !== UserRole.HOSPITAL_ADMIN) {
      throw new ForbiddenException(
        `Role ${role || 'ANONYMOUS'} is not authorized to access operational endpoints`,
      );
    }
  }

  private resolveAdminHospitalScope(req: any, queryHospitalId?: string): string {
    if (this.isHttpRequestObject(req)) {
      const user = req.user;
      this.assertHospitalAdminRole(user?.role);

      const boundHospitalId = String(user?.staff?.hospitalId || user?.hospitalId || '').trim();
      if (!boundHospitalId) {
        throw new ForbiddenException('Authenticated administrator has no bound hospital scope.');
      }

      const requested = (queryHospitalId || '').trim();
      if (requested && requested !== boundHospitalId) {
        throw new ForbiddenException(
          'Cross-hospital operational access is forbidden; query hospitalId cannot override authenticated hospital scope.',
        );
      }

      return boundHospitalId;
    }

    const directRole =
      typeof req === 'string'
        ? req
        : req && typeof req === 'object'
          ? req.role
          : undefined;
    this.assertHospitalAdminRole(directRole);

    const directHospitalId = (
      (req && typeof req === 'object' ? req.staff?.hospitalId || req.hospitalId : undefined) ||
      queryHospitalId ||
      ''
    ).trim();
    if (!directHospitalId) {
      throw new ForbiddenException('Missing bound hospital scope for operational endpoint.');
    }

    return directHospitalId;
  }

  @Get('version')
  getVersion(@Request() req?: any) {
    if (req !== undefined) {
      const role = this.isHttpRequestObject(req)
        ? req.user?.role
        : typeof req === 'string'
          ? req
          : req?.role;
      this.assertHospitalAdminRole(role);
    }

    return {
      application: 'Health Center Hub',
      version: '1.0.0-m57',
      milestone: 'M57 — Final Performance, Scalability, Security & Production Hardening',
      buildIdentifier: 'build-m57-final-hardening',
      gitTag: 'm57-complete',
      environment: this.envSafety.getEnvironment(),
      databaseProvider: 'PostgreSQL / Supabase Canonical (Zero SQLite)',
      authoritativeBaseline: {
        m25Gates: '5/5 NOT_VERIFIED',
        readinessStatus: 'GATES_INCOMPLETE',
        pilotStatus: 'LEVEL_0 BLOCKED',
      },
      evaluatedAt: new Date(),
    };
  }

  @Get('readiness-check')
  async getReadinessCheck(
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
  ) {
    const targetHospitalId = this.resolveAdminHospitalScope(req, hospitalId);
    return this.readinessService.runDeploymentReadinessCheck(targetHospitalId);
  }

  @Get('disaster-recovery')
  async getDisasterRecoveryStatus(
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
  ) {
    const targetHospitalId = this.resolveAdminHospitalScope(req, hospitalId);
    return this.drService.runDisasterRecoveryReadinessCheck(targetHospitalId);
  }

  @Get('release-candidate-check')
  async getReleaseCandidateCheck(
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
  ) {
    const targetHospitalId = this.resolveAdminHospitalScope(req, hospitalId);
    return this.rcService.runReleaseCandidateCheck(targetHospitalId);
  }

  @Get('telemetry')
  getSafeTelemetry(@Request() req?: any) {
    const role = this.isHttpRequestObject(req)
      ? req.user?.role
      : typeof req === 'string'
        ? req
        : req?.role;
    this.assertHospitalAdminRole(role);

    return {
      safeConfig: this.envSafety.getSafeConfigSummary(),
      metricsSummary: this.metricsService.getMetricsSummary(),
      evaluatedAt: new Date(),
    };
  }
}
