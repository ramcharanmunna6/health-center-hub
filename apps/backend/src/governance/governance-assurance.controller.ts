import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  ForbiddenException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { GovernanceAssuranceService } from './governance-assurance.service';

@ApiTags('Governance Assurance')
@Controller('v1/governance-assurance')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class GovernanceAssuranceController {
  constructor(private readonly assuranceService: GovernanceAssuranceService) {}

  @Get('overview')
  async getOverview(
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role?: string,
  ) {
    const authRole = req?.user?.role || (typeof req === 'string' ? req : role);
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.assuranceService.getAssuranceOverview(hid, authRole);
  }

  @Get('controls')
  async getControls(
    @Query('hospitalId') hospitalId: string,
    @Query('category') category?: string,
    @Query('gate') gate?: string,
    @Request() req?: any,
    role?: string,
  ) {
    const authRole = req?.user?.role || (typeof req === 'string' ? req : role);
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.assuranceService.getControls(hid, authRole, category, gate);
  }

  @Get('controls/:id')
  async getControlById(
    @Param('id') id: string,
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role?: string,
  ) {
    const authRole = req?.user?.role || (typeof req === 'string' ? req : role);
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.assuranceService.getControlById(hid, id, authRole);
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
    @Request() req?: any,
    userId?: string,
    role?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'user-admin-1';
    const urole = req?.user?.role || (typeof req === 'string' ? userId : role);
    const hid = body.hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.assuranceService.createControl(hid, body, uid, urole);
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
    @Request() req?: any,
    userId?: string,
    role?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'user-auditor-1';
    const urole = req?.user?.role || (typeof req === 'string' ? userId : role) || 'HOSPITAL_ADMIN';
    const hid = body.hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.assuranceService.reviewControl(hid, id, body, uid, urole);
  }

  @Get('gaps')
  async getGaps(
    @Query('hospitalId') hospitalId: string,
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Request() req?: any,
    role?: string,
  ) {
    const authRole = req?.user?.role || (typeof req === 'string' ? req : role);
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.assuranceService.getAssuranceGaps(hid, authRole, status, category);
  }

  @Post('gaps/detect')
  async detectGaps(
    @Body() body: { hospitalId?: string },
    @Request() req?: any,
    role?: string,
  ) {
    const authRole = req?.user?.role || (typeof req === 'string' ? req : role);
    const hid = body.hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.assuranceService.detectAssuranceGaps(hid, authRole);
  }

  @Post('gaps/:id/acknowledge')
  async acknowledgeGap(
    @Param('id') id: string,
    @Body() body: { hospitalId?: string },
    @Request() req?: any,
    userId?: string,
    role?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'user-staff-1';
    const urole = req?.user?.role || (typeof req === 'string' ? userId : role) || 'HOSPITAL_STAFF';
    const hid = body.hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.assuranceService.acknowledgeGap(hid, id, uid, urole);
  }

  @Post('gaps/:id/assign')
  async assignGap(
    @Param('id') id: string,
    @Body() body: { hospitalId?: string; assignToId: string; assignRole: string },
    @Request() req?: any,
    userId?: string,
    role?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'user-admin-1';
    const urole = req?.user?.role || (typeof req === 'string' ? userId : role) || 'HOSPITAL_ADMIN';
    const hid = body.hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.assuranceService.assignGap(hid, id, body.assignToId, body.assignRole, uid, urole);
  }

  @Post('gaps/:id/review')
  async reviewGap(
    @Param('id') id: string,
    @Body() body: { hospitalId?: string; decision: string; rationale: string },
    @Request() req?: any,
    userId?: string,
    role?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'user-reviewer-1';
    const urole = req?.user?.role || (typeof req === 'string' ? userId : role) || 'HOSPITAL_ADMIN';
    const hid = body.hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.assuranceService.reviewGap(hid, id, body, uid, urole);
  }

  @Post('gaps/:id/resolve')
  async resolveGap(
    @Param('id') id: string,
    @Body() body: { hospitalId?: string; notes: string },
    @Request() req?: any,
    userId?: string,
    role?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'user-verifier-1';
    const urole = req?.user?.role || (typeof req === 'string' ? userId : role) || 'HOSPITAL_ADMIN';
    const hid = body.hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.assuranceService.resolveGap(hid, id, body.notes, uid, urole);
  }

  @Get('gates')
  async getFiveGateMatrix(
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role?: string,
  ) {
    const authRole = req?.user?.role || (typeof req === 'string' ? req : role);
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.assuranceService.getFiveGateMatrix(hid, authRole);
  }

  @Get('trends')
  async getTrends(
    @Query('hospitalId') hospitalId: string,
    @Query('window') window?: string,
    @Request() req?: any,
    role?: string,
  ) {
    const authRole = req?.user?.role || (typeof req === 'string' ? req : role);
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.assuranceService.getAssuranceTrends(hid, window || '30D', authRole);
  }

  @Get('ai-summary')
  async getAiSummary(
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role?: string,
  ) {
    const authRole = req?.user?.role || (typeof req === 'string' ? req : role);
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.assuranceService.getAiSummary(hid, authRole);
  }
}
