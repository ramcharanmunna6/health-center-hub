import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  Headers,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { GovernanceDecisionIntegrityService } from './governance-decision-integrity.service';

@Controller('api/v1/governance-integrity')
export class GovernanceDecisionIntegrityController {
  constructor(private readonly integrityService: GovernanceDecisionIntegrityService) {}

  /**
   * Evaluate 10 Decision Preconditions for a Governance Gate
   */
  @Get('gates/:gateKey/preconditions')
  async evaluateDecisionPreconditions(
    @Param('gateKey') gateKey: string,
    @Query('packageId') packageId: string,
    @Query('reviewId') reviewId: string,
    @Query('hospitalId') queryHospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role || !packageId) {
      throw new BadRequestException('Missing required parameters (userId, role, packageId).');
    }
    const targetHospitalId = queryHospitalId || hospitalId || 'hosp-1';
    return this.integrityService.evaluateDecisionPreconditions(
      targetHospitalId,
      packageId,
      gateKey,
      reviewId,
      userId,
      role,
      hospitalId,
    );
  }

  /**
   * Validate Decision Preconditions server-side before final sign-off
   */
  @Post('reviews/:reviewId/validate')
  async validateDecisionPreconditions(
    @Param('reviewId') reviewId: string,
    @Body('packageId') packageId: string,
    @Body('gateKey') gateKey: string,
    @Body('hospitalId') bodyHospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role || !packageId || !gateKey) {
      throw new BadRequestException('Missing required parameters (userId, role, packageId, gateKey).');
    }
    const targetHospitalId = bodyHospitalId || hospitalId || 'hosp-1';
    return this.integrityService.evaluateDecisionPreconditions(
      targetHospitalId,
      packageId,
      gateKey,
      reviewId,
      userId,
      role,
      hospitalId,
    );
  }

  /**
   * Finalize Human Governance Decision with Full Integrity Revalidation & M25 Integration
   */
  @Post('reviews/:reviewId/finalize')
  async validateAndFinalizeDecision(
    @Param('reviewId') reviewId: string,
    @Body('decision') decision: 'APPROVE' | 'REJECT' | 'REQUEST_MORE_EVIDENCE',
    @Body('rationale') rationale: string,
    @Body('evidenceReference') evidenceReference: string,
    @Body('hospitalId') bodyHospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role || !decision || !rationale) {
      throw new BadRequestException('Missing required parameters (userId, role, decision, rationale).');
    }
    const targetHospitalId = bodyHospitalId || hospitalId || 'hosp-1';
    return this.integrityService.validateAndFinalizeDecision(
      targetHospitalId,
      reviewId,
      decision,
      rationale,
      evidenceReference,
      userId,
      role,
      hospitalId,
    );
  }

  /**
   * Get Controlled Activation Readiness Assessment
   */
  @Get('readiness')
  async calculateControlledActivationReadiness(
    @Query('hospitalId') queryHospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    const targetHospitalId = queryHospitalId || hospitalId || 'hosp-1';
    return this.integrityService.calculateControlledActivationReadiness(targetHospitalId, userId, role, hospitalId);
  }

  /**
   * Run Full Controlled Activation Readiness Check
   */
  @Post('activation-check')
  async runActivationCheck(
    @Body('hospitalId') bodyHospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = bodyHospitalId || hospitalId || 'hosp-1';
    return this.integrityService.calculateControlledActivationReadiness(targetHospitalId, userId, role, hospitalId);
  }

  /**
   * Generate administrative AI decision integrity narrative
   */
  @Post('packages/:packageId/gates/:gateKey/ai-summary')
  async generateAiIntegritySummary(
    @Param('packageId') packageId: string,
    @Param('gateKey') gateKey: string,
    @Query('hospitalId') queryHospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = queryHospitalId || hospitalId || 'hosp-1';
    return this.integrityService.generateAiIntegritySummary(
      targetHospitalId,
      packageId,
      gateKey,
      userId,
      role,
      hospitalId,
    );
  }

  /**
   * View-only Voice Command Handler
   * MUST NOT approve, reject, sign off, or activate pilot.
   */
  @Post('voice-command')
  async processVoiceCommand(
    @Body('intent') intent: string,
    @Body('packageId') packageId: string,
    @Body('gateKey') gateKey: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role || !intent) {
      throw new BadRequestException('Missing required voice parameters.');
    }

    const readOnlyIntents = [
      'SHOW_DECISION_READINESS',
      'SHOW_GATE_PRECONDITIONS',
      'SHOW_BLOCKING_FINDINGS',
      'SHOW_ACTIVATION_READINESS',
    ];

    if (!readOnlyIntents.includes(intent)) {
      throw new ForbiddenException(`Voice command intent '${intent}' is not authorized for decision integrity module.`);
    }

    const targetHospitalId = hospitalId || 'hosp-1';
    const readiness = await this.integrityService.calculateControlledActivationReadiness(targetHospitalId, userId, role, hospitalId);

    return {
      intent,
      packageId,
      gateKey,
      readinessState: readiness.readinessState,
      disclaimer: 'Voice interface is view-only and cannot alter decision integrity or activate pilot.',
    };
  }
}
