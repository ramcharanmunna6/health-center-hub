import {
  Controller,
  Get,
  Query,
  Headers,
  ForbiddenException,
  UseGuards,
} from '@nestjs/common';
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
      version: '1.0.0-rc1',
      milestone: 'M49 — Final System Integration, Security, Performance & Release-Candidate Hardening',
      buildIdentifier: 'build-m49-release-candidate-1',
      commitHash: 'da89abdfbebf2f9819d5fdb5e708eb380ed93df5',
      gitTag: 'm49-complete',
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
    @Headers('x-user-role') roleHeader?: string,
  ) {
    this.assertAuthorizedRole(roleHeader || 'HOSPITAL_ADMIN');
    const targetHospitalId = hospitalId || 'hosp-main-001';
    return this.readinessService.runDeploymentReadinessCheck(targetHospitalId);
  }

  @Get('disaster-recovery')
  async getDisasterRecoveryStatus(
    @Query('hospitalId') hospitalId?: string,
    @Headers('x-user-role') roleHeader?: string,
  ) {
    this.assertAuthorizedRole(roleHeader || 'HOSPITAL_ADMIN');
    const targetHospitalId = hospitalId || 'hosp-main-001';
    return this.drService.runDisasterRecoveryReadinessCheck(targetHospitalId);
  }

  @Get('release-candidate-check')
  async getReleaseCandidateCheck(
    @Query('hospitalId') hospitalId?: string,
    @Headers('x-user-role') roleHeader?: string,
  ) {
    this.assertAuthorizedRole(roleHeader || 'HOSPITAL_ADMIN');
    const targetHospitalId = hospitalId || 'hosp-main-001';
    return this.rcService.runReleaseCandidateCheck(targetHospitalId);
  }

  @Get('telemetry')
  getSafeTelemetry(@Headers('x-user-role') roleHeader?: string) {
    this.assertAuthorizedRole(roleHeader || 'HOSPITAL_ADMIN');
    return {
      safeConfig: this.envSafety.getSafeConfigSummary(),
      metricsSummary: this.metricsService.getMetricsSummary(),
      evaluatedAt: new Date(),
    };
  }
}

