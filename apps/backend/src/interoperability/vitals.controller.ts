import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  UseGuards,
  Query,
  Request,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';
import {
  VitalsService,
  RecordVitalDto,
  LogAdherenceDto,
  VitalType,
  AdherenceStatus,
} from './integrations/vitals.service';

export class RecordVitalRequestDto {
  patientId: string;
  hospitalId: string;
  type: VitalType;
  valueNumeric?: number;
  valueText?: string;
  unit: string;
  notes?: string;
}

export class LogAdherenceRequestDto {
  patientId: string;
  hospitalId: string;
  prescriptionId?: string;
  medicationName: string;
  scheduledTime: string;
  takenAt?: string;
  status: AdherenceStatus;
  notes?: string;
}

@ApiTags('Clinical Remote Patient Monitoring (RPM) & Vital Telemetry (M26)')
@Controller('v1/vitals')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class VitalsController {
  constructor(private readonly vitalsService: VitalsService) {}

  @Post()
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  @ApiOperation({ summary: 'Record new patient vital sign telemetry (LOINC mapped)' })
  async recordVital(@Body() body: RecordVitalRequestDto, @Request() req: any) {
    const user = req.user;
    return this.vitalsService.recordVital(
      body,
      user.userId || user.id,
      user.role,
      user.hospitalId,
    );
  }

  @Get('patient/:patientId')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.CAREGIVER, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  @ApiOperation({ summary: 'Query patient vital sign trend history (Consent & RBAC Guarded)' })
  @ApiQuery({ name: 'hospitalId', required: false, example: 'default-hospital-1' })
  async getPatientVitals(
    @Param('patientId') patientId: string,
    @Query('hospitalId') hospitalId: string = 'default-hospital-1',
    @Request() req: any,
  ) {
    const user = req.user;
    return this.vitalsService.getPatientVitals(
      patientId,
      hospitalId,
      user.userId || user.id,
      user.role,
      user.hospitalId,
    );
  }

  @Get('alerts')
  @Roles(UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  @ApiOperation({ summary: 'Query clinical threshold alerts for hospital pilot cohort' })
  @ApiQuery({ name: 'hospitalId', required: false, example: 'default-hospital-1' })
  async getHospitalAlerts(
    @Query('hospitalId') hospitalId: string = 'default-hospital-1',
    @Request() req: any,
  ) {
    const user = req.user;
    return this.vitalsService.getHospitalAlerts(
      hospitalId,
      user.userId || user.id,
      user.role,
      user.hospitalId,
    );
  }

  @Post('adherence')
  @Roles(UserRole.PATIENT, UserRole.CAREGIVER, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF)
  @ApiOperation({ summary: 'Log patient medication adherence (TAKEN, MISSED, SKIPPED)' })
  async logAdherence(@Body() body: LogAdherenceRequestDto, @Request() req: any) {
    const user = req.user;
    return this.vitalsService.logAdherence(
      body,
      user.userId || user.id,
      user.role,
      user.hospitalId,
    );
  }

  @Get('adherence/patient/:patientId')
  @Roles(UserRole.PATIENT, UserRole.CAREGIVER, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  @ApiOperation({ summary: 'Query patient medication adherence history' })
  @ApiQuery({ name: 'hospitalId', required: false, example: 'default-hospital-1' })
  async getPatientAdherence(
    @Param('patientId') patientId: string,
    @Query('hospitalId') hospitalId: string = 'default-hospital-1',
    @Request() req: any,
  ) {
    const user = req.user;
    return this.vitalsService.getPatientAdherence(
      patientId,
      hospitalId,
      user.userId || user.id,
      user.role,
      user.hospitalId,
    );
  }

  @Get('patient/:patientId/ai-summary')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.CAREGIVER, UserRole.HOSPITAL_STAFF)
  @ApiOperation({ summary: 'Consent-bound AI clinical trend analysis for patient vitals' })
  @ApiQuery({ name: 'hospitalId', required: false, example: 'default-hospital-1' })
  async getAiVitalsSummary(
    @Param('patientId') patientId: string,
    @Query('hospitalId') hospitalId: string = 'default-hospital-1',
    @Request() req: any,
  ) {
    const user = req.user;
    return this.vitalsService.getAiVitalsSummary(
      patientId,
      hospitalId,
      user.userId || user.id,
      user.role,
      user.hospitalId,
    );
  }

  @Get('patient/:patientId/fhir')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  @ApiOperation({ summary: 'Map patient vitals to FHIR R4 Observation collection Bundle' })
  @ApiQuery({ name: 'hospitalId', required: false, example: 'default-hospital-1' })
  async getPatientVitalsFhirBundle(
    @Param('patientId') patientId: string,
    @Query('hospitalId') hospitalId: string = 'default-hospital-1',
    @Request() req: any,
  ) {
    const user = req.user;
    return this.vitalsService.getPatientVitalsFhirBundle(
      patientId,
      hospitalId,
      user.userId || user.id,
      user.role,
      user.hospitalId,
    );
  }
}
