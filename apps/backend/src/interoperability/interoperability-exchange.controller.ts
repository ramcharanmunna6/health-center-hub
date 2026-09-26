import {
  Controller,
  Get,
  Post,
  Query,
  Body,
  Param,
  Req,
  UseGuards,
  ValidationPipe,
  UsePipes,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';
import { InteroperabilityExchangeService } from './interoperability-exchange.service';
import {
  CreateExchangeRequestDto,
  ExchangeOverviewQueryDto,
  ExecuteExchangeDto,
  DuplicateCheckDto,
  AiExchangeExplanationDto,
  ExchangeDirection,
} from './dto/interoperability-exchange.dto';

@ApiTags('Interoperability Exchange')
@ApiBearerAuth()
@Controller('api/v1/interoperability-exchange')
@UseGuards(JwtAuthGuard, RolesGuard)
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
export class InteroperabilityExchangeController {
  constructor(private readonly exchangeService: InteroperabilityExchangeService) {}

  @ApiOperation({ summary: 'Get unified exchange monitoring overview (M54)' })
  @Get('overview')
  @Roles(UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.PATIENT)
  async getOverview(@Req() req: any, @Query() query: ExchangeOverviewQueryDto) {
    return this.exchangeService.getExchangeOverview(req.user, query.timeWindow);
  }

  @ApiOperation({ summary: 'List patient/hospital exchange requests (M54)' })
  @Get('requests')
  @Roles(UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.PATIENT, UserRole.CAREGIVER)
  async getExchangeRequests(
    @Req() req: any,
    @Query('patientId') patientId?: string,
    @Query('hospitalId') hospitalId?: string,
  ) {
    return this.exchangeService.getExchangeRequestsForUser(req.user, patientId, hospitalId);
  }

  @ApiOperation({ summary: 'Create unified exchange request (M54)' })
  @Post('requests')
  @Roles(UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.PATIENT)
  async createExchangeRequest(@Req() req: any, @Body() dto: CreateExchangeRequestDto) {
    return this.exchangeService.createExchangeRequest(req.user, dto);
  }

  @ApiOperation({ summary: 'Execute unified import exchange pipeline (M54)' })
  @Post('requests/:id/execute-import')
  @Roles(UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  async executeImportPipeline(@Req() req: any, @Param('id') id: string, @Body() dto: ExecuteExchangeDto) {
    return this.exchangeService.executeImportPipeline(req.user, id, dto.payload);
  }

  @ApiOperation({ summary: 'Execute unified export exchange pipeline with dynamic re-authorization (M54)' })
  @Post('requests/:id/execute-export')
  @Roles(UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  async executeExportPipeline(@Req() req: any, @Param('id') id: string) {
    return this.exchangeService.executeExportPipeline(req.user, id);
  }

  @ApiOperation({ summary: 'Safe bounded retry of failed exchange request (M54)' })
  @Post('requests/:id/retry')
  @Roles(UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  async retryExchangeRequest(
    @Req() req: any,
    @Param('id') id: string,
    @Query('direction') direction: ExchangeDirection,
  ) {
    return this.exchangeService.retryExchangeRequest(req.user, id, direction || ExchangeDirection.IMPORT);
  }

  @ApiOperation({ summary: 'Evaluate deterministic exchange readiness (M54)' })
  @Get('readiness')
  @Roles(UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  async evaluateExchangeReadiness(
    @Req() req: any,
    @Query('hospitalId') hospitalId: string,
    @Query('integrationId') integrationId?: string,
    @Query('patientId') patientId?: string,
  ) {
    return this.exchangeService.evaluateExchangeReadiness(req.user, hospitalId || 'hosp-001', integrationId, patientId);
  }

  @ApiOperation({ summary: 'Detect duplicate and conflict payloads (M54)' })
  @Post('duplicate-check')
  @Roles(UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  async detectDuplicatesAndConflicts(@Body() dto: DuplicateCheckDto) {
    return this.exchangeService.detectDuplicatesAndConflicts(dto.resourceType, dto.payload, dto.externalResourceId);
  }

  @ApiOperation({ summary: 'Get exchange provenance records with checksums (M54)' })
  @Get('provenance')
  @Roles(UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.PATIENT)
  async getExchangeProvenance(@Req() req: any, @Query('patientId') patientId?: string) {
    return this.exchangeService.getExchangeProvenance(req.user, patientId);
  }

  @ApiOperation({ summary: 'Get patient identity matching safety status (M54)' })
  @Get('identity-safety')
  @Roles(UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  async getIdentityMatchSafetyStatus(
    @Query('hospitalId') hospitalId: string,
    @Query('patientId') patientId: string,
  ) {
    return this.exchangeService.getIdentityMatchSafetyStatus(hospitalId || 'hosp-001', patientId);
  }

  @ApiOperation({ summary: 'Generate advisory AI exchange explanation (M54)' })
  @Post('ai-explanation')
  @Roles(UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR, UserRole.PATIENT)
  async generateAiExplanation(@Req() req: any, @Body() dto: AiExchangeExplanationDto) {
    return this.exchangeService.generateAiExplanation(req.user, dto.requestId, dto.question);
  }
}
