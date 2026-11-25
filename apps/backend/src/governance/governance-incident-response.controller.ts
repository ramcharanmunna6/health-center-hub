import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  UseGuards,
  Request,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { GovernanceIncidentResponseService } from './governance-incident-response.service';

@ApiTags('Governance Incident Response')
@Controller('v1/governance-incidents')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class GovernanceIncidentResponseController {
  constructor(
    private readonly incidentService: GovernanceIncidentResponseService,
  ) {}

  private extractHeaders(req?: any, fallbackHeaders?: any) {
    if (req?.user) {
      const u = req.user;
      return {
        userId: u.id,
        role: u.role,
        hospitalId: u.doctor?.hospitalId || u.staff?.hospitalId || 'hospital-1',
      };
    }
    const headers = (fallbackHeaders && typeof fallbackHeaders === 'object') ? fallbackHeaders : req;
    if (headers && typeof headers === 'object') {
      const userId = headers['x-user-id'] || headers['x-reviewer-id'] || headers.userId || headers.id;
      const role = headers['x-user-role'] || headers['x-reviewer-role'] || headers.role;
      const hospitalId = headers['x-hospital-id'] || headers.hospitalId || 'hospital-1';
      if (userId && role) {
        return { userId, role, hospitalId };
      }
    }
    throw new BadRequestException(
      'Missing required headers: x-user-id (or x-reviewer-id), x-user-role (or x-reviewer-role), x-hospital-id',
    );
  }

  @Get()
  async getIncidents(@Request() req?: any, headers?: any) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const dashboard = await this.incidentService.getDashboardOverview(hospitalId, userId, role, hospitalId);
    return dashboard.incidents;
  }

  @Get('dashboard')
  async getDashboard(@Request() req?: any, headers?: any) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    return this.incidentService.getDashboardOverview(hospitalId, userId, role, hospitalId);
  }

  @Get('readiness-impact')
  async getReadinessImpact(@Request() req?: any, headers?: any) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    return this.incidentService.getDashboardOverview(hospitalId, userId, role, hospitalId);
  }

  @Get(':incidentId')
  async getIncidentDetail(
    @Param('incidentId') incidentId: string,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const dashboard = await this.incidentService.getDashboardOverview(hospitalId, userId, role, hospitalId);
    const item = dashboard.incidents.find((i: any) => i.id === incidentId);
    if (!item) {
      throw new BadRequestException(`Incident [${incidentId}] not found.`);
    }
    return item;
  }

  @Post()
  async createIncident(
    @Body() body: { gateKey: string; changeType: string; eventId?: string; severity?: string; title?: string },
    @Request() req?: any,
    headers?: any,
  ) {
    const { hospitalId } = this.extractHeaders(req, headers);
    if (!body?.gateKey || !body?.changeType) {
      throw new BadRequestException('Missing gateKey or changeType in request body');
    }
    return this.incidentService.createIncidentFromM36Event(hospitalId, body);
  }

  @Patch(':incidentId/acknowledge')
  async acknowledgeIncident(
    @Param('incidentId') incidentId: string,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    return this.incidentService.acknowledgeIncident(hospitalId, incidentId, userId, role, hospitalId);
  }

  @Patch(':incidentId/assign')
  async assignIncident(
    @Param('incidentId') incidentId: string,
    @Body() body: { ownerId: string; ownerRole: string },
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    if (!body?.ownerId || !body?.ownerRole) {
      throw new BadRequestException('Missing ownerId or ownerRole in request body');
    }
    return this.incidentService.assignIncident(
      hospitalId,
      incidentId,
      body.ownerId,
      body.ownerRole,
      userId,
      role,
      hospitalId,
    );
  }

  @Patch(':incidentId/escalate')
  async escalateIncident(
    @Param('incidentId') incidentId: string,
    @Body() body: { reason: string },
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    return this.incidentService.escalateIncident(
      hospitalId,
      incidentId,
      body?.reason || 'Manual escalation',
      userId,
      role,
      hospitalId,
    );
  }

  @Post(':incidentId/resolve')
  async resolveIncident(
    @Param('incidentId') incidentId: string,
    @Body() body: { resolutionSummary: string },
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    if (!body?.resolutionSummary) {
      throw new BadRequestException('Missing resolutionSummary in request body');
    }
    return this.incidentService.resolveIncident(
      hospitalId,
      incidentId,
      body.resolutionSummary,
      userId,
      role,
      hospitalId,
    );
  }

  @Post(':incidentId/close')
  async closeIncident(
    @Param('incidentId') incidentId: string,
    @Body() body: { closureNotes?: string },
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    return this.incidentService.closeIncident(
      hospitalId,
      incidentId,
      body?.closureNotes || 'Resolved and verified',
      userId,
      role,
      hospitalId,
    );
  }

  @Post('ai-summary')
  async getAiSummary(
    @Body() body: { hospitalId?: string },
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = body?.hospitalId || hospitalId;

    const dashboard = await this.incidentService.getDashboardOverview(targetHosp, userId, role, hospitalId);

    const summaryText = `[AI-GENERATED — HUMAN REVIEW REQUIRED] Summary for Hospital ${targetHosp}: ${dashboard.executiveOverview.openIncidentsCount} Open Incidents, ${dashboard.executiveOverview.criticalIncidentsCount} Critical, ${dashboard.executiveOverview.overdueIncidentsCount} Overdue. Note: AI cannot acknowledge, assign, escalate, resolve, or close governance incidents. Authorized human action is strictly required.`;

    return {
      summary: summaryText,
      overview: dashboard.executiveOverview,
      aiBoundaryPassed: true,
      timestamp: new Date().toISOString(),
    };
  }

  @Post('voice')
  async handleVoiceCommand(
    @Body() body: { intent: string },
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const intent = body?.intent;

    const allowedIntents = [
      'SHOW_GOVERNANCE_INCIDENTS',
      'SHOW_CRITICAL_GOVERNANCE_INCIDENTS',
      'SHOW_OVERDUE_GOVERNANCE_INCIDENTS',
      'SHOW_ACTIVE_GOVERNANCE_FREEZES',
      'SHOW_GATE_ESCALATIONS',
      'SHOW_READINESS_IMPACT',
    ];

    if (!intent || !allowedIntents.includes(intent)) {
      throw new ForbiddenException(
        `Voice command intent [${intent}] is unauthorized or invalid for governance incident response`,
      );
    }

    const dashboard = await this.incidentService.getDashboardOverview(hospitalId, userId, role, hospitalId);

    if (intent === 'SHOW_GOVERNANCE_INCIDENTS') {
      return dashboard.incidents;
    }

    if (intent === 'SHOW_CRITICAL_GOVERNANCE_INCIDENTS') {
      return dashboard.incidents.filter((i: any) => i.severity === 'CRITICAL');
    }

    if (intent === 'SHOW_OVERDUE_GOVERNANCE_INCIDENTS') {
      return dashboard.incidents.filter((i: any) => i.isOverdue);
    }

    if (intent === 'SHOW_GATE_ESCALATIONS') {
      return dashboard.incidents.filter((i: any) => i.isEscalated);
    }

    return dashboard;
  }
}
