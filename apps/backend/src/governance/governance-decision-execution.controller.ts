import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Headers,
} from '@nestjs/common';
import { GovernanceDecisionExecutionService } from './governance-decision-execution.service';

@Controller('api/v1/governance-decision-execution')
export class GovernanceDecisionExecutionController {
  constructor(
    private readonly executionService: GovernanceDecisionExecutionService,
  ) {}

  @Get('overview')
  async getOverview(
    @Query('hospitalId') hospitalId?: string,
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    const uid = userId || 'user-admin-1';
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
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    const uid = userId || 'user-admin-1';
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
    @Headers('x-user-role') role?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    return this.executionService.getAiExecutionSummary(hid, r);
  }

  @Get(':id')
  async getContextById(
    @Param('id') contextId: string,
    @Query('hospitalId') hospitalId?: string,
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    const uid = userId || 'user-admin-1';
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
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    const hid = body.hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    const uid = userId || 'user-admin-1';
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
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    const uid = userId || 'user-admin-1';
    return this.executionService.runDecisionPrecheck(contextId, hid, uid, r);
  }

  @Post(':id/revalidate')
  async revalidateContext(
    @Param('id') contextId: string,
    @Query('hospitalId') hospitalId?: string,
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    const uid = userId || 'user-admin-1';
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
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    const hid = body.hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    const uid = userId || 'user-admin-1';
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
    @Headers('x-user-role') role?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    return this.executionService.getExecutionAuditTrail(contextId, hid, r);
  }

  @Get(':id/result')
  async getResult(
    @Param('id') contextId: string,
    @Query('hospitalId') hospitalId?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    return this.executionService.getExecutionAuditTrail(contextId, hid, r);
  }
}
