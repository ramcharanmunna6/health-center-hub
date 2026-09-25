import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  Body,
  Req,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';
import { ClinicalWorkspaceService } from './clinical-workspace.service';
import { GenerateAiSummaryDto, ReviewNoteDraftDto } from './dto/clinical-workspace.dto';

@Controller('v1/clinical-workspace')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.DOCTOR)
export class ClinicalWorkspaceController {
  constructor(private readonly workspaceService: ClinicalWorkspaceService) {}

  @Get('overview')
  async getOverview(@Req() req: any) {
    return this.workspaceService.getOverview(req.user);
  }

  @Get('worklist')
  async getWorklist(@Req() req: any) {
    return this.workspaceService.getWorklist(req.user);
  }

  @Get('metrics')
  async getMetrics(@Req() req: any) {
    return this.workspaceService.getMetrics(req.user);
  }

  @Get('tasks')
  async getTasks(@Req() req: any, @Query('status') status?: string, @Query('priority') priority?: string) {
    return this.workspaceService.getClinicalTasks(req.user, { status, priority });
  }

  @Get('safety-remediation')
  async getSafetyRemediations(@Req() req: any, @Query('status') status?: string) {
    return this.workspaceService.getSafetyRemediations(req.user, { status });
  }

  @Get('search-patients')
  async searchPatients(@Req() req: any, @Query('query') query: string) {
    return this.workspaceService.searchPatients(req.user, query);
  }

  @Get('patient/:id/summary')
  async getPatientSnapshot(@Req() req: any, @Param('id') patientId: string) {
    return this.workspaceService.getPatientSnapshot(req.user, patientId);
  }

  @Get('patient/:id/timeline')
  async getPatientTimeline(
    @Req() req: any,
    @Param('id') patientId: string,
    @Query('eventType') eventType?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.workspaceService.getPatientTimeline(req.user, patientId, {
      eventType,
      startDate,
      endDate,
      page,
      limit,
    });
  }

  @Get('patient/:id/vitals')
  async getVitalAndSafetySummary(@Req() req: any, @Param('id') patientId: string) {
    return this.workspaceService.getVitalAndSafetySummary(req.user, patientId);
  }

  @Get('patient/:id/consultation-prep')
  async getConsultationPrep(@Req() req: any, @Param('id') patientId: string) {
    return this.workspaceService.getConsultationPrep(req.user, patientId);
  }

  @Post('ai-summary')
  async generateAiClinicalSummary(@Req() req: any, @Body() dto: GenerateAiSummaryDto) {
    return this.workspaceService.generateAiClinicalSummary(req.user, dto.patientId, dto.summaryType);
  }

  @Get('patient/:id/notes')
  async getPatientNotes(@Req() req: any, @Param('id') patientId: string) {
    return this.workspaceService.getPatientNotes(req.user, patientId);
  }

  @Post('notes/:draftId/approve')
  async reviewClinicalNoteDraft(@Req() req: any, @Param('draftId') draftId: string, @Body() dto: ReviewNoteDraftDto) {
    return this.workspaceService.reviewClinicalNoteDraft(req.user, draftId, dto);
  }

  @Get('patient/:id/care-plan')
  async getCarePlans(@Req() req: any, @Param('id') patientId: string) {
    return this.workspaceService.getCarePlans(req.user, patientId);
  }

  @Get('patient/:id/referrals')
  async getReferrals(@Req() req: any, @Param('id') patientId: string) {
    return this.workspaceService.getReferrals(req.user, patientId);
  }

  @Get('patient/:id/documents')
  async getDocuments(@Req() req: any, @Param('id') patientId: string, @Query('category') category?: string) {
    return this.workspaceService.getOrganizedDocuments(req.user, patientId, category);
  }
}
