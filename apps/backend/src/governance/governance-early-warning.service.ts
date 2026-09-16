import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { M25_GOVERNANCE_GATES, M25GateKey } from './governance-incident-response.service';

export type TimeWindow = '24H' | '7D' | '30D' | '90D';

export type WarningSeverity = 'INFO' | 'WARNING' | 'HIGH' | 'CRITICAL';
export type WarningStatus = 'ACTIVE' | 'ACKNOWLEDGED' | 'MITIGATION_RECOMMENDED' | 'CLEARED' | 'EXPIRED';
export type RiskTrajectory = 'IMPROVING' | 'STABLE' | 'WORSENING' | 'INSUFFICIENT_DATA';
export type RiskHorizon = 'NOW' | '7D' | '30D';

export type WarningType =
  | 'EVIDENCE_EXPIRY_APPROACHING'
  | 'EVIDENCE_FRESHNESS_DEGRADING'
  | 'EVIDENCE_INTEGRITY_REPETITION'
  | 'REVALIDATION_DEADLINE_APPROACHING'
  | 'REVALIDATION_FAILURE_REPETITION'
  | 'INCIDENT_RATE_INCREASING'
  | 'CRITICAL_INCIDENT_REPETITION'
  | 'ESCALATION_RATE_INCREASING'
  | 'SLA_COMPLIANCE_DEGRADING'
  | 'OVERDUE_INCIDENT_REPETITION'
  | 'SAFETY_FREEZE_REPETITION'
  | 'SAFETY_FREEZE_DURATION_INCREASING'
  | 'GOVERNANCE_FINDING_REPETITION'
  | 'GOVERNANCE_FRICTION_RECURRING'
  | 'OPERATIONAL_RISK_WORSENING';

export interface EvaluatedWarning {
  governanceGate: M25GateKey | 'ALL';
  warningType: WarningType;
  severity: WarningSeverity;
  sourceType: string;
  sourceReference?: string;
  metricValue?: string;
  thresholdValue?: string;
  trajectory: RiskTrajectory;
  riskHorizon: RiskHorizon;
  recommendedAction: string;
  responsibleArea: string;
  deduplicationKey: string;
  expiresAt?: Date;
  metadata?: any;
}

@Injectable()
export class GovernanceEarlyWarningService {
  private readonly logger = new Logger(GovernanceEarlyWarningService.name);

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
        resource: 'GOVERNANCE_EARLY_WARNING',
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
      throw new ForbiddenException('Patients and caregivers cannot access governance early warning intelligence');
    }

    if (requestHospitalId !== targetHospitalId && role !== 'SYSTEM_ADMIN') {
      throw new ForbiddenException(
        `Cross-hospital governance early warning access denied (${requestHospitalId} -> ${targetHospitalId})`,
      );
    }
  }

  public parseWindowDates(windowKey: TimeWindow): { startDate: Date; endDate: Date; prevStartDate: Date; prevEndDate: Date } {
    const validWindows: TimeWindow[] = ['24H', '7D', '30D', '90D'];
    if (!validWindows.includes(windowKey)) {
      throw new BadRequestException(`Invalid analytics window [${windowKey}]. Must be one of: 24H, 7D, 30D, 90D.`);
    }

    const endDate = new Date();
    let ms = 30 * 24 * 3600 * 1000;
    if (windowKey === '24H') ms = 24 * 3600 * 1000;
    if (windowKey === '7D') ms = 7 * 24 * 3600 * 1000;
    if (windowKey === '90D') ms = 90 * 24 * 3600 * 1000;

    const startDate = new Date(endDate.getTime() - ms);
    const prevEndDate = new Date(startDate.getTime());
    const prevStartDate = new Date(prevEndDate.getTime() - ms);

    return { startDate, endDate, prevStartDate, prevEndDate };
  }

  /**
   * Deterministic evaluation of all early warning signals across M32–M38.
   */
  public async evaluateAllWarnings(hospitalId: string, windowKey: TimeWindow = '30D'): Promise<EvaluatedWarning[]> {
    const { startDate, endDate, prevStartDate, prevEndDate } = this.parseWindowDates(windowKey);
    const warnings: EvaluatedWarning[] = [];

    // 1. M35 / M32 Evidence Expiry & Freshness Warnings
    const ledgerEntries = await this.prisma.governanceDecisionLedgerEntry.findMany({
      where: { hospitalId },
    });

    for (const entry of ledgerEntries) {
      if (entry.expiryDate) {
        const daysToExpiry = Math.ceil((new Date(entry.expiryDate).getTime() - new Date().getTime()) / (1000 * 3600 * 24));
        let severity: WarningSeverity | null = null;
        let riskHorizon: RiskHorizon = '30D';

        if (daysToExpiry <= 0) {
          severity = 'CRITICAL';
          riskHorizon = 'NOW';
        } else if (daysToExpiry <= 7) {
          severity = 'HIGH';
          riskHorizon = '7D';
        } else if (daysToExpiry <= 30) {
          severity = 'WARNING';
          riskHorizon = '30D';
        } else if (daysToExpiry > 30) {
          severity = 'INFO';
          riskHorizon = '30D';
        }

        if (severity) {
          warnings.push({
            governanceGate: entry.gateKey as M25GateKey,
            warningType: 'EVIDENCE_EXPIRY_APPROACHING',
            severity,
            sourceType: 'M35_LEDGER',
            sourceReference: entry.id,
            metricValue: `${daysToExpiry} days remaining`,
            thresholdValue: '30 days warning window',
            trajectory: daysToExpiry <= 7 ? 'WORSENING' : 'STABLE',
            riskHorizon,
            recommendedAction: 'Review evidence package and initiate authorized revalidation.',
            responsibleArea: entry.gateKey,
            deduplicationKey: `${hospitalId}:${entry.gateKey}:EVIDENCE_EXPIRY_APPROACHING:${entry.id}`,
            expiresAt: entry.expiryDate,
          });
        }
      }

      // Freshness check
      if (entry.freshnessStatus === 'EXPIRING' || entry.freshnessStatus === 'EXPIRED') {
        warnings.push({
          governanceGate: entry.gateKey as M25GateKey,
          warningType: 'EVIDENCE_FRESHNESS_DEGRADING',
          severity: entry.freshnessStatus === 'EXPIRED' ? 'HIGH' : 'WARNING',
          sourceType: 'M35_LEDGER',
          sourceReference: entry.id,
          metricValue: entry.freshnessStatus,
          thresholdValue: 'FRESH',
          trajectory: 'WORSENING',
          riskHorizon: '30D',
          recommendedAction: 'Update stale evidence artifacts and verify provenance integrity.',
          responsibleArea: entry.gateKey,
          deduplicationKey: `${hospitalId}:${entry.gateKey}:EVIDENCE_FRESHNESS_DEGRADING:${entry.id}`,
        });
      }
    }

    // 2. M37 Incidents Trends & Repetition
    const currentIncidents = await this.prisma.governanceIncident.findMany({
      where: { hospitalId, createdAt: { gte: startDate, lte: endDate } },
    });

    const prevIncidents = await this.prisma.governanceIncident.findMany({
      where: { hospitalId, createdAt: { gte: prevStartDate, lte: prevEndDate } },
    });

    // Incident Rate Trend
    if (currentIncidents.length > prevIncidents.length) {
      warnings.push({
        governanceGate: 'ALL',
        warningType: 'INCIDENT_RATE_INCREASING',
        severity: currentIncidents.length >= 5 ? 'HIGH' : 'WARNING',
        sourceType: 'M37_INCIDENT',
        metricValue: `${currentIncidents.length} incidents in window (vs ${prevIncidents.length} previous)`,
        thresholdValue: `Previous window baseline (${prevIncidents.length})`,
        trajectory: 'WORSENING',
        riskHorizon: '30D',
        recommendedAction: 'Investigate underlying incident root causes and increase operational monitoring.',
        responsibleArea: 'CLINICAL_GOVERNANCE',
        deduplicationKey: `${hospitalId}:ALL:INCIDENT_RATE_INCREASING:${windowKey}`,
      });
    }

    // Critical Incident Repetition
    const criticalIncidents = currentIncidents.filter((i) => i.severity === 'CRITICAL');
    if (criticalIncidents.length >= 3) {
      warnings.push({
        governanceGate: 'ALL',
        warningType: 'CRITICAL_INCIDENT_REPETITION',
        severity: 'CRITICAL',
        sourceType: 'M37_INCIDENT',
        metricValue: `${criticalIncidents.length} critical incidents detected`,
        thresholdValue: '≥ 3 critical incidents threshold',
        trajectory: 'WORSENING',
        riskHorizon: 'NOW',
        recommendedAction: 'Convene immediate governance review committee and audit affected components.',
        responsibleArea: 'EXECUTIVE_SPONSOR',
        deduplicationKey: `${hospitalId}:ALL:CRITICAL_INCIDENT_REPETITION:${windowKey}`,
      });
    }

    // Escalations Warning
    const escalatedIncidents = currentIncidents.filter((i) => i.isEscalated);
    if (escalatedIncidents.length > 0) {
      warnings.push({
        governanceGate: 'ALL',
        warningType: 'ESCALATION_RATE_INCREASING',
        severity: escalatedIncidents.length >= 3 ? 'HIGH' : 'WARNING',
        sourceType: 'M37_SLA',
        metricValue: `${escalatedIncidents.length} escalated incidents`,
        thresholdValue: '0 escalations expected',
        trajectory: 'WORSENING',
        riskHorizon: '7D',
        recommendedAction: 'Review incident response capacity and overdue escalation bottlenecks.',
        responsibleArea: 'CLINICAL_GOVERNANCE',
        deduplicationKey: `${hospitalId}:ALL:ESCALATION_RATE_INCREASING:${windowKey}`,
      });
    }

    // Overdue Incident Repetition
    const overdueIncidents = currentIncidents.filter((i) => i.isOverdue || new Date() > new Date(i.slaDueAt));
    if (overdueIncidents.length >= 2) {
      warnings.push({
        governanceGate: 'ALL',
        warningType: 'OVERDUE_INCIDENT_REPETITION',
        severity: overdueIncidents.length >= 4 ? 'HIGH' : 'WARNING',
        sourceType: 'M37_SLA',
        metricValue: `${overdueIncidents.length} overdue incidents`,
        thresholdValue: '< 2 overdue threshold',
        trajectory: 'WORSENING',
        riskHorizon: '7D',
        recommendedAction: 'Assign dedicated incident owners to resolve overdue governance tasks.',
        responsibleArea: 'DBA_BACKUP_RECOVERY',
        deduplicationKey: `${hospitalId}:ALL:OVERDUE_INCIDENT_REPETITION:${windowKey}`,
      });
    }

    // 3. M38 SLA Degradation
    const calculateSlaCompliance = (incidentsList: typeof currentIncidents): number | 'INSUFFICIENT_DATA' => {
      const closed = incidentsList.filter((i) => i.status === 'CLOSED' || i.status === 'RESOLVED');
      if (closed.length === 0) return 'INSUFFICIENT_DATA';
      const met = closed.filter((i) => !i.isOverdue);
      return Math.round((met.length / closed.length) * 100);
    };

    const currentSlaRate = calculateSlaCompliance(currentIncidents);
    const prevSlaRate = calculateSlaCompliance(prevIncidents);

    if (typeof currentSlaRate === 'number' && typeof prevSlaRate === 'number') {
      if (currentSlaRate < prevSlaRate) {
        warnings.push({
          governanceGate: 'ALL',
          warningType: 'SLA_COMPLIANCE_DEGRADING',
          severity: currentSlaRate < 80 ? 'HIGH' : 'WARNING',
          sourceType: 'M37_SLA',
          metricValue: `SLA Compliance ${currentSlaRate}% (down from ${prevSlaRate}%)`,
          thresholdValue: `Previous SLA rate ${prevSlaRate}%`,
          trajectory: 'WORSENING',
          riskHorizon: '7D',
          recommendedAction: 'Review incident response capacity and overdue incidents.',
          responsibleArea: 'CLINICAL_GOVERNANCE',
          deduplicationKey: `${hospitalId}:ALL:SLA_COMPLIANCE_DEGRADING:${windowKey}`,
        });
      }
    }

    // 4. M36 Safety Freeze & Revalidation Warnings
    const activeFreezes = await this.prisma.governanceSafetyFreeze.findMany({
      where: { hospitalId, isFrozen: true },
    });

    const recentFreezes = await this.prisma.governanceSafetyFreeze.findMany({
      where: { hospitalId, createdAt: { gte: startDate, lte: endDate } },
    });

    if (recentFreezes.length >= 2) {
      warnings.push({
        governanceGate: 'ALL',
        warningType: 'SAFETY_FREEZE_REPETITION',
        severity: 'HIGH',
        sourceType: 'M36_FREEZE',
        metricValue: `${recentFreezes.length} safety freeze events in window`,
        thresholdValue: '< 2 safety freezes threshold',
        trajectory: 'WORSENING',
        riskHorizon: 'NOW',
        recommendedAction: 'Review recurring evidence integrity/change events causing safety freezes.',
        responsibleArea: 'DPO_PRIVACY',
        deduplicationKey: `${hospitalId}:ALL:SAFETY_FREEZE_REPETITION:${windowKey}`,
      });
    }

    for (const freeze of activeFreezes) {
      const hoursFrozen = Math.round((new Date().getTime() - new Date(freeze.frozenAt).getTime()) / (1000 * 3600));
      if (hoursFrozen >= 48) {
        warnings.push({
          governanceGate: (freeze.affectedGateKey as M25GateKey) || 'ALL',
          warningType: 'SAFETY_FREEZE_DURATION_INCREASING',
          severity: hoursFrozen >= 168 ? 'CRITICAL' : 'HIGH',
          sourceType: 'M36_FREEZE',
          sourceReference: freeze.id,
          metricValue: `Active safety freeze for ${hoursFrozen} hours`,
          thresholdValue: '48 hours threshold',
          trajectory: 'WORSENING',
          riskHorizon: 'NOW',
          recommendedAction: 'Execute safety remediation protocol to resolve freeze conditions.',
          responsibleArea: freeze.affectedGateKey || 'CLINICAL_GOVERNANCE',
          deduplicationKey: `${hospitalId}:${freeze.affectedGateKey || 'ALL'}:SAFETY_FREEZE_DURATION_INCREASING:${freeze.id}`,
        });
      }
    }

    // Revalidation Records Check
    const revalRecords = await this.prisma.governanceRevalidationRecord.findMany({
      where: { hospitalId, createdAt: { gte: startDate, lte: endDate } },
    });

    const failedRevals = revalRecords.filter((r) => r.status === 'REVALIDATION_FAILED' || r.outcome === 'FAILED' || r.outcome === 'REJECTED');
    if (failedRevals.length >= 2) {
      warnings.push({
        governanceGate: 'ALL',
        warningType: 'REVALIDATION_FAILURE_REPETITION',
        severity: 'HIGH',
        sourceType: 'M36_REVALIDATION',
        metricValue: `${failedRevals.length} failed revalidation attempts`,
        thresholdValue: '< 2 failed revalidations threshold',
        trajectory: 'WORSENING',
        riskHorizon: '7D',
        recommendedAction: 'Review outstanding evidence and governance findings.',
        responsibleArea: 'LEGAL_DSA_DPA',
        deduplicationKey: `${hospitalId}:ALL:REVALIDATION_FAILURE_REPETITION:${windowKey}`,
      });
    }

    // 5. M36 Evidence Change Events Mismatch Check
    const checksumEvents = await this.prisma.governanceEvidenceChangeEvent.findMany({
      where: {
        hospitalId,
        changeType: { in: ['CHECKSUM_CHANGED', 'PROVENANCE_MISMATCH', 'EVIDENCE_EXPIRED'] },
        createdAt: { gte: startDate, lte: endDate },
      },
    });

    if (checksumEvents.length >= 2) {
      warnings.push({
        governanceGate: 'ALL',
        warningType: 'EVIDENCE_INTEGRITY_REPETITION',
        severity: 'CRITICAL',
        sourceType: 'M36_FREEZE',
        metricValue: `${checksumEvents.length} evidence checksum/integrity events`,
        thresholdValue: '< 2 integrity events threshold',
        trajectory: 'WORSENING',
        riskHorizon: 'NOW',
        recommendedAction: 'Conduct audit of evidence package checksums and cryptographic signatures.',
        responsibleArea: 'DBA_BACKUP_RECOVERY',
        deduplicationKey: `${hospitalId}:ALL:EVIDENCE_INTEGRITY_REPETITION:${windowKey}`,
      });
    }

    // 6. Overall Operational Risk Trajectory Assessment
    const calculateScore = (incidents: typeof currentIncidents, freezesCount: number) => {
      let score = 0;
      score += incidents.filter((i) => i.severity === 'CRITICAL').length * 25;
      score += incidents.filter((i) => i.severity === 'HIGH').length * 10;
      score += freezesCount * 20;
      score += incidents.filter((i) => i.isOverdue || new Date() > new Date(i.slaDueAt)).length * 10;
      score += incidents.filter((i) => i.isEscalated).length * 15;
      return Math.min(100, Math.max(0, score));
    };

    const currentScore = calculateScore(currentIncidents, activeFreezes.length);
    const prevScore = calculateScore(prevIncidents, 0);

    if (currentScore > prevScore && currentScore >= 25) {
      warnings.push({
        governanceGate: 'ALL',
        warningType: 'OPERATIONAL_RISK_WORSENING',
        severity: currentScore >= 50 ? 'HIGH' : 'WARNING',
        sourceType: 'M38_TREND',
        metricValue: `Risk Score increased from ${prevScore} to ${currentScore}`,
        thresholdValue: `Previous Risk Score ${prevScore}`,
        trajectory: 'WORSENING',
        riskHorizon: '30D',
        recommendedAction: 'Review high-risk operational metrics and assign governance interventions.',
        responsibleArea: 'EXECUTIVE_SPONSOR',
        deduplicationKey: `${hospitalId}:ALL:OPERATIONAL_RISK_WORSENING:${windowKey}`,
      });
    }

    return warnings;
  }

  /**
   * Evaluates warnings dynamically, updates existing records, clears resolved ones, and persists results safely.
   */
  public async evaluateAndPersistWarnings(
    hospitalId: string,
    windowKey: TimeWindow = '30D',
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);
    const evaluatedList = await this.evaluateAllWarnings(hospitalId, windowKey);

    const activeKeys = new Set<string>();

    for (const item of evaluatedList) {
      activeKeys.add(item.deduplicationKey);

      await this.prisma.governanceEarlyWarning.upsert({
        where: { deduplicationKey: item.deduplicationKey },
        create: {
          hospitalId,
          governanceGate: item.governanceGate,
          warningType: item.warningType,
          severity: item.severity,
          status: 'ACTIVE',
          sourceType: item.sourceType,
          sourceReference: item.sourceReference,
          metricValue: item.metricValue,
          thresholdValue: item.thresholdValue,
          trajectory: item.trajectory,
          riskHorizon: item.riskHorizon,
          recommendedAction: item.recommendedAction,
          responsibleArea: item.responsibleArea,
          deduplicationKey: item.deduplicationKey,
          expiresAt: item.expiresAt,
          firstDetectedAt: new Date(),
          lastDetectedAt: new Date(),
        },
        update: {
          severity: item.severity,
          metricValue: item.metricValue,
          trajectory: item.trajectory,
          lastDetectedAt: new Date(),
        },
      });
    }

    // Mark active warnings that were not re-detected as CLEARED
    const existingActive = await this.prisma.governanceEarlyWarning.findMany({
      where: { hospitalId, status: 'ACTIVE' },
    });

    for (const w of existingActive) {
      if (!activeKeys.has(w.deduplicationKey)) {
        await this.prisma.governanceEarlyWarning.update({
          where: { id: w.id },
          data: { status: 'CLEARED', clearedAt: new Date() },
        });

        await this.logAudit('GOVERNANCE_EARLY_WARNING_CLEARED', { warningId: w.id, warningType: w.warningType }, userId, role);
      }
    }

    await this.logAudit('GOVERNANCE_EARLY_WARNING_ANALYTICS_REQUESTED', { hospitalId, windowKey, detectedCount: evaluatedList.length }, userId, role);
    return evaluatedList;
  }

  /**
   * Executive Overview Aggregator across the bounded time window.
   */
  async getOverview(
    hospitalId: string,
    windowKey: TimeWindow = '30D',
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);
    await this.evaluateAndPersistWarnings(hospitalId, windowKey, userId, role, requestHospitalId);

    const warnings = await this.prisma.governanceEarlyWarning.findMany({
      where: { hospitalId, status: { in: ['ACTIVE', 'ACKNOWLEDGED'] } },
    });

    const criticalCount = warnings.filter((w) => w.severity === 'CRITICAL').length;
    const highCount = warnings.filter((w) => w.severity === 'HIGH').length;
    const warningCount = warnings.filter((w) => w.severity === 'WARNING').length;
    const infoCount = warnings.filter((w) => w.severity === 'INFO').length;

    const upcomingExpiryCount = warnings.filter((w) => w.warningType === 'EVIDENCE_EXPIRY_APPROACHING').length;
    const revalidationCount = warnings.filter((w) => w.warningType === 'REVALIDATION_DEADLINE_APPROACHING' || w.warningType === 'REVALIDATION_FAILURE_REPETITION').length;
    const slaWarningCount = warnings.filter((w) => w.warningType === 'SLA_COMPLIANCE_DEGRADING' || w.warningType === 'OVERDUE_INCIDENT_REPETITION').length;
    const escalationCount = warnings.filter((w) => w.warningType === 'ESCALATION_RATE_INCREASING').length;
    const freezeWarningCount = warnings.filter((w) => w.warningType === 'SAFETY_FREEZE_REPETITION' || w.warningType === 'SAFETY_FREEZE_DURATION_INCREASING').length;

    let riskTrajectory: RiskTrajectory = 'STABLE';
    const worseningWarnings = warnings.filter((w) => w.trajectory === 'WORSENING');
    if (criticalCount > 0 || highCount > 0 || worseningWarnings.length > 0) {
      riskTrajectory = 'WORSENING';
    } else if (warnings.length === 0) {
      riskTrajectory = 'STABLE';
    }

    await this.logAudit('GOVERNANCE_EARLY_WARNING_VIEWED', { hospitalId, windowKey, activeWarnings: warnings.length }, userId, role);

    return {
      hospitalId,
      windowKey,
      riskTrajectory,
      activeWarningsCount: warnings.length,
      severityBreakdown: {
        criticalCount,
        highCount,
        warningCount,
        infoCount,
      },
      categoryBreakdown: {
        upcomingExpiryCount,
        revalidationCount,
        slaWarningCount,
        escalationCount,
        freezeWarningCount,
      },
      governanceBoundaryNotice: 'Early warnings are advisory and do not constitute governance approval.',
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
   * Five-Gate Early-Warning Matrix Analytics.
   */
  async getGateMatrix(
    hospitalId: string,
    windowKey: TimeWindow = '30D',
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);
    await this.evaluateAndPersistWarnings(hospitalId, windowKey, userId, role, requestHospitalId);

    const warnings = await this.prisma.governanceEarlyWarning.findMany({
      where: { hospitalId, status: { in: ['ACTIVE', 'ACKNOWLEDGED'] } },
    });

    const matrix: Record<string, any> = {};

    for (const gateKey of M25_GOVERNANCE_GATES) {
      const gateWarnings = warnings.filter((w) => w.governanceGate === gateKey || w.governanceGate === 'ALL');
      const criticalCount = gateWarnings.filter((w) => w.severity === 'CRITICAL').length;
      const highCount = gateWarnings.filter((w) => w.severity === 'HIGH').length;

      let gateTrajectory: RiskTrajectory = 'STABLE';
      if (criticalCount > 0 || highCount > 0) gateTrajectory = 'WORSENING';

      matrix[gateKey] = {
        gateKey,
        trajectory: gateTrajectory,
        activeWarningsCount: gateWarnings.length,
        criticalCount,
        highCount,
        evidenceExpiryWarnings: gateWarnings.filter((w) => w.warningType === 'EVIDENCE_EXPIRY_APPROACHING').length,
        revalidationWarnings: gateWarnings.filter((w) => w.warningType === 'REVALIDATION_FAILURE_REPETITION' || w.warningType === 'REVALIDATION_DEADLINE_APPROACHING').length,
        incidentWarnings: gateWarnings.filter((w) => w.warningType === 'INCIDENT_RATE_INCREASING' || w.warningType === 'CRITICAL_INCIDENT_REPETITION').length,
        escalationWarnings: gateWarnings.filter((w) => w.warningType === 'ESCALATION_RATE_INCREASING').length,
        freezeWarnings: gateWarnings.filter((w) => w.warningType === 'SAFETY_FREEZE_REPETITION' || w.warningType === 'SAFETY_FREEZE_DURATION_INCREASING').length,
        recommendedAttention: gateWarnings.length > 0 ? gateWarnings[0].recommendedAction : 'Monitor gate parameters routinely.',
        gateApprovalState: 'NOT_VERIFIED',
      };
    }

    return {
      hospitalId,
      windowKey,
      matrix,
      retrievedAt: new Date().toISOString(),
    };
  }

  /**
   * Warnings feed with optional filtering.
   */
  async getWarningsFeed(
    hospitalId: string,
    statusFilter?: WarningStatus,
    severityFilter?: WarningSeverity,
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const whereClause: any = { hospitalId };
    if (statusFilter) whereClause.status = statusFilter;
    if (severityFilter) whereClause.severity = severityFilter;

    const warnings = await this.prisma.governanceEarlyWarning.findMany({
      where: whereClause,
      orderBy: [{ severity: 'desc' }, { createdAt: 'desc' }],
    });

    return {
      hospitalId,
      totalCount: warnings.length,
      warnings,
      retrievedAt: new Date().toISOString(),
    };
  }

  /**
   * Human Acknowledgement of an Early Warning.
   */
  async acknowledgeWarning(
    id: string,
    hospitalId: string,
    userId: string,
    role: string,
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);

    const warning = await this.prisma.governanceEarlyWarning.findFirst({
      where: { id, hospitalId },
    });

    if (!warning) {
      throw new NotFoundException(`Early warning [${id}] not found for hospital [${hospitalId}]`);
    }

    const updated = await this.prisma.governanceEarlyWarning.update({
      where: { id },
      data: {
        status: 'ACKNOWLEDGED',
        acknowledgedAt: new Date(),
        acknowledgedBy: userId,
      },
    });

    await this.logAudit('GOVERNANCE_EARLY_WARNING_ACKNOWLEDGED', { warningId: id, acknowledgedBy: userId }, userId, role);

    return updated;
  }

  /**
   * AI Summary Generator (Strict Read-Only with [AI-GENERATED — HUMAN REVIEW REQUIRED]).
   */
  async getAiSummary(
    hospitalId: string,
    windowKey: TimeWindow = '30D',
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);
    const overview = await this.getOverview(hospitalId, windowKey, userId, role, requestHospitalId);
    const warnings = await this.prisma.governanceEarlyWarning.findMany({
      where: { hospitalId, status: 'ACTIVE' },
      take: 5,
      orderBy: { severity: 'desc' },
    });

    const summaryText = `[AI-GENERATED — HUMAN REVIEW REQUIRED] Executive Early-Warning Analysis for Hospital [${hospitalId}]: Current Operational Risk Trajectory is ${overview.riskTrajectory}. Identified ${overview.activeWarningsCount} active preventive warnings (${overview.severityBreakdown.criticalCount} critical, ${overview.severityBreakdown.highCount} high). ${warnings.map((w) => `Gate [${w.governanceGate}]: ${w.warningType} (${w.severity})`).join('; ')}. Early warnings are advisory and do not alter canonical gate verification or pilot activation state.`;

    return {
      hospitalId,
      windowKey,
      aiSummary: summaryText,
      disclaimer: '[AI-GENERATED — HUMAN REVIEW REQUIRED]',
      generatedAt: new Date().toISOString(),
    };
  }
}
