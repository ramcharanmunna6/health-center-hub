import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Headers,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import {
  GovernanceEvidenceRevalidationService,
  M25GateKey,
} from './governance-evidence-revalidation.service';

@Controller('api/v1/governance-revalidation')
export class GovernanceEvidenceRevalidationController {
  constructor(
    private readonly revalService: GovernanceEvidenceRevalidationService,
  ) {}

  private extractHeaders(headers: Record<string, string>) {
    const userId = headers['x-user-id'] || headers['x-reviewer-id'];
    const role = headers['x-user-role'] || headers['x-reviewer-role'];
    const hospitalId = headers['x-hospital-id'];

    if (!userId || !role || !hospitalId) {
      throw new BadRequestException(
        'Missing required headers: x-user-id (or x-reviewer-id), x-user-role (or x-reviewer-role), x-hospital-id',
      );
    }

    return { userId, role, hospitalId };
  }

  @Get('changes')
  async getChanges(@Headers() headers: Record<string, string>) {
    const { hospitalId } = this.extractHeaders(headers);
    return this.revalService.getChangeEvents(hospitalId);
  }

  @Get('freezes')
  async getFreezes(@Headers() headers: Record<string, string>) {
    const { hospitalId } = this.extractHeaders(headers);
    return this.revalService.getActiveFreezes(hospitalId);
  }

  @Get('readiness-impact')
  async getReadinessImpact(@Headers() headers: Record<string, string>) {
    const { userId, role, hospitalId } = this.extractHeaders(headers);
    return this.revalService.getReadinessImpact(hospitalId, userId, role, hospitalId);
  }

  @Get('gates/:gate')
  async getGateChanges(
    @Param('gate') gateKey: string,
    @Headers() headers: Record<string, string>,
  ) {
    const { hospitalId } = this.extractHeaders(headers);
    return this.revalService.getChangeEvents(hospitalId, gateKey);
  }

  @Get('gates/:gate/history')
  async getGateHistory(
    @Param('gate') gateKey: string,
    @Headers() headers: Record<string, string>,
  ) {
    const { hospitalId } = this.extractHeaders(headers);
    return this.revalService.getChangeEvents(hospitalId, gateKey);
  }

  @Post('detect')
  async triggerDetection(@Headers() headers: Record<string, string>) {
    const { hospitalId } = this.extractHeaders(headers);
    return this.revalService.detectEvidenceChanges(hospitalId);
  }

  @Post('gates/:gate/revalidate')
  async revalidateGate(
    @Param('gate') gateKey: string,
    @Body() body: { rationale: string },
    @Headers() headers: Record<string, string>,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(headers);
    if (!body?.rationale) {
      throw new BadRequestException('Missing rationale in request body');
    }
    return this.revalService.revalidateGate(
      hospitalId,
      gateKey as M25GateKey,
      body.rationale,
      userId,
      role,
      hospitalId,
    );
  }

  @Post('freezes/:freezeId/release')
  async releaseFreeze(
    @Param('freezeId') freezeId: string,
    @Body() body: { rationale: string },
    @Headers() headers: Record<string, string>,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(headers);
    if (!body?.rationale) {
      throw new BadRequestException('Missing rationale in request body');
    }
    return this.revalService.releaseSafetyFreeze(
      hospitalId,
      freezeId,
      body.rationale,
      userId,
      role,
      hospitalId,
    );
  }

  @Post('ai-summary')
  async getAiSummary(
    @Body() body: { hospitalId?: string },
    @Headers() headers: Record<string, string>,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(headers);
    const targetHosp = body?.hospitalId || hospitalId;

    const impact = await this.revalService.getReadinessImpact(targetHosp, userId, role, hospitalId);
    const freezes = await this.revalService.getActiveFreezes(targetHosp);

    const summaryText = `[AI-GENERATED — HUMAN REVIEW REQUIRED] Summary for Hospital ${targetHosp}: Readiness Impact State is ${impact.readinessImpactState}. Active Safety Freezes: ${freezes.length}. Active Change Events: ${impact.activeChangeCount}. Note: AI cannot release safety freezes or approve gate revalidation. Authorized human action is strictly required.`;

    return {
      summary: summaryText,
      readinessImpactState: impact.readinessImpactState,
      isFrozen: impact.isFrozen,
      aiBoundaryPassed: true,
      timestamp: new Date().toISOString(),
    };
  }

  @Post('voice')
  async handleVoiceCommand(
    @Body() body: { intent: string },
    @Headers() headers: Record<string, string>,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(headers);
    const intent = body?.intent;

    const allowedIntents = [
      'SHOW_GOVERNANCE_CHANGES',
      'SHOW_REVALIDATION_REQUIRED',
      'SHOW_ACTIVE_SAFETY_FREEZES',
      'SHOW_GATE_CHANGE_STATUS',
      'SHOW_READINESS_IMPACT',
    ];

    if (!intent || !allowedIntents.includes(intent)) {
      throw new ForbiddenException(
        `Voice command intent [${intent}] is unauthorized or invalid for governance revalidation`,
      );
    }

    if (intent === 'SHOW_GOVERNANCE_CHANGES' || intent === 'SHOW_GATE_CHANGE_STATUS') {
      return this.revalService.getChangeEvents(hospitalId);
    }

    if (intent === 'SHOW_ACTIVE_SAFETY_FREEZES') {
      return this.revalService.getActiveFreezes(hospitalId);
    }

    if (intent === 'SHOW_READINESS_IMPACT' || intent === 'SHOW_REVALIDATION_REQUIRED') {
      return this.revalService.getReadinessImpact(hospitalId, userId, role, hospitalId);
    }

    throw new BadRequestException('Unhandled voice intent');
  }
}
