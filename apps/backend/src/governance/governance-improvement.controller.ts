import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import {
  GovernanceImprovementService,
  ProposePlanDto,
  RootCauseReviewDto,
  CreateTaskDto,
  ValidateControlDto,
  CreateLessonDto,
} from './governance-improvement.service';

@ApiTags('Governance Improvement')
@Controller('v1/governance-improvement')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class GovernanceImprovementController {
  constructor(
    private readonly improvementService: GovernanceImprovementService,
  ) {}

  @Get('overview')
  async getOverview(
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const urole = req?.user?.role || (typeof req === 'string' ? req : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || (typeof req === 'string' ? requestHospitalId : role);
    const targetHospitalId = hospitalId || reqHosp || 'default-hospital-id';
    return this.improvementService.getOverview(targetHospitalId, urole, reqHosp || targetHospitalId);
  }

  @Get('opportunities')
  async getOpportunities(
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const urole = req?.user?.role || (typeof req === 'string' ? req : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || (typeof req === 'string' ? requestHospitalId : role);
    const targetHospitalId = hospitalId || reqHosp || 'default-hospital-id';
    return this.improvementService.getOpportunities(targetHospitalId, urole, reqHosp || targetHospitalId);
  }

  @Post('opportunities/detect')
  @HttpCode(HttpStatus.OK)
  async detectOpportunities(
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'SYSTEM';
    const urole = req?.user?.role || (typeof req === 'string' ? role : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || requestHospitalId;
    const targetHospitalId = hospitalId || reqHosp || 'default-hospital-id';
    return this.improvementService.detectOpportunities(targetHospitalId, uid, urole, reqHosp || targetHospitalId);
  }

  @Get('themes')
  async getRecurringThemes(
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const urole = req?.user?.role || (typeof req === 'string' ? req : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || (typeof req === 'string' ? requestHospitalId : role);
    const targetHospitalId = hospitalId || reqHosp || 'default-hospital-id';
    return this.improvementService.getRecurringThemes(targetHospitalId, urole, reqHosp || targetHospitalId);
  }

  @Post('opportunities/:id/root-cause')
  @HttpCode(HttpStatus.OK)
  async recordRootCauseReview(
    @Param('id') opportunityId: string,
    @Query('hospitalId') hospitalId: string,
    @Body() dto: RootCauseReviewDto,
    @Request() req?: any,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'SYSTEM';
    const urole = req?.user?.role || (typeof req === 'string' ? role : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || requestHospitalId;
    const targetHospitalId = hospitalId || reqHosp || 'default-hospital-id';
    return this.improvementService.recordRootCauseReview(opportunityId, targetHospitalId, dto, uid, urole, reqHosp || targetHospitalId);
  }

  @Get('plans')
  async getPlans(
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const urole = req?.user?.role || (typeof req === 'string' ? req : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || (typeof req === 'string' ? requestHospitalId : role);
    const targetHospitalId = hospitalId || reqHosp || 'default-hospital-id';
    return this.improvementService.getPlans(targetHospitalId, urole, reqHosp || targetHospitalId);
  }

  @Get('plans/:id')
  async getPlanById(
    @Param('id') planId: string,
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const urole = req?.user?.role || (typeof req === 'string' ? req : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || (typeof req === 'string' ? requestHospitalId : role);
    const targetHospitalId = hospitalId || reqHosp || 'default-hospital-id';
    return this.improvementService.getPlanById(planId, targetHospitalId, urole, reqHosp || targetHospitalId);
  }

  @Post('plans')
  async proposeImprovementPlan(
    @Body() dto: ProposePlanDto,
    @Request() req?: any,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'SYSTEM';
    const urole = req?.user?.role || (typeof req === 'string' ? role : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || requestHospitalId || dto.hospitalId;
    return this.improvementService.proposeImprovementPlan(dto, uid, urole, reqHosp);
  }

  @Post('plans/:id/approve')
  @HttpCode(HttpStatus.OK)
  async approveImprovementPlan(
    @Param('id') planId: string,
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'SYSTEM';
    const urole = req?.user?.role || (typeof req === 'string' ? role : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || requestHospitalId;
    const targetHospitalId = hospitalId || reqHosp || 'default-hospital-id';
    return this.improvementService.approveImprovementPlan(planId, targetHospitalId, uid, urole, reqHosp || targetHospitalId);
  }

  @Post('plans/:id/reject')
  @HttpCode(HttpStatus.OK)
  async rejectImprovementPlan(
    @Param('id') planId: string,
    @Query('hospitalId') hospitalId: string,
    @Body('rejectionReason') rejectionReason: string,
    @Request() req?: any,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'SYSTEM';
    const urole = req?.user?.role || (typeof req === 'string' ? role : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || requestHospitalId;
    const targetHospitalId = hospitalId || reqHosp || 'default-hospital-id';
    return this.improvementService.rejectImprovementPlan(planId, targetHospitalId, rejectionReason, uid, urole, reqHosp || targetHospitalId);
  }

  @Post('plans/:id/tasks')
  async addTaskToPlan(
    @Param('id') planId: string,
    @Body() dto: CreateTaskDto,
    @Request() req?: any,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'SYSTEM';
    const urole = req?.user?.role || (typeof req === 'string' ? role : role) || 'SYSTEM_ADMIN';
    return this.improvementService.addTaskToPlan(planId, dto, uid, urole);
  }

  @Get('controls')
  async getControls(
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const urole = req?.user?.role || (typeof req === 'string' ? req : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || (typeof req === 'string' ? requestHospitalId : role);
    const targetHospitalId = hospitalId || reqHosp || 'default-hospital-id';
    return this.improvementService.getControls(targetHospitalId, urole, reqHosp || targetHospitalId);
  }

  @Post('controls/:id/validate')
  @HttpCode(HttpStatus.OK)
  async validateControl(
    @Param('id') planId: string,
    @Query('hospitalId') hospitalId: string,
    @Body() dto: ValidateControlDto,
    @Request() req?: any,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'SYSTEM';
    const urole = req?.user?.role || (typeof req === 'string' ? role : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || requestHospitalId;
    const targetHospitalId = hospitalId || reqHosp || 'default-hospital-id';
    return this.improvementService.validateControl(planId, targetHospitalId, dto, uid, urole, reqHosp || targetHospitalId);
  }

  @Get('lessons')
  async getLessons(
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const urole = req?.user?.role || (typeof req === 'string' ? req : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || (typeof req === 'string' ? requestHospitalId : role);
    const targetHospitalId = hospitalId || reqHosp || 'default-hospital-id';
    return this.improvementService.getLessons(targetHospitalId, urole, reqHosp || targetHospitalId);
  }

  @Post('lessons')
  async createInstitutionalLesson(
    @Body() dto: CreateLessonDto,
    @Request() req?: any,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'SYSTEM';
    const urole = req?.user?.role || (typeof req === 'string' ? role : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || requestHospitalId || dto.hospitalId;
    return this.improvementService.createInstitutionalLesson(dto, uid, urole, reqHosp);
  }

  @Post('lessons/:id/review')
  @HttpCode(HttpStatus.OK)
  async reviewInstitutionalLesson(
    @Param('id') lessonId: string,
    @Query('hospitalId') hospitalId: string,
    @Body('confirm') confirm: boolean,
    @Request() req?: any,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'SYSTEM';
    const urole = req?.user?.role || (typeof req === 'string' ? role : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || requestHospitalId;
    const targetHospitalId = hospitalId || reqHosp || 'default-hospital-id';
    return this.improvementService.reviewInstitutionalLesson(lessonId, targetHospitalId, confirm, uid, urole, reqHosp || targetHospitalId);
  }

  @Get('ai-summary')
  async getAiSummary(
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const urole = req?.user?.role || (typeof req === 'string' ? req : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || (typeof req === 'string' ? requestHospitalId : role);
    const targetHospitalId = hospitalId || reqHosp || 'default-hospital-id';
    return this.improvementService.getAiSummary(targetHospitalId, urole, reqHosp || targetHospitalId);
  }

  @Get('gates')
  async getFiveGateMatrix(
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const urole = req?.user?.role || (typeof req === 'string' ? req : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || (typeof req === 'string' ? requestHospitalId : role);
    const targetHospitalId = hospitalId || reqHosp || 'default-hospital-id';
    return this.improvementService.getFiveGateMatrix(targetHospitalId, urole, reqHosp || targetHospitalId);
  }
}
