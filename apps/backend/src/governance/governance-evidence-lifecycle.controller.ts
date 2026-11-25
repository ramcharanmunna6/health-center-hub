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
import { GovernanceEvidenceLifecycleService } from './governance-evidence-lifecycle.service';

@ApiTags('Governance Evidence')
@Controller('v1/governance-evidence')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class GovernanceEvidenceLifecycleController {
  constructor(private readonly evidenceService: GovernanceEvidenceLifecycleService) {}

  @Get('overview')
  async getOverview(
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role?: string,
  ) {
    const authRole = req?.user?.role || (typeof req === 'string' ? req : role);
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.evidenceService.getOverview(hid, authRole);
  }

  @Get('items')
  async getItems(
    @Query('hospitalId') hospitalId: string,
    @Query('category') category?: string,
    @Query('gate') gate?: string,
    @Query('status') status?: string,
    @Request() req?: any,
    role?: string,
  ) {
    const authRole = req?.user?.role || (typeof req === 'string' ? req : role);
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.evidenceService.getItems(hid, authRole, category, gate, status);
  }

  @Get('items/:id')
  async getItemById(
    @Param('id') id: string,
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role?: string,
  ) {
    const authRole = req?.user?.role || (typeof req === 'string' ? req : role);
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.evidenceService.getItemById(hid, id, authRole);
  }

  @Post('items')
  async createItem(
    @Body()
    body: {
      hospitalId?: string;
      evidenceCode: string;
      title: string;
      description: string;
      category: string;
      sourceType?: string;
      sourceReference?: string;
      gate?: string;
      validUntilDays?: number;
      controlIds?: string[];
    },
    @Request() req?: any,
    userId?: string,
    role?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'user-admin-1';
    const urole = req?.user?.role || (typeof req === 'string' ? userId : role) || 'HOSPITAL_ADMIN';
    const hid = body.hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.evidenceService.createItem(hid, body, uid, urole);
  }

  @Post('items/:id/version')
  async addVersion(
    @Param('id') id: string,
    @Body() body: { hospitalId?: string; description: string; storageReference?: string },
    @Request() req?: any,
    userId?: string,
    role?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'user-admin-1';
    const urole = req?.user?.role || (typeof req === 'string' ? userId : role) || 'HOSPITAL_ADMIN';
    const hid = body.hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.evidenceService.addVersion(hid, id, body, uid, urole);
  }

  @Post('items/:id/verify')
  async verifyItem(
    @Param('id') id: string,
    @Body() body: { hospitalId?: string; rationale?: string },
    @Request() req?: any,
    userId?: string,
    role?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'user-verifier-1';
    const urole = req?.user?.role || (typeof req === 'string' ? userId : role) || 'HOSPITAL_ADMIN';
    const hid = body.hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.evidenceService.verifyItem(hid, id, uid, urole, body.rationale || 'Audit verification');
  }

  @Post('requests')
  async createRequest(
    @Body()
    body: {
      hospitalId?: string;
      gate?: string;
      requirementCategory: string;
      requestedFromId?: string;
      requestedFromRole?: string;
      dueDays?: number;
      rationale: string;
    },
    @Request() req?: any,
    userId?: string,
    role?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'user-requester-1';
    const urole = req?.user?.role || (typeof req === 'string' ? userId : role) || 'HOSPITAL_ADMIN';
    const hid = body.hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.evidenceService.createRequest(hid, body, uid, urole);
  }

  @Get('packages')
  async getPackages(
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role?: string,
  ) {
    const authRole = req?.user?.role || (typeof req === 'string' ? req : role);
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.evidenceService.getPackages(hid, authRole);
  }

  @Post('packages')
  async createPackage(
    @Body()
    body: {
      hospitalId?: string;
      packageCode: string;
      title: string;
      gate?: string;
      evidenceIds?: string[];
    },
    @Request() req?: any,
    userId?: string,
    role?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'user-builder-1';
    const urole = req?.user?.role || (typeof req === 'string' ? userId : role) || 'HOSPITAL_ADMIN';
    const hid = body.hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.evidenceService.createPackage(hid, body, uid, urole);
  }

  @Post('packages/:id/finalize')
  async finalizePackage(
    @Param('id') id: string,
    @Body() body: { hospitalId?: string },
    @Request() req?: any,
    userId?: string,
    role?: string,
  ) {
    const uid = req?.user?.id || (typeof req === 'string' ? req : userId) || 'user-finalizer-1';
    const urole = req?.user?.role || (typeof req === 'string' ? userId : role) || 'HOSPITAL_ADMIN';
    const hid = body.hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.evidenceService.finalizePackage(hid, id, uid, urole);
  }

  @Get('gates')
  async getFiveGateMatrix(
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role?: string,
  ) {
    const authRole = req?.user?.role || (typeof req === 'string' ? req : role);
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.evidenceService.getFiveGateMatrix(hid, authRole);
  }

  @Get('ai-summary')
  async getAiSummary(
    @Query('hospitalId') hospitalId: string,
    @Request() req?: any,
    role?: string,
  ) {
    const authRole = req?.user?.role || (typeof req === 'string' ? req : role);
    const hid = hospitalId || req?.user?.doctor?.hospitalId || req?.user?.staff?.hospitalId || 'hospital-1';
    return this.evidenceService.getAiSummary(hid, authRole);
  }
}
