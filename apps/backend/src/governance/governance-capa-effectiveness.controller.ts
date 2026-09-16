import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Headers,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  GovernanceCapaEffectivenessService,
  AssessCapaDto,
  HumanReviewDto,
} from './governance-capa-effectiveness.service';

@Controller('governance-capa-effectiveness')
export class GovernanceCapaEffectivenessController {
  constructor(
    private readonly effectivenessService: GovernanceCapaEffectivenessService,
  ) {}

  @Get('overview')
  async getOverview(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-id') userId: string = 'SYSTEM',
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.effectivenessService.getOverview(targetHospitalId, role, requestHospitalId || targetHospitalId);
  }

  @Get('gates')
  async getFiveGateMatrix(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.effectivenessService.getFiveGateMatrix(targetHospitalId, role, requestHospitalId || targetHospitalId);
  }

  @Get('trends')
  async getBeforeAfterMetrics(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.effectivenessService.getBeforeAfterMetrics(targetHospitalId, role, requestHospitalId || targetHospitalId);
  }

  @Get('recurrence')
  async getRecurrenceMonitor(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.effectivenessService.getRecurrenceMonitor(targetHospitalId, role, requestHospitalId || targetHospitalId);
  }

  @Get('review-queue')
  async getReviewQueue(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.effectivenessService.getReviewQueue(targetHospitalId, role, requestHospitalId || targetHospitalId);
  }

  @Get('ai-summary')
  async getAiSummary(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.effectivenessService.getAiSummary(targetHospitalId, role, requestHospitalId || targetHospitalId);
  }

  @Get(':capaId')
  async getAssessmentByCapaId(
    @Param('capaId') capaId: string,
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.effectivenessService.getAssessmentByCapaId(capaId, targetHospitalId, role, requestHospitalId || targetHospitalId);
  }

  @Post(':capaId/assess')
  @HttpCode(HttpStatus.OK)
  async assessCapaEffectiveness(
    @Param('capaId') capaId: string,
    @Query('hospitalId') hospitalId: string,
    @Body() dto: AssessCapaDto,
    @Headers('x-user-id') userId: string = 'SYSTEM',
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.effectivenessService.assessCapaEffectiveness(capaId, targetHospitalId, dto, userId, role, requestHospitalId || targetHospitalId);
  }

  @Post(':capaId/human-review')
  @HttpCode(HttpStatus.OK)
  async submitHumanReview(
    @Param('capaId') capaId: string,
    @Query('hospitalId') hospitalId: string,
    @Body() dto: HumanReviewDto,
    @Headers('x-user-id') userId: string = 'SYSTEM',
    @Headers('x-user-role') role: string = 'SYSTEM_ADMIN',
    @Headers('x-hospital-id') requestHospitalId?: string,
  ) {
    const targetHospitalId = hospitalId || requestHospitalId || 'default-hospital-id';
    return this.effectivenessService.submitHumanReview(capaId, targetHospitalId, dto, userId, role, requestHospitalId || targetHospitalId);
  }
}
