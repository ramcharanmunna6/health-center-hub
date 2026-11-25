import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  UseGuards,
  Query,
  Request,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';
import {
  GovernanceReadinessService,
  M25EvidenceType,
} from './integrations/governance-readiness.service';

export class SubmitEvidenceDto {
  evidenceType: M25EvidenceType;
  safeDescription: string;
}

export class ApproveGateDto {
  evidenceRef: string;
  expiresAt?: string;
  safeNotes?: string;
}

export class RejectGateDto {
  reason: string;
}

@ApiTags('Governance Approval & Live Pilot Readiness (M25)')
@Controller('v1/governance')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class GovernanceController {
  constructor(private readonly governanceService: GovernanceReadinessService) {}

  private resolveActorHospitalId(user: any): string | undefined {
    const hospitalId = user?.hospitalId || user?.doctor?.hospitalId || user?.staff?.hospitalId;
    if (!hospitalId && user?.role !== 'SYSTEM_ADMIN') {
      throw new ForbiddenException('Authenticated user has no assigned hospital scope.');
    }
    return hospitalId;
  }

  @Get('gates')
  @Roles(UserRole.HOSPITAL_ADMIN, 'SYSTEM_ADMIN' as any, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF)
  @ApiOperation({ summary: 'Get all 5 M25 governance approval gates for a hospital' })
  @ApiQuery({ name: 'hospitalId', required: false, example: 'default-hospital-1' })
  async getGates(@Query('hospitalId') hospitalId: string = 'default-hospital-1', @Request() req: any) {
    const user = req.user;
    return this.governanceService.getGates(hospitalId, this.resolveActorHospitalId(user), user.role);
  }

  @Get('gates/:id')
  @Roles(UserRole.HOSPITAL_ADMIN, 'SYSTEM_ADMIN' as any, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF)
  @ApiOperation({ summary: 'Get a specific governance gate by ID' })
  async getGateById(@Param('id') id: string, @Query('hospitalId') hospitalId?: string, @Request() req?: any) {
    const user = req?.user;
    const actorHospitalId = this.resolveActorHospitalId(user);
    if (actorHospitalId && user?.role !== 'SYSTEM_ADMIN' && hospitalId && actorHospitalId !== hospitalId) {
      throw new ForbiddenException(`Cross-tenant governance access from ${actorHospitalId} to ${hospitalId} is strictly denied.`);
    }
    return this.governanceService.getGateById(id, actorHospitalId || hospitalId);
  }

  @Post('gates/:id/evidence')
  @Roles(UserRole.HOSPITAL_ADMIN, 'SYSTEM_ADMIN' as any)
  @ApiOperation({ summary: 'Submit safe evidence reference for a governance gate' })
  async submitEvidence(
    @Param('id') id: string,
    @Body() dto: SubmitEvidenceDto,
    @Query('hospitalId') hospitalId: string = 'default-hospital-1',
    @Request() req: any,
  ) {
    const user = req.user;
    return this.governanceService.submitEvidence(
      id,
      hospitalId,
      dto,
      user.userId || user.id,
      user.role,
      this.resolveActorHospitalId(user),
    );
  }

  @Post('gates/:id/approve')
  @Roles(UserRole.HOSPITAL_ADMIN, 'SYSTEM_ADMIN' as any)
  @ApiOperation({ summary: 'Approve a governance gate with safe evidence reference' })
  async approveGate(
    @Param('id') id: string,
    @Body() dto: ApproveGateDto,
    @Query('hospitalId') hospitalId: string = 'default-hospital-1',
    @Request() req: any,
  ) {
    const user = req.user;
    return this.governanceService.approveGate(
      id,
      hospitalId,
      dto,
      user.userId || user.id,
      user.role,
      this.resolveActorHospitalId(user),
    );
  }

  @Post('gates/:id/reject')
  @Roles(UserRole.HOSPITAL_ADMIN, 'SYSTEM_ADMIN' as any)
  @ApiOperation({ summary: 'Reject a governance gate with reason' })
  async rejectGate(
    @Param('id') id: string,
    @Body() dto: RejectGateDto,
    @Query('hospitalId') hospitalId: string = 'default-hospital-1',
    @Request() req: any,
  ) {
    const user = req.user;
    return this.governanceService.rejectGate(
      id,
      hospitalId,
      dto.reason,
      user.userId || user.id,
      user.role,
      this.resolveActorHospitalId(user),
    );
  }

  @Get('readiness')
  @Roles(UserRole.HOSPITAL_ADMIN, 'SYSTEM_ADMIN' as any, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF)
  @ApiOperation({ summary: 'Evaluate M25 Live Pilot Readiness and Level 1 Eligibility' })
  @ApiQuery({ name: 'hospitalId', required: false, example: 'default-hospital-1' })
  async evaluateReadiness(
    @Query('hospitalId') hospitalId: string = 'default-hospital-1',
    @Request() req: any,
  ) {
    const user = req.user;
    return this.governanceService.evaluateM25Readiness(hospitalId, this.resolveActorHospitalId(user), user.role);
  }

  @Post('level1/activate')
  @Roles(UserRole.HOSPITAL_ADMIN, 'SYSTEM_ADMIN' as any)
  @ApiOperation({ summary: 'Execute explicit Level 1 Controlled Live Pilot Activation' })
  async activateLevel1(
    @Query('hospitalId') hospitalId: string = 'default-hospital-1',
    @Request() req: any,
  ) {
    const user = req.user;
    return this.governanceService.activateLevel1(
      hospitalId,
      user.userId || user.id,
      user.role,
      this.resolveActorHospitalId(user),
    );
  }
}
