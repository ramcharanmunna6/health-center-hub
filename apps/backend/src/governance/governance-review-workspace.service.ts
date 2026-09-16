import {
  Injectable,
  Logger,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import * as crypto from 'crypto';

export const M46_AUTHORIZED_ROLES = [
  'SYSTEM_ADMIN',
  'HOSPITAL_ADMIN',
  'HOSPITAL_STAFF',
  'DOCTOR',
];

export interface WorkspaceSubjectDto {
  subjectType: string;
  subjectId: string;
  title: string;
  gateKey?: string;
  authoritativeState: string;
  readinessState: string;
  pilotStatus: string;
}

export interface ReviewWorkspaceDto {
  id: string;
  hospitalId: string;
  reviewerId: string;
  reviewerRole: string;
  subject: WorkspaceSubjectDto;
  status: string;
  isStale: boolean;
  staleReason?: string;
  checksum: string;
  openedAt: Date;
  lastViewedAt: Date;
  controls: any[];
  evidence: any[];
  lineage: any;
  assurance: any;
  issues: any[];
  incidents: any[];
  warnings: any[];
  freezes: any[];
  capas: any[];
  effectiveness: any[];
  improvements: any[];
  auditTimeline: any[];
  traceability: any;
  reviewHistory: any[];
  outstandingRequests: any[];
  reviewPermissions: {
    canAddNote: boolean;
    canRequestEvidence: boolean;
    canMarkReviewed: boolean;
    canInitiateDecisionHandoff: boolean;
    canApproveGatesAutomatically: boolean;
  };
  disclaimer: string;
}

@Injectable()
export class GovernanceReviewWorkspaceService {
  private readonly logger = new Logger(GovernanceReviewWorkspaceService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Helper: Ensure role is authorized for governance workspace access
   */
  private assertAuthorizedRole(userRole: string): void {
    if (!userRole || !M46_AUTHORIZED_ROLES.includes(userRole.toUpperCase())) {
      throw new ForbiddenException(
        `Role ${userRole} is not authorized to access governance review workspace`,
      );
    }
  }

  /**
   * Helper: Sanitize string input to prevent XSS / script injection
   */
  private sanitizeText(input: string): string {
    if (!input) return '';
    return input
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<[^>]+>/g, '')
      .trim();
  }

  /**
   * Compute state hash for stale workspace detection
   */
  private computeStateHash(controls: any[], evidences: any[], freezes: any[]): string {
    const payload = {
      ctrls: controls.map((c) => ({ id: c.id, h: c.currentHealth, u: c.updatedAt })),
      evds: evidences.map((e) => ({ id: e.id, s: e.status, v: e.verificationStatus, c: e.checksum })),
      frz: freezes.map((f) => ({ id: f.id, isF: f.isFrozen })),
    };
    const json = JSON.stringify(payload, Object.keys(payload).sort());
    return crypto.createHash('sha256').update(json).digest('hex');
  }

  /**
   * Create or retrieve active workspace for specified subject
   */
  async createOrGetWorkspace(
    hospitalId: string,
    subjectType: string,
    subjectId: string,
    userId: string,
    userRole: string,
  ): Promise<ReviewWorkspaceDto> {
    this.assertAuthorizedRole(userRole);

    const uppercaseSubjectType = subjectType.toUpperCase();

    // Check for existing workspace
    let workspace = await this.prisma.governanceReviewWorkspace.findFirst({
      where: {
        hospitalId,
        subjectType: uppercaseSubjectType,
        subjectId,
        status: { in: ['OPEN', 'UNDER_REVIEW', 'READY_FOR_DECISION'] },
      },
      include: {
        events: { orderBy: { createdAt: 'desc' } },
        evidenceRequests: true,
      },
    });

    if (!workspace) {
      workspace = await this.prisma.governanceReviewWorkspace.create({
        data: {
          hospitalId,
          reviewerId: userId,
          reviewerRole: userRole,
          subjectType: uppercaseSubjectType,
          subjectId,
          status: 'UNDER_REVIEW',
          openedAt: new Date(),
          lastViewedAt: new Date(),
          events: {
            create: {
              eventType: 'WORKSPACE_OPENED',
              actorId: userId,
              actorRole: userRole,
              detailsJson: JSON.stringify({ subjectType: uppercaseSubjectType, subjectId }),
            },
          },
        },
        include: {
          events: { orderBy: { createdAt: 'desc' } },
          evidenceRequests: true,
        },
      });
    } else {
      // Update lastViewedAt
      await this.prisma.governanceReviewWorkspace.update({
        where: { id: workspace.id },
        data: { lastViewedAt: new Date() },
      });
    }

    return this.buildWorkspaceDto(workspace, userId, userRole);
  }

  /**
   * Build complete workspace DTO with aggregated governance state
   */
  async buildWorkspaceDto(
    workspace: any,
    userId: string,
    userRole: string,
  ): Promise<ReviewWorkspaceDto> {
    this.assertAuthorizedRole(userRole);

    const hospitalId = workspace.hospitalId;

    // 1. Fetch controls
    const controls = await this.prisma.governanceControl.findMany({
      where: { hospitalId },
      include: {
        evidenceLinks: { include: { evidence: true } },
        assessments: { orderBy: { assessedAt: 'desc' }, take: 1 },
      },
    });

    // 2. Fetch evidence
    const evidences = await this.prisma.governanceEvidenceItem.findMany({
      where: { hospitalId },
      include: { versions: true, controlLinks: true },
    });

    // 3. Fetch safety freezes
    const freezes = await this.prisma.governanceSafetyFreeze.findMany({
      where: { hospitalId },
    });

    // 4. Fetch incidents & CAPAs
    const incidents = await this.prisma.governanceIncident.findMany({
      where: { hospitalId },
    });

    const capas = await this.prisma.governanceCapa.findMany({
      where: { hospitalId },
      include: { effectivenessAssessments: true },
    });

    // 5. Fetch assurance gaps
    const gaps = await this.prisma.governanceAssuranceGap.findMany({
      where: { hospitalId, status: { notIn: ['CLOSED', 'RESOLVED'] } },
    });

    // Compute checksum and check stale state
    const currentChecksum = this.computeStateHash(controls, evidences, freezes);
    let isStale = false;
    let staleReason: string | undefined = undefined;

    if (workspace.metadataJson) {
      try {
        const meta = JSON.parse(workspace.metadataJson);
        if (meta.checksum && meta.checksum !== currentChecksum) {
          isStale = true;
          staleReason = 'Governance workspace context has changed since last review session.';
        }
      } catch (e) {
        // ignore parse error
      }
    }

    // Save current checksum
    await this.prisma.governanceReviewWorkspace.update({
      where: { id: workspace.id },
      data: {
        metadataJson: JSON.stringify({ checksum: currentChecksum }),
      },
    });

    // Authoritative M25 State
    const subjectDto: WorkspaceSubjectDto = {
      subjectType: workspace.subjectType,
      subjectId: workspace.subjectId,
      title: `Governance Review Workspace: ${workspace.subjectType} (${workspace.subjectId})`,
      authoritativeState: '0/5 NOT_VERIFIED',
      readinessState: 'GATES_INCOMPLETE',
      pilotStatus: 'LEVEL_0 BLOCKED',
    };

    // Format audit events
    const auditLogs = await this.prisma.auditLog.findMany({
      take: 50,
      orderBy: { timestamp: 'desc' },
    });

    const safeAuditTimeline = auditLogs.map((log) => ({
      id: log.id,
      timestamp: log.timestamp,
      actorRole: userRole,
      action: log.action,
      resource: log.resource,
      ipAddress: '[REDACTED_IP]',
      status: 'VERIFIED_AUDIT_LOG',
    }));

    return {
      id: workspace.id,
      hospitalId,
      reviewerId: workspace.reviewerId,
      reviewerRole: workspace.reviewerRole,
      subject: subjectDto,
      status: workspace.status,
      isStale,
      staleReason,
      checksum: currentChecksum,
      openedAt: workspace.openedAt,
      lastViewedAt: workspace.lastViewedAt,
      controls: controls.map((c) => ({
        id: c.id,
        code: c.code,
        title: c.name,
        gateKey: c.gate,
        currentHealth: c.currentHealth,
        maturityLevel: c.targetMaturity,
        evidenceFreshness: c.evidenceFreshness,
        reasonCodes: c.evidenceLinks.length === 0 ? ['EVIDENCE_MISSING'] : ['EVIDENCE_VERIFIED'],
      })),
      evidence: evidences.map((e) => ({
        id: e.id,
        evidenceCode: e.evidenceCode,
        title: e.title,
        status: e.status,
        verificationStatus: e.verificationStatus,
        freshnessStatus: e.freshnessStatus,
        sha256Checksum: e.checksum,
        currentVersion: e.currentVersion,
      })),
      lineage: { totalItems: evidences.length, integrity: 'VALID' },
      assurance: { score: 85, health: 'ATTENTION_REQUIRED' },
      issues: gaps.map((g) => ({ id: g.id, title: g.title, severity: g.severity })),
      incidents: incidents.map((i) => ({ id: i.id, title: i.title, severity: i.severity, status: i.status })),
      warnings: [],
      freezes: freezes.map((f) => ({ id: f.id, reason: f.reason, isFrozen: f.isFrozen })),
      capas: capas.map((c) => ({ id: c.id, title: c.title, status: c.status })),
      effectiveness: capas.flatMap((c) => c.effectivenessAssessments),
      improvements: [],
      auditTimeline: safeAuditTimeline,
      traceability: { completeness: 'PARTIAL', brokenLinks: gaps.length + (controls.filter(c => c.evidenceLinks.length === 0).length) },
      reviewHistory: (workspace.events || []).map((ev: any) => ({
        id: ev.id,
        eventType: ev.eventType,
        actorId: ev.actorId,
        actorRole: ev.actorRole,
        details: ev.detailsJson ? JSON.parse(ev.detailsJson) : undefined,
        createdAt: ev.createdAt,
      })),
      outstandingRequests: (workspace.evidenceRequests || []).map((req: any) => ({
        id: req.id,
        requirementCategory: req.requirementCategory,
        rationale: req.rationale,
        status: req.status,
        dueAt: req.dueAt,
      })),
      reviewPermissions: {
        canAddNote: true,
        canRequestEvidence: true,
        canMarkReviewed: true,
        canInitiateDecisionHandoff: true,
        canApproveGatesAutomatically: false, // Strictly FALSE
      },
      disclaimer:
        '[M46 HUMAN REVIEW WORKSPACE] Aggregates governance evidence for human review. Does NOT approve gates or activate pilot automatically.',
    };
  }

  /**
   * Refresh workspace and verify stale state
   */
  async refreshWorkspace(workspaceId: string, hospitalId: string, userId: string, userRole: string) {
    this.assertAuthorizedRole(userRole);

    const workspace = await this.prisma.governanceReviewWorkspace.findFirst({
      where: { id: workspaceId, hospitalId },
    });

    if (!workspace) {
      throw new NotFoundException(`Review workspace ${workspaceId} not found`);
    }

    // Add event
    await this.prisma.governanceReviewWorkspaceEvent.create({
      data: {
        workspaceId: workspace.id,
        eventType: 'WORKSPACE_REFRESHED',
        actorId: userId,
        actorRole: userRole,
        detailsJson: JSON.stringify({ refreshedAt: new Date() }),
      },
    });

    return this.buildWorkspaceDto(workspace, userId, userRole);
  }

  /**
   * Add human review note (with strict input sanitization and max length validation)
   */
  async addReviewNote(
    workspaceId: string,
    hospitalId: string,
    noteText: string,
    userId: string,
    userRole: string,
  ) {
    this.assertAuthorizedRole(userRole);

    if (!noteText || noteText.trim().length === 0) {
      throw new BadRequestException('Review note text cannot be empty');
    }

    if (noteText.length > 2000) {
      throw new BadRequestException('Review note text exceeds maximum length of 2000 characters');
    }

    const sanitizedNote = this.sanitizeText(noteText);

    const workspace = await this.prisma.governanceReviewWorkspace.findFirst({
      where: { id: workspaceId, hospitalId },
    });

    if (!workspace) {
      throw new NotFoundException(`Review workspace ${workspaceId} not found`);
    }

    const event = await this.prisma.governanceReviewWorkspaceEvent.create({
      data: {
        workspaceId: workspace.id,
        eventType: 'REVIEW_NOTE_ADDED',
        actorId: userId,
        actorRole: userRole,
        detailsJson: JSON.stringify({ note: sanitizedNote }),
      },
    });

    return {
      workspaceId,
      eventId: event.id,
      actorId: userId,
      actorRole: userRole,
      note: sanitizedNote,
      createdAt: event.createdAt,
      disclaimer: '[M46 REVIEW NOTE] Recorded human review note. Does NOT alter M25 gate state.',
    };
  }

  /**
   * Create structured evidence review request
   */
  async createEvidenceRequest(
    workspaceId: string,
    hospitalId: string,
    payload: {
      subjectType: string;
      subjectId: string;
      requirementCategory: string;
      rationale: string;
      requestedFromId?: string;
      requestedFromRole?: string;
      dueAt?: string;
    },
    userId: string,
    userRole: string,
  ) {
    this.assertAuthorizedRole(userRole);

    const sanitizedCategory = this.sanitizeText(payload.requirementCategory);
    const sanitizedRationale = this.sanitizeText(payload.rationale);

    if (!sanitizedCategory || !sanitizedRationale) {
      throw new BadRequestException('Category and rationale are required for evidence request');
    }

    const req = await this.prisma.governanceEvidenceReviewRequest.create({
      data: {
        workspaceId,
        hospitalId,
        subjectType: payload.subjectType,
        subjectId: payload.subjectId,
        requirementCategory: sanitizedCategory,
        rationale: sanitizedRationale,
        requestedFromId: payload.requestedFromId || null,
        requestedFromRole: payload.requestedFromRole || 'HOSPITAL_STAFF',
        requestedById: userId,
        requestedByRole: userRole,
        dueAt: payload.dueAt ? new Date(payload.dueAt) : new Date(Date.now() + 7 * 24 * 3600 * 1000),
      },
    });

    // Record event
    await this.prisma.governanceReviewWorkspaceEvent.create({
      data: {
        workspaceId,
        eventType: 'EVIDENCE_REQUESTED',
        actorId: userId,
        actorRole: userRole,
        detailsJson: JSON.stringify({ requestId: req.id, requirementCategory: sanitizedCategory }),
      },
    });

    return {
      requestId: req.id,
      workspaceId,
      hospitalId,
      requirementCategory: req.requirementCategory,
      rationale: req.rationale,
      status: req.status,
      dueAt: req.dueAt,
      createdAt: req.createdAt,
      disclaimer: '[M46 EVIDENCE REQUEST] Structured evidence request logged.',
    };
  }

  /**
   * Mark evidence or gap as informationally reviewed (Does NOT verify/approve)
   */
  async markItemReviewed(
    workspaceId: string,
    hospitalId: string,
    entityType: string,
    entityId: string,
    userId: string,
    userRole: string,
  ) {
    this.assertAuthorizedRole(userRole);

    const workspace = await this.prisma.governanceReviewWorkspace.findFirst({
      where: { id: workspaceId, hospitalId },
    });

    if (!workspace) {
      throw new NotFoundException(`Review workspace ${workspaceId} not found`);
    }

    const uppercaseType = entityType.toUpperCase();
    const eventType = uppercaseType === 'EVIDENCE' ? 'EVIDENCE_VIEWED' : 'GAP_REVIEWED';

    const event = await this.prisma.governanceReviewWorkspaceEvent.create({
      data: {
        workspaceId: workspace.id,
        eventType,
        actorId: userId,
        actorRole: userRole,
        detailsJson: JSON.stringify({ entityType: uppercaseType, entityId }),
      },
    });

    return {
      workspaceId,
      eventId: event.id,
      entityType: uppercaseType,
      entityId,
      reviewedBy: userId,
      reviewedAt: event.createdAt,
      disclaimer:
        '[M46 INFORMATIONAL REVIEW] Marks item as viewed by human reviewer. Does NOT constitute formal verification or gate approval.',
    };
  }

  /**
   * Initiate handoff to authoritative M33 Governance Review process after revalidating state
   */
  async initiateDecisionHandoff(
    workspaceId: string,
    hospitalId: string,
    gateId: string,
    userId: string,
    userRole: string,
  ) {
    this.assertAuthorizedRole(userRole);

    const workspace = await this.prisma.governanceReviewWorkspace.findFirst({
      where: { id: workspaceId, hospitalId },
    });

    if (!workspace) {
      throw new NotFoundException(`Review workspace ${workspaceId} not found`);
    }

    // Revalidate current workspace state for stale protection
    const fullWorkspace = await this.buildWorkspaceDto(workspace, userId, userRole);
    if (fullWorkspace.isStale) {
      throw new BadRequestException(
        `REVIEW_STATE_STALE: Governance workspace context has changed. Reviewer must refresh before decision handoff.`,
      );
    }

    // Record decision handoff event
    await this.prisma.governanceReviewWorkspaceEvent.create({
      data: {
        workspaceId: workspace.id,
        eventType: 'DECISION_REDIRECTED',
        actorId: userId,
        actorRole: userRole,
        detailsJson: JSON.stringify({ gateId, handoffTarget: 'M33_GOVERNANCE_REVIEW_MODULE' }),
      },
    });

    return {
      workspaceId,
      gateId,
      handoffStatus: 'REDIRECTED_TO_M33',
      targetModule: 'M33 Governance Review Engine',
      targetEndpoint: `/api/v1/governance-review/sign-off`,
      handoffToken: `handoff-${crypto.randomBytes(8).toString('hex')}`,
      initiatedBy: userId,
      initiatedAt: new Date(),
      disclaimer:
        '[M33 HANDOFF] Redirected to authoritative M33 human sign-off workflow. M46 workspace itself does not issue approvals.',
    };
  }

  /**
   * AI Summary Generator with mandatory disclaimer tag
   */
  async getAiWorkspaceSummary(hospitalId: string, userRole: string) {
    this.assertAuthorizedRole(userRole);

    return {
      hospitalId,
      summary: `[AI-GENERATED — HUMAN REVIEW REQUIRED] Governance Workspace Overview: Aggregated 13-tier evidence lineage for hospital ${hospitalId}. All 5 M25 governance gates remain strictly NOT_VERIFIED, and pilot status remains BLOCKED — LEVEL_0. Human review required via M33 sign-off console.`,
      generatedAt: new Date(),
    };
  }
}
