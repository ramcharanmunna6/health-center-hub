import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  UseGuards,
  Request,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { GovernanceDecisionIntegrityService } from './governance-decision-integrity.service';

@ApiTags('Governance Decision Integrity')
@Controller('v1/governance-integrity')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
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
    @Request() req?: any,
    role?: string,
    hospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : undefined);
    const urole = req?.user?.role || (typeof req === 'string' ? role : undefined);
    if (!uid || !urole || !packageId) {
      throw new BadRequestException('Missing required parameters (userId, role, packageId).');
    }
    const userHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId;
    const targetHospitalId = queryHospitalId || userHosp || hospitalId || 'hosp-1';
    return this.integrityService.evaluateDecisionPreconditions(
      targetHospitalId,
      packageId,
      gateKey,
      reviewId,
      uid,
      urole,
      userHosp || hospitalId,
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
    @Request() req?: any,
    role?: string,
    hospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : undefined);
    const urole = req?.user?.role || (typeof req === 'string' ? role : undefined);
    if (!uid || !urole || !packageId || !gateKey) {
      throw new BadRequestException('Missing required parameters (userId, role, packageId, gateKey).');
    }
    const userHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId;
    const targetHospitalId = bodyHospitalId || userHosp || hospitalId || 'hosp-1';
    return this.integrityService.evaluateDecisionPreconditions(
      targetHospitalId,
      packageId,
      gateKey,
      reviewId,
      uid,
      urole,
      userHosp || hospitalId,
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
    @Request() req?: any,
    role?: string,
    hospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : undefined);
    const urole = req?.user?.role || (typeof req === 'string' ? role : undefined);
    if (!uid || !urole || !decision || !rationale) {
      throw new BadRequestException('Missing required parameters (userId, role, decision, rationale).');
    }
    const userHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId;
    const targetHospitalId = bodyHospitalId || userHosp || hospitalId || 'hosp-1';
    return this.integrityService.validateAndFinalizeDecision(
      targetHospitalId,
      reviewId,
      decision,
      rationale,
      evidenceReference,
      uid,
      urole,
      userHosp || hospitalId,
    );
  }

  /**
   * Get Controlled Activation Readiness Assessment
   */
  @Get('readiness')
  async calculateControlledActivationReadiness(
    @Query('hospitalId') queryHospitalId: string,
    @Request() req?: any,
    role?: string,
    hospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : undefined);
    const urole = req?.user?.role || (typeof req === 'string' ? role : undefined);
    if (!uid || !urole) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    const userHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId;
    const targetHospitalId = queryHospitalId || userHosp || hospitalId || 'hosp-1';
    return this.integrityService.calculateControlledActivationReadiness(targetHospitalId, uid, urole, userHosp || hospitalId);
  }

  /**
   * Run Full Controlled Activation Readiness Check
   */
  @Post('activation-check')
  async runActivationCheck(
    @Body('hospitalId') bodyHospitalId: string,
    @Request() req?: any,
    role?: string,
    hospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : undefined);
    const urole = req?.user?.role || (typeof req === 'string' ? role : undefined);
    if (!uid || !urole) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const userHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId;
    const targetHospitalId = bodyHospitalId || userHosp || hospitalId || 'hosp-1';
    return this.integrityService.calculateControlledActivationReadiness(targetHospitalId, uid, urole, userHosp || hospitalId);
  }

  /**
   * Generate administrative AI decision integrity narrative
   */
  @Post('packages/:packageId/gates/:gateKey/ai-summary')
  async generateAiIntegritySummary(
    @Param('packageId') packageId: string,
    @Param('gateKey') gateKey: string,
    @Query('hospitalId') queryHospitalId: string,
    @Request() req?: any,
    role?: string,
    hospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : undefined);
    const urole = req?.user?.role || (typeof req === 'string' ? role : undefined);
    if (!uid || !urole) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const userHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId;
    const targetHospitalId = queryHospitalId || userHosp || hospitalId || 'hosp-1';
    return this.integrityService.generateAiIntegritySummary(
      targetHospitalId,
      packageId,
      gateKey,
      uid,
      urole,
      userHosp || hospitalId,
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
    @Request() req?: any,
    role?: string,
    hospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : undefined);
    const urole = req?.user?.role || (typeof req === 'string' ? role : undefined);
    if (!uid || !urole || !intent) {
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

    const userHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId;
    const targetHospitalId = userHosp || hospitalId || 'hosp-1';
    const readiness = await this.integrityService.calculateControlledActivationReadiness(targetHospitalId, uid, urole, userHosp || hospitalId);

    return {
      intent,
      packageId,
      gateKey,
      readinessState: readiness.readinessState,
      disclaimer: 'Voice interface is view-only and cannot alter decision integrity or activate pilot.',
    };
  }
}
