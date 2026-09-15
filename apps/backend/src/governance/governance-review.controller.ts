import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Headers,
  Query,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import {
  GovernanceReviewService,
  FindingType,
  DecisionType,
} from './governance-review.service';

@Controller('api/v1/governance-review')
export class GovernanceReviewController {
  constructor(private readonly reviewService: GovernanceReviewService) {}

  /**
   * Get all 5 gate reviews summary for an audit evidence package
   */
  @Get('packages/:packageId')
  async getReviewsSummaryForPackage(
    @Param('packageId') packageId: string,
    @Query('hospitalId') queryHospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    const targetHospitalId = queryHospitalId || hospitalId || 'hosp-1';
    return this.reviewService.getReviewsSummaryForPackage(targetHospitalId, packageId, userId, role, hospitalId);
  }

  /**
   * Get or initialize a review for a specific gate and package
   */
  @Get('packages/:packageId/gates/:gateKey')
  async getOrCreateReview(
    @Param('packageId') packageId: string,
    @Param('gateKey') gateKey: string,
    @Query('hospitalId') queryHospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    const targetHospitalId = queryHospitalId || hospitalId || 'hosp-1';
    return this.reviewService.getOrCreateReview(targetHospitalId, packageId, gateKey, userId, role, hospitalId);
  }

  /**
   * Record structured finding for a governance review
   */
  @Post('reviews/:reviewId/findings')
  async createReviewFinding(
    @Param('reviewId') reviewId: string,
    @Body('findingType') findingType: FindingType,
    @Body('summary') summary: string,
    @Body('details') details: string,
    @Body('hospitalId') bodyHospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role || !findingType || !summary) {
      throw new BadRequestException('Missing required parameters (userId, role, findingType, summary).');
    }
    const targetHospitalId = bodyHospitalId || hospitalId || 'hosp-1';
    return this.reviewService.createReviewFinding(
      targetHospitalId,
      reviewId,
      findingType,
      summary,
      details,
      userId,
      role,
      hospitalId,
    );
  }

  /**
   * Request additional evidence for a governance review
   */
  @Post('reviews/:reviewId/evidence-requests')
  async createEvidenceRequest(
    @Param('reviewId') reviewId: string,
    @Body('requestDescription') requestDescription: string,
    @Body('reason') reason: string,
    @Body('hospitalId') bodyHospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role || !requestDescription || !reason) {
      throw new BadRequestException('Missing required parameters (userId, role, requestDescription, reason).');
    }
    const targetHospitalId = bodyHospitalId || hospitalId || 'hosp-1';
    return this.reviewService.createEvidenceRequest(
      targetHospitalId,
      reviewId,
      requestDescription,
      reason,
      userId,
      role,
      hospitalId,
    );
  }

  /**
   * Fulfill an open evidence request
   */
  @Patch('evidence-requests/:requestId')
  async fulfillEvidenceRequest(
    @Param('requestId') requestId: string,
    @Body('evidenceReference') evidenceReference: string,
    @Body('hospitalId') bodyHospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role || !evidenceReference) {
      throw new BadRequestException('Missing required parameters (userId, role, evidenceReference).');
    }
    const targetHospitalId = bodyHospitalId || hospitalId || 'hosp-1';
    return this.reviewService.fulfillEvidenceRequest(
      targetHospitalId,
      requestId,
      evidenceReference,
      userId,
      role,
      hospitalId,
    );
  }

  /**
   * Submit Human Governance Decision & Digital Sign-Off
   */
  @Post('reviews/:reviewId/decision')
  async submitHumanDecision(
    @Param('reviewId') reviewId: string,
    @Body('decision') decision: DecisionType,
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
    return this.reviewService.submitHumanDecision(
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
   * Generate administrative AI review summary
   */
  @Post('packages/:packageId/gates/:gateKey/ai-summary')
  async generateAiReviewSummary(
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
    return this.reviewService.generateAiReviewSummary(targetHospitalId, packageId, gateKey, userId, role, hospitalId);
  }

  /**
   * View-only Voice Command Handler
   * MUST NOT approve, reject, sign off, or change governance state.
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
      'SHOW_GOVERNANCE_REVIEW',
      'SHOW_GATE_REVIEW_STATUS',
      'SHOW_EVIDENCE_FINDINGS',
      'SHOW_OPEN_EVIDENCE_REQUESTS',
    ];

    if (!readOnlyIntents.includes(intent)) {
      throw new ForbiddenException(`Voice command intent '${intent}' is not authorized for governance review workflow.`);
    }

    const targetHospitalId = hospitalId || 'hosp-1';
    const summary = packageId
      ? await this.reviewService.getReviewsSummaryForPackage(targetHospitalId, packageId, userId, role, hospitalId)
      : null;

    return {
      intent,
      packageId,
      gateKey,
      summary,
      disclaimer: 'Voice interface is view-only and cannot submit decisions or sign off governance gates.',
    };
  }
}
