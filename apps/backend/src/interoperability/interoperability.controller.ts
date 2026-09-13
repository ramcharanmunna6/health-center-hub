import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';
import { InteroperabilityService } from './interoperability.service';
import { IntegrationStatus } from './integrations/integration-lifecycle.service';

@Controller('api/v1/interoperability')
@UseGuards(JwtAuthGuard, RolesGuard)
export class InteroperabilityController {
  constructor(private readonly interoperabilityService: InteroperabilityService) {}

  // FHIR Validation
  @Post('fhir/validate')
  @HttpCode(HttpStatus.OK)
  validateFhirPayload(@Body() payload: any) {
    return this.interoperabilityService.validateFhirPayload(payload);
  }

  // FHIR Import
  @Post('fhir/import')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF)
  importFhirResource(
    @Body()
    body: {
      sourceOrganizationId: string;
      integrationId?: string;
      payload: any;
      targetPatientId: string;
      correlationId?: string;
    },
    @Req() req: any,
  ) {
    return this.interoperabilityService.importFhirResource(
      body.sourceOrganizationId,
      body.integrationId || null,
      body.payload,
      body.targetPatientId,
      body.correlationId || req.correlationId,
      req.user.userId,
    );
  }

  // FHIR Export
  @Post('fhir/export')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.HOSPITAL_ADMIN)
  exportFhirRecords(
    @Body()
    body: {
      patientId: string;
      requestingHospitalId?: string;
      requestedScopes: string[];
    },
    @Req() req: any,
  ) {
    return this.interoperabilityService.exportFhirRecords({
      patientId: body.patientId,
      requestingHospitalId: body.requestingHospitalId,
      requestingUserId: req.user.userId,
      userRole: req.user.role,
      requestedScopes: body.requestedScopes || ['PROFILE', 'MEDICAL_RECORDS'],
    });
  }

  // Patient Identity Matching
  @Post('identity/match')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF)
  matchIdentity(
    @Body()
    body: {
      hospitalId: string;
      fullName?: string;
      dateOfBirth?: string;
      phone?: string;
      email?: string;
      externalHospitalId?: string;
      externalSystem?: string;
      externalPatientId?: string;
    },
    @Req() req: any,
  ) {
    return this.interoperabilityService.matchIdentity(body.hospitalId, body, req.user.userId);
  }

  @Post('identity/:id/confirm')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  confirmIdentityMatch(
    @Param('id') internalPatientId: string,
    @Body()
    body: {
      hospitalId: string;
      externalSystem: string;
      externalPatientId: string;
    },
    @Req() req: any,
  ) {
    return this.interoperabilityService.confirmIdentityMatch(
      body.hospitalId,
      internalPatientId,
      body.externalSystem,
      body.externalPatientId,
      req.user.userId,
    );
  }

  // Hospital Integrations Lifecycle
  @Get('integrations')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  getIntegrations(@Query('hospitalId') hospitalId: string) {
    return this.interoperabilityService.getHospitalIntegrations(hospitalId);
  }

  @Post('integrations')
  @Roles(UserRole.HOSPITAL_ADMIN)
  createIntegration(
    @Body()
    body: {
      hospitalId: string;
      name: string;
      adapterType?: string;
      baseUrl?: string;
      authConfig?: string;
    },
    @Req() req: any,
  ) {
    return this.interoperabilityService.createIntegration(
      body.hospitalId,
      body,
      req.user.userId,
    );
  }

  @Patch('integrations/:id/status')
  @Roles(UserRole.HOSPITAL_ADMIN)
  updateIntegrationStatus(
    @Param('id') id: string,
    @Body() body: { status: IntegrationStatus; notes?: string },
    @Req() req: any,
  ) {
    return this.interoperabilityService.updateIntegrationStatus(
      id,
      body.status,
      req.user.userId,
      body.notes,
    );
  }

  // External Consent Management
  @Get('consents')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.HOSPITAL_ADMIN)
  getPatientExternalConsents(@Query('patientId') patientId: string) {
    return this.interoperabilityService.getPatientExternalConsents(patientId);
  }

  @Post('consents')
  @Roles(UserRole.PATIENT)
  grantExternalConsent(
    @Body()
    body: {
      patientId: string;
      externalOrganizationId: string;
      grantedScopes: string[];
      purpose: string;
      durationDays?: number;
    },
    @Req() req: any,
  ) {
    return this.interoperabilityService.grantExternalConsent(
      body.patientId,
      body.externalOrganizationId,
      body.grantedScopes,
      body.purpose,
      body.durationDays || 30,
      req.user.userId,
    );
  }

  @Delete('consents/:id')
  @Roles(UserRole.PATIENT)
  revokeExternalConsent(
    @Param('id') id: string,
    @Query('patientId') patientId: string,
    @Req() req: any,
  ) {
    return this.interoperabilityService.revokeExternalConsent(id, patientId, req.user.userId);
  }

  // Pilot Analytics
  @Get('analytics')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  getPilotAnalytics() {
    return this.interoperabilityService.getPilotAnalytics();
  }
}
