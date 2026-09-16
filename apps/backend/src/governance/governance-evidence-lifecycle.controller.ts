import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Headers,
} from '@nestjs/common';
import { GovernanceEvidenceLifecycleService } from './governance-evidence-lifecycle.service';

@Controller('api/v1/governance-evidence')
export class GovernanceEvidenceLifecycleController {
  constructor(private readonly evidenceService: GovernanceEvidenceLifecycleService) {}

  @Get('overview')
  async getOverview(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    return this.evidenceService.getOverview(hid, role);
  }

  @Get('items')
  async getItems(
    @Query('hospitalId') hospitalId: string,
    @Query('category') category?: string,
    @Query('gate') gate?: string,
    @Query('status') status?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    return this.evidenceService.getItems(hid, role, category, gate, status);
  }

  @Get('items/:id')
  async getItemById(
    @Param('id') id: string,
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    return this.evidenceService.getItemById(hid, id, role);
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
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = body.hospitalId || 'hospital-1';
    const uid = userId || 'user-admin-1';
    const urole = role || 'HOSPITAL_ADMIN';
    return this.evidenceService.createItem(hid, body, uid, urole);
  }

  @Post('items/:id/version')
  async addVersion(
    @Param('id') id: string,
    @Body() body: { hospitalId?: string; description: string; storageReference?: string },
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = body.hospitalId || 'hospital-1';
    const uid = userId || 'user-admin-1';
    const urole = role || 'HOSPITAL_ADMIN';
    return this.evidenceService.addVersion(hid, id, body, uid, urole);
  }

  @Post('items/:id/verify')
  async verifyItem(
    @Param('id') id: string,
    @Body() body: { hospitalId?: string; rationale?: string },
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = body.hospitalId || 'hospital-1';
    const uid = userId || 'user-verifier-1';
    const urole = role || 'HOSPITAL_ADMIN';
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
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = body.hospitalId || 'hospital-1';
    const uid = userId || 'user-requester-1';
    const urole = role || 'HOSPITAL_ADMIN';
    return this.evidenceService.createRequest(hid, body, uid, urole);
  }

  @Get('packages')
  async getPackages(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    return this.evidenceService.getPackages(hid, role);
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
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = body.hospitalId || 'hospital-1';
    const uid = userId || 'user-builder-1';
    const urole = role || 'HOSPITAL_ADMIN';
    return this.evidenceService.createPackage(hid, body, uid, urole);
  }

  @Post('packages/:id/finalize')
  async finalizePackage(
    @Param('id') id: string,
    @Body() body: { hospitalId?: string },
    @Headers('x-user-id') userId?: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = body.hospitalId || 'hospital-1';
    const uid = userId || 'user-finalizer-1';
    const urole = role || 'HOSPITAL_ADMIN';
    return this.evidenceService.finalizePackage(hid, id, uid, urole);
  }

  @Get('gates')
  async getFiveGateMatrix(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    return this.evidenceService.getFiveGateMatrix(hid, role);
  }

  @Get('ai-summary')
  async getAiSummary(
    @Query('hospitalId') hospitalId: string,
    @Headers('x-user-role') role?: string,
  ) {
    const hid = hospitalId || 'hospital-1';
    return this.evidenceService.getAiSummary(hid, role);
  }
}
