import {
  Controller,
  Get,
  Post,
  Query,
  Body,
  UseGuards,
  Request,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { GovernanceRiskIntelligenceService, TimeWindow } from './governance-risk-intelligence.service';

@ApiTags('Governance Risk Intelligence')
@Controller('v1/governance-risk')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class GovernanceRiskIntelligenceController {
  constructor(
    private readonly riskService: GovernanceRiskIntelligenceService,
  ) {}

  private extractHeaders(req?: any, fallbackHeaders?: any) {
    if (req?.user) {
      const u = req.user;
      if (u.role === 'PATIENT' || u.role === 'CAREGIVER') {
        throw new ForbiddenException('Patients and caregivers cannot access governance risk intelligence');
      }
      return {
        userId: u.id,
        role: u.role,
        hospitalId: u.doctor?.hospitalId || u.staff?.hospitalId || 'hospital-1',
      };
    }
    const headers = (fallbackHeaders && typeof fallbackHeaders === 'object') ? fallbackHeaders : req;
    const userId = headers?.['x-user-id'] || headers?.['x-reviewer-id'] || headers?.userId || 'SYSTEM';
    const role = headers?.['x-user-role'] || headers?.['x-reviewer-role'] || headers?.role || 'SYSTEM_ADMIN';
    const hospitalId = headers?.['x-hospital-id'] || headers?.hospitalId || 'hospital-1';

    if (role === 'PATIENT' || role === 'CAREGIVER') {
      throw new ForbiddenException('Patients and caregivers cannot access governance risk intelligence');
    }

    return { userId, role, hospitalId };
  }

  @Get('overview')
  async getOverview(
    @Query('hospitalId') queryHospId: string,
    @Query('window') window: TimeWindow,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    return this.riskService.getOverview(targetHosp, window || '30D', userId, role, hospitalId);
  }

  @Get('gates')
  async getGateRiskMatrix(
    @Query('hospitalId') queryHospId: string,
    @Query('window') window: TimeWindow,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    return this.riskService.getGateRiskMatrix(targetHosp, window || '30D', userId, role, hospitalId);
  }

  @Get('response-performance')
  async getResponsePerformance(
    @Query('hospitalId') queryHospId: string,
    @Query('window') window: TimeWindow,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    return this.riskService.getResponsePerformance(targetHosp, window || '30D', userId, role, hospitalId);
  }

  @Get('trends')
  async getTrends(
    @Query('hospitalId') queryHospId: string,
    @Query('window') window: TimeWindow,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    const overview = await this.riskService.getOverview(targetHosp, window || '30D', userId, role, hospitalId);
    return overview.trends;
  }

  @Get('recurring-patterns')
  async getRecurringPatterns(
    @Query('hospitalId') queryHospId: string,
    @Query('window') window: TimeWindow,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    return this.riskService.getRecurringPatternsPublic(targetHosp, window || '30D', userId, role, hospitalId);
  }

  @Get('freezes')
  async getSafetyFreezeAnalytics(
    @Query('hospitalId') queryHospId: string,
    @Query('window') window: TimeWindow,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    return this.riskService.getSafetyFreezeAnalytics(targetHosp, window || '30D', userId, role, hospitalId);
  }

  @Get('readiness-impact')
  async getReadinessImpact(
    @Query('hospitalId') queryHospId: string,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    const overview = await this.riskService.getOverview(targetHosp, '30D', userId, role, hospitalId);

    return {
      hospitalId: targetHosp,
      overallReadiness: overview.overallReadiness,
      pilotState: overview.pilotActivationState,
      operationalRiskLevel: overview.operationalRiskLevel,
      boundaryDisclaimer: 'Operational risk intelligence is advisory only. Governance gates remain NOT_VERIFIED.',
      retrievedAt: new Date().toISOString(),
    };
  }

  @Post('ai-summary')
  async getAiSummary(
    @Body() body: { hospitalId?: string; window?: TimeWindow },
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = body?.hospitalId || hospitalId;
    const windowKey = body?.window || '30D';

    const overview = await this.riskService.getOverview(targetHosp, windowKey, userId, role, hospitalId);

    const summaryText = `[AI-GENERATED — HUMAN REVIEW REQUIRED] Risk Intelligence Summary for Hospital [${targetHosp}] (${windowKey} Window): Operational Risk Level is ${overview.operationalRiskLevel} (Score: ${overview.operationalRiskScore}/100). Total incidents: ${overview.incidentMetrics.totalInWindow} (${overview.incidentMetrics.criticalCount} Critical, ${overview.incidentMetrics.highCount} High, ${overview.incidentMetrics.overdueCount} Overdue). Active safety freezes: ${overview.incidentMetrics.activeFreezeCount}. Recurring patterns detected: ${overview.recurringPatternsCount}. Note: Risk analytics are advisory and cannot alter gate approval or pilot status.`;

    return {
      summary: summaryText,
      overview,
      aiBoundaryPassed: true,
      timestamp: new Date().toISOString(),
    };
  }

  @Post('voice')
  async handleVoiceCommand(
    @Body() body: { intent: string; window?: TimeWindow },
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const intent = body?.intent;
    const windowKey = body?.window || '30D';

    const allowedIntents = [
      'SHOW_GOVERNANCE_RISK',
      'SHOW_GATE_RISK',
      'SHOW_INCIDENT_TRENDS',
      'SHOW_ESCALATION_TRENDS',
      'SHOW_SAFETY_FREEZE_TRENDS',
      'SHOW_RECURRING_GOVERNANCE_RISKS',
      'SHOW_RESPONSE_PERFORMANCE',
    ];

    if (!intent || !allowedIntents.includes(intent)) {
      throw new ForbiddenException(
        `Voice command intent [${intent}] is unauthorized or invalid for governance risk intelligence`,
      );
    }

    if (intent === 'SHOW_GOVERNANCE_RISK') {
      return this.riskService.getOverview(hospitalId, windowKey, userId, role, hospitalId);
    }

    if (intent === 'SHOW_GATE_RISK') {
      return this.riskService.getGateRiskMatrix(hospitalId, windowKey, userId, role, hospitalId);
    }

    if (intent === 'SHOW_RESPONSE_PERFORMANCE') {
      return this.riskService.getResponsePerformance(hospitalId, windowKey, userId, role, hospitalId);
    }

    if (intent === 'SHOW_RECURRING_GOVERNANCE_RISKS') {
      return this.riskService.getRecurringPatternsPublic(hospitalId, windowKey, userId, role, hospitalId);
    }

    if (intent === 'SHOW_SAFETY_FREEZE_TRENDS') {
      return this.riskService.getSafetyFreezeAnalytics(hospitalId, windowKey, userId, role, hospitalId);
    }

    const overview = await this.riskService.getOverview(hospitalId, windowKey, userId, role, hospitalId);
    return { intent, trends: overview.trends };
  }
}
