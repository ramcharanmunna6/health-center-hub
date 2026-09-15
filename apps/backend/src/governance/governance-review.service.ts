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
import { FirstPatientGateService } from '../interoperability/integrations/first-patient-gate.service';
import { AiAuthorizationService } from '../ai/ai-authorization.service';

export type GateKey =
  | 'EXECUTIVE_SPONSOR'
  | 'LEGAL_DSA_DPA'
  | 'DPO_PRIVACY'
  | 'CLINICAL_GOVERNANCE'
  | 'DBA_BACKUP_RECOVERY';

export type ReviewStatus =
  | 'NOT_STARTED'
  | 'IN_REVIEW'
  | 'EVIDENCE_QUERY'
  | 'READY_FOR_DECISION'
  | 'APPROVED'
  | 'REJECTED';

export type FindingType =
  | 'EVIDENCE_ACCEPTED'
  | 'EVIDENCE_INSUFFICIENT'
  | 'EVIDENCE_MISSING'
  | 'EVIDENCE_EXPIRED'
  | 'EVIDENCE_CONFLICT'
  | 'CLARIFICATION_REQUIRED'
  | 'REVIEWER_CONCERN';

export type DecisionType = 'APPROVE' | 'REJECT' | 'REQUEST_MORE_EVIDENCE';

@Injectable()
export class GovernanceReviewService {
  private readonly gateAuthorizedRoles: Record<string, string[]> = {
    EXECUTIVE_SPONSOR: ['EXECUTIVE_SPONSOR', 'HOSPITAL_ADMIN', 'SYSTEM_ADMIN'],
    LEGAL_DSA_DPA: ['LEGAL_COUNSEL', 'HOSPITAL_ADMIN', 'SYSTEM_ADMIN'],
    DPO_PRIVACY: ['DPO', 'SYSTEM_ADMIN'],
    CLINICAL_GOVERNANCE: ['CLINICAL_GOVERNANCE_OFFICER', 'DOCTOR', 'SYSTEM_ADMIN'],
    DBA_BACKUP_RECOVERY: ['DBA', 'SYSTEM_ADMIN'],
  };

  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private verificationService: AuditVerificationService,
    private firstPatientGateService: FirstPatientGateService,
    @Optional() private aiAuthService?: AiAuthorizationService,
  ) {}

  /**
   * Enforce gate-specific role permissions (Separation of Duties / Least Privilege)
   */
  public verifyGateAuthorization(gateKey: string, actorRole: string): void {
    const allowedRoles = this.gateAuthorizedRoles[gateKey];
    if (!allowedRoles || !allowedRoles.includes(actorRole)) {
      throw new ForbiddenException(
        `Role "${actorRole}" is not authorized for governance review or sign-off of gate "${gateKey}".`,
      );
    }
  }

  /**
   * Enforce tenant isolation and basic user role checks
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
      throw new ForbiddenException(`Role "${actorRole}" is prohibited from governance review activities.`);
    }

    if (actorHospitalId && actorRole !== 'SYSTEM_ADMIN' && actorHospitalId !== hospitalId) {
      throw new ForbiddenException(`Cross-hospital access from ${actorHospitalId} to ${hospitalId} is denied.`);
    }
  }

  /**
   * Get or initialize a GovernanceReview record for a specific gate and package
   */
  async getOrCreateReview(
    hospitalId: string,
    packageId: string,
    gateKey: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    this.verifyTenantAccess(hospitalId, actorId, actorRole, actorHospitalId);
    this.verifyGateAuthorization(gateKey, actorRole);

    let review = await this.prisma.governanceReview.findFirst({
      where: { hospitalId, packageId, gateKey },
      include: {
        findings: { orderBy: { createdAt: 'desc' } },
        evidenceRequests: { orderBy: { createdAt: 'desc' } },
        signoffs: { orderBy: { signedAt: 'desc' } },
      },
    });

    if (!review) {
      review = await this.prisma.governanceReview.create({
        data: {
          hospitalId,
          packageId,
          gateKey,
          reviewStatus: 'NOT_STARTED',
          assignedReviewerId: actorId,
          assignedReviewerRole: actorRole,
        },
        include: {
          findings: true,
          evidenceRequests: true,
          signoffs: true,
        },
      });

      await this.auditService.log({
        actorId,
        role: actorRole,
        action: 'GOVERNANCE_REVIEW_OPENED',
        resource: `GovernanceReview/${review.id}`,
        details: JSON.stringify({ hospitalId, packageId, gateKey }),
      });
    }

    return review;
  }

  /**
   * Record structured finding by an authorized reviewer
   */
  async createReviewFinding(
    hospitalId: string,
    reviewId: string,
    findingType: FindingType,
    summary: string,
    details: string | undefined,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    const review = await this.prisma.governanceReview.findUnique({
      where: { id: reviewId },
    });
    if (!review) {
      throw new NotFoundException(`Governance review record "${reviewId}" not found.`);
    }

    this.verifyTenantAccess(hospitalId, actorId, actorRole, actorHospitalId);
    this.verifyGateAuthorization(review.gateKey, actorRole);

    const finding = await this.prisma.governanceReviewFinding.create({
      data: {
        reviewId,
        hospitalId,
        gateKey: review.gateKey,
        findingType,
        summary,
        details: details || null,
        createdById: actorId,
        createdByRole: actorRole,
      },
    });

    if (review.reviewStatus === 'NOT_STARTED') {
      await this.prisma.governanceReview.update({
        where: { id: reviewId },
        data: { reviewStatus: 'IN_REVIEW', startedAt: new Date() },
      });
    }

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'GOVERNANCE_FINDING_CREATED',
      resource: `GovernanceReviewFinding/${finding.id}`,
      details: JSON.stringify({ reviewId, findingType, gateKey: review.gateKey }),
    });

    return finding;
  }

  /**
   * Create an evidence request for missing/unclear evidence
   */
  async createEvidenceRequest(
    hospitalId: string,
    reviewId: string,
    requestDescription: string,
    reason: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    const review = await this.prisma.governanceReview.findUnique({
      where: { id: reviewId },
    });
    if (!review) {
      throw new NotFoundException(`Governance review record "${reviewId}" not found.`);
    }

    this.verifyTenantAccess(hospitalId, actorId, actorRole, actorHospitalId);
    this.verifyGateAuthorization(review.gateKey, actorRole);

    const request = await this.prisma.governanceEvidenceRequest.create({
      data: {
        reviewId,
        hospitalId,
        gateKey: review.gateKey,
        requestDescription,
        reason,
        requestedById: actorId,
        requestedByRole: actorRole,
        status: 'OPEN',
      },
    });

    await this.prisma.governanceReview.update({
      where: { id: reviewId },
      data: { reviewStatus: 'EVIDENCE_QUERY' },
    });

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'GOVERNANCE_EVIDENCE_REQUESTED',
      resource: `GovernanceEvidenceRequest/${request.id}`,
      details: JSON.stringify({ reviewId, gateKey: review.gateKey, reason }),
    });

    return request;
  }

  /**
   * Fulfill an evidence request
   */
  async fulfillEvidenceRequest(
    hospitalId: string,
    requestId: string,
    evidenceReference: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    const req = await this.prisma.governanceEvidenceRequest.findUnique({
      where: { id: requestId },
    });
    if (!req) {
      throw new NotFoundException(`Governance evidence request "${requestId}" not found.`);
    }

    this.verifyTenantAccess(hospitalId, actorId, actorRole, actorHospitalId);

    const updated = await this.prisma.governanceEvidenceRequest.update({
      where: { id: requestId },
      data: {
        status: 'FULFILLED',
        evidenceReference,
        fulfilledById: actorId,
        fulfilledAt: new Date(),
      },
    });

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'GOVERNANCE_EVIDENCE_REQUEST_FULFILLED',
      resource: `GovernanceEvidenceRequest/${requestId}`,
      details: JSON.stringify({ requestId, evidenceReference }),
    });

    return updated;
  }

  /**
   * Submit Human Governance Decision & Record Digital Sign-Off
   * Enforces server-side revalidation & authoritative M25 Governance Engine integration.
   */
  async submitHumanDecision(
    hospitalId: string,
    reviewId: string,
    decision: DecisionType,
    rationale: string,
    evidenceReference: string | undefined,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    const review = await this.prisma.governanceReview.findUnique({
      where: { id: reviewId },
    });
    if (!review) {
      throw new NotFoundException(`Governance review record "${reviewId}" not found.`);
    }

    this.verifyTenantAccess(hospitalId, actorId, actorRole, actorHospitalId);
    this.verifyGateAuthorization(review.gateKey, actorRole);

    if (!rationale || rationale.trim().length < 5) {
      throw new BadRequestException('A meaningful rationale (at least 5 characters) is required for human governance decision sign-off.');
    }

    // 1. Server-Side Final Revalidation of Package SHA-256 Integrity & Expiry
    const verification = await this.verificationService.verifyAuditPackage(
      review.packageId,
      actorId,
      actorRole,
      actorHospitalId,
    );

    if (verification.integrityStatus !== 'VALID') {
      await this.auditService.log({
        actorId,
        role: actorRole,
        action: 'GOVERNANCE_SIGNOFF_DENIED',
        resource: `GovernanceReview/${reviewId}/Signoff`,
        details: `Sign-off denied: Package checksum status is ${verification.integrityStatus}.`,
      });
      throw new BadRequestException(
        `Governance decision blocked: Audit evidence package SHA-256 integrity verification is ${verification.integrityStatus}.`,
      );
    }

    // 2. Perform Concurrency & State Check
    if (review.reviewStatus === 'APPROVED' && decision === 'APPROVE') {
      // Idempotency: Return existing signoff
      const existingSignoff = await this.prisma.governanceSignoff.findFirst({
        where: { reviewId, decision: 'APPROVE' },
        orderBy: { signedAt: 'desc' },
      });
      if (existingSignoff) {
        return { review, signoff: existingSignoff, m25GateStatus: 'APPROVED' };
      }
    }

    // 3. Record GovernanceSignoff
    const auditRef = `AUD-SIGNOFF-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const signoff = await this.prisma.governanceSignoff.create({
      data: {
        reviewId,
        hospitalId,
        packageId: review.packageId,
        gateKey: review.gateKey,
        decision,
        rationale,
        reviewerId: actorId,
        reviewerRole: actorRole,
        checksumAtSignoff: verification.calculatedChecksum,
        m25TransitionStatus: decision === 'APPROVE' ? 'M25_UPDATED' : 'M25_REJECTED',
        auditReference: auditRef,
      },
    });

    // 4. Authoritative M25 Governance Engine Integration
    // Call FirstPatientGateService to record approval/rejection in authoritative state
    let m25Status: 'APPROVED' | 'REJECTED' | 'NOT_VERIFIED' = 'NOT_VERIFIED';
    if (decision === 'APPROVE') {
      m25Status = 'APPROVED';
      await this.firstPatientGateService.recordApproval(
        hospitalId,
        {
          gateKey: review.gateKey as any,
          status: 'APPROVED',
          approverName: actorId,
          approverRole: actorRole,
          evidenceReference: evidenceReference || `M33-SIGNOFF-${signoff.id}`,
          notes: rationale,
        },
        actorId,
        actorRole,
        hospitalId,
      );
    } else if (decision === 'REJECT') {
      m25Status = 'REJECTED';
      await this.firstPatientGateService.recordApproval(
        hospitalId,
        {
          gateKey: review.gateKey as any,
          status: 'REJECTED',
          approverName: actorId,
          approverRole: actorRole,
          notes: rationale,
        },
        actorId,
        actorRole,
        hospitalId,
      );
    }

    // 5. Update GovernanceReview state
    const newStatus: ReviewStatus = decision === 'APPROVE'
      ? 'APPROVED'
      : decision === 'REJECT'
      ? 'REJECTED'
      : 'EVIDENCE_QUERY';

    const updatedReview = await this.prisma.governanceReview.update({
      where: { id: reviewId },
      data: {
        reviewStatus: newStatus,
        completedAt: new Date(),
      },
      include: {
        findings: true,
        evidenceRequests: true,
        signoffs: true,
      },
    });

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: decision === 'APPROVE' ? 'GOVERNANCE_DECISION_APPROVED' : 'GOVERNANCE_DECISION_REJECTED',
      resource: `GovernanceSignoff/${signoff.id}`,
      details: JSON.stringify({ reviewId, gateKey: review.gateKey, decision, rationale, auditRef }),
    });

    return {
      review: updatedReview,
      signoff,
      m25GateStatus: m25Status,
      disclaimer: 'Human sign-off recorded. M25 authoritative governance state transition executed.',
    };
  }

  /**
   * Get all 5 gate reviews summary for an audit package
   */
  async getReviewsSummaryForPackage(
    hospitalId: string,
    packageId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    this.verifyTenantAccess(hospitalId, actorId, actorRole, actorHospitalId);

    const gates: GateKey[] = [
      'EXECUTIVE_SPONSOR',
      'LEGAL_DSA_DPA',
      'DPO_PRIVACY',
      'CLINICAL_GOVERNANCE',
      'DBA_BACKUP_RECOVERY',
    ];

    const gateReviews = await Promise.all(
      gates.map(async (gateKey) => {
        let review = await this.prisma.governanceReview.findFirst({
          where: { hospitalId, packageId, gateKey },
          include: {
            findings: { orderBy: { createdAt: 'desc' } },
            evidenceRequests: { orderBy: { createdAt: 'desc' } },
            signoffs: { orderBy: { signedAt: 'desc' } },
          },
        });

        if (!review) {
          review = {
            id: `PENDING-${gateKey}`,
            hospitalId,
            packageId,
            gateKey,
            reviewStatus: 'NOT_STARTED',
            assignedReviewerId: null,
            assignedReviewerRole: null,
            startedAt: null,
            completedAt: null,
            createdAt: new Date(),
            updatedAt: new Date(),
            findings: [],
            evidenceRequests: [],
            signoffs: [],
          } as any;
        }

        const m25Gates = await this.firstPatientGateService.evaluateFirstPatientGate(hospitalId);
        const currentM25Gate = m25Gates.approvalGates.find((g) => g.gateKey === gateKey);

        return {
          gateKey,
          reviewStatus: review.reviewStatus,
          m25GovernanceStatus: currentM25Gate?.status || 'NOT_VERIFIED',
          review,
          authorizedRoles: this.gateAuthorizedRoles[gateKey],
        };
      }),
    );

    return {
      hospitalId,
      packageId,
      gateReviews,
      pilotState: 'PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline',
    };
  }

  /**
   * AI Administrative Review Summary (Advisory only)
   */
  async generateAiReviewSummary(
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
        'GOVERNANCE_REVIEW_SUMMARY',
        ['DOCUMENTS'],
        'AI_GOVERNANCE_REVIEW_NARRATIVE',
      );
    }

    const review = await this.prisma.governanceReview.findFirst({
      where: { hospitalId, packageId, gateKey },
      include: { findings: true, evidenceRequests: true, signoffs: true },
    });

    const summaryText = `[AI-GENERATED — HUMAN REVIEW REQUIRED] Administrative Review Summary for Gate "${gateKey}" (Hospital ${hospitalId}): Current review status is ${review?.reviewStatus || 'NOT_STARTED'}. Findings count: ${review?.findings?.length || 0}. Open evidence requests: ${review?.evidenceRequests?.filter(r => r.status === 'OPEN').length || 0}. AI agents are strictly forbidden from making governance decisions or executing sign-offs. [REQUIRES AUTHORIZED HUMAN REVIEWER SIGN-OFF]`;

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
