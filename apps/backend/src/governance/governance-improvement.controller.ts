import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Headers,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  GovernanceImprovementService,
  ProposePlanDto,
  RootCauseReviewDto,
  CreateTaskDto,
  ValidateControlDto,
  CreateLessonDto,
} from './governance-improvement.service';

@Controller('governance-improvement')
export class GovernanceImprovementController {
  constructor(
    private readonly improvementService: GovernanceImprovementService,
  ) {}

  @Get('overview')
  async getOverview(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.improvementService.getOverview(targetHospitalId, role, requestHospitalId || targetHospitalId);
  }

  @Get('opportunities')
  async getOpportunities(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.improvementService.getOpportunities(targetHospitalId, role, requestHospitalId || targetHospitalId);
  }

  @Post('opportunities/detect')
  @HttpCode(HttpStatus.OK)
  async detectOpportunities(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-id') userId: string = 'SYSTEM',
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.improvementService.detectOpportunities(targetHospitalId, userId, role, requestHospitalId || targetHospitalId);
  }

  @Get('themes')
  async getRecurringThemes(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.improvementService.getRecurringThemes(targetHospitalId, role, requestHospitalId || targetHospitalId);
  }

  @Post('opportunities/:id/root-cause')
  @HttpCode(HttpStatus.OK)
  async recordRootCauseReview(
    @Param('id') opportunityId: string,
    @Query('hospitalId') hospitalId: string,
    @Body() dto: RootCauseReviewDto,
    @Headers('x-user-id') userId: string = 'SYSTEM',
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.improvementService.recordRootCauseReview(opportunityId, targetHospitalId, dto, userId, role, requestHospitalId || targetHospitalId);
  }

  @Get('plans')
  async getPlans(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.improvementService.getPlans(targetHospitalId, role, requestHospitalId || targetHospitalId);
  }

  @Get('plans/:id')
  async getPlanById(
    @Param('id') planId: string,
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.improvementService.getPlanById(planId, targetHospitalId, role, requestHospitalId || targetHospitalId);
  }

  @Post('plans')
  async proposeImprovementPlan(
    @Body() dto: ProposePlanDto,
    @Headers('x-user-id') userId: string = 'SYSTEM',
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    return this.improvementService.proposeImprovementPlan(dto, userId, role, requestHospitalId || dto.hospitalId);
  }

  @Post('plans/:id/approve')
  @HttpCode(HttpStatus.OK)
  async approveImprovementPlan(
    @Param('id') planId: string,
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-id') userId: string = 'SYSTEM',
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.improvementService.approveImprovementPlan(planId, targetHospitalId, userId, role, requestHospitalId || targetHospitalId);
  }

  @Post('plans/:id/reject')
  @HttpCode(HttpStatus.OK)
  async rejectImprovementPlan(
    @Param('id') planId: string,
    @Query('hospitalId') hospitalId: string,
    @Body('rejectionReason') rejectionReason: string,
    @Headers('x-user-id') userId: string = 'SYSTEM',
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.improvementService.rejectImprovementPlan(planId, targetHospitalId, rejectionReason, userId, role, requestHospitalId || targetHospitalId);
  }

  @Post('plans/:id/tasks')
  async addTaskToPlan(
    @Param('id') planId: string,
    @Body() dto: CreateTaskDto,
    @Headers('x-user-id') userId: string = 'SYSTEM',
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
  ) {
    return this.improvementService.addTaskToPlan(planId, dto, userId, role);
  }

  @Get('controls')
  async getControls(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.improvementService.getControls(targetHospitalId, role, requestHospitalId || targetHospitalId);
  }

  @Post('controls/:id/validate')
  @HttpCode(HttpStatus.OK)
  async validateControl(
    @Param('id') planId: string,
    @Query('hospitalId') hospitalId: string,
    @Body() dto: ValidateControlDto,
    @Headers('x-user-id') userId: string = 'SYSTEM',
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.improvementService.validateControl(planId, targetHospitalId, dto, userId, role, requestHospitalId || targetHospitalId);
  }

  @Get('lessons')
  async getLessons(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.improvementService.getLessons(targetHospitalId, role, requestHospitalId || targetHospitalId);
  }

  @Post('lessons')
  async createInstitutionalLesson(
    @Body() dto: CreateLessonDto,
    @Headers('x-user-id') userId: string = 'SYSTEM',
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    return this.improvementService.createInstitutionalLesson(dto, userId, role, requestHospitalId || dto.hospitalId);
  }

  @Post('lessons/:id/review')
  @HttpCode(HttpStatus.OK)
  async reviewInstitutionalLesson(
    @Param('id') lessonId: string,
    @Query('hospitalId') hospitalId: string,
    @Body('confirm') confirm: boolean,
    @Headers('x-user-id') userId: string = 'SYSTEM',
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.improvementService.reviewInstitutionalLesson(lessonId, targetHospitalId, confirm, userId, role, requestHospitalId || targetHospitalId);
  }

  @Get('ai-summary')
  async getAiSummary(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.improvementService.getAiSummary(targetHospitalId, role, requestHospitalId || targetHospitalId);
  }

  @Get('gates')
  async getFiveGateMatrix(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.improvementService.getFiveGateMatrix(targetHospitalId, role, requestHospitalId || targetHospitalId);
  }
}
