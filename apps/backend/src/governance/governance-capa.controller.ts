import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  Headers,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import {
  GovernanceCapaService,
  ProposeCapaDto,
  CapaStatus,
  CapaType,
  CapaPriority,
  EffectivenessOutcome,
} from './governance-capa.service';

@Controller('v1/governance-capa')
export class GovernanceCapaController {
  constructor(private readonly capaService: GovernanceCapaService) {}

  private extractHeaders(headers: Record<string, string>) {
    const userId = headers['x-user-id'] || headers['x-reviewer-id'] || 'SYSTEM';
    const role = headers['x-user-role'] || headers['x-reviewer-role'] || 'SYSTEM_ADMIN';
    const hospitalId = headers['x-hospital-id'] || 'hospital-1';

    if (role === 'PATIENT' || role === 'CAREGIVER') {
      throw new ForbiddenException('Patients and caregivers cannot access governance CAPA management');
    }

    return { userId, role, hospitalId };
  }

  @Get('overview')
  async getOverview(
    @Query('hospitalId') queryHospId: string,
    @Headers() headers: Record<string, string>,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(headers);
    const targetHosp = queryHospId || hospitalId;
    return this.capaService.getOverview(targetHosp, userId, role, hospitalId);
  }

  @Get('metrics')
  async getMetrics(
    @Query('hospitalId') queryHospId: string,
    @Headers() headers: Record<string, string>,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(headers);
    const targetHosp = queryHospId || hospitalId;
    const overview = await this.capaService.getOverview(targetHosp, userId, role, hospitalId);
    return overview.metrics;
  }

  @Get('gates')
  async getGateMatrix(
    @Query('hospitalId') queryHospId: string,
    @Headers() headers: Record<string, string>,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(headers);
    const targetHosp = queryHospId || hospitalId;
    return this.capaService.getGateMatrix(targetHosp, userId, role, hospitalId);
  }

  @Get('recurring-patterns')
  async getRecurringPatterns(
    @Query('hospitalId') queryHospId: string,
    @Headers() headers: Record<string, string>,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(headers);
    const targetHosp = queryHospId || hospitalId;
    return this.capaService.getRecurringPatterns(targetHosp, userId, role, hospitalId);
  }

  @Get('ai-summary')
  async getAiSummary(
    @Query('hospitalId') queryHospId: string,
    @Headers() headers: Record<string, string>,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(headers);
    const targetHosp = queryHospId || hospitalId;
    return this.capaService.getAiSummary(targetHosp, userId, role, hospitalId);
  }

  @Get()
  async getCapas(
    @Query('hospitalId') queryHospId: string,
    @Query('gate') gate: string,
    @Query('status') status: CapaStatus,
    @Query('type') type: CapaType,
    @Headers() headers: Record<string, string>,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(headers);
    const targetHosp = queryHospId || hospitalId;
    return this.capaService.getCapas(targetHosp, gate, status, type, userId, role, hospitalId);
  }

  @Get(':id')
  async getCapaById(
    @Param('id') id: string,
    @Query('hospitalId') queryHospId: string,
    @Headers() headers: Record<string, string>,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(headers);
    const targetHosp = queryHospId || hospitalId;
    return this.capaService.getCapaById(id, targetHosp, userId, role, hospitalId);
  }

  @Post()
  async proposeCapa(
    @Body() dto: ProposeCapaDto,
    @Headers() headers: Record<string, string>,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(headers);
    const targetHosp = dto.hospitalId || hospitalId;
    return this.capaService.proposeCapa({ ...dto, hospitalId: targetHosp }, userId, role, hospitalId);
  }

  @Patch(':id/assign')
  async assignCapa(
    @Param('id') id: string,
    @Body() body: { ownerId: string; ownerRole: string; priority?: CapaPriority; dueAt?: string; hospitalId?: string },
    @Headers() headers: Record<string, string>,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(headers);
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
    @Headers() headers: Record<string, string>,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(headers);
    const targetHosp = queryHospId || hospitalId;
    return this.capaService.startCapa(id, targetHosp, userId, role, hospitalId);
  }

  @Post(':id/evidence')
  async submitEvidence(
    @Param('id') id: string,
    @Body() body: { evidenceDescription: string; evidenceReference: string; hospitalId?: string },
    @Headers() headers: Record<string, string>,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(headers);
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
    @Headers() headers: Record<string, string>,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(headers);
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
    @Headers() headers: Record<string, string>,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(headers);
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
    @Headers() headers: Record<string, string>,
  ) {
    const { userId, role, hospitalId } = this.extractHeaders(headers);
    const targetHosp = queryHospId || hospitalId;
    return this.capaService.closeCapa(id, targetHosp, userId, role, hospitalId);
  }
}
