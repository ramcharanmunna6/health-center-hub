import {
  Controller,
  Get,
  Patch,
  Param,
  Query,
  UseGuards,
  Request,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import {
  GovernanceEarlyWarningService,
  TimeWindow,
  WarningStatus,
  WarningSeverity,
} from './governance-early-warning.service';

@ApiTags('Governance Early Warning')
@Controller('v1/governance-early-warning')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class GovernanceEarlyWarningController {
  constructor(
    private readonly earlyWarningService: GovernanceEarlyWarningService,
  ) {}

  private extractHeaders(req?: any, fallbackHeaders?: any) {
    if (req?.user) {
      const u = req.user;
      if (u.role === 'PATIENT' || u.role === 'CAREGIVER') {
        throw new ForbiddenException('Patients and caregivers cannot access governance early warning intelligence');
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
      throw new ForbiddenException('Patients and caregivers cannot access governance early warning intelligence');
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
    return this.earlyWarningService.getOverview(targetHosp, window || '30D', userId, role, hospitalId);
  }

  @Get('gates')
  async getGateMatrix(
    @Query('hospitalId') queryHospId: string,
    @Query('window') window: TimeWindow,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    return this.earlyWarningService.getGateMatrix(targetHosp, window || '30D', userId, role, hospitalId);
  }

  @Get('warnings')
  async getWarningsFeed(
    @Query('hospitalId') queryHospId: string,
    @Query('status') statusFilter: WarningStatus,
    @Query('severity') severityFilter: WarningSeverity,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    return this.earlyWarningService.getWarningsFeed(
      targetHosp,
      statusFilter,
      severityFilter,
      userId,
      role,
      hospitalId,
    );
  }

  @Get('trajectory')
  async getTrajectory(
    @Query('hospitalId') queryHospId: string,
    @Query('window') window: TimeWindow,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    const overview = await this.earlyWarningService.getOverview(targetHosp, window || '30D', userId, role, hospitalId);
    return {
      hospitalId: targetHosp,
      windowKey: window || '30D',
      riskTrajectory: overview.riskTrajectory,
      activeWarningsCount: overview.activeWarningsCount,
      explanation: `Operational risk trajectory is ${overview.riskTrajectory} based on observed early warning indicators across ${overview.activeWarningsCount} active conditions.`,
      disclaimer: overview.governanceBoundaryNotice,
    };
  }

  @Get('evidence')
  async getEvidenceWarnings(
    @Query('hospitalId') queryHospId: string,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    const feed = await this.earlyWarningService.getWarningsFeed(targetHosp, undefined, undefined, userId, role, hospitalId);
    const evidenceWarnings = feed.warnings.filter(
      (w) => w.sourceType === 'M35_LEDGER' || w.warningType.startsWith('EVIDENCE_'),
    );
    return {
      hospitalId: targetHosp,
      count: evidenceWarnings.length,
      warnings: evidenceWarnings,
    };
  }

  @Get('revalidation')
  async getRevalidationWarnings(
    @Query('hospitalId') queryHospId: string,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    const feed = await this.earlyWarningService.getWarningsFeed(targetHosp, undefined, undefined, userId, role, hospitalId);
    const revalWarnings = feed.warnings.filter(
      (w) => w.sourceType === 'M36_REVALIDATION' || w.warningType.startsWith('REVALIDATION_'),
    );
    return {
      hospitalId: targetHosp,
      count: revalWarnings.length,
      warnings: revalWarnings,
    };
  }

  @Get('incidents')
  async getIncidentWarnings(
    @Query('hospitalId') queryHospId: string,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    const feed = await this.earlyWarningService.getWarningsFeed(targetHosp, undefined, undefined, userId, role, hospitalId);
    const incidentWarnings = feed.warnings.filter(
      (w) => w.sourceType === 'M37_INCIDENT' || w.warningType.includes('INCIDENT'),
    );
    return {
      hospitalId: targetHosp,
      count: incidentWarnings.length,
      warnings: incidentWarnings,
    };
  }

  @Get('freezes')
  async getFreezeWarnings(
    @Query('hospitalId') queryHospId: string,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    const feed = await this.earlyWarningService.getWarningsFeed(targetHosp, undefined, undefined, userId, role, hospitalId);
    const freezeWarnings = feed.warnings.filter(
      (w) => w.sourceType === 'M36_FREEZE' || w.warningType.includes('SAFETY_FREEZE'),
    );
    return {
      hospitalId: targetHosp,
      count: freezeWarnings.length,
      warnings: freezeWarnings,
    };
  }

  @Get('ai-summary')
  async getAiSummary(
    @Query('hospitalId') queryHospId: string,
    @Query('window') window: TimeWindow,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    return this.earlyWarningService.getAiSummary(targetHosp, window || '30D', userId, role, hospitalId);
  }

  @Patch(':id/acknowledge')
  async acknowledgeWarning(
    @Param('id') id: string,
    @Query('hospitalId') queryHospId: string,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    return this.earlyWarningService.acknowledgeWarning(id, targetHosp, userId, role, hospitalId);
  }
}
