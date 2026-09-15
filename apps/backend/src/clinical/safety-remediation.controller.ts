import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Headers,
  BadRequestException,
} from '@nestjs/common';
import {
  SafetyRemediationService,
  CreateRemediationTaskDto,
  CreateShiftHandoverDto,
  TaskStatus,
} from './safety-remediation.service';

@Controller('api/v1/safety-remediation')
export class SafetyRemediationController {
  constructor(private readonly safetyRemediationService: SafetyRemediationService) {}

  /**
   * Create a safety remediation task
   */
  @Post('tasks')
  async createRemediationTask(
    @Body() dto: CreateRemediationTaskDto,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    const targetHospitalId = dto.hospitalId || hospitalId || 'hosp-1';
    return this.safetyRemediationService.createRemediationTask(
      { ...dto, hospitalId: targetHospitalId },
      userId,
      role,
      hospitalId,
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
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role || !targetStatus) {
      throw new BadRequestException('Missing required parameters (userId, role, status).');
    }
    return this.safetyRemediationService.transitionTaskStatus(
      taskId,
      targetStatus,
      userId,
      role,
      hospitalId,
      notes,
    );
  }

  /**
   * Evaluate overdue remediation tasks
   */
  @Post('evaluate-overdue')
  async evaluateOverdueTasks(
    @Query('hospitalId') queryHospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = queryHospitalId || hospitalId || 'hosp-1';
    return this.safetyRemediationService.evaluateOverdueTasks(targetHospitalId, userId, role, hospitalId);
  }

  /**
   * Create Clinical Shift Handover
   */
  @Post('handovers')
  async createShiftHandover(
    @Body() dto: CreateShiftHandoverDto,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = dto.hospitalId || hospitalId || 'hosp-1';
    return this.safetyRemediationService.createShiftHandover(
      { ...dto, hospitalId: targetHospitalId },
      userId,
      role,
      hospitalId,
    );
  }

  /**
   * Outgoing Shift Handover Sign-Off
   */
  @Patch('handovers/:handoverId/sign')
  async signOutgoingHandover(
    @Param('handoverId') handoverId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.safetyRemediationService.signOutgoingHandover(handoverId, userId, role, hospitalId);
  }

  /**
   * Incoming Shift Handover Acknowledgement
   */
  @Patch('handovers/:handoverId/acknowledge')
  async acknowledgeIncomingHandover(
    @Param('handoverId') handoverId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.safetyRemediationService.acknowledgeIncomingHandover(handoverId, userId, role, hospitalId);
  }

  /**
   * Generate SHA-256 Checksummed Audit Evidence Package
   */
  @Post('audit-evidence-package')
  async generateAuditEvidencePackage(
    @Query('hospitalId') queryHospitalId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    const targetHospitalId = queryHospitalId || hospitalId || 'hosp-1';
    return this.safetyRemediationService.generateAuditEvidencePackage(targetHospitalId, userId, role, hospitalId);
  }

  /**
   * AI Handover Narrative Generator
   */
  @Post('handovers/:handoverId/ai-narrative')
  async generateAiHandoverNarrative(
    @Param('handoverId') handoverId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers.');
    }
    return this.safetyRemediationService.generateAiHandoverNarrative(handoverId, userId, role, hospitalId);
  }
}
