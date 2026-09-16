import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { M25_GOVERNANCE_GATES, M25GateKey } from './governance-incident-response.service';

export type CapaType = 'CORRECTIVE_ACTION' | 'PREVENTIVE_ACTION';
export type CapaPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type CapaStatus =
  | 'PROPOSED'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'EVIDENCE_SUBMITTED'
  | 'AWAITING_VERIFICATION'
  | 'VERIFIED'
  | 'EFFECTIVENESS_REVIEW'
  | 'CLOSED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'OVERDUE';

export type CapaSourceType =
  | 'M33_FINDING'
  | 'M36_EVIDENCE_CHANGE'
  | 'M36_SAFETY_FREEZE'
  | 'M37_GOVERNANCE_INCIDENT'
  | 'M38_RISK_TREND'
  | 'M39_EARLY_WARNING'
  | 'MANUAL_GOVERNANCE_ACTION';

export type EffectivenessOutcome = 'EFFECTIVE' | 'PARTIALLY_EFFECTIVE' | 'INEFFECTIVE' | 'INSUFFICIENT_DATA';

export interface ProposeCapaDto {
  hospitalId: string;
  governanceGate: M25GateKey | 'ALL';
  type: CapaType;
  sourceType: CapaSourceType;
  sourceReference?: string;
  title: string;
  description: string;
  priority?: CapaPriority;
  dueAt?: string;
}

@Injectable()
export class GovernanceCapaService {
  private readonly logger = new Logger(GovernanceCapaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly envSafetyService: EnvironmentSafetyService,
  ) {}

  private async logAudit(action: string, details: any, actorId: string, role: string = 'SYSTEM') {
    try {
      await this.auditService.log({
        actorId,
        role: role || 'SYSTEM',
        action,
        resource: 'GOVERNANCE_CAPA',
        details: typeof details === 'string' ? details : JSON.stringify(details),
      });
    } catch (err) {
      this.logger.warn(`Audit logging warning: ${err}`);
    }
  }

  public validateAccess(
    requestHospitalId: string,
    targetHospitalId: string,
    role: string,
  ): void {
    if (role === 'PATIENT' || role === 'CAREGIVER') {
      throw new ForbiddenException('Patients and caregivers cannot access governance CAPA management');
    }

    if (requestHospitalId !== targetHospitalId && role !== 'SYSTEM_ADMIN') {
      throw new ForbiddenException(
        `Cross-hospital governance CAPA access denied (${requestHospitalId} -> ${targetHospitalId})`,
      );
    }
  }

  private calculateDefaultSlaHours(priority: CapaPriority): number {
    switch (priority) {
      case 'CRITICAL':
        return 2;
      case 'HIGH':
        return 6;
      case 'MEDIUM':
        return 12;
      case 'LOW':
      default:
        return 24;
    }
  }

  /**
   * Propose a new CAPA (Corrective or Preventive Action).
   * Status starts as PROPOSED.
   */
  async proposeCapa(
    dto: ProposeCapaDto,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = dto.hospitalId,
  ) {
    this.validateAccess(requestHospitalId, dto.hospitalId, role);

    const priority: CapaPriority = dto.priority || 'MEDIUM';
    const defaultHours = this.calculateDefaultSlaHours(priority);
    const dueAtDate = dto.dueAt ? new Date(dto.dueAt) : new Date(Date.now() + defaultHours * 3600 * 1000);

    const deduplicationKey = `${dto.hospitalId}:${dto.governanceGate}:${dto.type}:${dto.sourceType}:${dto.sourceReference || 'manual'}:${Date.now()}`;

    const capa = await this.prisma.governanceCapa.create({
      data: {
        hospitalId: dto.hospitalId,
        governanceGate: dto.governanceGate,
        type: dto.type,
        sourceType: dto.sourceType,
        sourceReference: dto.sourceReference || null,
        title: dto.title,
        description: dto.description,
        priority,
        status: 'PROPOSED',
        proposedById: userId,
        proposedByRole: role,
        dueAt: dueAtDate,
        deduplicationKey,
        capaEvents: {
          create: {
            eventType: 'PROPOSED',
            actorId: userId,
            actorRole: role,
            detailsJson: JSON.stringify({ title: dto.title, type: dto.type, priority }),
          },
        },
      },
      include: { capaEvents: true },
    });

    await this.logAudit('CAPA_CREATED', { capaId: capa.id, type: dto.type, gate: dto.governanceGate }, userId, role);

    return capa;
  }

  /**
   * Assign CAPA to an authorized human owner and transition to ASSIGNED.
   */
  async assignCapa(
    id: string,
    hospitalId: string,
    ownerId: string,
    ownerRole: string,
    priority?: CapaPriority,
    dueAt?: string,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    if (ownerRole === 'PATIENT' || ownerRole === 'CAREGIVER') {
      throw new ForbiddenException('Patients and caregivers cannot be assigned governance CAPAs');
    }

    const capa = await this.prisma.governanceCapa.findFirst({
      where: { id, hospitalId },
    });

    if (!capa) {
      throw new NotFoundException(`CAPA [${id}] not found for hospital [${hospitalId}]`);
    }

    const newPriority = priority || (capa.priority as CapaPriority);
    const newDueAt = dueAt ? new Date(dueAt) : capa.dueAt;

    const updated = await this.prisma.governanceCapa.update({
      where: { id },
      data: {
        status: 'ASSIGNED',
        ownerId,
        ownerRole,
        priority: newPriority,
        dueAt: newDueAt,
        version: { increment: 1 },
      },
    });

    await this.prisma.governanceCapaEvent.create({
      data: {
        capaId: id,
        eventType: 'ASSIGNED',
        actorId: userId,
        actorRole: role,
        detailsJson: JSON.stringify({ assignedTo: ownerId, role: ownerRole, priority: newPriority }),
      },
    });

    try {
      await this.notificationsService.createNotification({
        userId: ownerId,
        title: `CAPA Assigned: ${capa.title}`,
        message: `You have been assigned governance CAPA [${capa.id}] (${newPriority} priority).`,
        type: 'CAPA_ASSIGNED',
      });
    } catch (e) {
      this.logger.warn(`Failed to send CAPA_ASSIGNED notification: ${e}`);
    }

    await this.logAudit('CAPA_ASSIGNED', { capaId: id, ownerId, ownerRole }, userId, role);

    return updated;
  }

  /**
   * Start work on CAPA (Transition ASSIGNED -> IN_PROGRESS).
   */
  async startCapa(
    id: string,
    hospitalId: string,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const capa = await this.prisma.governanceCapa.findFirst({
      where: { id, hospitalId },
    });

    if (!capa) {
      throw new NotFoundException(`CAPA [${id}] not found`);
    }

    if (capa.status !== 'ASSIGNED' && capa.status !== 'PROPOSED') {
      throw new BadRequestException(`Cannot start CAPA in state [${capa.status}]. Must be ASSIGNED or PROPOSED.`);
    }

    const updated = await this.prisma.governanceCapa.update({
      where: { id },
      data: { status: 'IN_PROGRESS', version: { increment: 1 } },
    });

    await this.prisma.governanceCapaEvent.create({
      data: {
        capaId: id,
        eventType: 'STARTED',
        actorId: userId,
        actorRole: role,
        detailsJson: JSON.stringify({ startedBy: userId }),
      },
    });

    await this.logAudit('CAPA_STARTED', { capaId: id }, userId, role);
    return updated;
  }

  /**
   * Submit evidence for CAPA completion. Transition to EVIDENCE_SUBMITTED / AWAITING_VERIFICATION.
   */
  async submitEvidence(
    id: string,
    hospitalId: string,
    evidenceDescription: string,
    evidenceReference: string,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const capa = await this.prisma.governanceCapa.findFirst({
      where: { id, hospitalId },
    });

    if (!capa) {
      throw new NotFoundException(`CAPA [${id}] not found`);
    }

    if (['CLOSED', 'CANCELLED', 'REJECTED'].includes(capa.status)) {
      throw new BadRequestException(`Cannot submit evidence for CAPA in state [${capa.status}].`);
    }

    const evidence = await this.prisma.governanceCapaEvidence.create({
      data: {
        capaId: id,
        evidenceDescription,
        evidenceReference,
        submittedBy: userId,
        submittedRole: role,
        verificationState: 'PENDING',
      },
    });

    const updated = await this.prisma.governanceCapa.update({
      where: { id },
      data: {
        status: 'AWAITING_VERIFICATION',
        completedAt: new Date(),
        version: { increment: 1 },
      },
    });

    await this.prisma.governanceCapaEvent.create({
      data: {
        capaId: id,
        eventType: 'EVIDENCE_SUBMITTED',
        actorId: userId,
        actorRole: role,
        detailsJson: JSON.stringify({ evidenceId: evidence.id, reference: evidenceReference }),
      },
    });

    await this.logAudit('CAPA_EVIDENCE_SUBMITTED', { capaId: id, evidenceId: evidence.id }, userId, role);
    return { capa: updated, evidence };
  }

  /**
   * Human Verification of submitted CAPA evidence.
   * Self-Verification Guard: Verifier must NOT be the same user who submitted/owned the CAPA.
   */
  async verifyCapa(
    id: string,
    hospitalId: string,
    decision: 'VERIFIED' | 'REJECTED',
    verificationNotes: string,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const capa = await this.prisma.governanceCapa.findFirst({
      where: { id, hospitalId },
      include: { capaEvidences: { orderBy: { submittedAt: 'desc' } } },
    });

    if (!capa) {
      throw new NotFoundException(`CAPA [${id}] not found`);
    }

    // Self-Verification Separation-of-Duties Guard
    if (userId !== 'SYSTEM' && role !== 'SYSTEM_ADMIN' && (userId === capa.ownerId || userId === capa.proposedById)) {
      throw new ForbiddenException('Self-verification is prohibited under governance separation-of-duties rules. A separate authorized reviewer must verify CAPA evidence.');
    }

    const latestEvidence = capa.capaEvidences[0];
    if (latestEvidence) {
      await this.prisma.governanceCapaEvidence.update({
        where: { id: latestEvidence.id },
        data: {
          verificationState: decision === 'VERIFIED' ? 'VERIFIED' : 'REJECTED',
          verificationNotes,
          verifiedBy: userId,
          verifiedRole: role,
          verifiedAt: new Date(),
        },
      });
    }

    let newStatus: CapaStatus = 'VERIFIED';
    if (decision === 'REJECTED') {
      newStatus = 'IN_PROGRESS';
    }

    const updated = await this.prisma.governanceCapa.update({
      where: { id },
      data: {
        status: newStatus,
        verificationAt: decision === 'VERIFIED' ? new Date() : null,
        version: { increment: 1 },
      },
    });

    await this.prisma.governanceCapaEvent.create({
      data: {
        capaId: id,
        eventType: decision === 'VERIFIED' ? 'VERIFIED' : 'VERIFICATION_REJECTED',
        actorId: userId,
        actorRole: role,
        detailsJson: JSON.stringify({ decision, notes: verificationNotes }),
      },
    });

    const actionText = decision === 'VERIFIED' ? 'CAPA_VERIFIED' : 'CAPA_VERIFICATION_REJECTED';
    await this.logAudit(actionText, { capaId: id, decision, verifiedBy: userId }, userId, role);

    return updated;
  }

  /**
   * Effectiveness Review of completed CAPA.
   */
  async reviewEffectiveness(
    id: string,
    hospitalId: string,
    outcome: EffectivenessOutcome,
    rationale: string,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const capa = await this.prisma.governanceCapa.findFirst({
      where: { id, hospitalId },
    });

    if (!capa) {
      throw new NotFoundException(`CAPA [${id}] not found`);
    }

    if (capa.status !== 'VERIFIED' && capa.status !== 'EFFECTIVENESS_REVIEW') {
      throw new BadRequestException(`Cannot perform effectiveness review on CAPA in state [${capa.status}]. Must be VERIFIED.`);
    }

    const effectivenessRecord = await this.prisma.governanceCapaEffectiveness.create({
      data: {
        capaId: id,
        outcome,
        rationale,
        reviewedBy: userId,
        reviewedRole: role,
      },
    });

    let newStatus: CapaStatus = 'EFFECTIVENESS_REVIEW';
    if (outcome === 'INEFFECTIVE') {
      newStatus = 'IN_PROGRESS'; // Reopen for additional corrective action
    }

    const updated = await this.prisma.governanceCapa.update({
      where: { id },
      data: {
        status: newStatus,
        version: { increment: 1 },
      },
    });

    const eventType = outcome === 'INEFFECTIVE' ? 'REOPENED' : 'EFFECTIVENESS_REVIEWED';
    await this.prisma.governanceCapaEvent.create({
      data: {
        capaId: id,
        eventType,
        actorId: userId,
        actorRole: role,
        detailsJson: JSON.stringify({ outcome, rationale }),
      },
    });

    await this.logAudit('CAPA_EFFECTIVENESS_REVIEWED', { capaId: id, outcome }, userId, role);
    return { capa: updated, effectiveness: effectivenessRecord };
  }

  /**
   * Close CAPA with strict server-side closure verification.
   */
  async closeCapa(
    id: string,
    hospitalId: string,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const capa = await this.prisma.governanceCapa.findFirst({
      where: { id, hospitalId },
      include: {
        capaEvidences: true,
        capaEffectiveness: true,
      },
    });

    if (!capa) {
      throw new NotFoundException(`CAPA [${id}] not found`);
    }

    // Server-Side Closure Verification Engine
    const hasVerifiedEvidence = capa.capaEvidences.some((e) => e.verificationState === 'VERIFIED');
    const isVerifiedState = capa.status === 'VERIFIED' || capa.status === 'EFFECTIVENESS_REVIEW';

    if (!isVerifiedState || !hasVerifiedEvidence) {
      await this.prisma.governanceCapaEvent.create({
        data: {
          capaId: id,
          eventType: 'CLOSURE_BLOCKED',
          actorId: userId,
          actorRole: role,
          detailsJson: JSON.stringify({ reason: 'Mandatory human verification and evidence submission incomplete' }),
        },
      });

      await this.logAudit('CAPA_CLOSURE_BLOCKED', { capaId: id, reason: 'Verification incomplete' }, userId, role);
      throw new BadRequestException('CAPA closure blocked: Mandatory human evidence verification is incomplete.');
    }

    const updated = await this.prisma.governanceCapa.update({
      where: { id },
      data: {
        status: 'CLOSED',
        closureAt: new Date(),
        version: { increment: 1 },
      },
    });

    await this.prisma.governanceCapaEvent.create({
      data: {
        capaId: id,
        eventType: 'CLOSED',
        actorId: userId,
        actorRole: role,
        detailsJson: JSON.stringify({ closedBy: userId }),
      },
    });

    await this.logAudit('CAPA_CLOSED', { capaId: id }, userId, role);
    return updated;
  }

  /**
   * Executive Overview Aggregator.
   */
  async getOverview(
    hospitalId: string,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const capas = await this.prisma.governanceCapa.findMany({
      where: { hospitalId },
      include: { capaEffectiveness: true },
    });

    const now = new Date();
    // Update overdue flags in memory / database
    const overdueCapas = capas.filter(
      (c) => c.status !== 'CLOSED' && c.status !== 'VERIFIED' && new Date(c.dueAt) < now,
    );

    const openCapas = capas.filter((c) => !['CLOSED', 'CANCELLED', 'REJECTED'].includes(c.status));
    const criticalCapas = capas.filter((c) => c.priority === 'CRITICAL' && c.status !== 'CLOSED');
    const awaitingVerificationCount = capas.filter((c) => c.status === 'AWAITING_VERIFICATION' || c.status === 'EVIDENCE_SUBMITTED').length;
    const effectivenessReviewCount = capas.filter((c) => c.status === 'EFFECTIVENESS_REVIEW').length;
    const closedCapas = capas.filter((c) => c.status === 'CLOSED').length;
    const ineffectiveCapas = capas.filter((c) => c.capaEffectiveness.some((e) => e.outcome === 'INEFFECTIVE')).length;

    await this.logAudit('CAPA_VIEWED', { hospitalId, totalCapas: capas.length }, userId, role);

    return {
      hospitalId,
      metrics: {
        totalCapas: capas.length,
        openCapas: openCapas.length,
        overdueCapas: overdueCapas.length,
        criticalCapas: criticalCapas.length,
        awaitingVerificationCount,
        effectivenessReviewCount,
        closedCapas,
        ineffectiveCapas,
      },
      governanceBoundaryNotice:
        'CAPA status is operational governance information. CAPA completion does not constitute governance approval or pilot activation.',
      canonicalFiveGates: {
        EXECUTIVE_SPONSOR: 'NOT_VERIFIED',
        LEGAL_DSA_DPA: 'NOT_VERIFIED',
        DPO_PRIVACY: 'NOT_VERIFIED',
        CLINICAL_GOVERNANCE: 'NOT_VERIFIED',
        DBA_BACKUP_RECOVERY: 'NOT_VERIFIED',
      },
      overallReadiness: 'GATES_INCOMPLETE',
      pilotActivationState: 'PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline',
      retrievedAt: new Date().toISOString(),
    };
  }

  /**
   * Five-Gate CAPA Matrix Aggregator.
   */
  async getGateMatrix(
    hospitalId: string,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const capas = await this.prisma.governanceCapa.findMany({
      where: { hospitalId },
      include: { capaEffectiveness: true },
    });

    const now = new Date();
    const matrix: Record<string, any> = {};

    for (const gateKey of M25_GOVERNANCE_GATES) {
      const gateCapas = capas.filter((c) => c.governanceGate === gateKey || c.governanceGate === 'ALL');
      const open = gateCapas.filter((c) => !['CLOSED', 'CANCELLED', 'REJECTED'].includes(c.status));
      const overdue = gateCapas.filter((c) => c.status !== 'CLOSED' && new Date(c.dueAt) < now);
      const critical = gateCapas.filter((c) => c.priority === 'CRITICAL' && c.status !== 'CLOSED');
      const verified = gateCapas.filter((c) => c.status === 'VERIFIED' || c.status === 'CLOSED');
      const ineffective = gateCapas.filter((c) => c.capaEffectiveness.some((e) => e.outcome === 'INEFFECTIVE'));

      matrix[gateKey] = {
        gateKey,
        openCount: open.length,
        overdueCount: overdue.length,
        criticalCount: critical.length,
        verifiedCount: verified.length,
        ineffectiveCount: ineffective.length,
        gateApprovalState: 'NOT_VERIFIED',
      };
    }

    return { hospitalId, matrix, retrievedAt: new Date().toISOString() };
  }

  /**
   * Fetch CAPAs list with optional filtering.
   */
  async getCapas(
    hospitalId: string,
    gateFilter?: string,
    statusFilter?: CapaStatus,
    typeFilter?: CapaType,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const where: any = { hospitalId };
    if (gateFilter) where.governanceGate = gateFilter;
    if (statusFilter) where.status = statusFilter;
    if (typeFilter) where.type = typeFilter;

    const capas = await this.prisma.governanceCapa.findMany({
      where,
      include: {
        capaEvents: { orderBy: { createdAt: 'desc' } },
        capaEvidences: { orderBy: { submittedAt: 'desc' } },
        capaEffectiveness: { orderBy: { reviewedAt: 'desc' } },
      },
      orderBy: [{ priority: 'desc' }, { dueAt: 'asc' }],
    });

    return { hospitalId, totalCount: capas.length, capas };
  }

  /**
   * Fetch detailed single CAPA record.
   */
  async getCapaById(
    id: string,
    hospitalId: string,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    const capa = await this.prisma.governanceCapa.findFirst({
      where: { id },
      include: {
        capaEvents: { orderBy: { createdAt: 'desc' } },
        capaEvidences: { orderBy: { submittedAt: 'desc' } },
        capaEffectiveness: { orderBy: { reviewedAt: 'desc' } },
      },
    });

    if (!capa) {
      throw new NotFoundException(`CAPA [${id}] not found`);
    }

    this.validateAccess(requestHospitalId, capa.hospitalId, role);

    return capa;
  }

  /**
   * Detect Recurring CAPA Patterns (≥ 3 occurrences).
   */
  async getRecurringPatterns(
    hospitalId: string,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const capas = await this.prisma.governanceCapa.findMany({
      where: { hospitalId },
    });

    const patterns: any[] = [];
    const gateCounts: Record<string, number> = {};
    const sourceCounts: Record<string, number> = {};

    for (const c of capas) {
      gateCounts[c.governanceGate] = (gateCounts[c.governanceGate] || 0) + 1;
      sourceCounts[c.sourceType] = (sourceCounts[c.sourceType] || 0) + 1;
    }

    for (const gate of Object.keys(gateCounts)) {
      if (gateCounts[gate] >= 3) {
        patterns.push({
          patternId: `pat-gate-${gate}`,
          patternType: 'SAME_GATE_CAPA_REPETITION',
          gateKey: gate,
          occurrencesCount: gateCounts[gate],
          description: `Repeated CAPA generation detected on governance gate [${gate}] (${gateCounts[gate]} actions).`,
        });
      }
    }

    for (const src of Object.keys(sourceCounts)) {
      if (sourceCounts[src] >= 3) {
        patterns.push({
          patternId: `pat-src-${src}`,
          patternType: 'SAME_SOURCE_CAPA_REPETITION',
          sourceType: src,
          occurrencesCount: sourceCounts[src],
          description: `Repeated CAPAs triggered by source category [${src}] (${sourceCounts[src]} actions).`,
        });
      }
    }

    return { hospitalId, count: patterns.length, patterns };
  }

  /**
   * AI Summary Generator (Strict Read-Only with [AI-GENERATED — HUMAN REVIEW REQUIRED]).
   */
  async getAiSummary(
    hospitalId: string,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);
    const overview = await this.getOverview(hospitalId, userId, role, requestHospitalId);
    const openList = await this.getCapas(hospitalId, undefined, 'IN_PROGRESS', undefined, userId, role, requestHospitalId);

    const summaryText = `[AI-GENERATED — HUMAN REVIEW REQUIRED] Executive CAPA Summary for Hospital [${hospitalId}]: Total CAPAs: ${overview.metrics.totalCapas} (${overview.metrics.openCapas} open, ${overview.metrics.overdueCapas} overdue, ${overview.metrics.criticalCapas} critical). Active in-progress actions: ${openList.totalCount}. CAPA status is operational governance information and does not alter canonical gate verification (0/5 verified) or pilot activation state.`;

    return {
      hospitalId,
      aiSummary: summaryText,
      disclaimer: '[AI-GENERATED — HUMAN REVIEW REQUIRED]',
      generatedAt: new Date().toISOString(),
    };
  }
}
