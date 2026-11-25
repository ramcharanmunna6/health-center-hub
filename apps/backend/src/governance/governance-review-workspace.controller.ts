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
import { GovernanceReviewWorkspaceService } from './governance-review-workspace.service';

@ApiTags('Governance Review Workspace')
@Controller('v1/governance-review-workspace')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class GovernanceReviewWorkspaceController {
  constructor(private readonly workspaceService: GovernanceReviewWorkspaceService) {}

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
    return this.workspaceService.createOrGetWorkspace(hid, 'HOSPITAL', hid, uid, r);
  }

  @Get('gates')
  async getGatesWorkspace(
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.workspaceService.createOrGetWorkspace(hid, 'GATE', 'ALL', uid, r);
  }

  @Get('gates/:id')
  async getGateWorkspaceById(
    @Param('id') gateId: string,
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.workspaceService.createOrGetWorkspace(hid, 'GATE', gateId, uid, r);
  }

  @Get('controls/:id')
  async getControlWorkspace(
    @Param('id') controlId: string,
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.workspaceService.createOrGetWorkspace(hid, 'CONTROL', controlId, uid, r);
  }

  @Get('evidence/:id')
  async getEvidenceWorkspace(
    @Param('id') evidenceId: string,
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.workspaceService.createOrGetWorkspace(hid, 'EVIDENCE', evidenceId, uid, r);
  }

  @Get('ai-summary')
  async getAiSummary(
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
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
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = body.hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.workspaceService.createOrGetWorkspace(hid, body.subjectType, body.subjectId, uid, r);
  }

  @Post(':id/refresh')
  async refreshWorkspace(
    @Param('id') workspaceId: string,
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.workspaceService.refreshWorkspace(workspaceId, hid, uid, r);
  }

  @Post(':id/notes')
  async addReviewNote(
    @Param('id') workspaceId: string,
    @Body() body: { noteText: string; hospitalId?: string },
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = body.hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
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
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = body.hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.workspaceService.createEvidenceRequest(workspaceId, hid, body, uid, r);
  }

  @Post(':id/mark-reviewed')
  async markItemReviewed(
    @Param('id') workspaceId: string,
    @Body() body: { entityType: string; entityId: string; hospitalId?: string },
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = body.hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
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
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = body.hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.workspaceService.initiateDecisionHandoff(workspaceId, hid, body.gateId, uid, r);
  }
}
