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
import { GovernanceTraceGraphService } from './governance-trace-graph.service';

@ApiTags('Governance Trace Graph')
@Controller('v1/governance-trace')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class GovernanceTraceGraphController {
  constructor(private readonly traceService: GovernanceTraceGraphService) {}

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
    return this.traceService.buildTraceGraph(hid, 'HOSPITAL', hid, uid, r);
  }

  @Get('gates')
  async getGatesTrace(
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.traceService.buildTraceGraph(hid, 'GATE', 'ALL', uid, r);
  }

  @Get('gates/:id')
  async getGateTraceById(
    @Param('id') gateId: string,
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.traceService.buildTraceGraph(hid, 'GATE', gateId, uid, r);
  }

  @Get('controls/:id')
  async getControlTrace(
    @Param('id') controlId: string,
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.traceService.buildTraceGraph(hid, 'CONTROL', controlId, uid, r);
  }

  @Get('evidence/:id')
  async getEvidenceTrace(
    @Param('id') evidenceId: string,
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.traceService.buildTraceGraph(hid, 'EVIDENCE', evidenceId, uid, r);
  }

  @Get('incidents/:id')
  async getIncidentTrace(
    @Param('id') incidentId: string,
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.traceService.buildTraceGraph(hid, 'INCIDENT', incidentId, uid, r);
  }

  @Get('capas/:id')
  async getCapaTrace(
    @Param('id') capaId: string,
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.traceService.buildTraceGraph(hid, 'CAPA', capaId, uid, r);
  }

  @Get('assurance/:id')
  async getControlAssuranceExplanation(
    @Param('id') controlId: string,
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.traceService.explainControlAssurance(hid, controlId, r);
  }

  @Get('broken-links')
  async getBrokenTraceabilityReport(
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.traceService.getBrokenTraceabilityReport(hid, r);
  }

  @Get('audit/:entityType/:entityId')
  async getAuditTrailReconstruction(
    @Param('entityType') entityType: string,
    @Param('entityId') entityId: string,
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.traceService.getAuditTrailReconstruction(hid, entityType, entityId, r);
  }

  @Get('lineage/:entityType/:entityId')
  async getEvidenceLineage(
    @Param('entityType') entityType: string,
    @Param('entityId') entityId: string,
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.traceService.getEvidenceLineage(hid, entityId, r);
  }

  @Post('snapshot')
  async createSnapshot(
    @Body()
    body: {
      hospitalId?: string;
      rootType: string;
      rootId: string;
    },
    @Request() req?: any,
    role?: string,
    userId?: string,
  ) {
    const hid = body.hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const uid = req?.user?.id || (typeof req === 'string' ? role : userId) || 'user-admin-1';
    return this.traceService.buildTraceGraph(hid, body.rootType, body.rootId, uid, r);
  }

  @Post('verify/:id')
  async verifySnapshot(
    @Param('id') snapshotId: string,
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.traceService.verifySnapshotChecksum(hid, snapshotId, r);
  }

  @Get('ai-summary')
  async getAiSummary(
    @Query('hospitalId') hospitalId?: string,
    @Request() req?: any,
    role?: string,
  ) {
    const r = req?.user?.role || (typeof req === 'string' ? req : role) || 'HOSPITAL_ADMIN';
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.traceService.getAiTraceabilitySummary(hid, r);
  }
}
