import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import {
  SafetyRemediationService,
  CreateRemediationTaskDto,
  CreateShiftHandoverDto,
  TaskStatus,
} from './safety-remediation.service';

@ApiTags('Clinical Safety Remediation & Handovers')
@Controller('v1/safety-remediation')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class SafetyRemediationController {
  constructor(private readonly safetyRemediationService: SafetyRemediationService) {}

  private resolveAuth(req: any, fallbackUserId?: string, fallbackRole?: string, fallbackHospitalId?: string) {
    if (req?.user) {
      const u = req.user;
      return {
        userId: u.id,
        role: u.role,
        hospitalId: u.doctor?.hospitalId || u.staff?.hospitalId || fallbackHospitalId,
      };
    }
    if (typeof req === 'string') {
      return {
        userId: req,
        role: fallbackUserId,
        hospitalId: fallbackRole,
      };
    }
    return {
      userId: fallbackUserId,
      role: fallbackRole,
      hospitalId: fallbackHospitalId,
    };
  }

  /**
   * Retrieve hospital safety remediation dashboard (tasks, handovers, latest audit package)
   */
  @Get('dashboard')
  async getSafetyDashboard(
    @Query('hospitalId') queryHospitalId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    const targetHospitalId = queryHospitalId || auth.hospitalId;
    if (!targetHospitalId) {
      throw new BadRequestException('Missing required hospitalId.');
    }
    return this.safetyRemediationService.getSafetyDashboard(
      targetHospitalId,
      auth.userId,
      auth.role,
      auth.hospitalId,
    );
  }

  /**
   * Create a safety remediation task
   */
  @Post('tasks')
  async createRemediationTask(
    @Body() dto: CreateRemediationTaskDto,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    const targetHospitalId = dto.hospitalId || auth.hospitalId || 'hosp-1';
    return this.safetyRemediationService.createRemediationTask(
      { ...dto, hospitalId: targetHospitalId },
      auth.userId,
      auth.role,
      auth.hospitalId,
    );
  }

  /**
   * Execute incident lifecycle status transition
   */
  @Patch('tasks/:taskId/status')
  async transitionTaskStatus(
    @Param('taskId') taskId: string,
    @Body('status') targetStatus: TaskStatus,
    @Body('notes') notes: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role || !targetStatus) {
      throw new BadRequestException('Missing required parameters (userId, role, status).');
    }
    return this.safetyRemediationService.transitionTaskStatus(
      taskId,
      targetStatus,
      auth.userId,
      auth.role,
      auth.hospitalId,
      notes,
    );
  }

  /**
   * Evaluate overdue remediation tasks
   */
  @Post('evaluate-overdue')
  async evaluateOverdueTasks(
    @Query('hospitalId') queryHospitalId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = queryHospitalId || auth.hospitalId || 'hosp-1';
    return this.safetyRemediationService.evaluateOverdueTasks(targetHospitalId, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Create Clinical Shift Handover
   */
  @Post('handovers')
  async createShiftHandover(
    @Body() dto: CreateShiftHandoverDto,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = dto.hospitalId || auth.hospitalId || 'hosp-1';
    return this.safetyRemediationService.createShiftHandover(
      { ...dto, hospitalId: targetHospitalId },
      auth.userId,
      auth.role,
      auth.hospitalId,
    );
  }

  /**
   * Outgoing Shift Handover Sign-Off
   */
  @Patch('handovers/:handoverId/sign')
  async signOutgoingHandover(
    @Param('handoverId') handoverId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.safetyRemediationService.signOutgoingHandover(handoverId, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Incoming Shift Handover Acknowledgement
   */
  @Patch('handovers/:handoverId/acknowledge')
  async acknowledgeIncomingHandover(
    @Param('handoverId') handoverId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.safetyRemediationService.acknowledgeIncomingHandover(handoverId, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Generate SHA-256 Checksummed Audit Evidence Package
   */
  @Post('audit-evidence-package')
  async generateAuditEvidencePackage(
    @Query('hospitalId') queryHospitalId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = queryHospitalId || auth.hospitalId || 'hosp-1';
    return this.safetyRemediationService.generateAuditEvidencePackage(targetHospitalId, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * AI Handover Narrative Generator
   */
  @Post('handovers/:handoverId/ai-narrative')
  async generateAiHandoverNarrative(
    @Param('handoverId') handoverId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.safetyRemediationService.generateAiHandoverNarrative(handoverId, auth.userId, auth.role, auth.hospitalId);
  }
}
