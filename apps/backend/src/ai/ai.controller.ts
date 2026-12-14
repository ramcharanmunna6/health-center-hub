import { Controller, Get, Post, Body, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AiService } from './ai.service';
import { OrchestratedAiRequestDto } from './dto/unified-ai-orchestration.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';

@ApiTags('AI Healthcare Assistant')
@Controller('v1/ai')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AiController {
  constructor(private aiService: AiService) {}

  @Post('timeline-summary')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.CAREGIVER)
  @ApiOperation({ summary: 'Generate AI Patient Medical Timeline Summary' })
  async getTimelineSummary(
    @Request() req: any,
    @Body() body: { patientId?: string; language?: string },
  ) {
    return this.aiService.getTimelineSummary(req.user, body.patientId, body.language);
  }

  @Post('medical-record-summary')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.CAREGIVER)
  @ApiOperation({ summary: 'Generate AI summary of a specific medical record' })
  async getMedicalRecordSummary(
    @Request() req: any,
    @Body() body: { recordId: string; language?: string },
  ) {
    return this.aiService.getMedicalRecordSummary(req.user, body.recordId, body.language);
  }

  @Post('document-summary')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.CAREGIVER)
  @ApiOperation({ summary: 'Generate AI Health Locker Document summary' })
  async getDocumentSummary(
    @Request() req: any,
    @Body() body: { documentId: string; language?: string },
  ) {
    return this.aiService.getDocumentSummary(req.user, body.documentId, body.language);
  }

  @Post('prescription-explanation')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.CAREGIVER)
  @ApiOperation({ summary: 'Generate simple-language prescription & medication guide' })
  async getPrescriptionExplanation(
    @Request() req: any,
    @Body() body: { prescriptionId: string; language?: string },
  ) {
    return this.aiService.getPrescriptionExplanation(req.user, body.prescriptionId, body.language);
  }

  @Post('lab-explanation')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.CAREGIVER)
  @ApiOperation({ summary: 'Generate simple-language explanation of lab report values' })
  async getLabExplanation(
    @Request() req: any,
    @Body() body: { recordOrDocId: string; language?: string },
  ) {
    return this.aiService.getLabExplanation(req.user, body.recordOrDocId, body.language);
  }

  @Post('companion')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.CAREGIVER)
  @ApiOperation({ summary: 'Contextual AI Patient Companion for answering queries from authorized records' })
  async getCompanionResponse(
    @Request() req: any,
    @Body() body: { prompt: string; patientId?: string; language?: string },
  ) {
    return this.aiService.getPatientCompanionResponse(req.user, body);
  }

  @Post('doctor-assistant')
  @Roles(UserRole.DOCTOR)
  @ApiOperation({ summary: 'Doctor AI Assistant Workspace clinical overview with safety alerts' })
  async getDoctorAssistant(
    @Request() req: any,
    @Body() body: { patientId: string; language?: string },
  ) {
    return this.aiService.getDoctorAssistantSummary(req.user, body.patientId, body.language);
  }

  @Post('doctor-patient-summary')
  @Roles(UserRole.DOCTOR)
  @ApiOperation({ summary: 'Generate doctor-facing AI patient clinical overview (Doctor with Consent only)' })
  async getDoctorPatientSummary(
    @Request() req: any,
    @Body() body: { patientId: string; language?: string },
  ) {
    return this.aiService.getDoctorPatientSummary(req.user, body.patientId, body.language);
  }

  @Get('history')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.CAREGIVER, UserRole.HOSPITAL_ADMIN)
  @ApiOperation({ summary: 'Get audit history of AI operations for authenticated user' })
  async getAiHistory(@Request() req: any) {
    return this.aiService.getAiHistory(req.user);
  }

  @Post('operational-insights')
  @Roles(UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  @ApiOperation({ summary: 'Generate aggregate-only AI Operational Insights for hospital' })
  async getOperationalInsights(@Request() req: any) {
    return this.aiService.getOperationalInsights(req.user);
  }

  @Post('orchestrated')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.CAREGIVER, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  @ApiOperation({ summary: 'Unified M55 Orchestrated AI Assistant' })
  async processOrchestratedAiRequest(@Request() req: any, @Body() dto: OrchestratedAiRequestDto) {
    return this.aiService.processOrchestratedAiRequest(req.user, dto);
  }
}
