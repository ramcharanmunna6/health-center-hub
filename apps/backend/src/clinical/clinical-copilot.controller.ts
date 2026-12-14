import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';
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

@ApiTags('Clinical Co-Pilot & Care Plans')
@Controller('v1/clinical-copilot')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ClinicalCopilotController {
  constructor(
    private readonly copilotService: ClinicalCopilotService,
    private readonly carePlanService: CarePlanService,
  ) {}

  private resolveAuth(req: any, fallbackUserId?: string, fallbackRole?: string, fallbackHospitalId?: string) {
    if (req?.user) {
      const u = req.user;
      return {
        userId: u.id,
        role: u.role,
        hospitalId: u.doctor?.hospitalId || u.staff?.hospitalId || fallbackHospitalId,
      };
    }
    if (typeof req === 'string') {
      return {
        userId: req,
        role: fallbackUserId,
        hospitalId: fallbackRole,
      };
    }
    return {
      userId: fallbackUserId,
      role: fallbackRole,
      hospitalId: fallbackHospitalId,
    };
  }

  /**
   * Assemble minimum-necessary consultation context & AI summary
   */
  @Post('consultation/context')
  @Roles(UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  async assembleConsultationContext(
    @Body() dto: AssembleContextDto,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    return this.copilotService.assembleConsultationContext(dto, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * AI-assisted structured clinical note drafting
   */
  @Post('notes/draft')
  @Roles(UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  async draftClinicalNote(
    @Body() dto: DraftNoteDto,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.copilotService.draftClinicalNote(dto, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Clinician review, edit, reject, or approve/finalize clinical note draft
   */
  @Patch('notes/:id/review')
  @Roles(UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  async reviewClinicalNote(
    @Param('id') noteId: string,
    @Body() dto: ReviewNoteDto,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.copilotService.reviewClinicalNote(noteId, dto, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Propose a new Care Plan & Tasks
   */
  @Post('care-plans/propose')
  @Roles(UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN, UserRole.PATIENT)
  async proposeCarePlan(
    @Body() dto: ProposeCarePlanDto,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.carePlanService.proposeCarePlan(dto, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Authoritative Clinician Care Plan Approval (PROPOSED -> ACTIVE)
   */
  @Patch('care-plans/:id/approve')
  @Roles(UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  async approveCarePlan(
    @Param('id') planId: string,
    @Body() dto: ApproveCarePlanDto,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.carePlanService.approveCarePlan(planId, dto, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Query care plans for a patient (Consent/RBAC guarded)
   */
  @Get('care-plans/patient/:patientId')
  @Roles(UserRole.PATIENT, UserRole.CAREGIVER, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  async getPatientCarePlans(
    @Param('patientId') patientId: string,
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    actorHospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, actorHospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || auth.hospitalId || 'hosp-1';
    return this.carePlanService.getPatientCarePlans(patientId, targetHospitalId, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Update Care Plan Task Status
   */
  @Patch('care-plans/tasks/:taskId/status')
  @Roles(UserRole.PATIENT, UserRole.CAREGIVER, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  async updateTaskStatus(
    @Param('taskId') taskId: string,
    @Body() dto: UpdateTaskStatusDto,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.carePlanService.updateTaskStatus(taskId, dto, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Generate multidisciplinary AI referral synthesis draft
   */
  @Post('referral-synthesis')
  @Roles(UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  async synthesizeReferral(
    @Body() dto: ReferralSynthesisDto,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.copilotService.synthesizeReferral(dto, auth.userId, auth.role, auth.hospitalId);
  }
}
