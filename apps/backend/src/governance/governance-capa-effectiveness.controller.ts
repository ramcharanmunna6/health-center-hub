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
  GovernanceCapaEffectivenessService,
  AssessCapaDto,
  HumanReviewDto,
} from './governance-capa-effectiveness.service';

@ApiTags('Governance CAPA Effectiveness')
@Controller('v1/governance-capa-effectiveness')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class GovernanceCapaEffectivenessController {
  constructor(
    private readonly effectivenessService: GovernanceCapaEffectivenessService,
  ) {}

  @Get('overview')
  async getOverview(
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
    return this.effectivenessService.getOverview(targetHospitalId, urole, reqHosp || targetHospitalId);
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
    return this.effectivenessService.getFiveGateMatrix(targetHospitalId, urole, reqHosp || targetHospitalId);
  }

  @Get('trends')
  async getBeforeAfterMetrics(
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const urole = req?.user?.role || (typeof req === 'string' ? req : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || (typeof req === 'string' ? requestHospitalId : role);
    const targetHospitalId = hospitalId || reqHosp || 'default-hospital-id';
    return this.effectivenessService.getBeforeAfterMetrics(targetHospitalId, urole, reqHosp || targetHospitalId);
  }

  @Get('recurrence')
  async getRecurrenceMonitor(
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const urole = req?.user?.role || (typeof req === 'string' ? req : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || (typeof req === 'string' ? requestHospitalId : role);
    const targetHospitalId = hospitalId || reqHosp || 'default-hospital-id';
    return this.effectivenessService.getRecurrenceMonitor(targetHospitalId, urole, reqHosp || targetHospitalId);
  }

  @Get('review-queue')
  async getReviewQueue(
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const urole = req?.user?.role || (typeof req === 'string' ? req : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || (typeof req === 'string' ? requestHospitalId : role);
    const targetHospitalId = hospitalId || reqHosp || 'default-hospital-id';
    return this.effectivenessService.getReviewQueue(targetHospitalId, urole, reqHosp || targetHospitalId);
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
    return this.effectivenessService.getAiSummary(targetHospitalId, urole, reqHosp || targetHospitalId);
  }

  @Get(':capaId')
  async getAssessmentByCapaId(
    @Param('capaId') capaId: string,
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const urole = req?.user?.role || (typeof req === 'string' ? req : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || (typeof req === 'string' ? requestHospitalId : role);
    const targetHospitalId = hospitalId || reqHosp || 'default-hospital-id';
    return this.effectivenessService.getAssessmentByCapaId(capaId, targetHospitalId, urole, reqHosp || targetHospitalId);
  }

  @Post(':capaId/assess')
  @HttpCode(HttpStatus.OK)
  async assessCapaEffectiveness(
    @Param('capaId') capaId: string,
    @Query('hospitalId') hospitalId: string,
    @Body() dto: AssessCapaDto,
    @Request() req?: any,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'SYSTEM';
    const urole = req?.user?.role || (typeof req === 'string' ? role : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || (typeof req === 'string' ? requestHospitalId : role);
    const targetHospitalId = hospitalId || reqHosp || 'default-hospital-id';
    return this.effectivenessService.assessCapaEffectiveness(capaId, targetHospitalId, dto, uid, urole, reqHosp || targetHospitalId);
  }

  @Post(':capaId/human-review')
  @HttpCode(HttpStatus.OK)
  async submitHumanReview(
    @Param('capaId') capaId: string,
    @Query('hospitalId') hospitalId: string,
    @Body() dto: HumanReviewDto,
    @Request() req?: any,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'SYSTEM';
    const urole = req?.user?.role || (typeof req === 'string' ? role : role) || 'SYSTEM_ADMIN';
    const reqHosp = req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || (typeof req === 'string' ? requestHospitalId : role);
    const targetHospitalId = hospitalId || reqHosp || 'default-hospital-id';
    return this.effectivenessService.submitHumanReview(capaId, targetHospitalId, dto, uid, urole, reqHosp || targetHospitalId);
  }
}
