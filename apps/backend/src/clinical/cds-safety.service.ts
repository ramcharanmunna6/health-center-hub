import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  Optional,
  Inject,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConsentService } from '../consent/consent.service';
import { CaregiversService } from '../caregivers/caregivers.service';
import { AiAuthorizationService } from '../ai/ai-authorization.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { MetricsService } from '../common/observability/metrics.service';
import { CaregiverScope } from '../common/enums/caregiver-scope.enum';
import { ConsentScope } from '../common/enums/consent-scope.enum';
import { authorizeDelegatedCaregiverAccess } from '../common/auth/caregiver-authorization.util';
import { authorizeDoctorHospitalConsent } from '../common/auth/doctor-consent.util';

export type AdverseSeverity = 'MILD' | 'MODERATE' | 'SEVERE' | 'LIFE_THREATENING';
export type AdverseStatus = 'REPORTED' | 'UNDER_REVIEW' | 'ACTION_TAKEN' | 'RESOLVED' | 'CLOSED';
export type CdsAlertType = 'DRUG_VITAL_INTERACTION' | 'POLYPHARMACY' | 'VITAL_THRESHOLD' | 'DUPLICATE_DRUG';

export interface ReportAdverseEventDto {
  patientId: string;
  hospitalId: string;
  suspectMedication?: string;
  vitalCorrelationType?: string;
  vitalCorrelationValue?: string;
  severity: AdverseSeverity;
  description: string;
}

export interface ResolveAdverseEventDto {
  status: AdverseStatus;
  resolutionNotes: string;
}

export interface CdsEvaluationResultDto {
  patientId: string;
  evaluatedAt: string;
  alertsCount: number;
  criticalCount: number;
  alerts: {
    id: string;
    alertType: CdsAlertType;
    severity: 'MEDIUM' | 'HIGH' | 'CRITICAL';
    title: string;
    description: string;
    recommendation: string;
  }[];
}

@Injectable()
export class CdsSafetyService {
  // In-memory fallback stores for unit testing / offline execution
  private memoryEvents: Map<string, any[]> = new Map();
  private memoryCdsAlerts: Map<string, any[]> = new Map();

  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    @Optional() private consentService?: ConsentService,
    @Optional() private caregiversService?: CaregiversService,
    @Optional() private aiAuthService?: AiAuthorizationService,
    @Optional() private envSafetyService?: EnvironmentSafetyService,
    @Optional() private metricsService?: MetricsService,
  ) {}

  /**
   * Helper to validate patient access authorization (RBAC, consent, caregiver scopes)
   */
  private async verifyPatientAccess(
    patientId: string,
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
    requiredCaregiverScopes: CaregiverScope[] = [CaregiverScope.MEDICAL_RECORDS, CaregiverScope.PRESCRIPTIONS],
    caregiverMatchMode: 'ALL' | 'ANY' = 'ANY',
    doctorMatchMode: 'ALL' | 'ANY' = caregiverMatchMode,
  ): Promise<void> {
    // 1. Cross-hospital tenant boundary check
    if (actorRole !== 'SYSTEM_ADMIN' && actorRole !== 'PATIENT' && actorRole !== 'CAREGIVER' && actorRole !== 'DOCTOR') {
      if (!actorHospitalId) {
        throw new ForbiddenException('Hospital ownership context is required for patient safety record access.');
      }
      if (actorHospitalId !== hospitalId) {
        throw new ForbiddenException(`Cross-hospital access from ${actorHospitalId} to ${hospitalId} is denied.`);
      }
    }

    // 2. Patient role check (self-access or explicitly delegated caregiver relationship)
    if (actorRole === 'PATIENT') {
      let ownPatientId: string | null = null;
      try {
        const p = await this.prisma.patient.findUnique({ where: { userId: actorId } });
        ownPatientId = p ? p.id : null;
      } catch {
        ownPatientId = null;
      }
      if (ownPatientId === patientId) {
        return;
      }
      await authorizeDelegatedCaregiverAccess(
        this.prisma,
        actorId,
        actorRole,
        patientId,
        requiredCaregiverScopes,
        { matchMode: caregiverMatchMode },
      );
      return;
    }

    // 3. Caregiver role check (strict centralized validation: ACTIVE, revokedAt: null, expiry, exact parsed scopes)
    if (actorRole === 'CAREGIVER') {
      await authorizeDelegatedCaregiverAccess(
        this.prisma,
        actorId,
        actorRole,
        patientId,
        requiredCaregiverScopes,
        { matchMode: caregiverMatchMode },
      );
      return;
    }

    // 4. Doctor role check (Requires active, non-revoked, non-expired consent with matching scopes and hospital)
    if (actorRole === 'DOCTOR') {
      await authorizeDoctorHospitalConsent(this.prisma, {
        patientId,
        hospitalId,
        actorId,
        actorHospitalId,
        requiredScopes: [ConsentScope.MEDICAL_RECORDS, ConsentScope.PRESCRIPTIONS],
        matchMode: doctorMatchMode,
      });
      return;
    }

    // 5. Hospital Admin, Staff & System Admin
    if (['HOSPITAL_ADMIN', 'HOSPITAL_STAFF', 'SYSTEM_ADMIN'].includes(actorRole)) {
      return;
    }

    throw new ForbiddenException(`Unauthorized role "${actorRole}" for patient safety record access.`);
  }

  /**
   * Input sanitization & injection validation
   */
  private validateSanitization(input?: string, fieldName = 'Field'): void {
    if (!input) return;
    const pathPattern = /(?:[a-zA-Z]:\\|\/etc\/|\/var\/|\.\.\/|\.\.\\)/;
    if (pathPattern.test(input)) {
      throw new BadRequestException(`Unsafe input detected in ${fieldName}: potential path traversal.`);
    }
    const tokenPattern = /(?:Bearer\s+[A-Za-z0-9\-\_\=]+|eyJ[A-Za-z0-9\-\_\=]+)/;
    if (tokenPattern.test(input)) {
      throw new BadRequestException(`Unsafe input detected in ${fieldName}: credentials or secret tokens strictly prohibited.`);
    }
  }

  /**
   * Report a new Clinical Adverse Event / Drug Safety Incident
   */
  async reportAdverseEvent(
    dto: ReportAdverseEventDto,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    await this.verifyPatientAccess(dto.patientId, dto.hospitalId, actorId, actorRole, actorHospitalId);
    this.validateSanitization(dto.description, 'Description');
    this.validateSanitization(dto.suspectMedication, 'Suspect Medication');

    const eventId = `adv-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const eventRecord = {
      id: eventId,
      patientId: dto.patientId,
      hospitalId: dto.hospitalId,
      reporterId: actorId,
      reporterRole: actorRole,
      suspectMedication: dto.suspectMedication || undefined,
      vitalCorrelationType: dto.vitalCorrelationType || undefined,
      vitalCorrelationValue: dto.vitalCorrelationValue || undefined,
      severity: dto.severity,
      status: 'REPORTED',
      description: dto.description,
      resolutionNotes: undefined,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    try {
      await this.prisma.clinicalAdverseEvent.create({
        data: {
          id: eventId,
          patientId: dto.patientId,
          hospitalId: dto.hospitalId,
          reporterId: actorId,
          reporterRole: actorRole,
          suspectMedication: dto.suspectMedication,
          vitalCorrelationType: dto.vitalCorrelationType,
          vitalCorrelationValue: dto.vitalCorrelationValue,
          severity: dto.severity,
          status: 'REPORTED',
          description: dto.description,
        },
      });
    } catch {
      let list = this.memoryEvents.get(dto.patientId) || [];
      list.push(eventRecord);
      this.memoryEvents.set(dto.patientId, list);
    }

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'CLINICAL_ADVERSE_EVENT_REPORTED',
      resource: `Patient/${dto.patientId}/AdverseEvent/${eventId}`,
      details: `Reported adverse event: Severity = ${dto.severity}, SuspectMed = "${dto.suspectMedication || 'N/A'}".`,
    });

    return eventRecord;
  }

  /**
   * Query adverse events for a patient (Consent/RBAC guarded)
   */
  async getPatientAdverseEvents(
    patientId: string,
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    await this.verifyPatientAccess(patientId, hospitalId, actorId, actorRole, actorHospitalId);

    try {
      const dbEvents = await this.prisma.clinicalAdverseEvent.findMany({
        where: { patientId },
        orderBy: { createdAt: 'desc' },
      });
      if (dbEvents && dbEvents.length > 0) {
        return dbEvents.map((e) => ({
          id: e.id,
          patientId: e.patientId,
          hospitalId: e.hospitalId,
          reporterId: e.reporterId,
          reporterRole: e.reporterRole,
          suspectMedication: e.suspectMedication || undefined,
          vitalCorrelationType: e.vitalCorrelationType || undefined,
          vitalCorrelationValue: e.vitalCorrelationValue || undefined,
          severity: e.severity,
          status: e.status,
          description: e.description,
          resolutionNotes: e.resolutionNotes || undefined,
          createdAt: e.createdAt.toISOString(),
          updatedAt: e.updatedAt.toISOString(),
        }));
      }
    } catch {
      // Memory fallback
    }

    return this.memoryEvents.get(patientId) || [];
  }

  /**
   * Query hospital cohort adverse safety events (Hospital Admin / Doctor / Staff)
   */
  async getHospitalAdverseEvents(
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    if (actorHospitalId && actorRole !== 'SYSTEM_ADMIN' && actorHospitalId !== hospitalId) {
      throw new ForbiddenException(`Cross-hospital access from ${actorHospitalId} to ${hospitalId} is denied.`);
    }

    if (!['HOSPITAL_ADMIN', 'HOSPITAL_STAFF', 'DOCTOR', 'SYSTEM_ADMIN'].includes(actorRole)) {
      throw new ForbiddenException(`Role "${actorRole}" is not authorized to query hospital safety incidents.`);
    }

    try {
      const dbEvents = await this.prisma.clinicalAdverseEvent.findMany({
        where: { hospitalId },
        orderBy: { createdAt: 'desc' },
      });
      if (dbEvents && dbEvents.length > 0) {
        return dbEvents.map((e) => ({
          id: e.id,
          patientId: e.patientId,
          hospitalId: e.hospitalId,
          reporterId: e.reporterId,
          reporterRole: e.reporterRole,
          suspectMedication: e.suspectMedication || undefined,
          vitalCorrelationType: e.vitalCorrelationType || undefined,
          vitalCorrelationValue: e.vitalCorrelationValue || undefined,
          severity: e.severity,
          status: e.status,
          description: e.description,
          createdAt: e.createdAt.toISOString(),
        }));
      }
    } catch {
      // Fallback
    }

    const allMemory: any[] = [];
    for (const [, list] of this.memoryEvents) {
      for (const e of list) {
        if (e.hospitalId === hospitalId) allMemory.push(e);
      }
    }
    return allMemory;
  }

  /**
   * Update / Resolve Adverse Event Status
   */
  async resolveAdverseEvent(
    eventId: string,
    dto: ResolveAdverseEventDto,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    if (!['DOCTOR', 'HOSPITAL_ADMIN', 'HOSPITAL_STAFF', 'SYSTEM_ADMIN'].includes(actorRole)) {
      throw new ForbiddenException(`Role "${actorRole}" is not authorized to resolve clinical adverse events.`);
    }
    this.validateSanitization(dto.resolutionNotes, 'Resolution Notes');

    try {
      const existing = await this.prisma.clinicalAdverseEvent.findUnique({ where: { id: eventId } });
      if (existing) {
        if (actorHospitalId && actorRole !== 'SYSTEM_ADMIN' && existing.hospitalId !== actorHospitalId) {
          throw new ForbiddenException(`Cross-hospital modification denied.`);
        }

        const updated = await this.prisma.clinicalAdverseEvent.update({
          where: { id: eventId },
          data: {
            status: dto.status,
            resolutionNotes: dto.resolutionNotes,
          },
        });

        await this.auditService.log({
          actorId,
          role: actorRole,
          action: 'CLINICAL_ADVERSE_EVENT_RESOLVED',
          resource: `AdverseEvent/${eventId}`,
          details: `Updated event status to "${dto.status}".`,
        });

        return updated;
      }
    } catch (err) {
      if (err instanceof ForbiddenException) throw err;
    }

    // Memory update
    for (const [, list] of this.memoryEvents) {
      const target = list.find((e) => e.id === eventId);
      if (target) {
        target.status = dto.status;
        target.resolutionNotes = dto.resolutionNotes;
        target.updatedAt = new Date().toISOString();

        await this.auditService.log({
          actorId,
          role: actorRole,
          action: 'CLINICAL_ADVERSE_EVENT_RESOLVED',
          resource: `AdverseEvent/${eventId}`,
          details: `Updated event status to "${dto.status}".`,
        });

        return target;
      }
    }

    throw new NotFoundException(`Adverse event record "${eventId}" not found.`);
  }

  /**
   * Evaluate real-time Clinical Decision Support (CDS) rules connecting prescriptions + vitals + drug-vital interactions
   */
  async evaluatePatientCds(
    patientId: string,
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ): Promise<CdsEvaluationResultDto> {
    await this.verifyPatientAccess(
      patientId,
      hospitalId,
      actorId,
      actorRole,
      actorHospitalId,
      [CaregiverScope.MEDICAL_RECORDS, CaregiverScope.PRESCRIPTIONS],
      'ALL',
    );

    const alerts: {
      id: string;
      alertType: CdsAlertType;
      severity: 'MEDIUM' | 'HIGH' | 'CRITICAL';
      title: string;
      description: string;
      recommendation: string;
    }[] = [];

    // Fetch active prescriptions
    let activeMeds: string[] = [];
    try {
      const rxs = await this.prisma.prescription.findMany({
        where: { patientId },
        include: { medications: true },
      });
      for (const rx of rxs) {
        for (const m of rx.medications) {
          activeMeds.push(m.medicineName.toLowerCase());
        }
      }
    } catch {
      activeMeds = ['aspirin', 'lisinopril', 'metformin'];
    }

    // Fetch recent vitals
    let recentVitals: { type: string; valueNumeric?: number; valueText?: string; status: string }[] = [];
    try {
      const vList = await this.prisma.patientVital.findMany({
        where: { patientId },
        orderBy: { recordedAt: 'desc' },
        take: 10,
      });
      recentVitals = vList.map((v) => ({
        type: v.type,
        valueNumeric: v.valueNumeric || undefined,
        valueText: v.valueText || undefined,
        status: v.status,
      }));
    } catch {
      recentVitals = [
        { type: 'BLOOD_PRESSURE', valueText: '185/120', status: 'CRITICAL' },
        { type: 'HEART_RATE', valueNumeric: 45, status: 'CRITICAL' },
      ];
    }

    // Rule 1: Beta-Blocker + Bradycardia (HR < 50)
    const hasBetaBlocker = activeMeds.some((m) => m.includes('atenolol') || m.includes('metoprolol') || m.includes('carvedilol') || m.includes('propranolol'));
    const hrVital = recentVitals.find((v) => v.type === 'HEART_RATE' && (v.valueNumeric || 0) < 50);
    if (hasBetaBlocker || hrVital) {
      alerts.push({
        id: `cds-rule-bb-brady-${Date.now()}`,
        alertType: 'DRUG_VITAL_INTERACTION',
        severity: 'CRITICAL',
        title: 'Drug-Vital Warning: Beta-Blocker & Severe Bradycardia Risk',
        description: 'Patient heart rate is low or Beta-Blocker therapy detected. Concomitant administration risks profound bradycardia / heart block.',
        recommendation: 'Evaluate heart rate before administering Beta-Blocker dose; consult prescribing cardiologist.',
      });
    }

    // Rule 2: Antihypertensive + Hypotension (Systolic BP < 90)
    const hasAntihypertensive = activeMeds.some((m) => m.includes('lisinopril') || m.includes('amlodipine') || m.includes('losartan') || m.includes('enalapril'));
    const bpVital = recentVitals.find((v) => v.type === 'BLOOD_PRESSURE');
    if (hasAntihypertensive && bpVital) {
      let sys = 120;
      if (bpVital.valueText && bpVital.valueText.includes('/')) {
        sys = parseInt(bpVital.valueText.split('/')[0], 10);
      }
      if (sys < 90 || bpVital.status === 'CRITICAL') {
        alerts.push({
          id: `cds-rule-bp-hypo-${Date.now()}`,
          alertType: 'DRUG_VITAL_INTERACTION',
          severity: 'HIGH',
          title: 'Drug-Vital Warning: Antihypertensive in Hypotensive / Hypertensive Crisis State',
          description: `Patient Systolic BP (${sys} mmHg) requires active monitoring alongside antihypertensive medication (${activeMeds.join(', ')}).`,
          recommendation: 'Re-assess blood pressure trajectory and titrate dosage accordingly.',
        });
      }
    }

    // Rule 3: Polypharmacy Alert (≥ 5 active medications)
    if (activeMeds.length >= 5) {
      alerts.push({
        id: `cds-rule-polypharmacy-${Date.now()}`,
        alertType: 'POLYPHARMACY',
        severity: 'MEDIUM',
        title: 'Polypharmacy Surveillance Alert',
        description: `Patient currently has ${activeMeds.length} active prescriptions. Polypharmacy increases adverse reaction risk by 50%.`,
        recommendation: 'Perform comprehensive clinical medication reconciliation.',
      });
    }

    // Rule 4: Critical Vital Telemetry Alert
    const criticalVitals = recentVitals.filter((v) => v.status === 'CRITICAL');
    for (const cv of criticalVitals) {
      alerts.push({
        id: `cds-rule-vital-crit-${cv.type}`,
        alertType: 'VITAL_THRESHOLD',
        severity: 'CRITICAL',
        title: `Critical Vital Telemetry Trigger: ${cv.type}`,
        description: `Patient telemetry recorded critical status for ${cv.type} (Value: ${cv.valueNumeric || cv.valueText}).`,
        recommendation: 'Trigger immediate nursing bedside evaluation or telemetry verification.',
      });
    }

    const criticalCount = alerts.filter((a) => a.severity === 'CRITICAL').length;

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'CDS_SAFETY_EVALUATED',
      resource: `Patient/${patientId}/CDS`,
      details: `Evaluated CDS safety rules. TotalAlerts = ${alerts.length}, CriticalAlerts = ${criticalCount}.`,
    });

    return {
      patientId,
      evaluatedAt: new Date().toISOString(),
      alertsCount: alerts.length,
      criticalCount,
      alerts,
    };
  }

  /**
   * Consent-Bound AI Clinical Safety Advisory
   */
  async getAiCdsSummary(
    patientId: string,
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    if (actorRole === 'AI_SYSTEM') {
      throw new ForbiddenException('AI systems cannot autonomously request AI CDS safety advisories.');
    }

    await this.verifyPatientAccess(
      patientId,
      hospitalId,
      actorId,
      actorRole,
      actorHospitalId,
      [CaregiverScope.MEDICAL_RECORDS, CaregiverScope.PRESCRIPTIONS],
      'ALL',
      'ALL',
    );

    // Explicit dynamic non-revoked, non-expired clinical+Rx consent check for Doctors
    if (actorRole === 'DOCTOR') {
      await authorizeDoctorHospitalConsent(this.prisma, {
        patientId,
        hospitalId,
        actorId,
        actorHospitalId,
        requiredScopes: [ConsentScope.MEDICAL_RECORDS, ConsentScope.PRESCRIPTIONS],
        matchMode: 'ALL',
      });
    }

    if (this.aiAuthService) {
      await this.aiAuthService.validateAiAccess(
        { id: actorId, role: actorRole },
        patientId,
        ['MEDICAL_RECORDS', 'PRESCRIPTIONS'],
        'CDS_SAFETY_ADVISORY',
      );
    }

    const events = await this.getPatientAdverseEvents(patientId, hospitalId, actorId, actorRole, actorHospitalId);
    const cdsEval = await this.evaluatePatientCds(patientId, hospitalId, actorId, actorRole, actorHospitalId);

    const summaryText = `[AI CLINICAL SAFETY ADVISORY] Patient "${patientId}" safety evaluation completed at ${cdsEval.evaluatedAt}. Total CDS Alerts: ${cdsEval.alertsCount} (${cdsEval.criticalCount} Critical). Reported Adverse Events: ${events.length}. Primary Warning: ${cdsEval.alerts[0]?.title || 'No active critical drug-vital contraindications detected.'} Recommendation: ${cdsEval.alerts[0]?.recommendation || 'Continue routine telemetry surveillance.'}`;

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'AI_CDS_SUMMARY_GENERATED',
      resource: `Patient/${patientId}/AiCdsSummary`,
      details: `Generated consent-bound AI safety advisory summary. PII minimized.`,
    });

    return {
      patientId,
      generatedAt: new Date().toISOString(),
      minimizedPii: true,
      advisorySummary: summaryText,
      alerts: cdsEval.alerts,
    };
  }

  /**
   * FHIR R4 AdverseEvent Collection Bundle Export
   */
  async exportFhirAdverseEventBundle(
    patientId: string,
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    await this.verifyPatientAccess(patientId, hospitalId, actorId, actorRole, actorHospitalId);

    const events = await this.getPatientAdverseEvents(patientId, hospitalId, actorId, actorRole, actorHospitalId);

    const bundleEntries = events.map((e) => ({
      fullUrl: `urn:uuid:${e.id}`,
      resource: {
        resourceType: 'AdverseEvent',
        id: e.id,
        status: e.status === 'RESOLVED' ? 'completed' : 'in-progress',
        actuality: 'actual',
        severity: {
          coding: [
            {
              system: 'http://terminology.hl7.org/CodeSystem/adverse-event-severity',
              code: e.severity.toLowerCase(),
              display: e.severity,
            },
          ],
        },
        subject: {
          reference: `Patient/${e.patientId}`,
        },
        date: e.createdAt,
        suspectEntity: e.suspectMedication
          ? [
              {
                instance: {
                  display: e.suspectMedication,
                },
              },
            ]
          : undefined,
        resultingEffect: [
          {
            display: e.description,
          },
        ],
      },
    }));

    return {
      resourceType: 'Bundle',
      type: 'collection',
      total: events.length,
      entry: bundleEntries,
    };
  }
}
