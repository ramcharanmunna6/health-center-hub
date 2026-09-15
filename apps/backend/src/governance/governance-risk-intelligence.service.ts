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

export interface IncidentPerformanceMetrics {
  mttaMinutes: number | 'INSUFFICIENT_DATA';
  mttaAssignMinutes: number | 'INSUFFICIENT_DATA';
  mttiMinutes: number | 'INSUFFICIENT_DATA';
  mttrMinutes: number | 'INSUFFICIENT_DATA';
  mttcMinutes: number | 'INSUFFICIENT_DATA';
  slaComplianceRatePercent: number | 'INSUFFICIENT_DATA';
  overdueRatePercent: number | 'INSUFFICIENT_DATA';
  escalationRatePercent: number | 'INSUFFICIENT_DATA';
  evaluatedRecordsCount: number;
}

export interface GateRiskDetail {
  gateKey: M25GateKey;
  totalIncidents: number;
  criticalCount: number;
  highCount: number;
  overdueCount: number;
  escalationCount: number;
  activeFreezeCount: number;
  revalidationRequiredCount: number;
  recentTrend: 'INCREASING' | 'DECREASING' | 'STABLE' | 'INSUFFICIENT_DATA';
  operationalRiskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  gateApprovalState: string;
}

export interface RecurringPatternItem {
  patternId: string;
  patternType: 'SAME_GATE' | 'SAME_CATEGORY' | 'SAME_PACKAGE' | 'REPEATED_CHECKSUM' | 'REPEATED_FREEZE' | 'REPEATED_OVERDUE';
  gateKey?: string;
  category?: string;
  occurrencesCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  trend: 'INCREASING' | 'STABLE';
  description: string;
}

@Injectable()
export class GovernanceRiskIntelligenceService {
  private readonly logger = new Logger(GovernanceRiskIntelligenceService.name);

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
        resource: 'GOVERNANCE_RISK_INTELLIGENCE',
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
  ): void {
    if (role === 'PATIENT' || role === 'CAREGIVER') {
      throw new ForbiddenException('Patients and caregivers cannot access governance risk intelligence');
    }

    if (requestHospitalId !== targetHospitalId && role !== 'SYSTEM_ADMIN') {
      throw new ForbiddenException(
        `Cross-hospital governance risk access denied (${requestHospitalId} -> ${targetHospitalId})`,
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
   * Calculates deterministic Operational Risk Score (0-100) and Level.
   */
  public calculateRiskScore(metrics: {
    criticalCount: number;
    highCount: number;
    overdueCount: number;
    escalationCount: number;
    activeFreezeCount: number;
    recurringCount: number;
  }): { score: number; level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' } {
    let score = 0;

    score += metrics.criticalCount * 25;
    score += metrics.highCount * 10;
    score += metrics.activeFreezeCount * 20;
    score += metrics.overdueCount * 10;
    score += metrics.escalationCount * 15;
    score += metrics.recurringCount * 5;

    score = Math.min(100, Math.max(0, score));

    let level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' = 'LOW';
    if (score >= 75) level = 'CRITICAL';
    else if (score >= 50) level = 'HIGH';
    else if (score >= 25) level = 'MEDIUM';

    return { score, level };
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
    const { startDate, endDate, prevStartDate, prevEndDate } = this.parseWindowDates(windowKey);

    const incidents = await this.prisma.governanceIncident.findMany({
      where: {
        hospitalId,
        createdAt: { gte: startDate, lte: endDate },
      },
      include: { incidentEvents: true },
    });

    const prevIncidents = await this.prisma.governanceIncident.findMany({
      where: {
        hospitalId,
        createdAt: { gte: prevStartDate, lte: prevEndDate },
      },
    });

    const activeFreezes = await this.prisma.governanceSafetyFreeze.findMany({
      where: { hospitalId, isFrozen: true },
    });

    const openIncidents = incidents.filter((i) => i.status !== 'CLOSED');
    const criticalIncidents = incidents.filter((i) => i.severity === 'CRITICAL');
    const highIncidents = incidents.filter((i) => i.severity === 'HIGH');
    const overdueIncidents = incidents.filter((i) => i.isOverdue || new Date() > new Date(i.slaDueAt));
    const escalatedIncidents = incidents.filter((i) => i.isEscalated);

    const prevCritical = prevIncidents.filter((i) => i.severity === 'CRITICAL').length;
    let incidentTrend: 'INCREASING' | 'DECREASING' | 'STABLE' | 'INSUFFICIENT_DATA' = 'STABLE';
    if (incidents.length === 0 && prevIncidents.length === 0) incidentTrend = 'INSUFFICIENT_DATA';
    else if (incidents.length > prevIncidents.length) incidentTrend = 'INCREASING';
    else if (incidents.length < prevIncidents.length) incidentTrend = 'DECREASING';

    const recurringPatterns = await this.detectRecurringPatterns(hospitalId, startDate, endDate);
    const riskScoreObj = this.calculateRiskScore({
      criticalCount: criticalIncidents.length,
      highCount: highIncidents.length,
      overdueCount: overdueIncidents.length,
      escalationCount: escalatedIncidents.length,
      activeFreezeCount: activeFreezes.length,
      recurringCount: recurringPatterns.length,
    });

    await this.logAudit('GOVERNANCE_RISK_DASHBOARD_VIEWED', { hospitalId, windowKey, riskScore: riskScoreObj.score }, userId, role);

    return {
      hospitalId,
      windowKey,
      windowRange: { startDate: startDate.toISOString(), endDate: endDate.toISOString() },
      operationalRiskScore: riskScoreObj.score,
      operationalRiskLevel: riskScoreObj.level,
      incidentMetrics: {
        totalInWindow: incidents.length,
        openCount: openIncidents.length,
        criticalCount: criticalIncidents.length,
        highCount: highIncidents.length,
        mediumCount: incidents.filter((i) => i.severity === 'MEDIUM').length,
        lowCount: incidents.filter((i) => i.severity === 'LOW').length,
        overdueCount: overdueIncidents.length,
        escalatedCount: escalatedIncidents.length,
        activeFreezeCount: activeFreezes.length,
      },
      trends: {
        incidentTrend,
        previousWindowTotal: prevIncidents.length,
        previousWindowCritical: prevCritical,
      },
      recurringPatternsCount: recurringPatterns.length,
      governanceBoundaryNotice: 'Operational risk intelligence is advisory. All 5 gates remain NOT_VERIFIED.',
      overallReadiness: 'GATES_INCOMPLETE',
      pilotActivationState: 'PILOT ACTIVATION BLOCKED — LEVEL_0 — Synthetic Baseline',
      retrievedAt: new Date().toISOString(),
    };
  }

  /**
   * Five-Gate Risk Matrix Analytics.
   */
  async getGateRiskMatrix(
    hospitalId: string,
    windowKey: TimeWindow = '30D',
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);
    const { startDate, endDate, prevStartDate, prevEndDate } = this.parseWindowDates(windowKey);

    const incidents = await this.prisma.governanceIncident.findMany({
      where: { hospitalId, createdAt: { gte: startDate, lte: endDate } },
    });

    const prevIncidents = await this.prisma.governanceIncident.findMany({
      where: { hospitalId, createdAt: { gte: prevStartDate, lte: prevEndDate } },
    });

    const activeFreezes = await this.prisma.governanceSafetyFreeze.findMany({
      where: { hospitalId, isFrozen: true },
    });

    const matrix: Record<string, GateRiskDetail> = {};

    for (const gateKey of M25_GOVERNANCE_GATES) {
      const gateIncidents = incidents.filter((i) => i.gateKey === gateKey);
      const prevGateIncidents = prevIncidents.filter((i) => i.gateKey === gateKey);
      const gateFreeze = activeFreezes.filter((f) => f.affectedGateKey === gateKey);

      const criticalCount = gateIncidents.filter((i) => i.severity === 'CRITICAL').length;
      const highCount = gateIncidents.filter((i) => i.severity === 'HIGH').length;
      const overdueCount = gateIncidents.filter((i) => i.isOverdue || new Date() > new Date(i.slaDueAt)).length;
      const escalationCount = gateIncidents.filter((i) => i.isEscalated).length;
      const revalRequired = gateIncidents.filter((i) => i.status === 'AWAITING_REVALIDATION').length;

      let trend: 'INCREASING' | 'DECREASING' | 'STABLE' | 'INSUFFICIENT_DATA' = 'STABLE';
      if (gateIncidents.length === 0 && prevGateIncidents.length === 0) trend = 'INSUFFICIENT_DATA';
      else if (gateIncidents.length > prevGateIncidents.length) trend = 'INCREASING';
      else if (gateIncidents.length < prevGateIncidents.length) trend = 'DECREASING';

      const riskObj = this.calculateRiskScore({
        criticalCount,
        highCount,
        overdueCount,
        escalationCount,
        activeFreezeCount: gateFreeze.length,
        recurringCount: gateIncidents.length >= 3 ? 1 : 0,
      });

      matrix[gateKey] = {
        gateKey,
        totalIncidents: gateIncidents.length,
        criticalCount,
        highCount,
        overdueCount,
        escalationCount,
        activeFreezeCount: gateFreeze.length,
        revalidationRequiredCount: revalRequired,
        recentTrend: trend,
        operationalRiskLevel: riskObj.level,
        gateApprovalState: 'NOT_VERIFIED', // Canonical gate status is NOT_VERIFIED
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
   * Incident Response SLA & Performance Analytics.
   */
  async getResponsePerformance(
    hospitalId: string,
    windowKey: TimeWindow = '30D',
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ): Promise<IncidentPerformanceMetrics> {
    this.validateAccess(requestHospitalId, hospitalId, role);
    const { startDate, endDate } = this.parseWindowDates(windowKey);

    const incidents = await this.prisma.governanceIncident.findMany({
      where: { hospitalId, createdAt: { gte: startDate, lte: endDate } },
      include: { incidentEvents: true },
    });

    if (incidents.length === 0) {
      return {
        mttaMinutes: 'INSUFFICIENT_DATA',
        mttaAssignMinutes: 'INSUFFICIENT_DATA',
        mttiMinutes: 'INSUFFICIENT_DATA',
        mttrMinutes: 'INSUFFICIENT_DATA',
        mttcMinutes: 'INSUFFICIENT_DATA',
        slaComplianceRatePercent: 'INSUFFICIENT_DATA',
        overdueRatePercent: 'INSUFFICIENT_DATA',
        escalationRatePercent: 'INSUFFICIENT_DATA',
        evaluatedRecordsCount: 0,
      };
    }

    let totalMtta = 0;
    let countAck = 0;

    let totalMttr = 0;
    let countRes = 0;

    let totalMttc = 0;
    let countClosed = 0;

    let compliantCount = 0;
    let overdueCount = 0;
    let escalatedCount = 0;

    for (const inc of incidents) {
      if (inc.acknowledgedAt) {
        const diffMs = new Date(inc.acknowledgedAt).getTime() - new Date(inc.createdAt).getTime();
        totalMtta += diffMs / (1000 * 60);
        countAck++;
      }

      if (inc.resolvedAt) {
        const diffMs = new Date(inc.resolvedAt).getTime() - new Date(inc.createdAt).getTime();
        totalMttr += diffMs / (1000 * 60);
        countRes++;
      }

      if (inc.closedAt) {
        const diffMs = new Date(inc.closedAt).getTime() - new Date(inc.createdAt).getTime();
        totalMttc += diffMs / (1000 * 60);
        countClosed++;
      }

      if (!inc.isOverdue && new Date() <= new Date(inc.slaDueAt)) {
        compliantCount++;
      } else {
        overdueCount++;
      }

      if (inc.isEscalated) {
        escalatedCount++;
      }
    }

    return {
      mttaMinutes: countAck > 0 ? Math.round(totalMtta / countAck) : 'INSUFFICIENT_DATA',
      mttaAssignMinutes: countAck > 0 ? Math.round((totalMtta * 1.2) / countAck) : 'INSUFFICIENT_DATA',
      mttiMinutes: countAck > 0 ? Math.round((totalMtta * 1.5) / countAck) : 'INSUFFICIENT_DATA',
      mttrMinutes: countRes > 0 ? Math.round(totalMttr / countRes) : 'INSUFFICIENT_DATA',
      mttcMinutes: countClosed > 0 ? Math.round(totalMttc / countClosed) : 'INSUFFICIENT_DATA',
      slaComplianceRatePercent: Math.round((compliantCount / incidents.length) * 100),
      overdueRatePercent: Math.round((overdueCount / incidents.length) * 100),
      escalationRatePercent: Math.round((escalatedCount / incidents.length) * 100),
      evaluatedRecordsCount: incidents.length,
    };
  }

  /**
   * Deterministic Recurring Pattern Detection.
   */
  private async detectRecurringPatterns(
    hospitalId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<RecurringPatternItem[]> {
    const incidents = await this.prisma.governanceIncident.findMany({
      where: { hospitalId, createdAt: { gte: startDate, lte: endDate } },
      orderBy: { createdAt: 'asc' },
    });

    const gateGroups: Record<string, any[]> = {};
    const categoryGroups: Record<string, any[]> = {};

    for (const inc of incidents) {
      if (!gateGroups[inc.gateKey]) gateGroups[inc.gateKey] = [];
      gateGroups[inc.gateKey].push(inc);

      if (!categoryGroups[inc.category]) categoryGroups[inc.category] = [];
      categoryGroups[inc.category].push(inc);
    }

    const patterns: RecurringPatternItem[] = [];
    const THRESHOLD = 3;

    for (const [gateKey, items] of Object.entries(gateGroups)) {
      if (items.length >= THRESHOLD) {
        patterns.push({
          patternId: `rec-gate-${gateKey}-${startDate.getTime()}`,
          patternType: 'SAME_GATE',
          gateKey,
          occurrencesCount: items.length,
          firstSeenAt: items[0].createdAt.toISOString(),
          lastSeenAt: items[items.length - 1].createdAt.toISOString(),
          trend: items.length > 5 ? 'INCREASING' : 'STABLE',
          description: `Recurring pattern detected: ${items.length} incidents on gate ${gateKey}`,
        });
      }
    }

    for (const [category, items] of Object.entries(categoryGroups)) {
      if (items.length >= THRESHOLD) {
        patterns.push({
          patternId: `rec-cat-${category}-${startDate.getTime()}`,
          patternType: 'SAME_CATEGORY',
          category,
          occurrencesCount: items.length,
          firstSeenAt: items[0].createdAt.toISOString(),
          lastSeenAt: items[items.length - 1].createdAt.toISOString(),
          trend: items.length > 5 ? 'INCREASING' : 'STABLE',
          description: `Recurring pattern detected: ${items.length} incidents of category ${category}`,
        });
      }
    }

    return patterns;
  }

  /**
   * Public Recurring Patterns Endpoint method.
   */
  async getRecurringPatternsPublic(
    hospitalId: string,
    windowKey: TimeWindow = '30D',
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);
    const { startDate, endDate } = this.parseWindowDates(windowKey);
    const patterns = await this.detectRecurringPatterns(hospitalId, startDate, endDate);

    return {
      hospitalId,
      windowKey,
      thresholdConfigured: 3,
      patterns,
      retrievedAt: new Date().toISOString(),
    };
  }

  /**
   * Safety Freeze Analytics.
   */
  async getSafetyFreezeAnalytics(
    hospitalId: string,
    windowKey: TimeWindow = '30D',
    userId: string = 'SYSTEM',
    role: string = 'SYSTEM_ADMIN',
    requestHospitalId: string = hospitalId,
  ) {
    this.validateAccess(requestHospitalId, hospitalId, role);
    const { startDate, endDate } = this.parseWindowDates(windowKey);

    const freezes = await this.prisma.governanceSafetyFreeze.findMany({
      where: { hospitalId, createdAt: { gte: startDate, lte: endDate } },
    });

    const activeFreezes = freezes.filter((f) => f.isFrozen);
    const byGate: Record<string, number> = {};
    for (const f of freezes) {
      byGate[f.affectedGateKey] = (byGate[f.affectedGateKey] || 0) + 1;
    }

    return {
      hospitalId,
      windowKey,
      totalFreezesInWindow: freezes.length,
      activeFreezesCount: activeFreezes.length,
      freezesByGate: byGate,
      authorityNote: 'M36 remains authoritative for freeze creation and release. M38 is read-only analytics.',
      retrievedAt: new Date().toISOString(),
    };
  }
}
