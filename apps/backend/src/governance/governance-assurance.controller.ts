import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Headers,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { GovernanceAssuranceService } from './governance-assurance.service';

@Controller('api/v1/governance-assurance')
export class GovernanceAssuranceController {
  constructor(private readonly assuranceService: GovernanceAssuranceService) {}

  @Get('overview')
  async getOverview(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    return this.assuranceService.getAssuranceOverview(hid, role);
  }

  @Get('controls')
  async getControls(
    @Query('hospitalId') hospitalId: string,
    @Query('category') category?: string,
    @Query('gate') gate?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    return this.assuranceService.getControls(hid, role, category, gate);
  }

  @Get('controls/:id')
  async getControlById(
    @Param('id') id: string,
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    return this.assuranceService.getControlById(hid, id, role);
  }

  @Post('controls')
  async createControl(
    @Body()
    body: {
      hospitalId?: string;
      code: string;
      name: string;
      description: string;
      category: string;
      owner?: string;
      gate?: string;
      criticality?: string;
      targetMaturity?: string;
      reviewIntervalDays?: number;
    },
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = body.hospitalId || 'hospital-1';
    const uid = userId || 'user-admin-1';
    return this.assuranceService.createControl(hid, body, uid, role);
  }

  @Post('controls/:id/review')
  async reviewControl(
    @Param('id') id: string,
    @Body()
    body: {
      hospitalId?: string;
      reviewDecision: string;
      assignedMaturity?: string;
      notes: string;
    },
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = body.hospitalId || 'hospital-1';
    const uid = userId || 'user-auditor-1';
    const urole = role || 'HOSPITAL_ADMIN';
    return this.assuranceService.reviewControl(hid, id, body, uid, urole);
  }

  @Get('gaps')
  async getGaps(
    @Query('hospitalId') hospitalId: string,
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    return this.assuranceService.getAssuranceGaps(hid, role, status, category);
  }

  @Post('gaps/detect')
  async detectGaps(
    @Body() body: { hospitalId?: string },
    @Headers('x-user-role') role?: string,
  ) {
    const hid = body.hospitalId || 'hospital-1';
    return this.assuranceService.detectAssuranceGaps(hid, role);
  }

  @Post('gaps/:id/acknowledge')
  async acknowledgeGap(
    @Param('id') id: string,
    @Body() body: { hospitalId?: string },
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = body.hospitalId || 'hospital-1';
    const uid = userId || 'user-staff-1';
    const urole = role || 'HOSPITAL_STAFF';
    return this.assuranceService.acknowledgeGap(hid, id, uid, urole);
  }

  @Post('gaps/:id/assign')
  async assignGap(
    @Param('id') id: string,
    @Body() body: { hospitalId?: string; assignToId: string; assignRole: string },
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = body.hospitalId || 'hospital-1';
    const uid = userId || 'user-admin-1';
    const urole = role || 'HOSPITAL_ADMIN';
    return this.assuranceService.assignGap(hid, id, body.assignToId, body.assignRole, uid, urole);
  }

  @Post('gaps/:id/review')
  async reviewGap(
    @Param('id') id: string,
    @Body() body: { hospitalId?: string; decision: string; rationale: string },
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = body.hospitalId || 'hospital-1';
    const uid = userId || 'user-reviewer-1';
    const urole = role || 'HOSPITAL_ADMIN';
    return this.assuranceService.reviewGap(hid, id, body, uid, urole);
  }

  @Post('gaps/:id/resolve')
  async resolveGap(
    @Param('id') id: string,
    @Body() body: { hospitalId?: string; notes: string },
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = body.hospitalId || 'hospital-1';
    const uid = userId || 'user-verifier-1';
    const urole = role || 'HOSPITAL_ADMIN';
    return this.assuranceService.resolveGap(hid, id, body.notes, uid, urole);
  }

  @Get('gates')
  async getFiveGateMatrix(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    return this.assuranceService.getFiveGateMatrix(hid, role);
  }

  @Get('trends')
  async getTrends(
    @Query('hospitalId') hospitalId: string,
    @Query('window') window?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    return this.assuranceService.getAssuranceTrends(hid, window || '30D', role);
  }

  @Get('ai-summary')
  async getAiSummary(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    return this.assuranceService.getAiSummary(hid, role);
  }
}
