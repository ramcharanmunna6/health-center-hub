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
      version: '1.0.0-m48',
      milestone: 'M48 — Production Operations, Reliability, DR & Deployment Readiness',
      buildIdentifier: 'build-m48-release-candidate',
      commitHash: 'b476f4c0ace6738bd685a20dfa24cbc15f027cdb',
      gitTag: 'm48-complete',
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
