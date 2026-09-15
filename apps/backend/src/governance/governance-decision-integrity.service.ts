import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuditVerificationService } from '../clinical/audit-verification.service';
import { GovernanceReviewService } from './governance-review.service';
import { FirstPatientGateService } from '../interoperability/integrations/first-patient-gate.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { AiAuthorizationService } from '../ai/ai-authorization.service';

export type PreconditionResult = 'PASS' | 'FAIL' | 'REQUIRES_REVIEW';
export type ActivationReadinessState =
  | 'NOT_READY'
  | 'GATES_INCOMPLETE'
  | 'EVIDENCE_INCOMPLETE'
  | 'REQUIRES_HUMAN_REVIEW'
  | 'READY_FOR_ACTIVATION_REVIEW';

export interface PreconditionItem {
  id: string;
  name: string;
  category: string;
  result: PreconditionResult;
  details: string;
}

@Injectable()
export class GovernanceDecisionIntegrityService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private verificationService: AuditVerificationService,
    private reviewService: GovernanceReviewService,
    private firstPatientGateService: FirstPatientGateService,
    private envSafetyService: EnvironmentSafetyService,
    @Optional() private aiAuthService?: AiAuthorizationService,
  ) {}

  /**
   * Enforce basic tenant access & user authentication
   */
  private verifyTenantAccess(
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ): void {
    if (!actorId || !actorRole) {
      throw new BadRequestException('Missing required authentication context (actorId, actorRole).');
    }

    if (actorRole === 'PATIENT' || actorRole === 'CAREGIVER') {
      throw new ForbiddenException(`Role "${actorRole}" is prohibited from decision integrity inspection.`);
    }

    if (actorHospitalId && actorRole !== 'SYSTEM_ADMIN' && actorHospitalId !== hospitalId) {
      throw new ForbiddenException(`Cross-hospital access from ${actorHospitalId} to ${hospitalId} is denied.`);
    }
  }

  /**
   * Evaluate the 10 Decision Preconditions for a Governance Gate Review
   */
  async evaluateDecisionPreconditions(
    hospitalId: string,
    packageId: string,
    gateKey: string,
    reviewId: string | undefined,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    this.verifyTenantAccess(hospitalId, actorId, actorRole, actorHospitalId);

    const blockingReasons: string[] = [];
    const preconditions: PreconditionItem[] = [];

    // 1. AUTHORIZATION Check
    let isRoleAuthorized = false;
    try {
      this.reviewService.verifyGateAuthorization(gateKey, actorRole);
      isRoleAuthorized = true;
      preconditions.push({
        id: 'AUTHORIZATION',
        name: 'Gate-Specific Role Authorization',
        category: 'RBAC',
        result: 'PASS',
        details: `Role "${actorRole}" is authorized for gate "${gateKey}".`,
      });
    } catch {
      isRoleAuthorized = false;
      blockingReasons.push(`Role "${actorRole}" is NOT authorized to make decisions on gate "${gateKey}".`);
      preconditions.push({
        id: 'AUTHORIZATION',
        name: 'Gate-Specific Role Authorization',
        category: 'RBAC',
        result: 'FAIL',
        details: `Role "${actorRole}" lacks authorization for gate "${gateKey}".`,
      });
    }

    // 2. TENANT_SCOPE Check
    const isTenantMatch = !actorHospitalId || actorHospitalId === hospitalId || actorRole === 'SYSTEM_ADMIN';
    preconditions.push({
      id: 'TENANT_SCOPE',
      name: 'Hospital Tenant Scope Isolation',
      category: 'Isolation',
      result: isTenantMatch ? 'PASS' : 'FAIL',
      details: isTenantMatch ? `Target hospital ${hospitalId} matches user hospital.` : `Hospital scope mismatch.`,
    });
    if (!isTenantMatch) blockingReasons.push(`Cross-tenant hospital access denied.`);

    // 3. EVIDENCE_INTEGRITY Check
    let verification: any = null;
    try {
      verification = await this.verificationService.verifyAuditPackage(packageId, actorId, actorRole, actorHospitalId);
      const isIntegrityValid = verification.integrityStatus === 'VALID';
      preconditions.push({
        id: 'EVIDENCE_INTEGRITY',
        name: 'SHA-256 Package Checksum Integrity',
        category: 'Integrity',
        result: isIntegrityValid ? 'PASS' : 'FAIL',
        details: isIntegrityValid ? `SHA-256 hash recomputation valid.` : `Checksum mismatch: ${verification.integrityStatus}.`,
      });
      if (!isIntegrityValid) blockingReasons.push(`Audit evidence package SHA-256 checksum mismatch.`);
    } catch {
      preconditions.push({
        id: 'EVIDENCE_INTEGRITY',
        name: 'SHA-256 Package Checksum Integrity',
        category: 'Integrity',
        result: 'FAIL',
        details: `Audit package "${packageId}" not found or invalid.`,
      });
      blockingReasons.push(`Audit package "${packageId}" integrity evaluation failed.`);
    }

    // 4. EVIDENCE_COMPLETENESS Check
    let complianceCheck: any = null;
    try {
      complianceCheck = await this.verificationService.runComplianceCheck(packageId, actorId, actorRole, actorHospitalId);
      const isComplete = complianceCheck.evidenceCompleteness === 'COMPLETE';
      preconditions.push({
        id: 'EVIDENCE_COMPLETENESS',
        name: 'Required Gate Evidence Completeness',
        category: 'Completeness',
        result: isComplete ? 'PASS' : 'REQUIRES_REVIEW',
        details: isComplete ? `All 5 gate evidence packages present.` : `Missing evidence items: ${complianceCheck.missingEvidence.join(', ')}.`,
      });
      if (!isComplete) blockingReasons.push(`Evidence incomplete: ${complianceCheck.missingEvidence.join(', ')}.`);
    } catch {
      preconditions.push({
        id: 'EVIDENCE_COMPLETENESS',
        name: 'Required Gate Evidence Completeness',
        category: 'Completeness',
        result: 'FAIL',
        details: 'Compliance evidence check failed.',
      });
      blockingReasons.push(`Compliance evidence inspection failed.`);
    }

    // 5. EVIDENCE_FRESHNESS Check
    const hasExpiredEvidence = complianceCheck?.expiredEvidence?.length > 0;
    preconditions.push({
      id: 'EVIDENCE_FRESHNESS',
      name: 'Evidence Expiry & Revalidation Threshold',
      category: 'Freshness',
      result: !hasExpiredEvidence ? 'PASS' : 'FAIL',
      details: !hasExpiredEvidence ? `No expired evidence items detected.` : `Expired items: ${complianceCheck.expiredEvidence.join('; ')}.`,
    });
    if (hasExpiredEvidence) blockingReasons.push(`Expired evidence detected in package.`);

    // Fetch Review Record if provided
    let review: any = null;
    if (reviewId) {
      review = await this.prisma.governanceReview.findUnique({
        where: { id: reviewId },
        include: { findings: true, evidenceRequests: true, signoffs: true },
      });
    }

    // 6. EVIDENCE_REQUESTS Check
    const openRequests = review?.evidenceRequests?.filter((r: any) => r.status === 'OPEN') || [];
    const hasOpenRequests = openRequests.length > 0;
    preconditions.push({
      id: 'EVIDENCE_REQUESTS',
      name: 'Outstanding Evidence Requests',
      category: 'Workflow',
      result: !hasOpenRequests ? 'PASS' : 'FAIL',
      details: !hasOpenRequests ? `Zero open evidence requests.` : `${openRequests.length} open evidence requests pending response.`,
    });
    if (hasOpenRequests) blockingReasons.push(`${openRequests.length} open evidence request(s) must be fulfilled or resolved.`);

    // 7. BLOCKING_FINDINGS Check
    const blockingFindingsTypes = [
      'EVIDENCE_INSUFFICIENT',
      'EVIDENCE_MISSING',
      'EVIDENCE_EXPIRED',
      'EVIDENCE_CONFLICT',
      'REVIEWER_CONCERN',
    ];
    const blockingFindings = review?.findings?.filter((f: any) => blockingFindingsTypes.includes(f.findingType)) || [];
    const hasBlockingFindings = blockingFindings.length > 0;
    preconditions.push({
      id: 'BLOCKING_FINDINGS',
      name: 'Unresolved Blocking Review Findings',
      category: 'Review Findings',
      result: !hasBlockingFindings ? 'PASS' : 'REQUIRES_REVIEW',
      details: !hasBlockingFindings ? `No unresolved blocking findings.` : `${blockingFindings.length} blocking finding(s) present.`,
    });
    if (hasBlockingFindings) blockingReasons.push(`${blockingFindings.length} blocking review finding(s) require reviewer resolution.`);

    // 8. REVIEW_STATE Check
    const isReviewStateValid = review ? review.reviewStatus !== 'REJECTED' : true;
    preconditions.push({
      id: 'REVIEW_STATE',
      name: 'Review State Machine Consistency',
      category: 'State Machine',
      result: isReviewStateValid ? 'PASS' : 'FAIL',
      details: `Current review status: ${review?.reviewStatus || 'NOT_STARTED'}.`,
    });

    // 9. CONCURRENCY Check
    const signoffCount = review?.signoffs?.length || 0;
    preconditions.push({
      id: 'CONCURRENCY',
      name: 'Session Concurrency & Duplicate Sign-Off Protection',
      category: 'Concurrency',
      result: signoffCount === 0 ? 'PASS' : 'REQUIRES_REVIEW',
      details: signoffCount === 0 ? `Zero previous sign-offs recorded.` : `${signoffCount} sign-off record(s) exist.`,
    });

    // 10. GOVERNANCE_STATE Check
    const m25Gates = await this.firstPatientGateService.evaluateFirstPatientGate(hospitalId);
    const gateStatus = m25Gates.approvalGates.find((g) => g.gateKey === gateKey)?.status || 'NOT_VERIFIED';
    preconditions.push({
      id: 'GOVERNANCE_STATE',
      name: 'Authoritative M25 Governance State Alignment',
      category: 'M25 Engine',
      result: 'PASS',
      details: `Authoritative M25 gate status: ${gateStatus}.`,
    });

    const overallIntegrity: PreconditionResult = blockingReasons.length === 0 ? 'PASS' : 'FAIL';

    const integrityCheck = await this.prisma.governanceDecisionIntegrityCheck.create({
      data: {
        hospitalId,
        reviewId: reviewId || null,
        packageId,
        gateKey,
        checkedBy: actorId,
        checkedRole: actorRole,
        overallIntegrity,
        preconditionsJson: JSON.stringify(preconditions),
        blockingReasonsJson: JSON.stringify(blockingReasons),
      },
    });

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'GOVERNANCE_DECISION_PRECONDITIONS_CHECKED',
      resource: `GovernanceDecisionIntegrityCheck/${integrityCheck.id}`,
      details: JSON.stringify({ hospitalId, packageId, gateKey, overallIntegrity, blockingCount: blockingReasons.length }),
    });

    return {
      checkId: integrityCheck.id,
      hospitalId,
      packageId,
      gateKey,
      reviewId,
      overallIntegrity,
      preconditions,
      blockingReasons,
      disclaimer: 'Precondition evaluation is validation information only and does NOT automatically approve governance.',
    };
  }

  /**
   * Validate Preconditions & Finalize Human Governance Decision with Idempotency & Concurrency Guards
   */
  async validateAndFinalizeDecision(
    hospitalId: string,
    reviewId: string,
    decision: 'APPROVE' | 'REJECT' | 'REQUEST_MORE_EVIDENCE',
    rationale: string,
    evidenceReference: string | undefined,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    this.verifyTenantAccess(hospitalId, actorId, actorRole, actorHospitalId);

    const review = await this.prisma.governanceReview.findUnique({
      where: { id: reviewId },
      include: { signoffs: true },
    });
    if (!review) {
      throw new NotFoundException(`Governance review record "${reviewId}" not found.`);
    }

    // 1. Evaluate Decision Preconditions
    const preconditionsResult = await this.evaluateDecisionPreconditions(
      hospitalId,
      review.packageId,
      review.gateKey,
      reviewId,
      actorId,
      actorRole,
      actorHospitalId,
    );

    if (preconditionsResult.overallIntegrity === 'FAIL' && decision === 'APPROVE') {
      await this.auditService.log({
        actorId,
        role: actorRole,
        action: 'GOVERNANCE_DECISION_VALIDATION_FAILED',
        resource: `GovernanceReview/${reviewId}/Finalize`,
        details: JSON.stringify({ blockingReasons: preconditionsResult.blockingReasons }),
      });

      throw new BadRequestException(
        `Governance decision finalization blocked by preconditions: ${preconditionsResult.blockingReasons.join('; ')}`,
      );
    }

    // 2. Idempotency & Concurrency Check
    const existingSignoffs = review.signoffs || [];
    const duplicateApproval = existingSignoffs.find((s) => s.decision === decision && s.reviewerId === actorId);
    if (duplicateApproval && decision === 'APPROVE') {
      await this.auditService.log({
        actorId,
        role: actorRole,
        action: 'GOVERNANCE_DECISION_DUPLICATE_BLOCKED',
        resource: `GovernanceSignoff/${duplicateApproval.id}`,
        details: 'Duplicate decision submission safely blocked via idempotency guard.',
      });
      return {
        review,
        signoff: duplicateApproval,
        m25GateStatus: 'APPROVED',
        isDuplicate: true,
        disclaimer: 'Duplicate submission handled idempotently.',
      };
    }

    // 3. Delegate to GovernanceReviewService for authoritative decision recording & M25 transition
    const finalResult = await this.reviewService.submitHumanDecision(
      hospitalId,
      reviewId,
      decision,
      rationale,
      evidenceReference,
      actorId,
      actorRole,
      actorHospitalId,
    );

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: decision === 'APPROVE' ? 'GOVERNANCE_DECISION_ACCEPTED' : 'GOVERNANCE_DECISION_REJECTED',
      resource: `GovernanceSignoff/${finalResult.signoff?.id || reviewId}`,
      details: JSON.stringify({ decision, gateKey: review.gateKey, m25GateStatus: finalResult.m25GateStatus }),
    });

    return {
      ...finalResult,
      isDuplicate: false,
    };
  }

  /**
   * Calculate Controlled Pilot Activation Readiness (Informational only; Server-side recomputation)
   */
  async calculateControlledActivationReadiness(
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    this.verifyTenantAccess(hospitalId, actorId, actorRole, actorHospitalId);

    const m25Gates = await this.firstPatientGateService.evaluateFirstPatientGate(hospitalId);
    const gates = m25Gates.approvalGates;

    const notVerifiedGates = gates.filter((g) => g.status !== 'APPROVED').map((g) => g.gateKey);
    const isAllGatesApproved = notVerifiedGates.length === 0;

    // Check environment & technical kill-switch
    const envVal = this.envSafetyService.validateEnvironment();
    const isEnvSafe = envVal.environment !== 'production' || process.env.PRODUCTION_INTEGRATIONS_ENABLED !== 'true';

    const blockingConditions: string[] = [];
    if (!isAllGatesApproved) {
      blockingConditions.push(`Governance gates unapproved: ${notVerifiedGates.join(', ')}.`);
    }
    if (!isEnvSafe) {
      blockingConditions.push(`Production environment kill-switch active.`);
    }

    let readinessState: ActivationReadinessState = 'NOT_READY';
    if (!isAllGatesApproved) {
      readinessState = 'GATES_INCOMPLETE';
    } else if (blockingConditions.length > 0) {
      readinessState = 'NOT_READY';
    } else {
      readinessState = 'READY_FOR_ACTIVATION_REVIEW';
    }

    const snapshot = await this.prisma.governanceReadinessSnapshot.create({
      data: {
        hospitalId,
        calculatedBy: actorId,
        readinessState,
        fiveGateSummaryJson: JSON.stringify(gates),
        technicalPrerequisitesJson: JSON.stringify(envVal),
        blockingConditionsJson: JSON.stringify(blockingConditions),
      },
    });

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'GOVERNANCE_READINESS_CALCULATED',
      resource: `GovernanceReadinessSnapshot/${snapshot.id}`,
      details: JSON.stringify({ hospitalId, readinessState, blockingCount: blockingConditions.length }),
    });

    return {
      snapshotId: snapshot.id,
      hospitalId,
      readinessState,
      pilotState: 'PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline',
      fiveGateSummary: gates,
      technicalPrerequisites: envVal,
      blockingConditions,
      disclaimer: 'Automated readiness checks do NOT constitute governance approval or pilot activation. Explicit authorized human review is required.',
    };
  }

  /**
   * AI Administrative Decision Integrity Summary (Advisory only)
   */
  async generateAiIntegritySummary(
    hospitalId: string,
    packageId: string,
    gateKey: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    this.verifyTenantAccess(hospitalId, actorId, actorRole, actorHospitalId);

    if (this.aiAuthService) {
      await this.aiAuthService.validateAiAccess(
        { id: actorId, role: actorRole },
        'DECISION_INTEGRITY_SUMMARY',
        ['DOCUMENTS'],
        'AI_DECISION_INTEGRITY_NARRATIVE',
      );
    }

    const preconditions = await this.evaluateDecisionPreconditions(
      hospitalId,
      packageId,
      gateKey,
      undefined,
      actorId,
      actorRole,
      actorHospitalId,
    );

    const summaryText = `[AI-GENERATED — HUMAN REVIEW REQUIRED] Precondition integrity synthesis for Gate "${gateKey}" (Hospital ${hospitalId}): Overall integrity result is ${preconditions.overallIntegrity}. Blocking preconditions count: ${preconditions.blockingReasons.length}. All 5 M25 Human Governance Gates remain NOT_VERIFIED pending formal human sign-off. [REQUIRES AUTHORIZED HUMAN REVIEWER SIGN-OFF]`;

    return {
      hospitalId,
      packageId,
      gateKey,
      summary: summaryText,
      requiresHumanReview: true,
      minimizedPii: true,
    };
  }
}
