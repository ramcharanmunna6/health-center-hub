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
  ValidationPipe,
  UsePipes,
  BadRequestException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
  ApiBody,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';
import { InteroperabilityService } from './interoperability.service';
import { IntegrationStatus } from './integrations/integration-lifecycle.service';
import { CreateIntegrationDto } from './dto/create-integration.dto';
import { UpdateIntegrationStatusDto } from './dto/update-integration-status.dto';
import { UpdateIntegrationDto } from './dto/update-integration.dto';
import { PilotApprovalDto, PilotActionDto } from './dto/pilot-governance.dto';
import { PilotCohortEnrollDto, PilotCohortWithdrawDto } from './dto/pilot-cohort.dto';
import { FhirValidateDto } from './fhir/dto/fhir-validate.dto';
import { CreateImportRequestDto, ExecuteImportDto } from './fhir/dto/create-import-request.dto';
import { CreateExportRequestDto, ExecuteExportDto } from './fhir/dto/create-export-request.dto';
import { RecordApprovalDto, ActivateFirstPatientDto, DeactivatePilotDto } from './dto/m17-pilot-activation.dto';
import { FirstPatientGateService } from './integrations/first-patient-gate.service';
import { ControlledPilotActivationService } from './integrations/controlled-pilot-activation.service';
import { PilotEvaluationService } from './integrations/pilot-evaluation.service';
import { PilotFeedbackService, FeedbackCategory } from './integrations/pilot-feedback.service';
import { PilotDecisionService, DecisionSubmitDto, ExpansionLevelRequestDto } from './integrations/pilot-decision.service';
import { PilotContinuationService } from './integrations/pilot-continuation.service';
import { PilotOperationsService } from './integrations/pilot-operations.service';

/**
 * M11 / M16 / M17 / M20 / M21 / M22 / M23 / M24 Interoperability Controller
 *
 * Provides authenticated REST API for interoperability operations.
 * All endpoints require JWT authentication and role-based access control.
 */
@ApiTags('Interoperability')
@ApiBearerAuth()
@Controller('api/v1/interoperability')
@UseGuards(JwtAuthGuard, RolesGuard)
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
export class InteroperabilityController {
  constructor(
    private readonly interoperabilityService: InteroperabilityService,
    private readonly gateService: FirstPatientGateService,
    private readonly activationService: ControlledPilotActivationService,
    private readonly evaluationService: PilotEvaluationService,
    private readonly feedbackService: PilotFeedbackService,
    private readonly decisionService: PilotDecisionService,
    private readonly continuationService: PilotContinuationService,
    private readonly operationsService: PilotOperationsService,
  ) {}

  // =====================================================================
  // M11.1 — INTEGRATION MANAGEMENT
  // =====================================================================

  /**
   * List all integrations for a hospital.
   * HOSPITAL_ADMIN can only list their own hospital's integrations.
   */
  @ApiOperation({
    summary: 'List hospital integrations',
    description:
      'Returns all integrations for the requesting hospital admin\'s organization. ' +
      'Hospital Admins can only view integrations belonging to their own hospital.',
  })
  @ApiQuery({ name: 'hospitalId', description: 'Hospital ID to list integrations for', required: true })
  @Get('integrations')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  getIntegrations(
    @Query('hospitalId') hospitalId: string,
    @Req() req: any,
  ) {
    return this.interoperabilityService.getHospitalIntegrations(hospitalId);
  }

  /**
   * Create a new integration for a hospital.
   * Only HOSPITAL_ADMIN may create integrations.
   * Environment is enforced server-side (only DEMO/TEST/PILOT accepted).
   */
  @ApiOperation({
    summary: 'Create a new integration',
    description:
      'Creates a new hospital integration in PENDING status. ' +
      'Only DEMO environment integrations may be created in M11.1. ' +
      'No real hospital credentials are stored.',
  })
  @Post('integrations')
  @Roles(UserRole.HOSPITAL_ADMIN)
  createIntegration(
    @Body() body: CreateIntegrationDto & { hospitalId: string },
    @Req() req: any,
  ) {
    return this.interoperabilityService.createIntegration(
      body.hospitalId,
      {
        name: body.name,
        integrationType: body.integrationType,
        adapterType: body.adapterType,
        environment: body.environment,
        baseUrl: body.baseUrl,
      },
      req.user.userId,
    );
  }

  /**
   * Get a single integration by ID.
   * Enforces hospital tenant isolation: admin can only view their own integrations.
   */
  @ApiOperation({
    summary: 'Get a specific integration',
    description:
      'Retrieves a single integration by ID. ' +
      'Hospital admins can only access integrations belonging to their own organization. ' +
      'Cross-hospital access is denied and audited.',
  })
  @ApiParam({ name: 'id', description: 'Integration ID' })
  @ApiQuery({ name: 'hospitalId', description: 'Your hospital ID (for ownership verification)', required: true })
  @Get('integrations/:id')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  getIntegration(
    @Param('id') id: string,
    @Query('hospitalId') hospitalId: string,
    @Req() req: any,
  ) {
    return this.interoperabilityService.getIntegration(id, hospitalId, req.user.userId);
  }

  /**
   * Update mutable integration fields (not status).
   * Status changes must use the /status endpoint.
   */
  @ApiOperation({
    summary: 'Update integration details',
    description:
      'Updates mutable integration fields (name, type, environment). ' +
      'Status changes must use the dedicated /status endpoint.',
  })
  @ApiParam({ name: 'id', description: 'Integration ID' })
  @Patch('integrations/:id')
  @Roles(UserRole.HOSPITAL_ADMIN)
  updateIntegration(
    @Param('id') id: string,
    @Body() body: UpdateIntegrationDto & { hospitalId: string },
    @Req() req: any,
  ) {
    return this.interoperabilityService.updateIntegration(
      id,
      {
        name: body.name,
        integrationType: body.integrationType as any,
        environment: body.environment as any,
        baseUrl: body.baseUrl,
      },
      body.hospitalId,
      req.user.userId,
    );
  }

  /**
   * Transition integration status.
   * Controlled state machine rejects invalid transitions.
   */
  @ApiOperation({
    summary: 'Update integration status',
    description:
      'Transitions an integration through its lifecycle state machine. ' +
      'Invalid transitions (e.g., PENDING → ACTIVE) are rejected. ' +
      'All status changes are audited.',
  })
  @ApiParam({ name: 'id', description: 'Integration ID' })
  @Post('integrations/:id/status')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.HOSPITAL_ADMIN)
  updateIntegrationStatus(
    @Param('id') id: string,
    @Body() body: UpdateIntegrationStatusDto & { hospitalId?: string },
    @Req() req: any,
  ) {
    return this.interoperabilityService.updateIntegrationStatus(
      id,
      body.status as IntegrationStatus,
      req.user.userId,
      body.notes,
      body.hospitalId,
    );
  }

  /**
   * M11.1 — Safe connection test.
   * The demo adapter returns CONNECTED without contacting any external system.
   * Integration must be in APPROVED, TESTING, or ACTIVE state.
   */
  @ApiOperation({
    summary: 'Test integration connection',
    description:
      'Performs a safe connection test for an integration. ' +
      'In M11.1, the DEMO adapter returns CONNECTED without contacting any external system. ' +
      'Integration must be in APPROVED, TESTING, or ACTIVE state. ' +
      'Test result and correlation ID are audited.',
  })
  @ApiParam({ name: 'id', description: 'Integration ID' })
  @Post('integrations/:id/test')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.HOSPITAL_ADMIN)
  testIntegrationConnection(
    @Param('id') id: string,
    @Body() body: { hospitalId: string },
    @Req() req: any,
  ) {
    const correlationId = req.requestId || req.headers?.['x-request-id'];
    return this.interoperabilityService.testIntegrationConnection(
      id,
      body.hospitalId,
      req.user.userId,
      correlationId,
    );
  }

  // =====================================================================
  // M11.7 — PILOT GOVERNANCE & REAL INTEGRATION READINESS
  // =====================================================================

  @ApiOperation({ summary: 'Get integration health status (M11.7)', description: 'Returns real-time adapter health check result.' })
  @ApiParam({ name: 'id', description: 'Integration ID' })
  @Get('integrations/:id/health')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF)
  getIntegrationHealth(@Param('id') id: string, @Query('hospitalId') hospitalId: string) {
    return this.interoperabilityService.checkHealth(id, hospitalId);
  }

  @ApiOperation({ summary: 'Get integration capabilities (M11.7)', description: 'Discovers adapter FHIR capabilities and supported resources.' })
  @ApiParam({ name: 'id', description: 'Integration ID' })
  @Get('integrations/:id/capabilities')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF)
  getIntegrationCapabilities(@Param('id') id: string, @Query('hospitalId') hospitalId: string) {
    return this.interoperabilityService.checkCapabilities(id, hospitalId);
  }

  @ApiOperation({ summary: 'Request pilot approval (M11.7)', description: 'Submits integration for controlled pilot review.' })
  @Post('pilot/request')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.HOSPITAL_ADMIN)
  requestPilotApproval(@Body() body: PilotApprovalDto, @Req() req: any) {
    return this.interoperabilityService.requestPilotApproval(body.integrationId, body.hospitalId, req.user.userId);
  }

  @ApiOperation({ summary: 'Approve pilot integration (M11.7)', description: 'Approves integration for controlled pilot after verifying hospital approval.' })
  @Post('pilot/approve')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.HOSPITAL_ADMIN)
  approvePilot(@Body() body: PilotApprovalDto, @Req() req: any) {
    return this.interoperabilityService.approvePilot(body.integrationId, req.user.userId, body.hospitalId);
  }

  @ApiOperation({ summary: 'Activate pilot integration (M11.7)', description: 'Activates approved pilot integration. Production environment requires server flag.' })
  @Post('pilot/activate')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.HOSPITAL_ADMIN)
  activatePilot(@Body() body: PilotActionDto, @Req() req: any) {
    return this.interoperabilityService.activatePilot(body.integrationId, body.hospitalId, req.user.userId);
  }

  @ApiOperation({ summary: 'Suspend integration (M11.7)', description: 'Immediately suspends an active integration and disables health status.' })
  @Post('pilot/suspend')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.HOSPITAL_ADMIN)
  suspendIntegration(@Body() body: PilotActionDto, @Req() req: any) {
    return this.interoperabilityService.suspendIntegration(body.integrationId, body.hospitalId, req.user.userId, body.reason);
  }

  @ApiOperation({ summary: 'Revoke integration (M11.7)', description: 'Permanently revokes an integration connection.' })
  @Post('pilot/revoke')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.HOSPITAL_ADMIN)
  revokeIntegration(@Body() body: PilotActionDto, @Req() req: any) {
    return this.interoperabilityService.revokeIntegration(body.integrationId, body.hospitalId, req.user.userId, body.reason);
  }

  // =====================================================================
  // M11.7 — PILOT PATIENT COHORT MANAGEMENT
  // =====================================================================

  @ApiOperation({ summary: 'Enroll patient in pilot cohort (M11.7)', description: 'Enrolls patient into organization-scoped pilot cohort.' })
  @Post('cohort/enroll')
  @Roles(UserRole.HOSPITAL_ADMIN)
  enrollPatientInCohort(@Body() body: PilotCohortEnrollDto, @Req() req: any) {
    return this.interoperabilityService.enrollPatientInCohort(
      body.hospitalId,
      body.patientId,
      req.user.userId,
      body.notes,
    );
  }

  @ApiOperation({ summary: 'Withdraw patient from pilot cohort (M11.7)', description: 'Withdraws patient from pilot cohort.' })
  @Post('cohort/withdraw')
  @Roles(UserRole.HOSPITAL_ADMIN)
  withdrawPatientFromCohort(@Body() body: PilotCohortWithdrawDto, @Req() req: any) {
    return this.interoperabilityService.withdrawPatientFromCohort(
      body.hospitalId,
      body.patientId,
      req.user.userId,
      body.notes,
    );
  }

  @ApiOperation({ summary: 'List pilot cohort enrollments (M11.7)', description: 'Returns cohort enrollments for hospital or requesting patient.' })
  @Get('cohort')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.PATIENT)
  getCohort(
    @Query('hospitalId') hospitalId?: string,
    @Query('patientId') patientId?: string,
    @Req() req: any = {},
  ) {
    if (req.user?.role === UserRole.PATIENT) {
      return this.interoperabilityService.getPatientCohortStatus(req.user.userId, hospitalId);
    }
    if (patientId) {
      return this.interoperabilityService.getPatientCohortStatus(patientId, hospitalId);
    }
    if (!hospitalId) {
      throw new BadRequestException('hospitalId query parameter is required for staff cohort listing.');
    }
    return this.interoperabilityService.getHospitalCohort(hospitalId);
  }

  // =====================================================================
  // FHIR Operations (M11.2+)
  // =====================================================================

  @ApiOperation({ summary: 'Validate a FHIR payload (M11.2+)', description: 'Validates a FHIR R4 resource payload structure.' })
  @Post('fhir/validate')
  @HttpCode(HttpStatus.OK)
  validateFhirPayload(@Body() payload: any) {
    FhirValidateDto.validatePayloadSize(payload);
    return this.interoperabilityService.validateFhirPayload(payload);
  }

  @ApiOperation({ summary: 'Import a FHIR resource (M11.2+)', description: 'Imports an authorized FHIR resource for a patient.' })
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
      body.correlationId || req.requestId,
      req.user.userId,
    );
  }

  // =====================================================================
  // Secure FHIR Import Pipeline (M11.5)
  // =====================================================================

  @ApiOperation({ summary: 'Create a FHIR import request (M11.5)', description: 'Creates an import request in PENDING state.' })
  @Post('imports')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF)
  createImportRequest(@Body() body: CreateImportRequestDto, @Req() req: any) {
    return this.interoperabilityService.createImportRequest(body, req.user.userId);
  }

  @ApiOperation({ summary: 'List FHIR import requests (M11.5)', description: 'Lists import requests for hospital or patient.' })
  @Get('imports')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.PATIENT)
  getImportRequests(@Req() req: any, @Query('hospitalId') hospitalId?: string) {
    if (req.user.role === UserRole.PATIENT) {
      return this.interoperabilityService.getImportRequests(req.user.userId, true);
    }
    if (!hospitalId) {
      throw new BadRequestException('hospitalId query parameter is required for hospital staff.');
    }
    return this.interoperabilityService.getImportRequests(hospitalId, false);
  }

  @ApiOperation({ summary: 'Get FHIR import request by ID (M11.5)', description: 'Retrieves import request details by ID.' })
  @Get('imports/:id')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.PATIENT)
  getImportRequestById(@Param('id') id: string, @Query('hospitalId') hospitalId?: string) {
    return this.interoperabilityService.getImportRequestById(id, hospitalId);
  }

  @ApiOperation({ summary: 'Execute FHIR import pipeline (M11.5)', description: 'Runs identity, consent, scope, validation, and safe persistence pipeline.' })
  @Post('imports/:id/execute')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF)
  executeImportPipeline(@Param('id') id: string, @Body() body: ExecuteImportDto, @Req() req: any) {
    return this.interoperabilityService.executeImportPipeline(id, body?.payload, req.user.userId);
  }

  @ApiOperation({ summary: 'Export patient FHIR records (M11.2+)', description: 'Exports authorized patient records in FHIR R4 format.' })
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

  // =====================================================================
  // Secure FHIR Export Pipeline (M11.6)
  // =====================================================================

  @ApiOperation({ summary: 'Create a FHIR export request (M11.6)', description: 'Creates an export request in PENDING state.' })
  @Post('exports')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF)
  createExportRequest(@Body() body: CreateExportRequestDto, @Req() req: any) {
    return this.interoperabilityService.createExportRequest(body, req.user.userId, req.user.role);
  }

  @ApiOperation({ summary: 'List FHIR export requests (M11.6)', description: 'Lists export requests for hospital or patient.' })
  @Get('exports')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.PATIENT)
  getExportRequests(@Req() req: any, @Query('hospitalId') hospitalId?: string) {
    if (req.user.role === UserRole.PATIENT) {
      return this.interoperabilityService.getExportRequests(req.user.userId, true);
    }
    if (!hospitalId) {
      throw new BadRequestException('hospitalId query parameter is required for hospital staff.');
    }
    return this.interoperabilityService.getExportRequests(hospitalId, false);
  }

  @ApiOperation({ summary: 'Get FHIR export request by ID (M11.6)', description: 'Retrieves export request details by ID.' })
  @Get('exports/:id')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.PATIENT)
  getExportRequestById(@Param('id') id: string, @Query('hospitalId') hospitalId?: string) {
    return this.interoperabilityService.getExportRequestById(id, hospitalId);
  }

  @ApiOperation({ summary: 'Validate FHIR export request (M11.6)', description: 'Verifies M11.4 verified identity link and M11.3 active consent.' })
  @Post('exports/:id/validate')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF)
  validateExportRequest(@Param('id') id: string, @Req() req: any) {
    return this.interoperabilityService.validateExportRequest(id, req.user.userId, req.user.role);
  }

  @ApiOperation({ summary: 'Prepare FHIR export bundle (M11.6)', description: 'Data minimization, metadata sanitization, and bundle assembly.' })
  @Post('exports/:id/prepare')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF)
  prepareExportBundle(@Param('id') id: string, @Req() req: any) {
    return this.interoperabilityService.prepareExportBundle(id, req.user.userId, req.user.role);
  }

  @ApiOperation({ summary: 'Execute FHIR export pipeline (M11.6)', description: 'Executes pre-delivery revocation check and adapter simulated delivery.' })
  @Post('exports/:id/execute')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF)
  executeExportPipeline(@Param('id') id: string, @Body() body: ExecuteExportDto, @Req() req: any) {
    return this.interoperabilityService.executeExportPipeline(id, body, req.user.userId, req.user.role);
  }

  @ApiOperation({ summary: 'Preview FHIR export bundle payload (M11.6)', description: 'Safe preview of FHIR bundle without adapter delivery.' })
  @Get('exports/:id/preview')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.PATIENT)
  previewExport(@Param('id') id: string, @Req() req: any) {
    return this.interoperabilityService.previewExport(id, req.user.userId, req.user.role);
  }

  // =====================================================================
  // =====================================================================
  // Patient Identity Matching (M11.4+)
  // =====================================================================

  @ApiOperation({ summary: 'Evaluate patient identity match (M11.4+)', description: 'Evaluates external patient identity attributes against internal records.' })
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

  @ApiOperation({ summary: 'Search candidate identity matches (M11.4+)', description: 'Searches candidate identity matches for an external hospital integration.' })
  @Post('identity/search')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF)
  searchIdentityCandidates(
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
    return this.interoperabilityService.searchIdentityCandidates(body.hospitalId, body, req.user.userId);
  }

  @ApiOperation({ summary: 'List identity links (M11.4+)', description: 'Lists identity links for a hospital or requesting patient.' })
  @Get('identity/links')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.PATIENT)
  getIdentityLinks(@Req() req: any, @Query('hospitalId') hospitalId?: string) {
    if (req.user.role === UserRole.PATIENT) {
      return this.interoperabilityService.getPatientIdentityLinks(req.user.userId);
    }
    if (!hospitalId) {
      throw new BadRequestException('hospitalId query parameter is required for hospital staff.');
    }
    return this.interoperabilityService.getHospitalIdentityLinks(hospitalId);
  }

  @ApiOperation({ summary: 'Create identity link candidate (M11.4+)', description: 'Creates an identity link candidate.' })
  @Post('identity/links')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF)
  createIdentityLinkCandidate(
    @Body()
    body: {
      hospitalId: string;
      internalPatientId: string;
      externalSystem: string;
      externalId: string;
      confidence?: string;
      signals?: string[];
    },
    @Req() req: any,
  ) {
    return this.interoperabilityService.createIdentityLinkCandidate(
      body.hospitalId,
      body.internalPatientId,
      body.externalSystem,
      body.externalId,
      body.confidence || 'HIGH',
      body.signals || [],
      req.user.userId,
    );
  }

  @ApiOperation({ summary: 'Verify identity link by hospital staff (M11.4+)', description: 'Verifies an identity link candidate.' })
  @Post('identity/links/:id/verify')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  verifyIdentityLink(
    @Param('id') linkId: string,
    @Body() body: { hospitalId: string },
    @Req() req: any,
  ) {
    return this.interoperabilityService.verifyIdentityLink(
      body.hospitalId,
      linkId,
      req.user.userId,
      req.user.role,
    );
  }

  @ApiOperation({ summary: 'Confirm identity link by patient (M11.4+)', description: 'Allows patient to confirm an identity link request.' })
  @Post('identity/links/:id/confirm')
  @Roles(UserRole.PATIENT)
  confirmIdentityLinkByPatient(
    @Param('id') linkId: string,
    @Req() req: any,
  ) {
    return this.interoperabilityService.confirmIdentityLinkByPatient(req.user.userId, linkId);
  }

  @ApiOperation({ summary: 'Reject identity link (M11.4+)', description: 'Rejects an identity link request.' })
  @Post('identity/links/:id/reject')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.PATIENT)
  rejectIdentityLink(
    @Param('id') linkId: string,
    @Body() body: { hospitalId?: string; reason?: string },
    @Req() req: any,
  ) {
    const ownerId = req.user.role === UserRole.PATIENT ? req.user.userId : body.hospitalId || req.user.userId;
    return this.interoperabilityService.rejectIdentityLink(
      ownerId,
      linkId,
      body.reason || 'Rejected',
      req.user.userId,
    );
  }

  @ApiOperation({ summary: 'Confirm identity match (Legacy M11.4+)', description: 'Confirms a patient identity association with an external system.' })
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

  // =====================================================================
  // External Consent Management (M11.3+)
  // =====================================================================

  @ApiOperation({ summary: 'Get patient external consents (M11.3+)', description: 'Returns all external consents for a patient.' })
  @Get('consents')
  @Roles(UserRole.PATIENT)
  getPatientExternalConsents(@Query('patientId') patientId: string, @Req() req: any) {
    return this.interoperabilityService.getPatientExternalConsents(req.user.userId, patientId);
  }

  @ApiOperation({ summary: 'Grant external consent (M11.3+)', description: 'Grants scoped consent for an external organization to access patient data.' })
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
    return this.interoperabilityService.grantExternalConsent(req.user.userId, {
      patientId: body.patientId,
      externalOrganizationId: body.externalOrganizationId,
      grantedScopes: body.grantedScopes,
      purpose: body.purpose,
      durationDays: body.durationDays || 30,
    });
  }

  @ApiOperation({ summary: 'Revoke external consent (M11.3+)', description: 'Immediately revokes an external consent. Access is terminated server-side.' })
  @Delete('consents/:id')
  @Roles(UserRole.PATIENT)
  revokeExternalConsent(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.interoperabilityService.revokeExternalConsent(req.user.userId, id);
  }

  // =====================================================================
  // Analytics
  // =====================================================================

  @ApiOperation({ summary: 'Get pilot analytics', description: 'Returns operational analytics for the interoperability pilot.' })
  @Get('analytics')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  getPilotAnalytics() {
    return this.interoperabilityService.getPilotAnalytics();
  }

  // =====================================================================
  // M17 — CONTROLLED PILOT ACTIVATION & FIRST-PATIENT GATE
  // =====================================================================

  @ApiOperation({ summary: 'Evaluate First-Patient Gate (M17)', description: 'Authoritative server-side gate evaluation of human approvals and technical safeguards.' })
  @Get('pilot/first-patient-gate')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  evaluateFirstPatientGate(@Query('hospitalId') hospitalId: string, @Req() req: any) {
    return this.gateService.evaluateFirstPatientGate(hospitalId || 'default-hospital-1', req.user?.userId);
  }

  @ApiOperation({ summary: 'Record external approval gate status (M17/M18)', description: 'Records executive, legal, DPO, clinical, or DBA approval in register.' })
  @Post('pilot/approvals')
  @Roles(UserRole.HOSPITAL_ADMIN)
  recordApprovalGate(@Body() body: RecordApprovalDto, @Req() req: any) {
    const actorHospitalId = req.user?.staff?.hospitalId || req.user?.hospitalId;
    return this.gateService.recordApproval(
      body.hospitalId,
      body,
      req.user?.userId,
      req.user?.role || 'HOSPITAL_ADMIN',
      actorHospitalId,
    );
  }

  @ApiOperation({ summary: 'Get approval register for hospital (M17/M18)', description: 'Returns approval register records.' })
  @Get('pilot/approvals')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  getApprovalRegister(@Query('hospitalId') hospitalId: string) {
    return this.gateService.getInitialApprovalRegister(hospitalId || 'default-hospital-1');
  }

  @ApiOperation({ summary: 'Formally request controlled pilot activation (M17/M18)', description: 'Re-evaluates every gate and activates pilot if 100% verified.' })
  @Post('pilot/activate-first-patient')
  @Roles(UserRole.HOSPITAL_ADMIN)
  activateFirstPatient(@Body() body: ActivateFirstPatientDto, @Req() req: any) {
    return this.activationService.requestActivation(
      body.hospitalId,
      body.integrationId,
      req.user?.userId || 'admin-user',
      req.user?.role || 'HOSPITAL_ADMIN',
    );
  }

  @ApiOperation({ summary: 'Suspend controlled pilot (M18)', description: 'Safely suspends pilot integration activity.' })
  @Post('pilot/suspend')
  @Roles(UserRole.HOSPITAL_ADMIN)
  suspendPilot(@Body() body: DeactivatePilotDto, @Req() req: any) {
    return this.activationService.suspendPilot(
      body.hospitalId,
      body.integrationId,
      req.user?.userId || 'admin-user',
      req.user?.role || 'HOSPITAL_ADMIN',
      body.reason,
    );
  }

  @ApiOperation({ summary: 'Request pilot resumption (M18)', description: 'Re-evaluates First-Patient Gate before resuming active pilot status.' })
  @Post('pilot/resume')
  @Roles(UserRole.HOSPITAL_ADMIN)
  resumePilot(@Body() body: ActivateFirstPatientDto, @Req() req: any) {
    return this.activationService.requestResumption(
      body.hospitalId,
      body.integrationId,
      req.user?.userId || 'admin-user',
      req.user?.role || 'HOSPITAL_ADMIN',
    );
  }

  @ApiOperation({ summary: 'Deactivate / Rollback controlled pilot (M17/M18)', description: 'Safely deactivates pilot without deleting clinical or consent data.' })
  @Post('pilot/deactivate')
  @Roles(UserRole.HOSPITAL_ADMIN)
  deactivatePilot(@Body() body: DeactivatePilotDto, @Req() req: any) {
    return this.activationService.deactivatePilot(
      body.hospitalId,
      body.integrationId,
      req.user?.userId || 'admin-user',
      req.user?.role || 'HOSPITAL_ADMIN',
      body.reason,
    );
  }

  @ApiOperation({ summary: 'Get Controlled Pilot Status (M17/M18)', description: 'Returns overall pilot activation status, lifecycle state, and gate readiness breakdown.' })
  @Get('pilot/status')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  getPilotStatus(@Query('hospitalId') hospitalId: string) {
    return this.activationService.getPilotStatus(hospitalId || 'default-hospital-1');
  }

  @ApiOperation({ summary: 'Execute First-Patient Operational Workflow (M19)', description: 'Executes 16-point gate evaluation & safe first-patient operational workflow sequence.' })
  @Post('pilot/first-patient/execute')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF)
  executeFirstPatientWorkflow(
    @Body() body: { hospitalId: string; patientId: string; notes?: string },
    @Req() req: any,
  ) {
    return this.activationService.executeFirstPatientWorkflow(
      body.hospitalId,
      body.patientId,
      req.user?.userId || 'staff-user',
      req.user?.role || UserRole.HOSPITAL_ADMIN,
      body.notes,
    );
  }

  // =====================================================================
  // M20 — CONTROLLED PILOT EVALUATION & OPERATIONS
  // =====================================================================

  @ApiOperation({ summary: 'Get formal M20 pilot evaluation report & decision recommendation', description: 'Generates formal M20 evaluation report across 13 categories.' })
  @Get('pilot/evaluation')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  getEvaluationReport(@Query('hospitalId') hospitalId: string, @Req() req: any) {
    return this.evaluationService.generateEvaluationReport(hospitalId || 'default-hospital-1', req.user?.userId);
  }

  @ApiOperation({ summary: 'Submit pilot operational feedback (M20)', description: 'Submits non-sensitive operational feedback with PHI protection.' })
  @Post('pilot/feedback')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.PATIENT)
  submitPilotFeedback(
    @Body() body: { hospitalId: string; category: FeedbackCategory; rating: number; comments: string },
    @Req() req: any,
  ) {
    return this.feedbackService.submitFeedback(
      {
        hospitalId: body.hospitalId,
        category: body.category,
        rating: body.rating,
        comments: body.comments,
        role: req.user?.role || 'USER',
      },
      req.user?.userId || 'user-1',
    );
  }

  @ApiOperation({ summary: 'Get hospital pilot feedback entries (M20)', description: 'Returns non-sensitive feedback summary.' })
  @Get('pilot/feedback')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  getPilotFeedback(@Query('hospitalId') hospitalId: string) {
    return this.feedbackService.getHospitalFeedback(hospitalId || 'default-hospital-1');
  }

  @ApiOperation({ summary: 'Request pilot expansion (M20)', description: 'Requests formal expansion requiring human steering committee review.' })
  @Post('pilot/expand')
  @Roles(UserRole.HOSPITAL_ADMIN)
  requestExpansion(@Body() body: { hospitalId: string; integrationId: string; rationale: string }, @Req() req: any) {
    return this.evaluationService.requestExpansion(
      body.hospitalId,
      body.integrationId,
      req.user?.userId || 'admin-user',
      req.user?.role || UserRole.HOSPITAL_ADMIN,
      body.rationale,
    );
  }

  @ApiOperation({ summary: 'Execute controlled pilot closure (M20)', description: 'Executes controlled closure without deleting patient data or audit logs.' })
  @Post('pilot/close')
  @Roles(UserRole.HOSPITAL_ADMIN)
  closePilot(@Body() body: { hospitalId: string; integrationId: string; reason: string }, @Req() req: any) {
    return this.evaluationService.closePilot(
      body.hospitalId,
      body.integrationId,
      req.user?.userId || 'admin-user',
      req.user?.role || UserRole.HOSPITAL_ADMIN,
      body.reason,
    );
  }

  // =====================================================================
  // M21 — PILOT DECISION & CONTROLLED EXPANSION
  // =====================================================================

  @ApiOperation({ summary: 'Get pilot decision status & M20 evaluation evidence (M21)', description: 'Retrieves evaluation recommendation vs final human decision.' })
  @Get('pilot/decision')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  getPilotDecision(@Query('hospitalId') hospitalId: string, @Req() req: any) {
    return this.decisionService.getPilotDecisionStatus(
      hospitalId || 'default-hospital-1',
      req.user?.hospitalId,
      req.user?.role,
    );
  }

  @ApiOperation({ summary: 'Submit formal human pilot decision (M21)', description: 'Records explicit human decision (CONTINUE_APPROVED, PAUSE_APPROVED, EXPANSION_APPROVED, ROLLBACK_APPROVED, CLOSURE_APPROVED).' })
  @Post('pilot/decision/approve')
  @Roles(UserRole.HOSPITAL_ADMIN)
  submitDecision(@Body() dto: DecisionSubmitDto, @Req() req: any) {
    return this.decisionService.submitHumanDecision(
      dto,
      req.user?.userId || 'admin-user',
      req.user?.role || UserRole.HOSPITAL_ADMIN,
      req.user?.hospitalId,
    );
  }

  @ApiOperation({ summary: 'Promote pilot expansion level (M21)', description: 'Promotes pilot expansion level (LEVEL_0 through LEVEL_4) under verified safety gates.' })
  @Post('pilot/expansion/level')
  @Roles(UserRole.HOSPITAL_ADMIN)
  promoteExpansionLevel(@Body() dto: ExpansionLevelRequestDto, @Req() req: any) {
    return this.decisionService.promoteExpansionLevel(
      dto,
      req.user?.userId || 'admin-user',
      req.user?.role || UserRole.HOSPITAL_ADMIN,
      req.user?.hospitalId,
    );
  }

  // =====================================================================
  // M22 — PILOT CONTINUATION READINESS & GOVERNANCE CLOSURE
  // =====================================================================

  @ApiOperation({ summary: 'Get pilot continuation readiness & 12-category evidence completeness (M22)', description: 'Evaluates evidence completeness across 12 categories and returns readiness state.' })
  @Get('pilot/continuation/readiness')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  getContinuationReadiness(@Query('hospitalId') hospitalId: string, @Req() req: any) {
    return this.continuationService.getContinuationReadiness(
      hospitalId || 'default-hospital-1',
      req.user?.hospitalId,
      req.user?.role,
    );
  }

  @ApiOperation({ summary: 'Execute controlled pilot governance closure (M22)', description: 'Executes controlled pilot closure under authorized human decision while preserving records.' })
  @Post('pilot/continuation/closure')
  @Roles(UserRole.HOSPITAL_ADMIN)
  executeGovernanceClosure(@Body() body: { hospitalId: string; reason: string }, @Req() req: any) {
    return this.continuationService.closePilotGovernance(
      body.hospitalId,
      body.reason,
      req.user?.userId || 'admin-user',
      req.user?.role || UserRole.HOSPITAL_ADMIN,
      req.user?.hospitalId,
    );
  }

  // =====================================================================
  // M23 — CONTROLLED PILOT ACTIVATION & FIRST-PATIENT READINESS
  // =====================================================================

  @ApiOperation({ summary: 'Get M23 controlled pilot activation readiness status', description: 'Evaluates readiness for controlled pilot activation (PILOT ACTIVATION BLOCKED vs READY_FOR_ACTIVATION).' })
  @Get('pilot/activation/readiness')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  getM23ActivationReadiness(@Query('hospitalId') hospitalId: string, @Req() req: any) {
    return this.activationService.getM23ActivationReadiness(
      hospitalId || 'default-hospital-1',
      req.user?.hospitalId,
      req.user?.role,
    );
  }

  @ApiOperation({ summary: 'Evaluate first-patient pre-enrollment safety transaction (M23)', description: 'Executes pre-enrollment safety transaction checking pilot state, identity link, dynamic consent, and RBAC authorization.' })
  @Post('pilot/patient/pre-enrollment-check')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF)
  evaluatePreEnrollmentSafety(
    @Body()
    body: {
      hospitalId: string;
      patientId: string;
      identityConfidence?: number;
      isAmbiguousIdentity?: boolean;
      consentStatus?: 'ACTIVE' | 'EXPIRED' | 'REVOKED' | 'MISSING';
    },
    @Req() req: any,
  ) {
    return this.activationService.evaluatePreEnrollmentSafety(
      body.hospitalId,
      body.patientId,
      req.user?.userId || 'staff-user',
      req.user?.role || UserRole.DOCTOR,
      {
        identityConfidence: body.identityConfidence,
        isAmbiguousIdentity: body.isAmbiguousIdentity,
        consentStatus: body.consentStatus,
        userHospitalId: req.user?.hospitalId,
      },
    );
  }

  @ApiOperation({ summary: 'Get M23 pilot operational & safety metrics (M23)', description: 'Exposes PHI-sanitized telemetry counters for activation, enrollment, identity, consent, and incident events.' })
  @Get('pilot/metrics')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  getM23PilotMetrics(@Query('hospitalId') hospitalId: string) {
    return this.activationService.getPilotMetrics(hospitalId || 'default-hospital-1');
  }

  // =====================================================================
  // M24 — CONTROLLED PILOT OPERATIONS & EVIDENCE CAPTURE
  // =====================================================================

  @ApiOperation({ summary: 'Get pilot operating window & status (M24)', description: 'Returns planned start/end dates, expansion level, and operational status.' })
  @Get('pilot/operations/window')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  getPilotWindow(@Query('hospitalId') hospitalId: string, @Req() req: any) {
    return this.operationsService.getPilotWindow(
      hospitalId || 'default-hospital-1',
      req.user?.hospitalId,
      req.user?.role,
    );
  }

  @ApiOperation({ summary: 'Execute safe daily pilot health check (M24)', description: 'Returns daily health state (HEALTHY, DEGRADED, BLOCKED, CRITICAL) without exposing PHI.' })
  @Get('pilot/operations/health')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  executeDailyHealthCheck(@Query('hospitalId') hospitalId: string, @Req() req: any) {
    return this.operationsService.executeDailyHealthCheck(
      hospitalId || 'default-hospital-1',
      req.user?.hospitalId,
      req.user?.role,
    );
  }

  @ApiOperation({ summary: 'Generate structured pilot evidence package (M24)', description: 'Returns evidence items clearly labeled VERIFIED, UNVERIFIED, or SYNTHETIC.' })
  @Get('pilot/operations/evidence-package')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  generateEvidencePackage(@Query('hospitalId') hospitalId: string, @Req() req: any) {
    return this.operationsService.generateEvidencePackage(
      hospitalId || 'default-hospital-1',
      req.user?.hospitalId,
      req.user?.role,
    );
  }

  @ApiOperation({ summary: 'List hospital pilot incidents (M24)', description: 'Retrieves tenant-isolated P1-P4 incidents.' })
  @Get('pilot/incidents')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  getIncidents(@Query('hospitalId') hospitalId: string) {
    return this.operationsService.getHospitalIncidents(hospitalId || 'default-hospital-1');
  }

  @ApiOperation({ summary: 'Report a pilot operational incident (M24)', description: 'Logs a new tenant-scoped incident with zero PHI.' })
  @Post('pilot/incidents')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  reportIncident(
    @Body()
    body: {
      hospitalId: string;
      severity: 'P1' | 'P2' | 'P3' | 'P4';
      category: 'SECURITY' | 'PRIVACY' | 'IDENTITY' | 'INTEGRATION' | 'SYSTEM';
      summary: string;
      responsibleTeam?: string;
    },
    @Req() req: any,
  ) {
    return this.operationsService.reportIncident(
      body,
      req.user?.userId || 'user-1',
      req.user?.role || UserRole.HOSPITAL_ADMIN,
      req.user?.hospitalId,
    );
  }

  @ApiOperation({ summary: 'Update incident status (M24)', description: 'Updates incident to ACKNOWLEDGED or RESOLVED.' })
  @Patch('pilot/incidents/:id/status')
  @Roles(UserRole.HOSPITAL_ADMIN)
  updateIncidentStatus(
    @Param('id') id: string,
    @Body() body: { hospitalId: string; status: 'ACKNOWLEDGED' | 'RESOLVED' },
    @Req() req: any,
  ) {
    return this.operationsService.updateIncidentStatus(
      id,
      body.hospitalId,
      body.status,
      req.user?.userId || 'admin-user',
      req.user?.role || UserRole.HOSPITAL_ADMIN,
      req.user?.hospitalId,
    );
  }
}
