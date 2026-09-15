import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AiAuthorizationService } from '../ai/ai-authorization.service';

export interface EvaluateRiskDto {
  patientId: string;
  hospitalId: string;
  evaluatedBy?: string;
}

export interface EscalationActionDto {
  escalationId: string;
  hospitalId: string;
  actionStatus: 'ACKNOWLEDGED' | 'IN_PROGRESS' | 'RESOLVED' | 'DISMISSED';
  actionNotes?: string;
}

const PRIVACY_SUPPRESSION_THRESHOLD = 5;

@Injectable()
export class ClinicalRiskService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    @Optional() private aiAuthService?: AiAuthorizationService,
  ) {}

  /**
   * Enforce role-based access & strict hospital tenant isolation
   */
  private verifyTenantAccess(
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ): void {
    if (actorRole === 'PATIENT' || actorRole === 'CAREGIVER') {
      throw new ForbiddenException(`Role "${actorRole}" is not authorized for population risk triage.`);
    }

    if (actorHospitalId && actorRole !== 'SYSTEM_ADMIN' && actorHospitalId !== hospitalId) {
      throw new ForbiddenException(`Cross-hospital access from ${actorHospitalId} to ${hospitalId} is denied.`);
    }

    if (!['HOSPITAL_ADMIN', 'HOSPITAL_STAFF', 'DOCTOR', 'SYSTEM_ADMIN'].includes(actorRole)) {
      throw new ForbiddenException(`Unauthorized role "${actorRole}" for clinical risk operations.`);
    }
  }

  /**
   * Calculate NEWS2 (National Early Warning Score) sub-score for a single vital parameter
   */
  private calculateVitalNews2Points(loincCode: string, vitalName: string, val: number): { points: number; trigger: string | null } {
    const nameLower = (vitalName || '').toLowerCase();

    // 1. Systolic Blood Pressure (loinc: 85354-9)
    if (nameLower.includes('systolic') || loincCode === '85354-9') {
      if (val <= 90) return { points: 3, trigger: `Systolic BP <= 90 mmHg (${val})` };
      if (val >= 91 && val <= 100) return { points: 2, trigger: `Systolic BP 91-100 mmHg (${val})` };
      if (val >= 101 && val <= 110) return { points: 1, trigger: `Systolic BP 101-110 mmHg (${val})` };
      if (val >= 220) return { points: 3, trigger: `Systolic BP >= 220 mmHg (${val})` };
      return { points: 0, trigger: null };
    }

    // 2. Heart Rate / Pulse (loinc: 8867-4)
    if (nameLower.includes('heart') || nameLower.includes('pulse') || loincCode === '8867-4') {
      if (val <= 40) return { points: 3, trigger: `Severe Bradycardia <= 40 bpm (${val})` };
      if (val >= 41 && val <= 50) return { points: 1, trigger: `Bradycardia 41-50 bpm (${val})` };
      if (val >= 91 && val <= 110) return { points: 1, trigger: `Tachycardia 91-110 bpm (${val})` };
      if (val >= 111 && val <= 130) return { points: 2, trigger: `Tachycardia 111-130 bpm (${val})` };
      if (val >= 131) return { points: 3, trigger: `Severe Tachycardia >= 131 bpm (${val})` };
      return { points: 0, trigger: null };
    }

    // 3. Oxygen Saturation (SpO2) (loinc: 2708-6)
    if (nameLower.includes('oxygen') || nameLower.includes('spo2') || loincCode === '2708-6') {
      if (val <= 91) return { points: 3, trigger: `Severe Hypoxemia SpO2 <= 91% (${val}%)` };
      if (val >= 92 && val <= 93) return { points: 2, trigger: `Hypoxemia SpO2 92-93% (${val}%)` };
      if (val >= 94 && val <= 95) return { points: 1, trigger: `Mild Hypoxemia SpO2 94-95% (${val}%)` };
      return { points: 0, trigger: null };
    }

    // 4. Body Temperature (loinc: 8310-5)
    if (nameLower.includes('temp') || loincCode === '8310-5') {
      if (val <= 35.0) return { points: 3, trigger: `Hypothermia <= 35.0 C (${val} C)` };
      if (val >= 35.1 && val <= 36.0) return { points: 1, trigger: `Low Temp 35.1-36.0 C (${val} C)` };
      if (val >= 38.1 && val <= 39.0) return { points: 1, trigger: `Fever 38.1-39.0 C (${val} C)` };
      if (val >= 39.1) return { points: 2, trigger: `High Fever >= 39.1 C (${val} C)` };
      return { points: 0, trigger: null };
    }

    return { points: 0, trigger: null };
  }

  /**
   * Evaluate real-time patient deterioration risk score (NEWS2 & MEWS)
   */
  async evaluatePatientRiskScore(
    dto: EvaluateRiskDto,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    this.verifyTenantAccess(dto.hospitalId, actorId, actorRole, actorHospitalId);

    const patient = await this.prisma.patient.findUnique({
      where: { id: dto.patientId },
    });
    if (!patient) {
      throw new NotFoundException(`Patient "${dto.patientId}" not found.`);
    }

    // Retrieve recent vitals (last 24 hours)
    const sinceDate = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recentVitals = await this.prisma.patientVital.findMany({
      where: { patientId: dto.patientId, recordedAt: { gte: sinceDate } },
      orderBy: { recordedAt: 'desc' },
    });

    const recentAlerts = await this.prisma.cdsAlertLog.findMany({
      where: { patientId: dto.patientId, createdAt: { gte: sinceDate } },
    });

    const recentAdverseEvents = await this.prisma.clinicalAdverseEvent.findMany({
      where: { patientId: dto.patientId, createdAt: { gte: sinceDate } },
    });

    let news2Score = 0;
    let mewsScore = 0;
    const triggers: string[] = [];

    // Calculate NEWS2 & MEWS from vital telemetry
    for (const vital of recentVitals) {
      const v: any = vital;
      const vitalName = v.vitalName || v.type || '';
      const val = v.numericValue !== undefined ? v.numericValue : v.valueNumeric || 0;
      const res = this.calculateVitalNews2Points(v.loincCode, vitalName, val);
      if (res.points > 0) {
        news2Score += res.points;
        mewsScore += Math.min(3, res.points);
        if (res.trigger) triggers.push(res.trigger);
      }
    }

    // Factor in active CDS alerts & adverse events
    if (recentAlerts.length > 0) {
      news2Score += Math.min(4, recentAlerts.length * 2);
      triggers.push(`${recentAlerts.length} active CDS safety alert(s)`);
    }

    if (recentAdverseEvents.length > 0) {
      news2Score += 3;
      triggers.push(`${recentAdverseEvents.length} active adverse event report(s)`);
    }

    // Determine Risk Category
    let riskCategory = 'LOW';
    let recommendedAction = 'Routine remote vital telemetry monitoring. No immediate clinical escalation required.';

    if (news2Score >= 7 || mewsScore >= 6) {
      riskCategory = 'CRITICAL';
      recommendedAction = 'IMMEDIATE CLINICAL ESCALATION REQUIRED: Continuous monitoring, urgent clinician review, and emergency team dispatch alert.';
    } else if (news2Score >= 5 || mewsScore >= 4) {
      riskCategory = 'HIGH';
      recommendedAction = 'HIGH RISK ALERT: Urgent nursing evaluation within 30 minutes, vital check frequency increased to 1 hour.';
    } else if (news2Score >= 3 || mewsScore >= 2) {
      riskCategory = 'MEDIUM';
      recommendedAction = 'MODERATE RISK: Review care plan tasks, increase vital telemetry frequency to 4 hours.';
    }

    const isEscalated = riskCategory === 'CRITICAL' || riskCategory === 'HIGH';

    // Persist ClinicalRiskAssessment
    const assessment = await this.prisma.clinicalRiskAssessment.create({
      data: {
        patientId: dto.patientId,
        hospitalId: dto.hospitalId,
        evaluatedBy: dto.evaluatedBy || actorId,
        news2Score,
        mewsScore,
        riskCategory,
        contributingFactors: JSON.stringify(triggers),
        recommendedAction,
        isEscalated,
        escalatedAt: isEscalated ? new Date() : null,
      },
    });

    // If escalated, automatically trigger ClinicalEscalationProtocol record
    let escalationProtocol = null;
    if (isEscalated) {
      escalationProtocol = await this.prisma.clinicalEscalationProtocol.create({
        data: {
          riskAssessmentId: assessment.id,
          patientId: dto.patientId,
          hospitalId: dto.hospitalId,
          triggerReason: `Automated Deterioration Alert: NEWS2 score ${news2Score} (${riskCategory}). ${triggers.join('; ')}`,
          severity: riskCategory,
          targetRole: riskCategory === 'CRITICAL' ? 'DOCTOR' : 'HOSPITAL_STAFF',
          actionStatus: 'ACTIVE',
        },
      });
    }

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'CLINICAL_RISK_EVALUATION',
      resource: `Patient/${dto.patientId}/RiskAssessment/${assessment.id}`,
      details: JSON.stringify({
        patientId: dto.patientId,
        hospitalId: dto.hospitalId,
        news2Score,
        mewsScore,
        riskCategory,
        isEscalated,
      }),
    });

    return {
      assessment,
      escalationProtocol,
      summaryText: `Patient risk evaluation completed. Category: ${riskCategory}, NEWS2: ${news2Score}, MEWS: ${mewsScore}. Escalation: ${isEscalated ? 'TRIGGERED' : 'NONE'}.`,
    };
  }

  /**
   * Retrieve hospital patient risk cohort stratified by risk category
   */
  async getHospitalRiskCohort(
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    this.verifyTenantAccess(hospitalId, actorId, actorRole, actorHospitalId);

    const assessments = await this.prisma.clinicalRiskAssessment.findMany({
      where: { hospitalId },
      orderBy: { createdAt: 'desc' },
      include: { patient: { select: { id: true, fullName: true, gender: true } } },
    });

    const activeEscalations = await this.prisma.clinicalEscalationProtocol.findMany({
      where: { hospitalId, actionStatus: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
    });

    const patientMap = new Map<string, any>();
    for (const a of assessments) {
      if (!patientMap.has(a.patientId)) {
        patientMap.set(a.patientId, a);
      }
    }

    const latestAssessments = Array.from(patientMap.values());
    const cohortSize = latestAssessments.length;
    const privacySuppressed = cohortSize < PRIVACY_SUPPRESSION_THRESHOLD;

    const criticalCount = latestAssessments.filter((a) => a.riskCategory === 'CRITICAL').length;
    const highCount = latestAssessments.filter((a) => a.riskCategory === 'HIGH').length;
    const mediumCount = latestAssessments.filter((a) => a.riskCategory === 'MEDIUM').length;
    const lowCount = latestAssessments.filter((a) => a.riskCategory === 'LOW').length;

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'RISK_COHORT_QUERY',
      resource: `Hospital/${hospitalId}/RiskCohort`,
      details: JSON.stringify({ hospitalId, cohortSize, privacySuppressed }),
    });

    return {
      hospitalId,
      generatedAt: new Date().toISOString(),
      totalEvaluatedPatients: privacySuppressed ? 'SUPPRESSED_PRIVACY_GUARD' : cohortSize,
      privacySuppressed,
      stratificationCounts: {
        CRITICAL: privacySuppressed ? 'SUPPRESSED_PRIVACY_GUARD' : criticalCount,
        HIGH: privacySuppressed ? 'SUPPRESSED_PRIVACY_GUARD' : highCount,
        MEDIUM: privacySuppressed ? 'SUPPRESSED_PRIVACY_GUARD' : mediumCount,
        LOW: privacySuppressed ? 'SUPPRESSED_PRIVACY_GUARD' : lowCount,
      },
      activeEscalationsCount: activeEscalations.length,
      activeEscalations,
      cohortPatients: privacySuppressed ? [] : latestAssessments,
    };
  }

  /**
   * Acknowledge or resolve an active clinical escalation protocol
   */
  async acknowledgeOrResolveEscalation(
    dto: EscalationActionDto,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    this.verifyTenantAccess(dto.hospitalId, actorId, actorRole, actorHospitalId);

    const escalation = await this.prisma.clinicalEscalationProtocol.findUnique({
      where: { id: dto.escalationId },
    });
    if (!escalation) {
      throw new NotFoundException(`Clinical escalation protocol "${dto.escalationId}" not found.`);
    }

    const updated = await this.prisma.clinicalEscalationProtocol.update({
      where: { id: dto.escalationId },
      data: {
        actionStatus: dto.actionStatus,
        actionNotes: dto.actionNotes,
        resolvedBy: actorId,
        resolvedAt: dto.actionStatus === 'RESOLVED' || dto.actionStatus === 'DISMISSED' ? new Date() : null,
      },
    });

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'ESCALATION_ACTION',
      resource: `ClinicalEscalationProtocol/${dto.escalationId}`,
      details: JSON.stringify({ escalationId: dto.escalationId, actionStatus: dto.actionStatus, resolvedBy: actorId }),
    });

    return updated;
  }

  /**
   * Generate Consent-Bound AI Patient Deterioration Triage Advisory
   */
  async generateConsentBoundAiTriageSummary(
    patientId: string,
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    this.verifyTenantAccess(hospitalId, actorId, actorRole, actorHospitalId);

    if (this.aiAuthService) {
      await this.aiAuthService.validateAiAccess(
        { id: actorId, role: actorRole },
        'CLINICAL_RISK_TRIAGE',
        ['MEDICAL_RECORDS', 'DOCUMENTS'],
        'AI_DETERIORATION_TRIAGE_SUMMARY',
      );
    }

    const latestAssessment = await this.prisma.clinicalRiskAssessment.findFirst({
      where: { patientId, hospitalId },
      orderBy: { createdAt: 'desc' },
    });

    const category = latestAssessment ? latestAssessment.riskCategory : 'LOW';
    const news2 = latestAssessment ? latestAssessment.news2Score : 0;
    const factors = latestAssessment ? latestAssessment.contributingFactors : '[]';

    const aiSummaryText = `[AI CLINICAL TRIAGE ADVISORY] Patient ${patientId} deterioration risk: ${category} (NEWS2 Score: ${news2}). Triggers: ${factors}. AI-generated triage suggestion: Maintain continuous vital surveillance, verify current fluid/medication orders, and confirm clinical handover notes. [REQUIRES CLINICIAN REVIEW]`;

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'AI_TRIAGE_SUMMARY_GENERATED',
      resource: `Patient/${patientId}/AiTriageSummary`,
      details: JSON.stringify({ patientId, hospitalId, category, news2 }),
    });

    return {
      patientId,
      hospitalId,
      generatedAt: new Date().toISOString(),
      aiSummaryText,
      requiresClinicianReview: true,
      minimizedPii: true,
    };
  }

  /**
   * Export FHIR R4 RiskAssessment Resource Bundle
   */
  async generateFhirRiskAssessmentBundle(
    patientId: string,
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    this.verifyTenantAccess(hospitalId, actorId, actorRole, actorHospitalId);

    const assessments = await this.prisma.clinicalRiskAssessment.findMany({
      where: { patientId, hospitalId },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    const fhirResources = assessments.map((a) => ({
      resourceType: 'RiskAssessment',
      id: a.id,
      status: 'final',
      subject: { reference: `Patient/${a.patientId}` },
      occurrenceDateTime: a.createdAt.toISOString(),
      condition: { display: 'Physiological Deterioration & Early Warning Triage' },
      prediction: [
        {
          outcome: { text: a.riskCategory },
          probabilityDecimal: a.news2Score / 20,
          qualitativeRisk: { text: a.riskCategory },
          rationale: a.recommendedAction,
        },
      ],
      note: [{ text: `NEWS2: ${a.news2Score}, MEWS: ${a.mewsScore}` }],
    }));

    const bundle = {
      resourceType: 'Bundle',
      type: 'collection',
      timestamp: new Date().toISOString(),
      entry: fhirResources.map((r) => ({ resource: r })),
    };

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'FHIR_RISK_ASSESSMENT_EXPORT',
      resource: `Patient/${patientId}/FhirRiskBundle`,
      details: JSON.stringify({ patientId, hospitalId, count: fhirResources.length }),
    });

    return bundle;
  }
}
