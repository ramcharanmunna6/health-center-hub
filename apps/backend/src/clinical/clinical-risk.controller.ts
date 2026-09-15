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
  ForbiddenException,
} from '@nestjs/common';
import {
  ClinicalRiskService,
  EvaluateRiskDto,
  EscalationActionDto,
} from './clinical-risk.service';

@Controller('api/v1/clinical-risk')
export class ClinicalRiskController {
  constructor(private readonly clinicalRiskService: ClinicalRiskService) {}

  /**
   * Evaluate real-time patient deterioration risk score (NEWS2 & MEWS)
   */
  @Post('evaluate')
  async evaluateRisk(
    @Body() dto: EvaluateRiskDto,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    const targetHospitalId = dto.hospitalId || hospitalId || 'hosp-1';
    return this.clinicalRiskService.evaluatePatientRiskScore(
      { ...dto, hospitalId: targetHospitalId },
      userId,
      role,
      hospitalId,
    );
  }

  /**
   * Get stratified hospital patient risk cohort
   */
  @Get('cohort')
  async getHospitalCohort(
    @Query('hospitalId') queryHospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = queryHospitalId || hospitalId || 'hosp-1';
    return this.clinicalRiskService.getHospitalRiskCohort(targetHospitalId, userId, role, hospitalId);
  }

  /**
   * Acknowledge or resolve an active escalation protocol
   */
  @Patch('escalation/:escalationId/action')
  async actionEscalation(
    @Param('escalationId') escalationId: string,
    @Body() dto: Partial<EscalationActionDto>,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = dto.hospitalId || hospitalId || 'hosp-1';
    return this.clinicalRiskService.acknowledgeOrResolveEscalation(
      {
        escalationId,
        hospitalId: targetHospitalId,
        actionStatus: dto.actionStatus || 'ACKNOWLEDGED',
        actionNotes: dto.actionNotes,
      },
      userId,
      role,
      hospitalId,
    );
  }

  /**
   * Generate Consent-Bound AI Deterioration Triage Advisory
   */
  @Post('ai-triage-summary')
  async generateAiTriageSummary(
    @Body('patientId') patientId: string,
    @Body('hospitalId') bodyHospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role || !patientId) {
      throw new BadRequestException('Missing required parameters (userId, role, patientId).');
    }
    const targetHospitalId = bodyHospitalId || hospitalId || 'hosp-1';
    return this.clinicalRiskService.generateConsentBoundAiTriageSummary(
      patientId,
      targetHospitalId,
      userId,
      role,
      hospitalId,
    );
  }

  /**
   * Export FHIR R4 RiskAssessment Bundle for Inter-Hospital Transfer
   */
  @Get('patient/:patientId/fhir-export')
  async exportFhirRiskAssessment(
    @Param('patientId') patientId: string,
    @Query('hospitalId') queryHospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = queryHospitalId || hospitalId || 'hosp-1';
    return this.clinicalRiskService.generateFhirRiskAssessmentBundle(
      patientId,
      targetHospitalId,
      userId,
      role,
      hospitalId,
    );
  }
}
