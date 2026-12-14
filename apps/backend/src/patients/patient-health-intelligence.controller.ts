import {
  Controller,
  Get,
  Post,
  Query,
  Param,
  Body,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { UserRole } from '../common/enums/user-role.enum';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import {
  PatientHealthIntelligenceService,
  ExplainHealthTermDto,
} from './patient-health-intelligence.service';

@ApiTags('Patient Health Intelligence')
@Controller('v1/patient-health')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class PatientHealthIntelligenceController {
  constructor(private readonly healthIntelligenceService: PatientHealthIntelligenceService) {}

  @Get('overview')
  @Roles(UserRole.PATIENT, UserRole.CAREGIVER, UserRole.DOCTOR)
  @ApiOperation({ summary: 'Get aggregated patient health overview' })
  @ApiQuery({ name: 'patientId', required: false })
  async getOverview(@Request() req: any, @Query('patientId') patientId?: string) {
    return this.healthIntelligenceService.getOverview(req.user, patientId);
  }

  @Get('timeline')
  @Roles(UserRole.PATIENT, UserRole.CAREGIVER, UserRole.DOCTOR)
  @ApiOperation({ summary: 'Get unified patient health timeline with pagination' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'eventType', required: false, type: String })
  @ApiQuery({ name: 'patientId', required: false, type: String })
  async getTimeline(
    @Request() req: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('eventType') eventType?: string,
    @Query('patientId') patientId?: string,
  ) {
    return this.healthIntelligenceService.getTimeline(req.user, {
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
      eventType,
      targetPatientId: patientId,
    });
  }

  @Get('vitals')
  @Roles(UserRole.PATIENT, UserRole.CAREGIVER, UserRole.DOCTOR)
  @ApiOperation({ summary: 'Get patient vital trends across time window' })
  @ApiQuery({ name: 'window', required: false, enum: ['7d', '30d', '90d', 'all'] })
  @ApiQuery({ name: 'patientId', required: false })
  async getVitalTrends(
    @Request() req: any,
    @Query('window') window?: string,
    @Query('patientId') patientId?: string,
  ) {
    return this.healthIntelligenceService.getVitalTrends(req.user, patientId, window || '30d');
  }

  @Get('medications')
  @Roles(UserRole.PATIENT, UserRole.CAREGIVER, UserRole.DOCTOR)
  @ApiOperation({ summary: 'Get patient-friendly medication overview and history' })
  @ApiQuery({ name: 'patientId', required: false })
  async getMedicationOverview(@Request() req: any, @Query('patientId') patientId?: string) {
    return this.healthIntelligenceService.getMedicationOverview(req.user, patientId);
  }

  @Get('care-plan')
  @Roles(UserRole.PATIENT, UserRole.CAREGIVER, UserRole.DOCTOR)
  @ApiOperation({ summary: 'Get care plan progress and task details' })
  @ApiQuery({ name: 'patientId', required: false })
  async getCarePlanProgress(@Request() req: any, @Query('patientId') patientId?: string) {
    return this.healthIntelligenceService.getCarePlanProgress(req.user, patientId);
  }

  @Get('actions')
  @Roles(UserRole.PATIENT, UserRole.CAREGIVER, UserRole.DOCTOR)
  @ApiOperation({ summary: 'Get prioritized patient action center items' })
  @ApiQuery({ name: 'patientId', required: false })
  async getActionCenter(@Request() req: any, @Query('patientId') patientId?: string) {
    return this.healthIntelligenceService.getActionCenter(req.user, patientId);
  }

  @Get('documents')
  @Roles(UserRole.PATIENT, UserRole.CAREGIVER, UserRole.DOCTOR)
  @ApiOperation({ summary: 'Get organized health locker documents by category' })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'patientId', required: false })
  async getOrganizedDocuments(
    @Request() req: any,
    @Query('category') category?: string,
    @Query('patientId') patientId?: string,
  ) {
    return this.healthIntelligenceService.getOrganizedDocuments(req.user, category, patientId);
  }

  @Get('reminders')
  @Roles(UserRole.PATIENT, UserRole.CAREGIVER, UserRole.DOCTOR)
  @ApiOperation({ summary: 'Get active personal reminders for patient' })
  @ApiQuery({ name: 'patientId', required: false })
  async getPersonalReminders(@Request() req: any, @Query('patientId') patientId?: string) {
    return this.healthIntelligenceService.getPersonalReminders(req.user, patientId);
  }

  @Get('privacy')
  @Roles(UserRole.PATIENT)
  @ApiOperation({ summary: 'Get patient privacy center control visibility' })
  @ApiQuery({ name: 'patientId', required: false })
  async getPrivacyCenter(@Request() req: any, @Query('patientId') patientId?: string) {
    return this.healthIntelligenceService.getPrivacyCenter(req.user, patientId);
  }

  @Get('caregiver-view/:patientId')
  @Roles(UserRole.CAREGIVER, UserRole.PATIENT)
  @ApiOperation({ summary: 'Get scope-bounded patient view for authorized caregiver' })
  async getCaregiverPatientView(@Request() req: any, @Param('patientId') patientId: string) {
    return this.healthIntelligenceService.getCaregiverPatientView(req.user, patientId);
  }

  @Post('ai-summary')
  @Roles(UserRole.PATIENT, UserRole.CAREGIVER)
  @ApiOperation({ summary: 'Generate advisory AI health timeline summary' })
  async generateAiTimelineSummary(@Request() req: any, @Body('patientId') patientId?: string) {
    return this.healthIntelligenceService.generateAiTimelineSummary(req.user, patientId);
  }

  @Post('ai-explain')
  @Roles(UserRole.PATIENT, UserRole.CAREGIVER)
  @ApiOperation({ summary: 'Explain medical term or health question grounded in patient data' })
  async explainHealthTerm(@Request() req: any, @Body() body: ExplainHealthTermDto) {
    return this.healthIntelligenceService.explainHealthTerm(req.user, body);
  }
}
