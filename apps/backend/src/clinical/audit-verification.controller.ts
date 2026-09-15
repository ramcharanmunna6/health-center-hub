import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Headers,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { AuditVerificationService } from './audit-verification.service';

@Controller('api/v1/audit-verification')
export class AuditVerificationController {
  constructor(private readonly auditVerificationService: AuditVerificationService) {}

  /**
   * Retrieve authorized audit evidence package with metadata
   */
  @Get('packages/:packageId')
  async getAuditPackage(
    @Param('packageId') packageId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    return this.auditVerificationService.getAuditPackage(packageId, userId, role, hospitalId);
  }

  /**
   * Perform SHA-256 integrity verification on an audit evidence package
   */
  @Post('packages/:packageId/verify')
  async verifyAuditPackage(
    @Param('packageId') packageId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    return this.auditVerificationService.verifyAuditPackage(packageId, userId, role, hospitalId);
  }

  /**
   * Run full five-gate compliance evidence check on an audit evidence package
   */
  @Post('packages/:packageId/compliance-check')
  async runComplianceCheck(
    @Param('packageId') packageId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    return this.auditVerificationService.runComplianceCheck(packageId, userId, role, hospitalId);
  }

  /**
   * Evaluate compliance readiness state (NOT_READY, INCOMPLETE, READY_FOR_HUMAN_REVIEW)
   */
  @Get('packages/:packageId/readiness')
  async getReadinessAssessment(
    @Param('packageId') packageId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    return this.auditVerificationService.getReadinessAssessment(packageId, userId, role, hospitalId);
  }

  /**
   * Generate persistent, auditable compliance inspection report
   */
  @Post('packages/:packageId/report')
  async generateComplianceReport(
    @Param('packageId') packageId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    return this.auditVerificationService.generateComplianceReport(packageId, userId, role, hospitalId);
  }

  /**
   * Generate administrative AI explanation/summary of verification results
   */
  @Post('packages/:packageId/ai-summary')
  async generateAiVerificationSummary(
    @Param('packageId') packageId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    return this.auditVerificationService.generateAiVerificationSummary(packageId, userId, role, hospitalId);
  }

  /**
   * Voice Command Handler (View-only for audit inspection)
   * MUST NOT approve/reject governance, mutate evidence, or activate pilot.
   */
  @Post('voice-command')
  async processVoiceCommand(
    @Body('intent') intent: string,
    @Body('packageId') packageId: string,
    @Headers('x-user-id') userId: string,
    @Headers('x-user-role') role: string,
    @Headers('x-hospital-id') hospitalId?: string,
  ) {
    if (!userId || !role || !intent) {
      throw new BadRequestException('Missing required voice command parameters (userId, role, intent).');
    }

    const readOnlyIntents = [
      'SHOW_AUDIT_VERIFICATION',
      'SHOW_GOVERNANCE_EVIDENCE_STATUS',
      'SHOW_MISSING_EVIDENCE',
      'SHOW_COMPLIANCE_READINESS',
    ];

    if (!readOnlyIntents.includes(intent)) {
      throw new ForbiddenException(`Voice command intent '${intent}' is not authorized for audit verification workbench.`);
    }

    if (packageId) {
      const verification = await this.auditVerificationService.verifyAuditPackage(packageId, userId, role, hospitalId);
      const readiness = await this.auditVerificationService.getReadinessAssessment(packageId, userId, role, hospitalId);

      return {
        intent,
        packageId,
        readinessState: readiness.readinessState,
        integrityStatus: verification.integrityStatus,
        fiveGates: readiness.fiveGates,
        disclaimer: 'Voice interface is view-only and cannot alter human governance approval states or activate pilot.',
      };
    }

    return {
      intent,
      message: `Voice command ${intent} executed in view-only inspection mode.`,
      disclaimer: 'Voice interface is view-only and cannot alter human governance approval states or activate pilot.',
    };
  }
}
