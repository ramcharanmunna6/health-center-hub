import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  UseGuards,
  Request,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import {
  GovernanceCapaService,
  ProposeCapaDto,
  CapaStatus,
  CapaType,
  CapaPriority,
  EffectivenessOutcome,
} from './governance-capa.service';

@ApiTags('Governance CAPA')
@Controller('v1/governance-capa')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class GovernanceCapaController {
  constructor(private readonly capaService: GovernanceCapaService) {}

  private extractHeaders(req?: any, fallbackHeaders?: any) {
    if (req?.user) {
      const u = req.user;
      if (u.role === 'PATIENT' || u.role === 'CAREGIVER') {
        throw new ForbiddenException('Patients and caregivers cannot access governance CAPA management');
      }
      return {
        userId: u.id,
        role: u.role,
        hospitalId: u.doctor?.hospitalId || u.staff?.hospitalId || 'hospital-1',
      };
    }
    const headers = (fallbackHeaders && typeof fallbackHeaders === 'object') ? fallbackHeaders : req;
    const userId = headers?.['x-user-id'] || headers?.['x-reviewer-id'] || headers?.userId || 'SYSTEM';
    const role = headers?.['x-user-role'] || headers?.['x-reviewer-role'] || headers?.role || 'SYSTEM_ADMIN';
    const hospitalId = headers?.['x-hospital-id'] || headers?.hospitalId || 'hospital-1';

    if (role === 'PATIENT' || role === 'CAREGIVER') {
      throw new ForbiddenException('Patients and caregivers cannot access governance CAPA management');
    }

    return { userId, role, hospitalId };
  }

  @Get('overview')
  async getOverview(
    @Query('hospitalId') queryHospId: string,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    return this.capaService.getOverview(targetHosp, userId, role, hospitalId);
  }

  @Get('metrics')
  async getMetrics(
    @Query('hospitalId') queryHospId: string,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    const overview = await this.capaService.getOverview(targetHosp, userId, role, hospitalId);
    return overview.metrics;
  }

  @Get('gates')
  async getGateMatrix(
    @Query('hospitalId') queryHospId: string,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    return this.capaService.getGateMatrix(targetHosp, userId, role, hospitalId);
  }

  @Get('recurring-patterns')
  async getRecurringPatterns(
    @Query('hospitalId') queryHospId: string,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    return this.capaService.getRecurringPatterns(targetHosp, userId, role, hospitalId);
  }

  @Get('ai-summary')
  async getAiSummary(
    @Query('hospitalId') queryHospId: string,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    return this.capaService.getAiSummary(targetHosp, userId, role, hospitalId);
  }

  @Get()
  async getCapas(
    @Query('hospitalId') queryHospId: string,
    @Query('gate') gate: string,
    @Query('status') status: CapaStatus,
    @Query('type') type: CapaType,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    return this.capaService.getCapas(targetHosp, gate, status, type, userId, role, hospitalId);
  }

  @Get(':id')
  async getCapaById(
    @Param('id') id: string,
    @Query('hospitalId') queryHospId: string,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    return this.capaService.getCapaById(id, targetHosp, userId, role, hospitalId);
  }

  @Post()
  async proposeCapa(
    @Body() dto: ProposeCapaDto,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = dto.hospitalId || hospitalId;
    return this.capaService.proposeCapa({ ...dto, hospitalId: targetHosp }, userId, role, hospitalId);
  }

  @Patch(':id/assign')
  async assignCapa(
    @Param('id') id: string,
    @Body() body: { ownerId: string; ownerRole: string; priority?: CapaPriority; dueAt?: string; hospitalId?: string },
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = body.hospitalId || hospitalId;
    return this.capaService.assignCapa(
      id,
      targetHosp,
      body.ownerId,
      body.ownerRole,
      body.priority,
      body.dueAt,
      userId,
      role,
      hospitalId,
    );
  }

  @Patch(':id/start')
  async startCapa(
    @Param('id') id: string,
    @Query('hospitalId') queryHospId: string,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    return this.capaService.startCapa(id, targetHosp, userId, role, hospitalId);
  }

  @Post(':id/evidence')
  async submitEvidence(
    @Param('id') id: string,
    @Body() body: { evidenceDescription: string; evidenceReference: string; hospitalId?: string },
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = body.hospitalId || hospitalId;
    return this.capaService.submitEvidence(
      id,
      targetHosp,
      body.evidenceDescription,
      body.evidenceReference,
      userId,
      role,
      hospitalId,
    );
  }

  @Post(':id/verify')
  async verifyCapa(
    @Param('id') id: string,
    @Body() body: { decision: 'VERIFIED' | 'REJECTED'; verificationNotes: string; hospitalId?: string },
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = body.hospitalId || hospitalId;
    return this.capaService.verifyCapa(
      id,
      targetHosp,
      body.decision,
      body.verificationNotes,
      userId,
      role,
      hospitalId,
    );
  }

  @Post(':id/effectiveness')
  async reviewEffectiveness(
    @Param('id') id: string,
    @Body() body: { outcome: EffectivenessOutcome; rationale: string; hospitalId?: string },
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = body.hospitalId || hospitalId;
    return this.capaService.reviewEffectiveness(
      id,
      targetHosp,
      body.outcome,
      body.rationale,
      userId,
      role,
      hospitalId,
    );
  }

  @Post(':id/close')
  async closeCapa(
    @Param('id') id: string,
    @Query('hospitalId') queryHospId: string,
    @Request() req?: any,
    headers?: any,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(req, headers);
    const targetHosp = queryHospId || hospitalId;
    return this.capaService.closeCapa(id, targetHosp, userId, role, hospitalId);
  }
}
