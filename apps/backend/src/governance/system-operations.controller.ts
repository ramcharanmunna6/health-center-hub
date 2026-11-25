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
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { MetricsService } from '../common/observability/metrics.service';
import { DeploymentReadinessService } from './deployment-readiness.service';
import { GovernanceDisasterRecoveryService } from './governance-disaster-recovery.service';
import { ReleaseCandidateHardeningService } from './release-candidate-hardening.service';

const AUTHORIZED_OPS_ROLES = [
  'SYSTEM_ADMIN',
  'HOSPITAL_ADMIN',
  'CLINICAL_GOVERNANCE_OFFICER',
  'DOCTOR',
  'HOSPITAL_STAFF',
  'LEGAL_COUNSEL',
  'DPO',
  'DBA',
];

@ApiTags('System Operations')
@Controller('v1/system')
export class SystemOperationsController {
  constructor(
    private readonly envSafety: EnvironmentSafetyService,
    private readonly metricsService: MetricsService,
    private readonly readinessService: DeploymentReadinessService,
    private readonly drService: GovernanceDisasterRecoveryService,
    private readonly rcService: ReleaseCandidateHardeningService,
  ) {}

  private assertAuthorizedRole(role?: string): void {
    if (!role || !AUTHORIZED_OPS_ROLES.includes(role.toUpperCase())) {
      throw new ForbiddenException(
        `Role ${role || 'ANONYMOUS'} is not authorized to access operational endpoints`,
      );
    }
  }

  @Get('version')
  getVersion() {
    return {
      application: 'Health Center Hub',
      version: '1.0.0-m57',
      milestone: 'M57 â€” Final Performance, Scalability, Security & Production Hardening',
      buildIdentifier: 'build-m57-final-hardening',
      commitHash: '3a78693426074fffcb760ebbba20a6c2e3802069',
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
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async getReadinessCheck(
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    roleHeader?: string,
  ) {
    const role = req?.user?.role || (typeof req === 'string' ? req : roleHeader);
    this.assertAuthorizedRole(role);
    const targetHospitalId = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hosp-main-001';
    return this.readinessService.runDeploymentReadinessCheck(targetHospitalId);
  }

  @Get('disaster-recovery')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async getDisasterRecoveryStatus(
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    roleHeader?: string,
  ) {
    const role = req?.user?.role || (typeof req === 'string' ? req : roleHeader);
    this.assertAuthorizedRole(role);
    const targetHospitalId = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hosp-main-001';
    return this.drService.runDisasterRecoveryReadinessCheck(targetHospitalId);
  }

  @Get('release-candidate-check')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  async getReleaseCandidateCheck(
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    roleHeader?: string,
  ) {
    const role = req?.user?.role || (typeof req === 'string' ? req : roleHeader);
    this.assertAuthorizedRole(role);
    const targetHospitalId = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hosp-main-001';
    return this.rcService.runReleaseCandidateCheck(targetHospitalId);
  }

  @Get('telemetry')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  getSafeTelemetry(
    @Request() req?: any,
    roleHeader?: string,
  ) {
    const role = req?.user?.role || (typeof req === 'string' ? req : roleHeader);
    this.assertAuthorizedRole(role);
    return {
      safeConfig: this.envSafety.getSafeConfigSummary(),
      metricsSummary: this.metricsService.getMetricsSummary(),
      evaluatedAt: new Date(),
    };
  }
}
