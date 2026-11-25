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
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import {
  ClinicalRiskService,
  EvaluateRiskDto,
  EscalationActionDto,
} from './clinical-risk.service';

@ApiTags('Clinical Risk & Deterioration')
@Controller('v1/clinical-risk')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ClinicalRiskController {
  constructor(private readonly clinicalRiskService: ClinicalRiskService) {}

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
   * Evaluate real-time patient deterioration risk score (NEWS2 & MEWS)
   */
  @Post('evaluate')
  async evaluateRisk(
    @Body() dto: EvaluateRiskDto,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    const targetHospitalId = dto.hospitalId || auth.hospitalId || 'hosp-1';
    return this.clinicalRiskService.evaluatePatientRiskScore(
      { ...dto, hospitalId: targetHospitalId },
      auth.userId,
      auth.role,
      auth.hospitalId,
    );
  }

  /**
   * Get stratified hospital patient risk cohort
   */
  @Get('cohort')
  async getHospitalCohort(
    @Query('hospitalId') queryHospitalId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = queryHospitalId || auth.hospitalId || 'hosp-1';
    return this.clinicalRiskService.getHospitalRiskCohort(targetHospitalId, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Acknowledge or resolve an active escalation protocol
   */
  @Patch('escalation/:escalationId/action')
  async actionEscalation(
    @Param('escalationId') escalationId: string,
    @Body() dto: Partial<EscalationActionDto>,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = dto.hospitalId || auth.hospitalId || 'hosp-1';
    return this.clinicalRiskService.acknowledgeOrResolveEscalation(
      {
        escalationId,
        hospitalId: targetHospitalId,
        actionStatus: dto.actionStatus || 'ACKNOWLEDGED',
        actionNotes: dto.actionNotes,
      },
      auth.userId,
      auth.role,
      auth.hospitalId,
    );
  }

  /**
   * Generate Consent-Bound AI Deterioration Triage Advisory
   */
  @Post('ai-triage-summary')
  async generateAiTriageSummary(
    @Body('patientId') patientId: string,
    @Body('hospitalId') bodyHospitalId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role || !patientId) {
      throw new BadRequestException('Missing required parameters (userId, role, patientId).');
    }
    const targetHospitalId = bodyHospitalId || auth.hospitalId || 'hosp-1';
    return this.clinicalRiskService.generateConsentBoundAiTriageSummary(
      patientId,
      targetHospitalId,
      auth.userId,
      auth.role,
      auth.hospitalId,
    );
  }

  /**
   * Export FHIR R4 RiskAssessment Bundle for Inter-Hospital Transfer
   */
  @Get('patient/:patientId/fhir-export')
  async exportFhirRiskAssessment(
    @Param('patientId') patientId: string,
    @Query('hospitalId') queryHospitalId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = queryHospitalId || auth.hospitalId || 'hosp-1';
    return this.clinicalRiskService.generateFhirRiskAssessmentBundle(
      patientId,
      targetHospitalId,
      auth.userId,
      auth.role,
      auth.hospitalId,
    );
  }
}
