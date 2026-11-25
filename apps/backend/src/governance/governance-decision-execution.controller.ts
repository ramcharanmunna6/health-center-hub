import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { GovernanceDecisionExecutionService } from './governance-decision-execution.service';

@ApiTags('Governance Decision Execution')
@Controller('v1/governance-decision-execution')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class GovernanceDecisionExecutionController {
  constructor(
    private readonly executionService: GovernanceDecisionExecutionService,
  ) {}

  @Get('overview')
  async getOverview(
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.executionService.createExecutionContext(
      hid,
      'EXECUTIVE_SPONSOR',
      `overview-${hid}`,
      uid,
      r,
    );
  }

  @Get('gates/:id')
  async getGateContext(
    @Param('id') gateId: string,
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.executionService.createExecutionContext(
      hid,
      gateId,
      `gate-${gateId}-${hid}`,
      uid,
      r,
    );
  }

  @Get('ai-summary')
  async getAiSummary(
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.executionService.getAiExecutionSummary(hid, r);
  }

  @Get(':id')
  async getContextById(
    @Param('id') contextId: string,
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.executionService.createExecutionContext(
      hid,
      'EXECUTIVE_SPONSOR',
      `id-${contextId}`,
      uid,
      r,
    );
  }

  @Post()
  async createContext(
    @Body()
    body: {
      hospitalId?: string;
      gateKey: string;
      idempotencyKey?: string;
      workspaceId?: string;
    },
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = body.hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.executionService.createExecutionContext(
      hid,
      body.gateKey,
      body.idempotencyKey || `idem-${Date.now()}`,
      uid,
      r,
      body.workspaceId,
    );
  }

  @Post(':id/precheck')
  async runPrecheck(
    @Param('id') contextId: string,
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.executionService.runDecisionPrecheck(contextId, hid, uid, r);
  }

  @Post(':id/revalidate')
  async revalidateContext(
    @Param('id') contextId: string,
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.executionService.revalidateContext(contextId, hid, uid, r);
  }

  @Post(':id/execute')
  async executeDecision(
    @Param('id') contextId: string,
    @Body()
    body: {
      hospitalId?: string;
      decisionType: 'APPROVE' | 'REJECT' | 'REQUEST_CHANGES';
      rationale?: string;
    },
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = body.hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.executionService.executeHumanDecision(
      contextId,
      hid,
      body.decisionType,
      body.rationale || '',
      uid,
      r,
    );
  }

  @Get(':id/audit')
  async getAuditTrail(
    @Param('id') contextId: string,
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.executionService.getExecutionAuditTrail(contextId, hid, r);
  }

  @Get(':id/result')
  async getResult(
    @Param('id') contextId: string,
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.executionService.getExecutionAuditTrail(contextId, hid, r);
  }
}
