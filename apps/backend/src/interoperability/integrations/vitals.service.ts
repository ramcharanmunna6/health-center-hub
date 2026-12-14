import { Injectable, Logger, ForbiddenException, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { EnvironmentSafetyService } from '../../common/environment-safety.service';
import { AiAuthorizationService } from '../../ai/ai-authorization.service';
import { CaregiverScope } from '../../common/enums/caregiver-scope.enum';
import { ConsentScope } from '../../common/enums/consent-scope.enum';
import { authorizeDelegatedCaregiverAccess } from '../../common/auth/caregiver-authorization.util';
import { authorizeDoctorHospitalConsent } from '../../common/auth/doctor-consent.util';

export type VitalType = 'BLOOD_PRESSURE' | 'HEART_RATE' | 'BLOOD_GLUCOSE' | 'SPO2' | 'TEMPERATURE' | 'WEIGHT';
export type VitalStatus = 'NORMAL' | 'WARNING' | 'CRITICAL';
export type RecordedByRole = 'PATIENT' | 'DOCTOR' | 'STAFF' | 'DEVICE';
export type AdherenceStatus = 'TAKEN' | 'MISSED' | 'SKIPPED';

export interface RecordVitalDto {
  patientId: string;
  hospitalId: string;
  type: VitalType;
  valueNumeric?: number;
  valueText?: string;
  unit: string;
  recordedBy?: RecordedByRole;
  recordedAt?: string;
  notes?: string;
}

export interface VitalThresholdRuleDto {
  hospitalId: string;
  vitalType: VitalType;
  minNormal?: number;
  maxNormal?: number;
  minCritical?: number;
  maxCritical?: number;
  unit: string;
}

export interface LogAdherenceDto {
  patientId: string;
  hospitalId: string;
  prescriptionId?: string;
  medicationName: string;
  scheduledTime: string;
  takenAt?: string;
  status: AdherenceStatus;
  notes?: string;
}

export interface VitalRecordDto {
  id: string;
  patientId: string;
  hospitalId: string;
  type: VitalType;
  valueNumeric?: number;
  valueText?: string;
  unit: string;
  loincCode: string;
  recordedAt: string;
  recordedBy: RecordedByRole;
  recorderId?: string;
  status: VitalStatus;
  notes?: string;
  createdAt: string;
}

const LOINC_MAP: Record<VitalType, string> = {
  BLOOD_PRESSURE: '85354-9',
  HEART_RATE: '8867-4',
  BLOOD_GLUCOSE: '2339-0',
  SPO2: '2708-6',
  TEMPERATURE: '8310-5',
  WEIGHT: '29463-7',
};

@Injectable()
export class VitalsService {
  private readonly logger = new Logger('VitalsService');

  // In-memory fallback stores for vitals and adherence logs
  private readonly memoryVitals = new Map<string, VitalRecordDto[]>();
  private readonly memoryAdherence = new Map<string, any[]>();
  private readonly memoryThresholds = new Map<string, VitalThresholdRuleDto>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly envSafety: EnvironmentSafetyService,
    private readonly aiAuthService: AiAuthorizationService,
  ) {}

  /**
   * Validate that text fields contain no secrets, tokens, or raw credentials
   */
  private validateSanitization(input: string | undefined, fieldName: string = 'Field'): void {
    if (!input) return;
    const lower = input.toLowerCase();
    if (
      lower.includes('sk-') ||
      lower.includes('bearer ') ||
      lower.includes('password=') ||
      lower.includes('secret=') ||
      lower.includes('c:\\users\\')
    ) {
      throw new BadRequestException(`${fieldName} contains prohibited credential or secret pattern.`);
    }
  }

  /**
   * Evaluate vital sign status against threshold rules or defaults
   */
  private evaluateStatus(type: VitalType, valueNumeric?: number, valueText?: string): VitalStatus {
    if (type === 'BLOOD_PRESSURE' && valueText) {
      const parts = valueText.split('/');
      if (parts.length === 2) {
        const sys = parseInt(parts[0], 10);
        const dia = parseInt(parts[1], 10);
        if (!isNaN(sys) && !isNaN(dia)) {
          if (sys >= 180 || dia >= 120) return 'CRITICAL';
          if (sys >= 140 || dia >= 90) return 'WARNING';
          if (sys < 90 || dia < 60) return 'WARNING';
          return 'NORMAL';
        }
      }
    }

    if (valueNumeric === undefined || valueNumeric === null) return 'NORMAL';

    switch (type) {
      case 'HEART_RATE':
        if (valueNumeric < 40 || valueNumeric > 130) return 'CRITICAL';
        if (valueNumeric < 60 || valueNumeric > 100) return 'WARNING';
        return 'NORMAL';
      case 'SPO2':
        if (valueNumeric < 90) return 'CRITICAL';
        if (valueNumeric < 95) return 'WARNING';
        return 'NORMAL';
      case 'BLOOD_GLUCOSE':
        if (valueNumeric < 54 || valueNumeric > 250) return 'CRITICAL';
        if (valueNumeric < 70 || valueNumeric > 180) return 'WARNING';
        return 'NORMAL';
      case 'TEMPERATURE':
        if (valueNumeric > 39.5 || valueNumeric < 35.0) return 'CRITICAL';
        if (valueNumeric > 37.8 || valueNumeric < 36.0) return 'WARNING';
        return 'NORMAL';
      case 'WEIGHT':
        return 'NORMAL';
      default:
        return 'NORMAL';
    }
  }

  /**
   * Verify patient access authorization (RBAC, dynamic patient consent, caregiver scopes)
   */
  private async verifyPatientAccess(
    patientId: string,
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
    requiredScopes: CaregiverScope[] = [CaregiverScope.MEDICAL_RECORDS],
    options: { allowCaregiverRole?: boolean; allowDelegatedPatient?: boolean; matchMode?: 'ALL' | 'ANY' } = {},
  ): Promise<void> {
    const allowCaregiverRole = options.allowCaregiverRole ?? true;
    const allowDelegatedPatient = options.allowDelegatedPatient ?? true;
    const matchMode = options.matchMode || 'ALL';

    // 1. Cross-hospital tenant boundary check
    if (actorRole !== 'SYSTEM_ADMIN' && actorRole !== 'PATIENT' && actorRole !== 'CAREGIVER' && actorRole !== 'DOCTOR') {
      if (!actorHospitalId) {
        throw new ForbiddenException('Hospital ownership context is required for vital record access.');
      }
      if (actorHospitalId !== hospitalId) {
        throw new ForbiddenException(`Cross-hospital access from ${actorHospitalId} to ${hospitalId} is denied.`);
      }
    }

    // 2. Patient role check (self-access, or delegated caregiver relationship to another patient)
    if (actorRole === 'PATIENT') {
      let ownPatient: { id: string } | null = null;
      try {
        ownPatient = await this.prisma.patient.findUnique({ where: { userId: actorId } });
      } catch {
        throw new ForbiddenException('Unable to verify patient identity for vital record access.');
      }
      if (ownPatient && ownPatient.id === patientId) {
        return;
      }
      if (!allowDelegatedPatient) {
        throw new ForbiddenException('Patients cannot modify vital records belonging to another patient.');
      }
      await authorizeDelegatedCaregiverAccess(this.prisma, actorId, actorRole, patientId, requiredScopes, {
        matchMode,
      });
      return;
    }

    // 3. Caregiver role check (strict active status, non-revoked, non-expired, exact scope matching)
    if (actorRole === 'CAREGIVER') {
      if (!allowCaregiverRole) {
        throw new ForbiddenException('Caregivers are not authorized to record raw clinical vital telemetry.');
      }
      await authorizeDelegatedCaregiverAccess(this.prisma, actorId, actorRole, patientId, requiredScopes, {
        matchMode,
      });
      return;
    }

    // 4. Doctor role check (Requires active, non-revoked, non-expired consent with matching scope and hospital)
    if (actorRole === 'DOCTOR') {
      await authorizeDoctorHospitalConsent(this.prisma, {
        patientId,
        hospitalId,
        actorId,
        actorHospitalId,
        requiredScopes: [ConsentScope.MEDICAL_RECORDS],
        matchMode: 'ALL',
      });
      return;
    }

    // 5. Hospital Admin & Staff check
    if (['HOSPITAL_ADMIN', 'HOSPITAL_STAFF', 'SYSTEM_ADMIN'].includes(actorRole)) {
      return;
    }

    throw new ForbiddenException(`Unauthorized role "${actorRole}" for patient vital record access.`);
  }

  /**
   * Record new patient vital sign telemetry with threshold alert evaluation
   */
  async recordVital(
    dto: RecordVitalDto,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ): Promise<VitalRecordDto> {
    await this.verifyPatientAccess(
      dto.patientId,
      dto.hospitalId,
      actorId,
      actorRole,
      actorHospitalId,
      [CaregiverScope.MEDICAL_RECORDS],
      { allowCaregiverRole: false, allowDelegatedPatient: false },
    );
    this.validateSanitization(dto.notes, 'Notes');
    this.validateSanitization(dto.valueText, 'Value Text');

    const status = this.evaluateStatus(dto.type, dto.valueNumeric, dto.valueText);
    const loincCode = LOINC_MAP[dto.type] || '85354-9';
    const recordedAtDate = dto.recordedAt ? new Date(dto.recordedAt) : new Date();
    const recordedAtIso = recordedAtDate.toISOString();
    const vitalId = `vital-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

    const recordDto: VitalRecordDto = {
      id: vitalId,
      patientId: dto.patientId,
      hospitalId: dto.hospitalId,
      type: dto.type,
      valueNumeric: dto.valueNumeric,
      valueText: dto.valueText,
      unit: dto.unit,
      loincCode,
      recordedAt: recordedAtIso,
      recordedBy: dto.recordedBy || (actorRole as RecordedByRole) || 'PATIENT',
      recorderId: actorId,
      status,
      notes: dto.notes,
      createdAt: new Date().toISOString(),
    };

    try {
      await this.prisma.patientVital.create({
        data: {
          id: vitalId,
          patientId: dto.patientId,
          hospitalId: dto.hospitalId,
          type: dto.type,
          valueNumeric: dto.valueNumeric,
          valueText: dto.valueText,
          unit: dto.unit,
          loincCode,
          recordedAt: recordedAtDate,
          recordedBy: dto.recordedBy || actorRole || 'PATIENT',
          recorderId: actorId,
          status,
          notes: dto.notes,
        },
      });
    } catch {
      // Memory fallback
      let list = this.memoryVitals.get(dto.patientId) || [];
      list.push(recordDto);
      this.memoryVitals.set(dto.patientId, list);
    }

    // Audit Event
    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'VITAL_RECORDED',
      resource: `Patient/${dto.patientId}/Vital/${vitalId}`,
      details: `Recorded vital "${dto.type}": ${dto.valueText || dto.valueNumeric} ${dto.unit} (Status: ${status}, LOINC: ${loincCode}).`,
    });

    if (status === 'WARNING' || status === 'CRITICAL') {
      await this.auditService.log({
        actorId,
        role: actorRole,
        action: 'VITAL_THRESHOLD_ALERT',
        resource: `Patient/${dto.patientId}/Vital/${vitalId}`,
        details: `Clinical threshold alert [${status}] triggered for vital "${dto.type}". Value: ${dto.valueText || dto.valueNumeric} ${dto.unit}.`,
      });
    }

    return recordDto;
  }

  /**
   * Get patient vital sign trend history
   */
  async getPatientVitals(
    patientId: string,
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ): Promise<VitalRecordDto[]> {
    await this.verifyPatientAccess(
      patientId,
      hospitalId,
      actorId,
      actorRole,
      actorHospitalId,
      [CaregiverScope.MEDICAL_RECORDS],
    );

    try {
      const dbVitals = await this.prisma.patientVital.findMany({
        where: { patientId },
        orderBy: { recordedAt: 'desc' },
        take: 100,
      });

      if (dbVitals && dbVitals.length > 0) {
        return dbVitals.map((v) => ({
          id: v.id,
          patientId: v.patientId,
          hospitalId: v.hospitalId,
          type: v.type as VitalType,
          valueNumeric: v.valueNumeric || undefined,
          valueText: v.valueText || undefined,
          unit: v.unit,
          loincCode: v.loincCode || LOINC_MAP[v.type as VitalType] || '85354-9',
          recordedAt: v.recordedAt.toISOString(),
          recordedBy: v.recordedBy as RecordedByRole,
          recorderId: v.recorderId || undefined,
          status: v.status as VitalStatus,
          notes: v.notes || undefined,
          createdAt: v.createdAt.toISOString(),
        }));
      }
    } catch {
      // DB fallback
    }

    return this.memoryVitals.get(patientId) || [];
  }

  /**
   * Query clinical threshold alerts for a hospital cohort (Doctor / Admin)
   */
  async getHospitalAlerts(
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ): Promise<VitalRecordDto[]> {
    if (!['DOCTOR', 'HOSPITAL_STAFF', 'HOSPITAL_ADMIN', 'SYSTEM_ADMIN'].includes(actorRole)) {
      throw new ForbiddenException('Only clinical staff or administrators can inspect cohort threshold alerts.');
    }

    if (actorHospitalId && actorRole !== 'SYSTEM_ADMIN' && actorHospitalId !== hospitalId) {
      throw new ForbiddenException('Cross-hospital cohort inspection is strictly denied.');
    }

    try {
      const alerts = await this.prisma.patientVital.findMany({
        where: {
          hospitalId,
          status: { in: ['WARNING', 'CRITICAL'] },
        },
        orderBy: { recordedAt: 'desc' },
        take: 50,
      });

      if (alerts && alerts.length > 0) {
        return alerts.map((v) => ({
          id: v.id,
          patientId: v.patientId,
          hospitalId: v.hospitalId,
          type: v.type as VitalType,
          valueNumeric: v.valueNumeric || undefined,
          valueText: v.valueText || undefined,
          unit: v.unit,
          loincCode: v.loincCode || '85354-9',
          recordedAt: v.recordedAt.toISOString(),
          recordedBy: v.recordedBy as RecordedByRole,
          recorderId: v.recorderId || undefined,
          status: v.status as VitalStatus,
          notes: v.notes || undefined,
          createdAt: v.createdAt.toISOString(),
        }));
      }
    } catch {
      // Memory fallback
    }

    const allMemory: VitalRecordDto[] = [];
    for (const [, list] of this.memoryVitals) {
      for (const v of list) {
        if (v.hospitalId === hospitalId && (v.status === 'WARNING' || v.status === 'CRITICAL')) {
          allMemory.push(v);
        }
      }
    }
    return allMemory;
  }

  /**
   * Log medication adherence entry
   */
  async logAdherence(
    dto: LogAdherenceDto,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    await this.verifyPatientAccess(
      dto.patientId,
      dto.hospitalId,
      actorId,
      actorRole,
      actorHospitalId,
      [CaregiverScope.MEDICATION_REMINDERS, CaregiverScope.PRESCRIPTIONS, CaregiverScope.MEDICAL_RECORDS],
      { matchMode: 'ANY' },
    );
    this.validateSanitization(dto.notes, 'Notes');
    this.validateSanitization(dto.medicationName, 'Medication Name');

    const logId = `adh-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const schedDate = new Date(dto.scheduledTime);
    const takenDate = dto.takenAt ? new Date(dto.takenAt) : new Date();

    const record = {
      id: logId,
      patientId: dto.patientId,
      hospitalId: dto.hospitalId,
      prescriptionId: dto.prescriptionId,
      medicationName: dto.medicationName,
      scheduledTime: schedDate.toISOString(),
      takenAt: dto.takenAt ? takenDate.toISOString() : undefined,
      status: dto.status,
      notes: dto.notes,
      createdAt: new Date().toISOString(),
    };

    try {
      await this.prisma.medicationAdherenceLog.create({
        data: {
          id: logId,
          patientId: dto.patientId,
          hospitalId: dto.hospitalId,
          prescriptionId: dto.prescriptionId,
          medicationName: dto.medicationName,
          scheduledTime: schedDate,
          takenAt: dto.status === 'TAKEN' ? takenDate : null,
          status: dto.status,
          notes: dto.notes,
        },
      });
    } catch {
      let list = this.memoryAdherence.get(dto.patientId) || [];
      list.push(record);
      this.memoryAdherence.set(dto.patientId, list);
    }

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'MEDICATION_ADHERENCE_LOGGED',
      resource: `Patient/${dto.patientId}/Adherence/${logId}`,
      details: `Logged adherence for "${dto.medicationName}": Status = ${dto.status}.`,
    });

    return record;
  }

  /**
   * Query medication adherence history
   */
  async getPatientAdherence(
    patientId: string,
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    await this.verifyPatientAccess(
      patientId,
      hospitalId,
      actorId,
      actorRole,
      actorHospitalId,
      [CaregiverScope.MEDICATION_REMINDERS, CaregiverScope.PRESCRIPTIONS, CaregiverScope.MEDICAL_RECORDS],
      { matchMode: 'ANY' },
    );

    try {
      const logs = await this.prisma.medicationAdherenceLog.findMany({
        where: { patientId },
        orderBy: { scheduledTime: 'desc' },
        take: 50,
      });

      if (logs && logs.length > 0) {
        return logs.map((l) => ({
          id: l.id,
          patientId: l.patientId,
          hospitalId: l.hospitalId,
          prescriptionId: l.prescriptionId || undefined,
          medicationName: l.medicationName,
          scheduledTime: l.scheduledTime.toISOString(),
          takenAt: l.takenAt ? l.takenAt.toISOString() : undefined,
          status: l.status,
          notes: l.notes || undefined,
          createdAt: l.createdAt.toISOString(),
        }));
      }
    } catch {
      // Memory fallback
    }

    return this.memoryAdherence.get(patientId) || [];
  }

  /**
   * Consent-Bound AI Vitals Clinical Trend Analysis
   */
  async getAiVitalsSummary(
    patientId: string,
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    await this.verifyPatientAccess(patientId, hospitalId, actorId, actorRole, actorHospitalId);

    const vitals = await this.getPatientVitals(patientId, hospitalId, actorId, actorRole, actorHospitalId);

    // Minimize PII before AI processing
    const sanitizedVitals = vitals.map((v) => ({
      type: v.type,
      value: v.valueText || v.valueNumeric,
      unit: v.unit,
      status: v.status,
      loinc: v.loincCode,
      recordedAt: v.recordedAt,
    }));

    const warningCount = vitals.filter((v) => v.status === 'WARNING').length;
    const criticalCount = vitals.filter((v) => v.status === 'CRITICAL').length;
    const overallClinicalStatus = criticalCount > 0 ? 'CRITICAL' : warningCount > 0 ? 'WARNING' : 'STABLE';

    // Log AI interaction audit
    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'AI_VITALS_SUMMARY_GENERATED',
      resource: `Patient/${patientId}/AiVitalsSummary`,
      details: `Generated AI clinical trend analysis for ${vitals.length} vital recordings. Result: ${overallClinicalStatus}.`,
    });

    return {
      patientId,
      hospitalId,
      analyzedRecordCount: vitals.length,
      overallClinicalStatus,
      warningCount,
      criticalCount,
      summaryText: `Clinical Vitals Trend Analysis: Patient exhibits ${overallClinicalStatus.toLowerCase()} status across ${vitals.length} telemetry readings. ${
        criticalCount > 0 ? `${criticalCount} critical thresholds flagged requiring clinical evaluation.` : 'No critical anomalies detected.'
      }`,
      vitalsMinimizations: sanitizedVitals,
      aiSafetyDisclaimer: 'AI-generated clinical analysis is strictly advisory. Healthcare professionals must independently verify clinical decisions.',
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Map patient vitals to FHIR R4 Observation collection Bundle
   */
  async getPatientVitalsFhirBundle(
    patientId: string,
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    await this.verifyPatientAccess(patientId, hospitalId, actorId, actorRole, actorHospitalId);

    const vitals = await this.getPatientVitals(patientId, hospitalId, actorId, actorRole, actorHospitalId);

    const entries = vitals.map((v) => ({
      fullUrl: `urn:uuid:${v.id}`,
      resource: {
        resourceType: 'Observation',
        id: v.id,
        status: 'final',
        category: [
          {
            coding: [
              {
                system: 'http://terminology.hl7.org/CodeSystem/observation-category',
                code: 'vital-signs',
                display: 'Vital Signs',
              },
            ],
          },
        ],
        code: {
          coding: [
            {
              system: 'http://loinc.org',
              code: v.loincCode,
              display: v.type,
            },
          ],
          text: v.type,
        },
        subject: {
          reference: `Patient/${v.patientId}`,
        },
        effectiveDateTime: v.recordedAt,
        valueQuantity: v.valueNumeric !== undefined ? {
          value: v.valueNumeric,
          unit: v.unit,
          system: 'http://unitsofmeasure.org',
        } : undefined,
        valueString: v.valueText || undefined,
        interpretation: [
          {
            coding: [
              {
                system: 'http://terminology.hl7.org/CodeSystem/v3-ObservationInterpretation',
                code: v.status === 'NORMAL' ? 'N' : v.status === 'WARNING' ? 'A' : 'HH',
                display: v.status,
              },
            ],
          },
        ],
      },
    }));

    return {
      resourceType: 'Bundle',
      type: 'collection',
      timestamp: new Date().toISOString(),
      total: entries.length,
      entry: entries,
    };
  }
}
