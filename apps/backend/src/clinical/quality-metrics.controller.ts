import {
  Controller,
  Get,
  Query,
  Headers,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { QualityMetricsService, TimeWindow } from './quality-metrics.service';

@Controller('api/v1/quality-metrics')
export class QualityMetricsController {
  constructor(private readonly qualityMetricsService: QualityMetricsService) {}

  private validateWindow(window?: string): TimeWindow | undefined {
    if (!window) return undefined;
    if (!['24H', '7D', '30D', '90D'].includes(window)) {
      throw new BadRequestException(`Invalid time window "${window}". Allowed values: 24H, 7D, 30D, 90D.`);
    }
    return window as TimeWindow;
  }

  /**
   * Unified Quality Metrics & Population Health Endpoint
   */
  @Get()
  async getQualityMetrics(
    actorOrUser?: any,
    hospitalId?: string,
    window?: string,
    @Headers('x-user-id') headerUserId?: string,
    @Headers('x-user-role') headerUserRole?: string,
    @Headers('x-hospital-id') headerHospitalId?: string,
  ) {
    let userId = headerUserId;
    let role = headerUserRole;
    let actorHospitalId = headerHospitalId;

    if (actorOrUser && typeof actorOrUser === 'object' && (actorOrUser.userId || actorOrUser.role)) {
      userId = actorOrUser.userId;
      role = actorOrUser.role;
      actorHospitalId = actorOrUser.hospitalId;
    } else if (typeof actorOrUser === 'string' && !hospitalId) {
      hospitalId = actorOrUser;
    }

    if (!userId || !role) {
      throw new ForbiddenException('Unauthenticated request or missing required role.');
    }

    const targetHospitalId = hospitalId || actorHospitalId || 'hosp-1';
    return this.qualityMetricsService.getQualityMetrics(targetHospitalId, window, userId, role, actorHospitalId);
  }

  /**
   * Executive Clinical Quality & Pilot Evaluation Summary
   */
  @Get('summary')
  async getSummaryMetrics(
    @Query('hospitalId') hospitalId?: string,
    @Query('window') window?: string,
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-role') role?: string,
    @Headers('x-hospital-id') actorHospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || actorHospitalId || 'hosp-1';
    const validWindow = this.validateWindow(window);
    return this.qualityMetricsService.getSummaryMetrics({ hospitalId: targetHospitalId, window: validWindow }, userId, role, actorHospitalId);
  }

  /**
   * Executive Dashboard Summary Alias
   */
  @Get('executive-summary')
  async getExecutiveSummary(
    actorOrUser?: any,
    hospitalId?: string,
    @Headers('x-user-id') headerUserId?: string,
    @Headers('x-user-role') headerUserRole?: string,
    @Headers('x-hospital-id') headerHospitalId?: string,
  ) {
    let userId = headerUserId;
    let role = headerUserRole;
    let actorHospitalId = headerHospitalId;

    if (actorOrUser && typeof actorOrUser === 'object' && (actorOrUser.userId || actorOrUser.role)) {
      userId = actorOrUser.userId;
      role = actorOrUser.role;
      actorHospitalId = actorOrUser.hospitalId;
    }

    if (!userId || !role) {
      throw new ForbiddenException('Unauthenticated request or missing required role.');
    }

    const targetHospitalId = hospitalId || actorHospitalId || 'hosp-1';
    const metrics = await this.qualityMetricsService.getQualityMetrics(targetHospitalId, '30D', userId, role, actorHospitalId);
    return {
      activeRpmPatients: metrics.cohortSize,
      vitalCompliancePercentage: metrics.patientVitalsSummary.complianceRatePercentage,
      cdsOverridePercentage: metrics.cdsAlertSummary.overrideRatePercentage,
      unresolvedAdverseEvents: metrics.adverseEventSummary.totalEvents,
      aiAdoptionPercentage: metrics.aiCopilotSummary.approvedNotesCount,
      pilotEvaluationScore: metrics.pilotReadinessScore,
    };
  }

  /**
   * Remote Patient Monitoring (RPM) Quality Metrics
   */
  @Get('rpm')
  async getRpmMetrics(
    @Query('hospitalId') hospitalId: string,
    @Query('window') window: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') actorHospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || actorHospitalId || 'hosp-1';
    const validWindow = this.validateWindow(window);
    return this.qualityMetricsService.getRpmMetrics({ hospitalId: targetHospitalId, window: validWindow }, userId, role, actorHospitalId);
  }

  /**
   * CDS Alerts & Adverse Event Safety Metrics
   */
  @Get('safety')
  async getSafetyMetrics(
    @Query('hospitalId') hospitalId: string,
    @Query('window') window: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') actorHospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || actorHospitalId || 'hosp-1';
    const validWindow = this.validateWindow(window);
    return this.qualityMetricsService.getSafetyMetrics({ hospitalId: targetHospitalId, window: validWindow }, userId, role, actorHospitalId);
  }

  /**
   * Care Plan Compliance & Task Metrics
   */
  @Get('care-plans')
  async getCarePlanMetrics(
    @Query('hospitalId') hospitalId: string,
    @Query('window') window: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') actorHospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || actorHospitalId || 'hosp-1';
    const validWindow = this.validateWindow(window);
    return this.qualityMetricsService.getCarePlanMetrics({ hospitalId: targetHospitalId, window: validWindow }, userId, role, actorHospitalId);
  }

  /**
   * Referral Workflow Efficiency Metrics
   */
  @Get('referrals')
  async getReferralMetrics(
    @Query('hospitalId') hospitalId: string,
    @Query('window') window: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') actorHospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || actorHospitalId || 'hosp-1';
    const validWindow = this.validateWindow(window);
    return this.qualityMetricsService.getReferralMetrics({ hospitalId: targetHospitalId, window: validWindow }, userId, role, actorHospitalId);
  }

  /**
   * AI Workflow Safety & Approval Metrics
   */
  @Get('ai-workflow')
  async getAiWorkflowMetrics(
    @Query('hospitalId') hospitalId: string,
    @Query('window') window: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') actorHospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || actorHospitalId || 'hosp-1';
    const validWindow = this.validateWindow(window);
    return this.qualityMetricsService.getAiWorkflowMetrics({ hospitalId: targetHospitalId, window: validWindow }, userId, role, actorHospitalId);
  }

  /**
   * Data Quality Indicators
   */
  @Get('data-quality')
  async getDataQualityMetrics(
    @Query('hospitalId') hospitalId: string,
    @Query('window') window: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') actorHospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || actorHospitalId || 'hosp-1';
    const validWindow = this.validateWindow(window);
    return this.qualityMetricsService.getDataQualityMetrics({ hospitalId: targetHospitalId, window: validWindow }, userId, role, actorHospitalId);
  }

  /**
   * Privacy-Bound AI Metrics Summary
   */
  @Get('ai-summary')
  async getAiMetricsSummary(
    @Query('hospitalId') hospitalId: string,
    @Query('window') window: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') actorHospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || actorHospitalId || 'hosp-1';
    const validWindow = this.validateWindow(window);
    return this.qualityMetricsService.getAiMetricsSummary({ hospitalId: targetHospitalId, window: validWindow }, userId, role, actorHospitalId);
  }
}
