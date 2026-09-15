import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Headers,
  BadRequestException,
} from '@nestjs/common';
import {
  ClinicalCopilotService,
  AssembleContextDto,
  DraftNoteDto,
  ReviewNoteDto,
  ReferralSynthesisDto,
} from './clinical-copilot.service';
import {
  CarePlanService,
  ProposeCarePlanDto,
  ApproveCarePlanDto,
  UpdateTaskStatusDto,
} from './care-plan.service';

@Controller('api/v1/clinical-copilot')
export class ClinicalCopilotController {
  constructor(
    private readonly copilotService: ClinicalCopilotService,
    private readonly carePlanService: CarePlanService,
  ) {}

  /**
   * Assemble minimum-necessary consultation context & AI summary
   */
  @Post('consultation/context')
  async assembleConsultationContext(
    @Body() dto: AssembleContextDto,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    return this.copilotService.assembleConsultationContext(dto, userId, role, hospitalId);
  }

  /**
   * AI-assisted structured clinical note drafting
   */
  @Post('notes/draft')
  async draftClinicalNote(
    @Body() dto: DraftNoteDto,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.copilotService.draftClinicalNote(dto, userId, role, hospitalId);
  }

  /**
   * Clinician review, edit, reject, or approve/finalize clinical note draft
   */
  @Patch('notes/:id/review')
  async reviewClinicalNote(
    @Param('id') noteId: string,
    @Body() dto: ReviewNoteDto,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.copilotService.reviewClinicalNote(noteId, dto, userId, role, hospitalId);
  }

  /**
   * Propose a new Care Plan & Tasks
   */
  @Post('care-plans/propose')
  async proposeCarePlan(
    @Body() dto: ProposeCarePlanDto,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.carePlanService.proposeCarePlan(dto, userId, role, hospitalId);
  }

  /**
   * Authoritative Clinician Care Plan Approval (PROPOSED -> ACTIVE)
   */
  @Patch('care-plans/:id/approve')
  async approveCarePlan(
    @Param('id') planId: string,
    @Body() dto: ApproveCarePlanDto,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.carePlanService.approveCarePlan(planId, dto, userId, role, hospitalId);
  }

  /**
   * Query care plans for a patient (Consent/RBAC guarded)
   */
  @Get('care-plans/patient/:patientId')
  async getPatientCarePlans(
    @Param('patientId') patientId: string,
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') actorHospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || actorHospitalId || 'hosp-1';
    return this.carePlanService.getPatientCarePlans(patientId, targetHospitalId, userId, role, actorHospitalId);
  }

  /**
   * Update Care Plan Task Status
   */
  @Patch('care-plans/tasks/:taskId/status')
  async updateTaskStatus(
    @Param('taskId') taskId: string,
    @Body() dto: UpdateTaskStatusDto,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.carePlanService.updateTaskStatus(taskId, dto, userId, role, hospitalId);
  }

  /**
   * Generate multidisciplinary AI referral synthesis draft
   */
  @Post('referral-synthesis')
  async synthesizeReferral(
    @Body() dto: ReferralSynthesisDto,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.copilotService.synthesizeReferral(dto, userId, role, hospitalId);
  }
}
