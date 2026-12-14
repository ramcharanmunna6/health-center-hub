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
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';
import {
  CdsSafetyService,
  ReportAdverseEventDto,
  ResolveAdverseEventDto,
} from './cds-safety.service';

@ApiTags('Clinical Decision Support & Adverse Events')
@Controller('v1/cds')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class CdsSafetyController {
  constructor(private readonly cdsSafetyService: CdsSafetyService) {}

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
   * Report a new Clinical Adverse Event / Drug Safety Incident
   */
  @Post('adverse-events')
  @Roles(UserRole.PATIENT, UserRole.CAREGIVER, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  async reportAdverseEvent(
    @Body() dto: ReportAdverseEventDto,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    return this.cdsSafetyService.reportAdverseEvent(dto, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Query adverse event history for a patient (Consent/RBAC guarded)
   */
  @Get('adverse-events/patient/:patientId')
  @Roles(UserRole.PATIENT, UserRole.CAREGIVER, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  async getPatientAdverseEvents(
    @Param('patientId') patientId: string,
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    actorHospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, actorHospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || auth.hospitalId || 'hosp-1';
    return this.cdsSafetyService.getPatientAdverseEvents(patientId, targetHospitalId, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Query hospital cohort adverse events (Hospital Admin / Staff / Doctor)
   */
  @Get('adverse-events/hospital/:hospitalId')
  @Roles(UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  async getHospitalAdverseEvents(
    @Param('hospitalId') hospitalId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    actorHospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, actorHospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.cdsSafetyService.getHospitalAdverseEvents(hospitalId, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Resolve / Update Adverse Event Status
   */
  @Patch('adverse-events/:id/resolve')
  @Roles(UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  async resolveAdverseEvent(
    @Param('id') eventId: string,
    @Body() dto: ResolveAdverseEventDto,
    @Request() req?: any,
    userId?: string,
    role?: string,
    actorHospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, actorHospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.cdsSafetyService.resolveAdverseEvent(eventId, dto, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Evaluate real-time Clinical Decision Support (CDS) rules
   */
  @Post('evaluate-patient/:patientId')
  @Roles(UserRole.PATIENT, UserRole.CAREGIVER, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  async evaluatePatientCds(
    @Param('patientId') patientId: string,
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    actorHospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, actorHospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || auth.hospitalId || 'hosp-1';
    return this.cdsSafetyService.evaluatePatientCds(patientId, targetHospitalId, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Consent-bound AI Clinical Safety Advisory
   */
  @Get('patient/:patientId/ai-advisory')
  @Roles(UserRole.PATIENT, UserRole.CAREGIVER, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  async getAiCdsSummary(
    @Param('patientId') patientId: string,
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    actorHospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, actorHospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || auth.hospitalId || 'hosp-1';
    return this.cdsSafetyService.getAiCdsSummary(patientId, targetHospitalId, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Export FHIR R4 AdverseEvent collection bundle
   */
  @Get('patient/:patientId/fhir')
  @Roles(UserRole.PATIENT, UserRole.CAREGIVER, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  async exportFhirAdverseEventBundle(
    @Param('patientId') patientId: string,
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    actorHospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, actorHospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = hospitalId || auth.hospitalId || 'hosp-1';
    return this.cdsSafetyService.exportFhirAdverseEventBundle(patientId, targetHospitalId, auth.userId, auth.role, auth.hospitalId);
  }
}
