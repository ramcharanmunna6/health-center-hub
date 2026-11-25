import {
  Controller,
  Get,
  Post,
  Patch,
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
import {
  GovernanceReviewService,
  FindingType,
  DecisionType,
} from './governance-review.service';

@ApiTags('Governance Review')
@Controller('v1/governance-review')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class GovernanceReviewController {
  constructor(private readonly reviewService: GovernanceReviewService) {}

  /**
   * Get all 5 gate reviews summary for an audit evidence package
   */
  @Get('packages/:packageId')
  async getReviewsSummaryForPackage(
    @Param('packageId') packageId: string,
    @Query('hospitalId') queryHospitalId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId);
    const urole = req?.user?.role || (typeof req === 'string' ? userId : role);
    if (!uid || !urole) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    const userHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId;
    const targetHospitalId = queryHospitalId || userHosp || (typeof req === 'string' ? role : hospitalId) || 'hosp-1';
    return this.reviewService.getReviewsSummaryForPackage(targetHospitalId, packageId, uid, urole, userHosp || (typeof req === 'string' ? role : hospitalId));
  }

  /**
   * Get or initialize a review for a specific gate and package
   */
  @Get('packages/:packageId/gates/:gateKey')
  async getOrCreateReview(
    @Param('packageId') packageId: string,
    @Param('gateKey') gateKey: string,
    @Query('hospitalId') queryHospitalId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId);
    const urole = req?.user?.role || (typeof req === 'string' ? userId : role);
    if (!uid || !urole) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    const userHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId;
    const targetHospitalId = queryHospitalId || userHosp || (typeof req === 'string' ? role : hospitalId) || 'hosp-1';
    return this.reviewService.getOrCreateReview(targetHospitalId, packageId, gateKey, uid, urole, userHosp || (typeof req === 'string' ? role : hospitalId));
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
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId);
    const urole = req?.user?.role || (typeof req === 'string' ? userId : role);
    if (!uid || !urole || !findingType || !summary) {
      throw new BadRequestException('Missing required parameters (userId, role, findingType, summary).');
    }
    const userHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId;
    const targetHospitalId = bodyHospitalId || userHosp || (typeof req === 'string' ? role : hospitalId) || 'hosp-1';
    return this.reviewService.createReviewFinding(
      targetHospitalId,
      reviewId,
      findingType,
      summary,
      details,
      uid,
      urole,
      userHosp || (typeof req === 'string' ? role : hospitalId),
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
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId);
    const urole = req?.user?.role || (typeof req === 'string' ? userId : role);
    if (!uid || !urole || !requestDescription || !reason) {
      throw new BadRequestException('Missing required parameters (userId, role, requestDescription, reason).');
    }
    const userHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId;
    const targetHospitalId = bodyHospitalId || userHosp || (typeof req === 'string' ? role : hospitalId) || 'hosp-1';
    return this.reviewService.createEvidenceRequest(
      targetHospitalId,
      reviewId,
      requestDescription,
      reason,
      uid,
      urole,
      userHosp || (typeof req === 'string' ? role : hospitalId),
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
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId);
    const urole = req?.user?.role || (typeof req === 'string' ? userId : role);
    if (!uid || !urole || !evidenceReference) {
      throw new BadRequestException('Missing required parameters (userId, role, evidenceReference).');
    }
    const userHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId;
    const targetHospitalId = bodyHospitalId || userHosp || (typeof req === 'string' ? role : hospitalId) || 'hosp-1';
    return this.reviewService.fulfillEvidenceRequest(
      targetHospitalId,
      requestId,
      evidenceReference,
      uid,
      urole,
      userHosp || (typeof req === 'string' ? role : hospitalId),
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
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId);
    const urole = req?.user?.role || (typeof req === 'string' ? userId : role);
    if (!uid || !urole || !decision || !rationale) {
      throw new BadRequestException('Missing required parameters (userId, role, decision, rationale).');
    }
    const userHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId;
    const targetHospitalId = bodyHospitalId || userHosp || (typeof req === 'string' ? role : hospitalId) || 'hosp-1';
    return this.reviewService.submitHumanDecision(
      targetHospitalId,
      reviewId,
      decision,
      rationale,
      evidenceReference,
      uid,
      urole,
      userHosp || (typeof req === 'string' ? role : hospitalId),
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
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId);
    const urole = req?.user?.role || (typeof req === 'string' ? userId : role);
    if (!uid || !urole) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const userHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId;
    const targetHospitalId = queryHospitalId || userHosp || (typeof req === 'string' ? role : hospitalId) || 'hosp-1';
    return this.reviewService.generateAiReviewSummary(targetHospitalId, packageId, gateKey, uid, urole, userHosp || (typeof req === 'string' ? role : hospitalId));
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
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId);
    const urole = req?.user?.role || (typeof req === 'string' ? userId : role);
    if (!uid || !urole || !intent) {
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

    const userHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId;
    const targetHospitalId = userHosp || (typeof req === 'string' ? role : hospitalId) || 'hosp-1';
    const summary = packageId
      ? await this.reviewService.getReviewsSummaryForPackage(targetHospitalId, packageId, uid, urole, userHosp || (typeof req === 'string' ? role : hospitalId))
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
