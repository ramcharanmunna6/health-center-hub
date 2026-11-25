import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  UseGuards,
  Request,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { AuditVerificationService } from './audit-verification.service';

@ApiTags('Clinical Audit Verification')
@Controller('v1/audit-verification')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AuditVerificationController {
  constructor(private readonly auditVerificationService: AuditVerificationService) {}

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
   * Retrieve authorized audit evidence package with metadata
   */
  @Get('packages/:packageId')
  async getAuditPackage(
    @Param('packageId') packageId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    return this.auditVerificationService.getAuditPackage(packageId, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Perform SHA-256 integrity verification on an audit evidence package
   */
  @Post('packages/:packageId/verify')
  async verifyAuditPackage(
    @Param('packageId') packageId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    return this.auditVerificationService.verifyAuditPackage(packageId, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Run full five-gate compliance evidence check on an audit evidence package
   */
  @Post('packages/:packageId/compliance-check')
  async runComplianceCheck(
    @Param('packageId') packageId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    return this.auditVerificationService.runComplianceCheck(packageId, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Evaluate compliance readiness state (NOT_READY, INCOMPLETE, READY_FOR_HUMAN_REVIEW)
   */
  @Get('packages/:packageId/readiness')
  async getReadinessAssessment(
    @Param('packageId') packageId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    return this.auditVerificationService.getReadinessAssessment(packageId, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Generate persistent, auditable compliance inspection report
   */
  @Post('packages/:packageId/report')
  async generateComplianceReport(
    @Param('packageId') packageId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    return this.auditVerificationService.generateComplianceReport(packageId, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Generate administrative AI explanation/summary of verification results
   */
  @Post('packages/:packageId/ai-summary')
  async generateAiVerificationSummary(
    @Param('packageId') packageId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role) {
      throw new BadRequestException('Missing required authentication headers (x-user-id, x-user-role).');
    }
    return this.auditVerificationService.generateAiVerificationSummary(packageId, auth.userId, auth.role, auth.hospitalId);
  }

  /**
   * Voice Command Handler (View-only for audit inspection)
   * MUST NOT approve/reject governance, mutate evidence, or activate pilot.
   */
  @Post('voice-command')
  async processVoiceCommand(
    @Body('intent') intent: string,
    @Body('packageId') packageId: string,
    @Request() req?: any,
    userId?: string,
    role?: string,
    hospitalId?: string,
  ) {
    const auth = this.resolveAuth(req, userId, role, hospitalId);
    if (!auth.userId || !auth.role || !intent) {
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
      const verification = await this.auditVerificationService.verifyAuditPackage(packageId, auth.userId, auth.role, auth.hospitalId);
      const readiness = await this.auditVerificationService.getReadinessAssessment(packageId, auth.userId, auth.role, auth.hospitalId);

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
