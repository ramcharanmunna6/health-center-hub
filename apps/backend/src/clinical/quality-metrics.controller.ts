import {
  Controller,
  Get,
  Query,
  UseGuards,
  Request,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { QualityMetricsService, TimeWindow } from './quality-metrics.service';

@ApiTags('Quality Metrics & Population Health')
@Controller('v1/quality-metrics')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class QualityMetricsController {
  constructor(private readonly qualityMetricsService: QualityMetricsService) {}

  private validateWindow(window?: string): TimeWindow | undefined {
    if (!window) return undefined;
    if (!['24H', '7D', '30D', '90D'].includes(window)) {
      throw new BadRequestException(`Invalid time window "${window}". Allowed values: 24H, 7D, 30D, 90D.`);
    }
    return window as TimeWindow;
  }

  private resolveAuth(actorOrReq: any, fallbackUserId?: string, fallbackRole?: string, fallbackHospitalId?: string) {
    if (actorOrReq?.user) {
      const u = actorOrReq.user;
      return {
        userId: u.id,
        role: u.role,
        hospitalId: u.doctor?.hospitalId || u.staff?.hospitalId || fallbackHospitalId,
      };
    }
    if (actorOrReq && typeof actorOrReq === 'object' && (actorOrReq.userId || actorOrReq.role || actorOrReq.id)) {
      return {
        userId: actorOrReq.userId || actorOrReq.id || fallbackUserId,
        role: actorOrReq.role || fallbackRole,
        hospitalId: actorOrReq.doctor?.hospitalId || actorOrReq.staff?.hospitalId || actorOrReq.hospitalId || fallbackHospitalId,
      };
    }
    if (typeof actorOrReq === 'string') {
      return {
        userId: actorOrReq,
        role: fallbackRole,
        hospitalId: fallbackHospitalId,
      };
    }
    return {
      userId: fallbackUserId,
      role: fallbackRole,
      hospitalId: fallbackHospitalId,
    };
  }

  /**
   * Unified Quality Metrics & Population Health Endpoint
   */
  @Get()
  async getQualityMetrics(
    @Request() reqOrActor?: any,
    hospitalId?: string,
    window?: string,
    headerUserId?: string,
    headerUserRole?: string,
    headerHospitalId?: string,
  ) {
    const auth = this.resolveAuth(reqOrActor, headerUserId, headerUserRole, headerHospitalId);
    let targetHospitalId = hospitalId || auth.hospitalId;
    if (!targetHospitalId && typeof reqOrActor === 'string') {
      targetHospitalId = reqOrActor;
    }

    if (!auth.userId || !auth.role) {
      throw new ForbiddenException('Unauthenticated request or missing required role.');
    }

    return this.qualityMetricsService.getQualityMetrics(
      targetHospitalId || 'hosp-1',
      window,
      auth.userId,
      auth.role,
      auth.hospitalId,
    );
  }

  /**
   * Executive Clinical Quality & Pilot Evaluation Summary
   */
  @Get('summary')
  async getSummaryMetrics(
    @Query('hospitalId') hospitalId?: string,
    @Query('window') window?: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    actorHospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, actorHospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || auth.hospitalId || 'hosp-1';
    const validWindow = this.validateWindow(window);
    return this.qualityMetricsService.getSummaryMetrics({ hospitalId: targetHospitalId, window: validWindow }, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Executive Dashboard Summary Alias
   */
  @Get('executive-summary')
  async getExecutiveSummary(
    @Request() reqOrActor?: any,
    hospitalId?: string,
    headerUserId?: string,
    headerUserRole?: string,
    headerHospitalId?: string,
  ) {
    const auth = this.resolveAuth(reqOrActor, headerUserId, headerUserRole, headerHospitalId);

    if (!auth.userId || !auth.role) {
      throw new ForbiddenException('Unauthenticated request or missing required role.');
    }

    const targetHospitalId = hospitalId || auth.hospitalId || 'hosp-1';
    const metrics = await this.qualityMetricsService.getQualityMetrics(targetHospitalId, '30D', auth.userId, auth.role, auth.hospitalId);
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
    @Request() req?: any,
    userId?: string,
    role?: string,
    actorHospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, actorHospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || auth.hospitalId || 'hosp-1';
    const validWindow = this.validateWindow(window);
    return this.qualityMetricsService.getRpmMetrics({ hospitalId: targetHospitalId, window: validWindow }, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * CDS Alerts & Adverse Event Safety Metrics
   */
  @Get('safety')
  async getSafetyMetrics(
    @Query('hospitalId') hospitalId: string,
    @Query('window') window: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    actorHospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, actorHospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || auth.hospitalId || 'hosp-1';
    const validWindow = this.validateWindow(window);
    return this.qualityMetricsService.getSafetyMetrics({ hospitalId: targetHospitalId, window: validWindow }, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Care Plan Compliance & Task Metrics
   */
  @Get('care-plans')
  async getCarePlanMetrics(
    @Query('hospitalId') hospitalId: string,
    @Query('window') window: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    actorHospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, actorHospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || auth.hospitalId || 'hosp-1';
    const validWindow = this.validateWindow(window);
    return this.qualityMetricsService.getCarePlanMetrics({ hospitalId: targetHospitalId, window: validWindow }, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Referral Workflow Efficiency Metrics
   */
  @Get('referrals')
  async getReferralMetrics(
    @Query('hospitalId') hospitalId: string,
    @Query('window') window: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    actorHospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, actorHospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || auth.hospitalId || 'hosp-1';
    const validWindow = this.validateWindow(window);
    return this.qualityMetricsService.getReferralMetrics({ hospitalId: targetHospitalId, window: validWindow }, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * AI Workflow Safety & Approval Metrics
   */
  @Get('ai-workflow')
  async getAiWorkflowMetrics(
    @Query('hospitalId') hospitalId: string,
    @Query('window') window: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    actorHospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, actorHospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || auth.hospitalId || 'hosp-1';
    const validWindow = this.validateWindow(window);
    return this.qualityMetricsService.getAiWorkflowMetrics({ hospitalId: targetHospitalId, window: validWindow }, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Data Quality Indicators
   */
  @Get('data-quality')
  async getDataQualityMetrics(
    @Query('hospitalId') hospitalId: string,
    @Query('window') window: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    actorHospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, actorHospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || auth.hospitalId || 'hosp-1';
    const validWindow = this.validateWindow(window);
    return this.qualityMetricsService.getDataQualityMetrics({ hospitalId: targetHospitalId, window: validWindow }, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Privacy-Bound AI Metrics Summary
   */
  @Get('ai-summary')
  async getAiMetricsSummary(
    @Query('hospitalId') hospitalId: string,
    @Query('window') window: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    actorHospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, actorHospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || auth.hospitalId || 'hosp-1';
    const validWindow = this.validateWindow(window);
    return this.qualityMetricsService.getAiMetricsSummary({ hospitalId: targetHospitalId, window: validWindow }, auth.userId, auth.role, auth.hospitalId);
  }
}
