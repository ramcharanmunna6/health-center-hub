import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Headers,
} from '@nestjs/common';
import { GovernanceReviewWorkspaceService } from './governance-review-workspace.service';

@Controller('api/v1/governance-review-workspace')
export class GovernanceReviewWorkspaceController {
  constructor(private readonly workspaceService: GovernanceReviewWorkspaceService) {}

  @Get('overview')
  async getOverview(
    @Query('hospitalId') hospitalId?: string,
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    const uid = userId || 'user-admin-1';
    return this.workspaceService.createOrGetWorkspace(hid, 'HOSPITAL', hid, uid, r);
  }

  @Get('gates')
  async getGatesWorkspace(
    @Query('hospitalId') hospitalId?: string,
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    const uid = userId || 'user-admin-1';
    return this.workspaceService.createOrGetWorkspace(hid, 'GATE', 'ALL', uid, r);
  }

  @Get('gates/:id')
  async getGateWorkspaceById(
    @Param('id') gateId: string,
    @Query('hospitalId') hospitalId?: string,
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    const uid = userId || 'user-admin-1';
    return this.workspaceService.createOrGetWorkspace(hid, 'GATE', gateId, uid, r);
  }

  @Get('controls/:id')
  async getControlWorkspace(
    @Param('id') controlId: string,
    @Query('hospitalId') hospitalId?: string,
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    const uid = userId || 'user-admin-1';
    return this.workspaceService.createOrGetWorkspace(hid, 'CONTROL', controlId, uid, r);
  }

  @Get('evidence/:id')
  async getEvidenceWorkspace(
    @Param('id') evidenceId: string,
    @Query('hospitalId') hospitalId?: string,
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    const uid = userId || 'user-admin-1';
    return this.workspaceService.createOrGetWorkspace(hid, 'EVIDENCE', evidenceId, uid, r);
  }

  @Get('ai-summary')
  async getAiSummary(
    @Query('hospitalId') hospitalId?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    return this.workspaceService.getAiWorkspaceSummary(hid, r);
  }

  @Post()
  async openWorkspace(
    @Body()
    body: {
      hospitalId?: string;
      subjectType: string;
      subjectId: string;
    },
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    const hid = body.hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    const uid = userId || 'user-admin-1';
    return this.workspaceService.createOrGetWorkspace(hid, body.subjectType, body.subjectId, uid, r);
  }

  @Post(':id/refresh')
  async refreshWorkspace(
    @Param('id') workspaceId: string,
    @Query('hospitalId') hospitalId?: string,
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    const uid = userId || 'user-admin-1';
    return this.workspaceService.refreshWorkspace(workspaceId, hid, uid, r);
  }

  @Post(':id/notes')
  async addReviewNote(
    @Param('id') workspaceId: string,
    @Body() body: { noteText: string; hospitalId?: string },
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    const hid = body.hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    const uid = userId || 'user-admin-1';
    return this.workspaceService.addReviewNote(workspaceId, hid, body.noteText, uid, r);
  }

  @Post(':id/evidence-request')
  async createEvidenceRequest(
    @Param('id') workspaceId: string,
    @Body()
    body: {
      subjectType: string;
      subjectId: string;
      requirementCategory: string;
      rationale: string;
      requestedFromId?: string;
      requestedFromRole?: string;
      dueAt?: string;
      hospitalId?: string;
    },
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    const hid = body.hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    const uid = userId || 'user-admin-1';
    return this.workspaceService.createEvidenceRequest(workspaceId, hid, body, uid, r);
  }

  @Post(':id/mark-reviewed')
  async markItemReviewed(
    @Param('id') workspaceId: string,
    @Body() body: { entityType: string; entityId: string; hospitalId?: string },
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    const hid = body.hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    const uid = userId || 'user-admin-1';
    return this.workspaceService.markItemReviewed(
      workspaceId,
      hid,
      body.entityType,
      body.entityId,
      uid,
      r,
    );
  }

  @Post(':id/decision-handoff')
  async initiateDecisionHandoff(
    @Param('id') workspaceId: string,
    @Body() body: { gateId: string; hospitalId?: string },
    @Headers('x-user-role') role?: string,
    @Headers('x-user-id') userId?: string,
  ) {
    const hid = body.hospitalId || 'hospital-1';
    const r = role || 'HOSPITAL_ADMIN';
    const uid = userId || 'user-admin-1';
    return this.workspaceService.initiateDecisionHandoff(workspaceId, hid, body.gateId, uid, r);
  }
}
