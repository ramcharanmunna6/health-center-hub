import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';

export type M25GateKey =
  | 'EXECUTIVE_SPONSOR'
  | 'LEGAL_DSA_DPA'
  | 'DPO_PRIVACY'
  | 'CLINICAL_GOVERNANCE'
  | 'DBA_BACKUP_RECOVERY';

export const M25_GOVERNANCE_GATES: M25GateKey[] = [
  'EXECUTIVE_SPONSOR',
  'LEGAL_DSA_DPA',
  'DPO_PRIVACY',
  'CLINICAL_GOVERNANCE',
  'DBA_BACKUP_RECOVERY',
];

export const GATE_REQUIRED_ROLES: Record<M25GateKey, string[]> = {
  EXECUTIVE_SPONSOR: ['EXECUTIVE_SPONSOR', 'HOSPITAL_ADMIN', 'SYSTEM_ADMIN'],
  LEGAL_DSA_DPA: ['LEGAL_DSA_DPA', 'LEGAL_OFFICER', 'LEGAL_COUNSEL', 'HOSPITAL_ADMIN', 'SYSTEM_ADMIN'],
  DPO_PRIVACY: ['DPO_PRIVACY', 'DPO_OFFICER', 'PRIVACY_OFFICER', 'HOSPITAL_ADMIN', 'SYSTEM_ADMIN'],
  CLINICAL_GOVERNANCE: ['CLINICAL_GOVERNANCE', 'CLINICAL_GOVERNANCE_OFFICER', 'CHIEF_MEDICAL_OFFICER', 'HOSPITAL_ADMIN', 'SYSTEM_ADMIN'],
  DBA_BACKUP_RECOVERY: ['DBA_BACKUP_RECOVERY', 'DBA_OFFICER', 'SYSTEM_ADMINISTRATOR', 'HOSPITAL_ADMIN', 'SYSTEM_ADMIN'],
};

export const SLA_HOURS: Record<string, number> = {
  CRITICAL: 2,
  HIGH: 6,
  MEDIUM: 12,
  LOW: 24,
};

export type IncidentStatus =
  | 'OPEN'
  | 'ACKNOWLEDGED'
  | 'ASSIGNED'
  | 'INVESTIGATING'
  | 'AWAITING_REVALIDATION'
  | 'AWAITING_HUMAN_REVIEW'
  | 'RESOLVED'
  | 'CLOSED'
  | 'ESCALATED';

@Injectable()
export class GovernanceIncidentResponseService {
  private readonly logger = new Logger(GovernanceIncidentResponseService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly envSafetyService: EnvironmentSafetyService,
  ) {}

  private async logAudit(action: string, details: any, actorId: string, role: string = 'SYSTEM') {
    try {
      await this.auditService.log({
        actorId,
        role: role || 'SYSTEM',
        action,
        resource: 'GOVERNANCE_INCIDENT',
        details: typeof details === 'string' ? details : JSON.stringify(details),
      });
    } catch (err) {
      this.logger.warn(`Audit logging warning: ${err}`);
    }
  }

  private validateAccess(
    requestHospitalId: string,
    targetHospitalId: string,
    role: string,
    allowedRoles?: string[],
  ): void {
    if (role === 'PATIENT' || role === 'CAREGIVER') {
      throw new ForbiddenException('Patients and caregivers cannot access governance incidents');
    }

    if (requestHospitalId !== targetHospitalId && role !== 'SYSTEM_ADMIN') {
      throw new ForbiddenException(
        `Cross-hospital governance incident access denied (${requestHospitalId} -> ${targetHospitalId})`,
      );
    }

    if (allowedRoles && allowedRoles.length > 0) {
      if (!allowedRoles.includes(role)) {
        throw new ForbiddenException(
          `User role [${role}] is not authorized for this incident operation`,
        );
      }
    }
  }

  /**
   * Idempotently creates a GovernanceIncident from an M36 change event or safety freeze.
   */
  async createIncidentFromM36Event(hospitalId: string, eventData: {
    eventId?: string;
    gateKey: string;
    changeType: string;
    severity?: string;
    title?: string;
  }) {
    const severity = eventData.severity || 'HIGH';
    const deduplicationKey = `${hospitalId}_${eventData.gateKey}_${eventData.changeType}_${eventData.eventId || 'direct'}`;

    const existing = await this.prisma.governanceIncident.findUnique({
      where: { deduplicationKey },
    });

    if (existing) {
      return existing;
    }

    const slaHours = SLA_HOURS[severity] || 12;
    const slaDueAt = new Date(Date.now() + slaHours * 3600 * 1000);

    const title = eventData.title || `Governance Incident: ${eventData.changeType} on gate ${eventData.gateKey}`;

    const incident = await this.prisma.governanceIncident.create({
      data: {
        hospitalId,
        gateKey: eventData.gateKey,
        sourceEventId: eventData.eventId || null,
        title,
        category: eventData.changeType,
        severity,
        status: 'OPEN',
        slaDueAt,
        deduplicationKey,
        auditReference: `INC-${Date.now()}`,
      },
    });

    await this.prisma.governanceIncidentEvent.create({
      data: {
        incidentId: incident.id,
        eventType: 'CREATED',
        actorId: 'SYSTEM',
        actorRole: 'SYSTEM',
        detailsJson: JSON.stringify({ category: eventData.changeType, severity, slaDueAt }),
      },
    });

    await this.logAudit('GOVERNANCE_INCIDENT_CREATED', { hospitalId, incidentId: incident.id, gateKey: eventData.gateKey, severity }, 'SYSTEM');

    return incident;
  }

  /**
   * Captures authorized human acknowledgement.
   */
  async acknowledgeIncident(
    hospitalId: string,
    incidentId: string,
    userId: string,
    role: string,
    requestHospitalId: string,
  ) {
    const allowedAckRoles = [
      'HOSPITAL_ADMIN',
      'SYSTEM_ADMIN',
      'EXECUTIVE_SPONSOR',
      'LEGAL_DSA_DPA',
      'LEGAL_OFFICER',
      'LEGAL_COUNSEL',
      'DPO_PRIVACY',
      'DPO_OFFICER',
      'PRIVACY_OFFICER',
      'CLINICAL_GOVERNANCE',
      'CLINICAL_GOVERNANCE_OFFICER',
      'CHIEF_MEDICAL_OFFICER',
      'DBA_BACKUP_RECOVERY',
      'DBA_OFFICER',
      'SYSTEM_ADMINISTRATOR',
    ];
    this.validateAccess(requestHospitalId, hospitalId, role, allowedAckRoles);

    const incident = await this.prisma.governanceIncident.findUnique({
      where: { id: incidentId },
    });

    if (!incident || incident.hospitalId !== hospitalId) {
      throw new NotFoundException(`Governance incident [${incidentId}] not found for hospital [${hospitalId}]`);
    }

    if (incident.status === 'CLOSED') {
      throw new BadRequestException('Cannot acknowledge a closed governance incident.');
    }

    const updated = await this.prisma.governanceIncident.update({
      where: { id: incidentId },
      data: {
        status: incident.status === 'OPEN' ? 'ACKNOWLEDGED' : incident.status,
        acknowledgedBy: userId,
        acknowledgedAt: new Date(),
      },
    });

    await this.prisma.governanceIncidentEvent.create({
      data: {
        incidentId: incident.id,
        eventType: 'ACKNOWLEDGED',
        actorId: userId,
        actorRole: role,
        detailsJson: JSON.stringify({ acknowledgedAt: updated.acknowledgedAt }),
      },
    });

    await this.logAudit('GOVERNANCE_INCIDENT_ACKNOWLEDGED', { hospitalId, incidentId, userId, role }, userId, role);

    return updated;
  }

  /**
   * Assigns incident ownership to an authorized role.
   */
  async assignIncident(
    hospitalId: string,
    incidentId: string,
    ownerId: string,
    ownerRole: string,
    userId: string,
    role: string,
    requestHospitalId: string,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const incident = await this.prisma.governanceIncident.findUnique({
      where: { id: incidentId },
    });

    if (!incident || incident.hospitalId !== hospitalId) {
      throw new NotFoundException(`Governance incident [${incidentId}] not found.`);
    }

    if (incident.status === 'CLOSED') {
      throw new BadRequestException('Cannot assign a closed governance incident.');
    }

    const gateRoles = GATE_REQUIRED_ROLES[incident.gateKey as M25GateKey] || ['HOSPITAL_ADMIN', 'SYSTEM_ADMIN'];
    if (!gateRoles.includes(ownerRole)) {
      throw new ForbiddenException(
        `Owner role [${ownerRole}] is not authorized for gate [${incident.gateKey}]`,
      );
    }

    const isReassignment = !!incident.assignedOwnerId;
    const newStatus = incident.status === 'ACKNOWLEDGED' || incident.status === 'OPEN' ? 'ASSIGNED' : incident.status;

    const updated = await this.prisma.governanceIncident.update({
      where: { id: incidentId },
      data: {
        assignedOwnerId: ownerId,
        assignedOwnerRole: ownerRole,
        status: newStatus,
      },
    });

    await this.prisma.governanceIncidentEvent.create({
      data: {
        incidentId: incident.id,
        eventType: isReassignment ? 'REASSIGNED' : 'ASSIGNED',
        actorId: userId,
        actorRole: role,
        detailsJson: JSON.stringify({ assignedOwnerId: ownerId, assignedOwnerRole: ownerRole }),
      },
    });

    await this.logAudit(
      isReassignment ? 'GOVERNANCE_INCIDENT_REASSIGNED' : 'GOVERNANCE_INCIDENT_ASSIGNED',
      { hospitalId, incidentId, ownerId, ownerRole, userId, role },
      userId,
      role,
    );

    return updated;
  }

  /**
   * Escalates an overdue or unhandled governance incident.
   */
  async escalateIncident(
    hospitalId: string,
    incidentId: string,
    reason: string,
    userId: string,
    role: string,
    requestHospitalId: string,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const incident = await this.prisma.governanceIncident.findUnique({
      where: { id: incidentId },
    });

    if (!incident || incident.hospitalId !== hospitalId) {
      throw new NotFoundException(`Governance incident [${incidentId}] not found.`);
    }

    if (incident.status === 'CLOSED') {
      throw new BadRequestException('Cannot escalate a closed governance incident.');
    }

    const updated = await this.prisma.governanceIncident.update({
      where: { id: incidentId },
      data: {
        status: 'ESCALATED',
        isEscalated: true,
        escalationLevel: incident.escalationLevel + 1,
      },
    });

    await this.prisma.governanceIncidentEvent.create({
      data: {
        incidentId: incident.id,
        eventType: 'ESCALATED',
        actorId: userId,
        actorRole: role,
        detailsJson: JSON.stringify({ reason: reason || 'SLA threshold exceeded or manual escalation', level: updated.escalationLevel }),
      },
    });

    await this.logAudit('GOVERNANCE_INCIDENT_ESCALATED', { hospitalId, incidentId, reason, level: updated.escalationLevel }, userId, role);

    return updated;
  }

  /**
   * Submits a resolution summary following revalidation.
   */
  async resolveIncident(
    hospitalId: string,
    incidentId: string,
    resolutionSummary: string,
    userId: string,
    role: string,
    requestHospitalId: string,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    if (!resolutionSummary || resolutionSummary.trim().length === 0) {
      throw new BadRequestException('Explicit resolution summary is required to resolve a governance incident.');
    }

    const incident = await this.prisma.governanceIncident.findUnique({
      where: { id: incidentId },
    });

    if (!incident || incident.hospitalId !== hospitalId) {
      throw new NotFoundException(`Governance incident [${incidentId}] not found.`);
    }

    const updated = await this.prisma.governanceIncident.update({
      where: { id: incidentId },
      data: {
        status: 'RESOLVED',
        resolutionSummary: resolutionSummary.trim(),
        resolvedBy: userId,
        resolvedAt: new Date(),
      },
    });

    await this.prisma.governanceIncidentEvent.create({
      data: {
        incidentId: incident.id,
        eventType: 'RESOLUTION_SUBMITTED',
        actorId: userId,
        actorRole: role,
        detailsJson: JSON.stringify({ resolutionSummary: resolutionSummary.trim() }),
      },
    });

    await this.logAudit('GOVERNANCE_INCIDENT_RESOLUTION_SUBMITTED', { hospitalId, incidentId, userId, role, resolutionSummary }, userId, role);

    return updated;
  }

  /**
   * Performs server-side closure verification before allowing incident closure.
   */
  async closeIncident(
    hospitalId: string,
    incidentId: string,
    closureNotes: string,
    userId: string,
    role: string,
    requestHospitalId: string,
  ) {
    const requiredRoles = [
      'HOSPITAL_ADMIN',
      'SYSTEM_ADMIN',
      'EXECUTIVE_SPONSOR',
      'LEGAL_DSA_DPA',
      'LEGAL_OFFICER',
      'LEGAL_COUNSEL',
      'DPO_PRIVACY',
      'DPO_OFFICER',
      'PRIVACY_OFFICER',
      'CLINICAL_GOVERNANCE',
      'CLINICAL_GOVERNANCE_OFFICER',
      'CHIEF_MEDICAL_OFFICER',
      'DBA_BACKUP_RECOVERY',
      'DBA_OFFICER',
      'SYSTEM_ADMINISTRATOR',
    ];
    this.validateAccess(requestHospitalId, hospitalId, role, requiredRoles);

    const incident = await this.prisma.governanceIncident.findUnique({
      where: { id: incidentId },
    });

    if (!incident || incident.hospitalId !== hospitalId) {
      throw new NotFoundException(`Governance incident [${incidentId}] not found.`);
    }

    if (incident.status === 'CLOSED') {
      return incident; // Idempotent closure
    }

    // Server-Side Verification: Re-check M36 freeze state and change events
    const activeFreeze = await this.prisma.governanceSafetyFreeze.findFirst({
      where: { hospitalId, isFrozen: true, affectedGateKey: incident.gateKey },
    });

    const activeChanges = await this.prisma.governanceEvidenceChangeEvent.findMany({
      where: { hospitalId, gateKey: incident.gateKey, status: 'ACTIVE' },
    });

    const ledgerEntry = await this.prisma.governanceDecisionLedgerEntry.findFirst({
      where: { hospitalId, gateKey: incident.gateKey },
    });

    const blockingReasons: string[] = [];
    if (activeFreeze) {
      blockingReasons.push(`Active safety freeze [${activeFreeze.id}] still affects gate ${incident.gateKey}`);
    }
    if (activeChanges.length > 0) {
      blockingReasons.push(`${activeChanges.length} active change events remain unresolved for gate ${incident.gateKey}`);
    }
    if (ledgerEntry && ledgerEntry.revalidationStatus === 'REQUIRES_REVALIDATION') {
      blockingReasons.push(`Gate ${incident.gateKey} requires server-side revalidation before incident closure`);
    }

    if (blockingReasons.length > 0) {
      await this.prisma.governanceIncidentEvent.create({
        data: {
          incidentId: incident.id,
          eventType: 'CLOSURE_BLOCKED',
          actorId: userId,
          actorRole: role,
          detailsJson: JSON.stringify({ blockingReasons }),
        },
      });

      await this.logAudit('GOVERNANCE_INCIDENT_CLOSURE_BLOCKED', { hospitalId, incidentId, blockingReasons }, userId, role);

      throw new BadRequestException(
        `Closure blocked for incident [${incidentId}]: ${blockingReasons.join('; ')}`,
      );
    }

    const verificationResult = {
      verifiedAt: new Date().toISOString(),
      verifiedBy: userId,
      gateKey: incident.gateKey,
      m36FreezeActive: false,
      activeChangesCount: 0,
      revalidationStatus: ledgerEntry?.revalidationStatus || 'REVALIDATED',
    };

    const updated = await this.prisma.governanceIncident.update({
      where: { id: incidentId },
      data: {
        status: 'CLOSED',
        closedBy: userId,
        closedAt: new Date(),
        closureVerificationJson: JSON.stringify(verificationResult),
      },
    });

    await this.prisma.governanceIncidentEvent.create({
      data: {
        incidentId: incident.id,
        eventType: 'CLOSED',
        actorId: userId,
        actorRole: role,
        detailsJson: JSON.stringify(verificationResult),
      },
    });

    await this.logAudit('GOVERNANCE_INCIDENT_CLOSED', { hospitalId, incidentId, userId, role }, userId, role);

    return updated;
  }

  /**
   * Aggregates executive dashboard metrics.
   */
  async getDashboardOverview(
    hospitalId: string,
    userId: string,
    role: string,
    requestHospitalId: string,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const incidents = await this.prisma.governanceIncident.findMany({
      where: { hospitalId },
      orderBy: { createdAt: 'desc' },
      include: { incidentEvents: true },
    });

    const openIncidents = incidents.filter((i) => i.status !== 'CLOSED');
    const criticalIncidents = openIncidents.filter((i) => i.severity === 'CRITICAL');
    const highIncidents = openIncidents.filter((i) => i.severity === 'HIGH');
    const overdueIncidents = openIncidents.filter((i) => i.isOverdue || new Date() > new Date(i.slaDueAt));

    const activeFreezes = await this.prisma.governanceSafetyFreeze.findMany({
      where: { hospitalId, isFrozen: true },
    });

    const gateStatusMap: Record<string, any> = {};
    for (const gateKey of M25_GOVERNANCE_GATES) {
      const gateIncidents = openIncidents.filter((i) => i.gateKey === gateKey);
      const gateFreeze = activeFreezes.find((f) => f.affectedGateKey === gateKey);
      gateStatusMap[gateKey] = {
        gateKey,
        openIncidentCount: gateIncidents.length,
        hasCriticalIncident: gateIncidents.some((i) => i.severity === 'CRITICAL'),
        isFrozen: !!gateFreeze,
      };
    }

    await this.logAudit('GOVERNANCE_DASHBOARD_VIEWED', { hospitalId, openCount: openIncidents.length, criticalCount: criticalIncidents.length }, userId, role);

    return {
      hospitalId,
      executiveOverview: {
        openIncidentsCount: openIncidents.length,
        criticalIncidentsCount: criticalIncidents.length,
        highIncidentsCount: highIncidents.length,
        overdueIncidentsCount: overdueIncidents.length,
        activeFreezesCount: activeFreezes.length,
      },
      fiveGateStatus: gateStatusMap,
      incidents,
      disclaimer: 'Operational incident status does not constitute governance approval. Safety freezes remain controlled by M36.',
      pilotState: 'PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline',
      retrievedAt: new Date().toISOString(),
    };
  }

  classifySeverity(changeType: string): string {
    const criticals = ['CHECKSUM_INTEGRITY_FAILURE', 'EVIDENCE_REMOVED', 'PROVENANCE_MISMATCH', 'SAFETY_FREEZE'];
    const highs = ['EVIDENCE_EXPIRED', 'EVIDENCE_UNAVAILABLE', 'GOVERNANCE_STATE_CONFLICT', 'REVALIDATION_FAILURE'];
    const mediums = ['EVIDENCE_STALE', 'NON_CRITICAL_REVALIDATION'];

    if (criticals.includes(changeType)) return 'CRITICAL';
    if (highs.includes(changeType)) return 'HIGH';
    if (mediums.includes(changeType)) return 'MEDIUM';
    return 'LOW';
  }

  calculateSlaDueDate(severity: string, fromDate: Date = new Date()): Date {
    const hours = SLA_HOURS[severity] || 12;
    return new Date(fromDate.getTime() + hours * 3600 * 1000);
  }

  async evaluateOverdueAndEscalations(hospitalId: string) {
    const incidents = await this.prisma.governanceIncident.findMany({
      where: { hospitalId },
    });

    const updatedList: any[] = [];
    for (const inc of incidents) {
      if (inc.status !== 'CLOSED' && new Date() > new Date(inc.slaDueAt)) {
        const updated = await this.prisma.governanceIncident.update({
          where: { id: inc.id },
          data: { isOverdue: true },
        });
        updatedList.push(updated);
      } else {
        updatedList.push(inc);
      }
    }
    return updatedList;
  }

  buildIncidentNotificationPayload(incident: any, eventType: string) {
    return {
      hospitalId: incident.hospitalId,
      incidentId: incident.id,
      gateKey: incident.gateKey,
      recipientRole: incident.gateKey,
      severity: incident.severity,
      eventType,
      message: `Governance Incident [${incident.id}] for gate [${incident.gateKey}]: ${eventType} - ${incident.title}`,
      createdAt: new Date().toISOString(),
    };
  }
}
