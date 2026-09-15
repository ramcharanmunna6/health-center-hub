import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Headers,
  UseGuards,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import {
  CdsSafetyService,
  ReportAdverseEventDto,
  ResolveAdverseEventDto,
} from './cds-safety.service';

@Controller('api/v1/cds')
export class CdsSafetyController {
  constructor(private readonly cdsSafetyService: CdsSafetyService) {}

  /**
   * Report a new Clinical Adverse Event / Drug Safety Incident
   */
  @Post('adverse-events')
  async reportAdverseEvent(
    @Body() dto: ReportAdverseEventDto,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    return this.cdsSafetyService.reportAdverseEvent(dto, userId, role, hospitalId);
  }

  /**
   * Query adverse event history for a patient (Consent/RBAC guarded)
   */
  @Get('adverse-events/patient/:patientId')
  async getPatientAdverseEvents(
    @Param('patientId') patientId: string,
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') actorHospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || actorHospitalId || 'hosp-1';
    return this.cdsSafetyService.getPatientAdverseEvents(patientId, targetHospitalId, userId, role, actorHospitalId);
  }

  /**
   * Query hospital cohort adverse events (Hospital Admin / Staff / Doctor)
   */
  @Get('adverse-events/hospital/:hospitalId')
  async getHospitalAdverseEvents(
    @Param('hospitalId') hospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') actorHospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.cdsSafetyService.getHospitalAdverseEvents(hospitalId, userId, role, actorHospitalId);
  }

  /**
   * Resolve / Update Adverse Event Status
   */
  @Patch('adverse-events/:id/resolve')
  async resolveAdverseEvent(
    @Param('id') eventId: string,
    @Body() dto: ResolveAdverseEventDto,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') actorHospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.cdsSafetyService.resolveAdverseEvent(eventId, dto, userId, role, actorHospitalId);
  }

  /**
   * Evaluate real-time Clinical Decision Support (CDS) rules
   */
  @Post('evaluate-patient/:patientId')
  async evaluatePatientCds(
    @Param('patientId') patientId: string,
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') actorHospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || actorHospitalId || 'hosp-1';
    return this.cdsSafetyService.evaluatePatientCds(patientId, targetHospitalId, userId, role, actorHospitalId);
  }

  /**
   * Consent-bound AI Clinical Safety Advisory
   */
  @Get('patient/:patientId/ai-advisory')
  async getAiCdsSummary(
    @Param('patientId') patientId: string,
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') actorHospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || actorHospitalId || 'hosp-1';
    return this.cdsSafetyService.getAiCdsSummary(patientId, targetHospitalId, userId, role, actorHospitalId);
  }

  /**
   * Export FHIR R4 AdverseEvent collection bundle
   */
  @Get('patient/:patientId/fhir')
  async exportFhirAdverseEventBundle(
    @Param('patientId') patientId: string,
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') actorHospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || actorHospitalId || 'hosp-1';
    return this.cdsSafetyService.exportFhirAdverseEventBundle(patientId, targetHospitalId, userId, role, actorHospitalId);
  }
}
