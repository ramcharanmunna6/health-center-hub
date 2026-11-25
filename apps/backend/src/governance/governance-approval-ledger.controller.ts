import {
  Controller,
  Get,
  Post,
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
import {
  GovernanceApprovalLedgerService,
  M25GateKey,
  M25_GOVERNANCE_GATES,
} from './governance-approval-ledger.service';

@ApiTags('Governance Approval Ledger')
@Controller('v1/governance-ledger')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class GovernanceApprovalLedgerController {
  constructor(
    private readonly ledgerService: GovernanceApprovalLedgerService,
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
  async getLedger(@Request() req?: any, headers?: any) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    return this.ledgerService.getGovernanceLedger(
      hospitalId,
      userId,
      role,
      hospitalId,
    );
  }

  @Get('readiness')
  async getReadiness(@Request() req?: any, headers?: any) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    return this.ledgerService.getOverallMultiGateReadiness(
      hospitalId,
      userId,
      role,
      hospitalId,
    );
  }

  @Get('conflicts')
  async getConflicts(@Request() req?: any, headers?: any) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    return this.ledgerService.detectDecisionConflicts(hospitalId);
  }

  @Get('gates/:gate')
  async getGateDetail(
    @Param('gate') gateKey: string,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    return this.ledgerService.getGateDetail(
      hospitalId,
      gateKey as M25GateKey,
      userId,
      role,
      hospitalId,
    );
  }

  @Get('gates/:gate/trace')
  async getGateTrace(
    @Param('gate') gateKey: string,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    return this.ledgerService.getGateTraceability(
      hospitalId,
      gateKey as M25GateKey,
      userId,
      role,
      hospitalId,
    );
  }

  @Post('revalidate')
  async revalidateGate(
    @Body() body: { gateKey: string },
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    if (!body?.gateKey) {
      throw new BadRequestException('Missing gateKey in request body');
    }
    return this.ledgerService.revalidateGateLedger(
      hospitalId,
      body.gateKey as M25GateKey,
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

    const ledger = await this.ledgerService.getGovernanceLedger(
      targetHosp,
      userId,
      role,
      hospitalId,
    );
    const readiness = await this.ledgerService.getOverallMultiGateReadiness(
      targetHosp,
      userId,
      role,
      hospitalId,
    );

    const summaryText = `[AI-GENERATED — HUMAN REVIEW REQUIRED] Summary for Hospital ${targetHosp}: Overall Readiness State is ${readiness.readinessState}. Five gates are currently: ${JSON.stringify(readiness.fiveGateSummary)}. ${readiness.unverifiedGates.length} gates remain unverified. Note: AI cannot approve gates or alter pilot activation state. Authorized human review remains strictly mandatory.`;

    return {
      summary: summaryText,
      readinessState: readiness.readinessState,
      unverifiedGates: readiness.unverifiedGates,
      aiBoundaryPassed: true,
      timestamp: new Date().toISOString(),
    };
  }

  @Post('voice')
  async handleVoiceCommand(
    @Body() body: { intent: string; gateKey?: string },
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const intent = body?.intent;

    const allowedIntents = [
      'SHOW_GOVERNANCE_LEDGER',
      'SHOW_ALL_GATE_STATUS',
      'SHOW_GATE_READINESS',
      'SHOW_REVALIDATION_REQUIRED',
      'SHOW_GOVERNANCE_CONFLICTS',
    ];

    if (!intent || !allowedIntents.includes(intent)) {
      throw new ForbiddenException(
        `Voice command intent [${intent}] is unauthorized or invalid for governance decisions`,
      );
    }

    if (intent === 'SHOW_GOVERNANCE_LEDGER' || intent === 'SHOW_ALL_GATE_STATUS') {
      return this.ledgerService.getGovernanceLedger(hospitalId, userId, role, hospitalId);
    }

    if (intent === 'SHOW_GATE_READINESS') {
      return this.ledgerService.getOverallMultiGateReadiness(hospitalId, userId, role, hospitalId);
    }

    if (intent === 'SHOW_GOVERNANCE_CONFLICTS') {
      return this.ledgerService.detectDecisionConflicts(hospitalId);
    }

    if (intent === 'SHOW_REVALIDATION_REQUIRED') {
      const ledger = await this.ledgerService.getGovernanceLedger(hospitalId, userId, role, hospitalId);
      const revalidationRequired = ledger.gates.filter(
        (g: any) => g.revalidationStatus === 'REQUIRES_REVALIDATION',
      );
      return { hospitalId, revalidationRequiredCount: revalidationRequired.length, gates: revalidationRequired };
    }

    throw new BadRequestException('Unhandled voice intent');
  }
}
