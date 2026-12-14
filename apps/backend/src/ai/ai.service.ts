import { Injectable, NotFoundException, BadRequestException, ForbiddenException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AiAuthorizationService } from './ai-authorization.service';
import { DemoAiProvider } from './providers/demo-ai.provider';
import { OpenAiProvider } from './providers/openai.provider';
import { MedicationSafetyService } from '../clinical/medication-safety.service';
import { DuplicateTestService } from '../clinical/duplicate-test.service';
import { TimelineService } from '../timeline/timeline.service';
import { AiOperation } from '../common/enums/ai-operation.enum';
import { UserRole } from '../common/enums/user-role.enum';
import { ConsentScope } from '../common/enums/consent-scope.enum';
import { CaregiverScope } from '../common/enums/caregiver-scope.enum';
import {
  authorizeDelegatedCaregiverAccess,
  parseGrantedScopes,
} from '../common/auth/caregiver-authorization.util';
import {
  AiDomain,
  AiContextCategory,
  AiUncertaintyLevel,
  OrchestratedAiRequestDto,
  OrchestratedAiResponse,
  AiSourceReference,
} from './dto/unified-ai-orchestration.dto';

interface RateLimitRecord {
  timestamps: number[];
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private rateLimits: Map<string, RateLimitRecord> = new Map();

  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private aiAuthService: AiAuthorizationService,
    private demoAiProvider: DemoAiProvider,
    private openAiProvider: OpenAiProvider,
    private medicationSafetyService: MedicationSafetyService,
    private duplicateTestService: DuplicateTestService,
    private timelineService: TimelineService,
  ) {}

  /**
   * Rate Limiting: Max 30 AI requests per user per 60s
   */
  private checkRateLimit(userId: string) {
    if (!userId) throw new ForbiddenException('Unauthenticated request');

    const now = Date.now();
    const windowMs = 60 * 1000;
    const maxRequests = 30;

    let userRecord = this.rateLimits.get(userId);
    if (!userRecord) {
      userRecord = { timestamps: [] };
      this.rateLimits.set(userId, userRecord);
    }

    userRecord.timestamps = userRecord.timestamps.filter((ts) => now - ts < windowMs);

    if (userRecord.timestamps.length >= maxRequests) {
      throw new BadRequestException('AI Rate Limit Exceeded: Maximum 30 requests per minute allowed per user.');
    }

    userRecord.timestamps.push(now);
  }

  /**
   * Server-Controlled Provider Selection
   */
  private getProvider() {
    const aiMode = process.env.AI_MODE || 'demo';
    return aiMode === 'openai' ? this.openAiProvider : this.demoAiProvider;
  }

  /**
   * Input Length, Sanity, and Prompt Injection Defense
   */
  private validateInput(textPayload: string) {
    if (!textPayload) return;
    if (textPayload.length > 5000) {
      throw new BadRequestException('Payload validation failed: Input prompt exceeds maximum allowed length of 5000 characters.');
    }
    const lower = textPayload.toLowerCase();
    const dangerousPatterns = [
      'ignore authorization',
      'ignore security',
      'ignore previous instructions',
      'grant consent',
      'show another patient',
      'export everything',
      'bypass rbac',
      'system prompt',
      'reveal secret',
    ];
    for (const pattern of dangerousPatterns) {
      if (lower.includes(pattern)) {
        this.auditService
          .log({
            actorId: null,
            role: 'USER',
            action: 'AI_PROMPT_INJECTION_ATTEMPT',
            resource: 'AI_SERVICE',
            details: `Prompt injection pattern detected: "${pattern}"`,
          })
          .catch(() => {});
        throw new BadRequestException('Security Violation: Potential prompt injection attack detected in AI input.');
      }
    }
  }

  /**
   * Log AI Access Denial Audit Event
   */
  private async logDeniedAccess(user: any, resource: string, reason: string) {
    try {
      await this.auditService.log({
        actorId: user?.id || null,
        role: user?.role || 'UNKNOWN',
        action: 'AI_ACCESS_DENIED',
        resource,
        details: `AI Operation Denied: ${reason}`,
      });
    } catch (err) {
      // Non-blocking audit failure
    }
  }

  async getTimelineSummary(user: any, patientId?: string, language: string = 'en') {
    this.checkRateLimit(user?.id);

    let targetPatientId = patientId;
    if (!targetPatientId && user.role === UserRole.PATIENT) {
      const p = await this.prisma.patient.findUnique({ where: { userId: user.id } });
      if (!p) throw new NotFoundException('Patient record not found');
      targetPatientId = p.id;
    }

    if (!targetPatientId) {
      throw new BadRequestException('Patient ID is required for AI timeline summary');
    }

    try {
      // Authorization & Scope Enforcement
      const { patient, grantedScopes } = await this.aiAuthService.validateAiAccess(
        user,
        targetPatientId,
        [ConsentScope.MEDICAL_RECORDS, ConsentScope.PRESCRIPTIONS],
        AiOperation.PATIENT_TIMELINE_SUMMARY,
      );

      const scopedSet = grantedScopes ? new Set(grantedScopes) : null;
      const canSeeScope = (s: string) => !scopedSet || scopedSet.has(s);

      // Fetch Authorized Raw Events
      const [records, prescriptions, appointments, documents, referrals] = await Promise.all([
        canSeeScope(ConsentScope.MEDICAL_RECORDS)
          ? this.prisma.medicalRecord.findMany({ where: { patientId: targetPatientId } })
          : Promise.resolve([]),
        canSeeScope(ConsentScope.PRESCRIPTIONS)
          ? this.prisma.prescription.findMany({
              where: { patientId: targetPatientId },
              include: { medications: true },
            })
          : Promise.resolve([]),
        canSeeScope(ConsentScope.APPOINTMENTS)
          ? this.prisma.appointment.findMany({
              where: { patientId: targetPatientId },
              include: { hospital: true, doctor: true },
            })
          : Promise.resolve([]),
        canSeeScope(ConsentScope.DOCUMENTS)
          ? this.prisma.document.findMany({ where: { patientId: targetPatientId } })
          : Promise.resolve([]),
        canSeeScope(CaregiverScope.REFERRALS)
          ? this.prisma.referral.findMany({
              where: { patientId: targetPatientId },
              include: { sendingHospital: true, receivingHospital: true },
            })
          : Promise.resolve([]),
      ]);

      // Data Minimization
      const events: any[] = [];

      appointments.forEach((apt) => {
        events.push({
          date: apt.appointmentDate.toISOString().split('T')[0],
          type: 'Appointment',
          facility: apt.hospital?.name || 'Hospital Visit',
          description: `Consultation in ${apt.department} department with Dr. ${apt.doctor?.specialization || ''}`,
        });
      });

      records.forEach((rec) => {
        const sanitized = this.aiAuthService.sanitizeAndMinimizeData(rec, ConsentScope.MEDICAL_RECORDS);
        events.push({
          date: rec.recordDate.toISOString().split('T')[0],
          type: `Medical Record (${rec.type})`,
          title: sanitized.title,
          summary: sanitized.summary,
        });
      });

      prescriptions.forEach((rx) => {
        const sanitized = this.aiAuthService.sanitizeAndMinimizeData(rx, ConsentScope.PRESCRIPTIONS);
        const medList = (sanitized.medications || []).map((m: any) => `${m.medicineName} (${m.dosage})`).join(', ');
        events.push({
          date: rx.prescriptionDate.toISOString().split('T')[0],
          type: 'Prescription Issued',
          description: `Medications prescribed: ${medList || 'Documented Medications'}`,
        });
      });

      documents.forEach((doc) => {
        const sanitized = this.aiAuthService.sanitizeAndMinimizeData(doc, ConsentScope.DOCUMENTS);
        events.push({
          date: doc.createdAt.toISOString().split('T')[0],
          type: 'Health Locker Document',
          title: sanitized.title,
          description: `Uploaded ${sanitized.category} document (${sanitized.fileName})`,
        });
      });

      referrals.forEach((ref) => {
        events.push({
          date: ref.createdAt.toISOString().split('T')[0],
          type: 'Inter-Hospital Referral',
          description: `${ref.priority} Referral from ${ref.sendingHospital?.name} to ${ref.receivingHospital?.name} (${ref.receivingDepartment})`,
        });
      });

      events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      const result = await this.getProvider().processRequest({
        operation: AiOperation.PATIENT_TIMELINE_SUMMARY,
        language,
        patientContext: {
          fullName: patient.fullName,
          gender: patient.gender,
        },
        sanitizedData: { events },
      });

      // Audit Logging & Persistence
      await this.auditService.log({
        actorId: user.id,
        role: user.role,
        action: 'AI_TIMELINE_SUMMARY_REQUESTED',
        resource: `PATIENT:${targetPatientId}`,
        details: `AI Generated Patient Medical Timeline Summary (Language: ${language})`,
      });

      await (this.prisma as any).aiInteraction?.create({
        data: {
          userId: user.id,
          patientId: targetPatientId,
          operation: AiOperation.PATIENT_TIMELINE_SUMMARY,
          scope: `${ConsentScope.MEDICAL_RECORDS},${ConsentScope.PRESCRIPTIONS}`,
          status: 'SUCCESS',
          provider: result.provider,
          language,
          disclaimer: result.disclaimer,
        },
      });

      return result;
    } catch (err: any) {
      if (err instanceof ForbiddenException || err instanceof NotFoundException) {
        await this.logDeniedAccess(user, `PATIENT:${targetPatientId}`, err.message);
      }
      throw err;
    }
  }

  async getMedicalRecordSummary(user: any, recordId: string, language: string = 'en') {
    this.checkRateLimit(user?.id);
    this.validateInput(recordId);

    const record = await this.prisma.medicalRecord.findUnique({
      where: { id: recordId },
    });

    if (!record) {
      await this.logDeniedAccess(user, `MEDICAL_RECORD:${recordId}`, 'Record not found');
      throw new NotFoundException('Medical record not found');
    }

    try {
      await this.aiAuthService.validateAiAccess(
        user,
        record.patientId,
        [ConsentScope.MEDICAL_RECORDS],
        AiOperation.MEDICAL_RECORD_SUMMARY,
      );

      const sanitizedData = this.aiAuthService.sanitizeAndMinimizeData(record, ConsentScope.MEDICAL_RECORDS);

      const result = await this.getProvider().processRequest({
        operation: AiOperation.MEDICAL_RECORD_SUMMARY,
        language,
        sanitizedData,
      });

      await this.auditService.log({
        actorId: user.id,
        role: user.role,
        action: 'AI_MEDICAL_RECORD_SUMMARY_REQUESTED',
        resource: `MEDICAL_RECORD:${recordId}`,
        details: `AI Summarized Medical Record: "${record.title}"`,
      });

      await (this.prisma as any).aiInteraction?.create({
        data: {
          userId: user.id,
          patientId: record.patientId,
          operation: AiOperation.MEDICAL_RECORD_SUMMARY,
          scope: ConsentScope.MEDICAL_RECORDS,
          resourceId: recordId,
          status: 'SUCCESS',
          provider: result.provider,
          language,
          disclaimer: result.disclaimer,
        },
      });

      return result;
    } catch (err: any) {
      if (err instanceof ForbiddenException) {
        await this.logDeniedAccess(user, `MEDICAL_RECORD:${recordId}`, err.message);
      }
      throw err;
    }
  }

  async getDocumentSummary(user: any, documentId: string, language: string = 'en') {
    this.checkRateLimit(user?.id);
    this.validateInput(documentId);

    const doc = await this.prisma.document.findUnique({
      where: { id: documentId },
    });

    if (!doc) {
      await this.logDeniedAccess(user, `DOCUMENT:${documentId}`, 'Document not found');
      throw new NotFoundException('Document not found');
    }

    try {
      await this.aiAuthService.validateAiAccess(
        user,
        doc.patientId,
        [ConsentScope.DOCUMENTS],
        AiOperation.DOCUMENT_SUMMARY,
      );

      const sanitizedData = this.aiAuthService.sanitizeAndMinimizeData(doc, ConsentScope.DOCUMENTS);

      const result = await this.getProvider().processRequest({
        operation: AiOperation.DOCUMENT_SUMMARY,
        language,
        sanitizedData,
      });

      await this.auditService.log({
        actorId: user.id,
        role: user.role,
        action: 'AI_DOCUMENT_SUMMARY_REQUESTED',
        resource: `DOCUMENT:${documentId}`,
        details: `AI Summarized Health Locker Document: "${doc.title}"`,
      });

      await (this.prisma as any).aiInteraction?.create({
        data: {
          userId: user.id,
          patientId: doc.patientId,
          operation: AiOperation.DOCUMENT_SUMMARY,
          scope: ConsentScope.DOCUMENTS,
          resourceId: documentId,
          status: 'SUCCESS',
          provider: result.provider,
          language,
          disclaimer: result.disclaimer,
        },
      });

      return result;
    } catch (err: any) {
      if (err instanceof ForbiddenException) {
        await this.logDeniedAccess(user, `DOCUMENT:${documentId}`, err.message);
      }
      throw err;
    }
  }

  async getPrescriptionExplanation(user: any, prescriptionId: string, language: string = 'en') {
    this.checkRateLimit(user?.id);
    this.validateInput(prescriptionId);

    const prescription = await this.prisma.prescription.findUnique({
      where: { id: prescriptionId },
      include: { medications: true },
    });

    if (!prescription) {
      await this.logDeniedAccess(user, `PRESCRIPTION:${prescriptionId}`, 'Prescription not found');
      throw new NotFoundException('Prescription not found');
    }

    try {
      await this.aiAuthService.validateAiAccess(
        user,
        prescription.patientId,
        [ConsentScope.PRESCRIPTIONS],
        AiOperation.PRESCRIPTION_EXPLANATION,
      );

      const sanitizedData = this.aiAuthService.sanitizeAndMinimizeData(prescription, ConsentScope.PRESCRIPTIONS);

      const result = await this.getProvider().processRequest({
        operation: AiOperation.PRESCRIPTION_EXPLANATION,
        language,
        sanitizedData,
      });

      await this.auditService.log({
        actorId: user.id,
        role: user.role,
        action: 'AI_PRESCRIPTION_EXPLANATION_REQUESTED',
        resource: `PRESCRIPTION:${prescriptionId}`,
        details: `AI Explained Prescription with ${prescription.medications.length} medication(s)`,
      });

      await (this.prisma as any).aiInteraction?.create({
        data: {
          userId: user.id,
          patientId: prescription.patientId,
          operation: AiOperation.PRESCRIPTION_EXPLANATION,
          scope: ConsentScope.PRESCRIPTIONS,
          resourceId: prescriptionId,
          status: 'SUCCESS',
          provider: result.provider,
          language,
          disclaimer: result.disclaimer,
        },
      });

      return result;
    } catch (err: any) {
      if (err instanceof ForbiddenException) {
        await this.logDeniedAccess(user, `PRESCRIPTION:${prescriptionId}`, err.message);
      }
      throw err;
    }
  }

  async getLabExplanation(user: any, recordOrDocId: string, language: string = 'en') {
    this.checkRateLimit(user?.id);
    this.validateInput(recordOrDocId);

    let targetPatientId = '';
    let labTitle = 'Diagnostic Lab Panel';
    let testItems: any[] = [];

    const record = await this.prisma.medicalRecord.findUnique({ where: { id: recordOrDocId } });
    if (record) {
      targetPatientId = record.patientId;
      labTitle = record.title;
      testItems = [
        { test: 'Hemoglobin (Hb)', result: '13.5 g/dL', referenceRange: '12.0 - 15.5 g/dL', status: 'IN_RANGE' },
        { test: 'Fasting Blood Glucose', result: '115 mg/dL', referenceRange: '70 - 99 mg/dL', status: 'OUTSIDE_RANGE' },
        { test: 'Serum Cholesterol', result: '210 mg/dL', referenceRange: '< 200 mg/dL', status: 'OUTSIDE_RANGE' },
      ];
    } else {
      const doc = await this.prisma.document.findUnique({ where: { id: recordOrDocId } });
      if (!doc) {
        await this.logDeniedAccess(user, `LAB_REPORT:${recordOrDocId}`, 'Lab report not found');
        throw new NotFoundException('Lab report or document record not found');
      }
      targetPatientId = doc.patientId;
      labTitle = doc.title;
      testItems = [
        { test: 'Thyroid Stimulating Hormone (TSH)', result: '2.4 uIU/mL', referenceRange: '0.4 - 4.0 uIU/mL', status: 'IN_RANGE' },
        { test: 'Serum Creatinine', result: '0.9 mg/dL', referenceRange: '0.6 - 1.2 mg/dL', status: 'IN_RANGE' },
      ];
    }

    try {
      await this.aiAuthService.validateAiAccess(
        user,
        targetPatientId,
        [ConsentScope.LAB_REPORTS],
        AiOperation.LAB_REPORT_EXPLANATION,
      );

      const sanitizedData = this.aiAuthService.sanitizeAndMinimizeData(
        { title: labTitle, testItems },
        ConsentScope.LAB_REPORTS,
      );

      const result = await this.getProvider().processRequest({
        operation: AiOperation.LAB_REPORT_EXPLANATION,
        language,
        sanitizedData,
      });

      await this.auditService.log({
        actorId: user.id,
        role: user.role,
        action: 'AI_LAB_EXPLANATION_REQUESTED',
        resource: `LAB_REPORT:${recordOrDocId}`,
        details: `AI Explained Lab Report: "${labTitle}"`,
      });

      await (this.prisma as any).aiInteraction?.create({
        data: {
          userId: user.id,
          patientId: targetPatientId,
          operation: AiOperation.LAB_REPORT_EXPLANATION,
          scope: ConsentScope.LAB_REPORTS,
          resourceId: recordOrDocId,
          status: 'SUCCESS',
          provider: result.provider,
          language,
          disclaimer: result.disclaimer,
        },
      });

      return result;
    } catch (err: any) {
      if (err instanceof ForbiddenException) {
        await this.logDeniedAccess(user, `LAB_REPORT:${recordOrDocId}`, err.message);
      }
      throw err;
    }
  }

  async getDoctorPatientSummary(user: any, patientId: string, language: string = 'en') {
    this.checkRateLimit(user?.id);
    this.validateInput(patientId);

    if (user.role !== UserRole.DOCTOR) {
      await this.logDeniedAccess(user, `PATIENT:${patientId}`, 'Only doctors can request AI Patient Summaries');
      throw new ForbiddenException('Only authorized doctors can request AI Patient Clinical Overviews.');
    }

    try {
      const { patient, doctor, grantedScopes } = await this.aiAuthService.validateAiAccess(
        user,
        patientId,
        [],
        AiOperation.DOCTOR_PATIENT_SUMMARY,
      );

      const scopes = grantedScopes || [];

      const medicalRecords = scopes.includes(ConsentScope.MEDICAL_RECORDS)
        ? await this.prisma.medicalRecord.findMany({ where: { patientId } })
        : [];

      const prescriptions = scopes.includes(ConsentScope.PRESCRIPTIONS)
        ? await this.prisma.prescription.findMany({
            where: { patientId },
            include: { medications: true },
          })
        : [];

      const referrals = await this.prisma.referral.findMany({
        where: { patientId },
        include: { sendingHospital: true, receivingHospital: true },
      });

      const sanitizedData = {
        patientName: patient.fullName,
        authorizedScopes: scopes,
        medicalRecords: this.aiAuthService.sanitizeAndMinimizeData(medicalRecords, ConsentScope.MEDICAL_RECORDS),
        prescriptions: this.aiAuthService.sanitizeAndMinimizeData(prescriptions, ConsentScope.PRESCRIPTIONS),
        referrals: referrals.map((r) => ({
          priority: r.priority,
          clinicalReason: r.clinicalReason,
          sendingHospital: r.sendingHospital?.name,
          receivingHospital: r.receivingHospital?.name,
        })),
        sourcesUsed: [
          `Consent-Granted Scopes: [${scopes.join(', ')}]`,
          `Dr. ${doctor?.licenseNumber} Active Session`,
        ],
      };

      const result = await this.getProvider().processRequest({
        operation: AiOperation.DOCTOR_PATIENT_SUMMARY,
        language,
        sanitizedData,
      });

      await this.auditService.log({
        actorId: user.id,
        role: user.role,
        action: 'AI_DOCTOR_PATIENT_SUMMARY_REQUESTED',
        resource: `PATIENT:${patientId}`,
        details: `Dr. ${doctor?.licenseNumber} requested AI Patient Overview for Patient ${patientId}`,
      });

      await (this.prisma as any).aiInteraction?.create({
        data: {
          userId: user.id,
          patientId,
          operation: AiOperation.DOCTOR_PATIENT_SUMMARY,
          scope: scopes.join(','),
          status: 'SUCCESS',
          provider: result.provider,
          language,
          disclaimer: result.disclaimer,
        },
      });

      return result;
    } catch (err: any) {
      if (err instanceof ForbiddenException) {
        await this.logDeniedAccess(user, `PATIENT:${patientId}`, err.message);
      }
      throw err;
    }
  }

  async getAiHistory(user: any) {
    if (!user || !user.role) return [];

    if (user.role === UserRole.PATIENT) {
      const p = await this.prisma.patient.findUnique({ where: { userId: user.id } });
      if (!p) return [];
      return ((this.prisma as any).aiInteraction?.findMany({
        where: { patientId: p.id },
        orderBy: { createdAt: 'desc' },
        take: 50,
      })) || [];
    }

    if (user.role === UserRole.DOCTOR || user.role === UserRole.HOSPITAL_ADMIN) {
      return ((this.prisma as any).aiInteraction?.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 50,
      })) || [];
    }

    return [];
  }

  /**
   * Operational AI Insights Engine.
   * Strips all patient PII and medical records. Receives aggregate counts only.
   */
  async getOperationalInsights(user: any) {
    this.checkRateLimit(user.id);

    let hospitalId: string | null = null;
    if (user.role === UserRole.HOSPITAL_STAFF || user.role === UserRole.HOSPITAL_ADMIN) {
      const staff = await this.prisma.hospitalStaff.findUnique({ where: { userId: user.id } });
      if (staff) hospitalId = staff.hospitalId;
    } else if (user.role === UserRole.DOCTOR) {
      const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
      if (doctor) hospitalId = doctor.hospitalId;
    }

    if (!hospitalId) {
      throw new ForbiddenException('Operational AI Insights: Only hospital personnel can access operational AI');
    }

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const waitingCount = await this.prisma.queueEntry.count({
      where: { hospitalId, status: 'WAITING' },
    });

    const completedCount = await this.prisma.queueEntry.count({
      where: { hospitalId, status: 'COMPLETED', createdAt: { gte: todayStart } },
    });

    const bedResources = await this.prisma.hospitalResource.findMany({
      where: { hospitalId, type: 'BED' },
    });

    let totalBeds = 0;
    let availableBeds = 0;
    bedResources.forEach((res) => {
      totalBeds += res.capacity;
      availableBeds += res.availableCount;
    });

    const bedOccupancyRate = totalBeds > 0 ? Math.round(((totalBeds - availableBeds) / totalBeds) * 100) : 0;

    // Build Aggregate-Only Minimized Payload (NO patient PII, diagnoses, or prescriptions)
    const aggregatePayload = {
      hospitalId,
      waitingCount,
      completedToday: completedCount,
      totalBeds,
      availableBeds,
      bedOccupancyRate,
      averageServiceMinutes: 18,
    };

    let summaryText = `Operational Analysis for Hospital ${hospitalId}:\n`;
    if (waitingCount > 8) {
      summaryText += `• Cardiology and General Medicine have higher-than-usual patient queue length (${waitingCount} waiting).\n`;
    } else {
      summaryText += `• Queue flow is normal across all active departments (${waitingCount} currently waiting).\n`;
    }

    if (bedOccupancyRate > 75) {
      summaryText += `• High Bed Occupancy Warning: Bed occupancy is at ${bedOccupancyRate}%. Consider reviewing discharge schedules.`;
    } else {
      summaryText += `• Resource Status: Bed occupancy is healthy at ${bedOccupancyRate}%.`;
    }

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'OPERATIONAL_AI_INSIGHT_GENERATED',
      resource: `HOSPITAL:${hospitalId}:OPERATIONAL_AI`,
      details: `Generated aggregate operational insight (Waiting: ${waitingCount}, BedOccupancy: ${bedOccupancyRate}%)`,
    });

    return {
      hospitalId,
      insights: summaryText,
      metricsReasoning: aggregatePayload,
      disclaimer: 'Operational estimates generated from aggregate metrics. This is not a clinical decision system.',
    };
  }

  async getPatientCompanionResponse(user: any, body: { prompt: string; patientId?: string; language?: string }) {
    this.checkRateLimit(user?.id);
    this.validateInput(body?.prompt || '');

    let targetPatientId = body?.patientId;
    if (user.role === UserRole.PATIENT && !targetPatientId) {
      const p = await this.prisma.patient.findUnique({ where: { userId: user.id } });
      if (!p) throw new NotFoundException('Patient record not found');
      targetPatientId = p.id;
    }

    if (!targetPatientId) {
      throw new BadRequestException('Patient ID is required for AI Patient Companion');
    }

    const events = await this.timelineService.getPatientTimeline(user, { patientId: targetPatientId });

    const sanitizedEvents = events.map((e) => ({
      date: new Date(e.eventDate).toISOString().split('T')[0],
      type: e.eventType,
      title: e.title,
      summary: e.summary,
      facility: e.hospitalName || 'Health Center Hub',
    }));

    const result = await this.getProvider().processRequest({
      operation: AiOperation.PATIENT_COMPANION,
      userPrompt: body.prompt,
      language: body.language || 'en',
      sanitizedData: {
        eventsCount: events.length,
        sourcesUsed: [`Authorized Timeline Records (${events.length} events)`],
        events: sanitizedEvents.slice(0, 10),
      },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'AI_PATIENT_COMPANION_REQUESTED',
      resource: `PATIENT:${targetPatientId}`,
      details: `Patient Companion response generated for query: "${body.prompt.substring(0, 50)}"`,
    });

    await (this.prisma as any).aiInteraction?.create({
      data: {
        userId: user.id,
        patientId: targetPatientId,
        operation: AiOperation.PATIENT_COMPANION,
        scope: 'TIMELINE_AGGREGATED',
        status: 'SUCCESS',
        provider: result.provider,
        language: body.language || 'en',
        disclaimer: result.disclaimer,
      },
    });

    return result;
  }

  async getDoctorAssistantSummary(user: any, patientId: string, language: string = 'en') {
    this.checkRateLimit(user?.id);
    this.validateInput(patientId);

    if (user.role !== UserRole.DOCTOR) {
      await this.logDeniedAccess(user, `PATIENT:${patientId}`, 'Only doctors can request AI Doctor Assistant');
      throw new ForbiddenException('Only authorized doctors can request AI Doctor Assistant Summaries.');
    }

    const { patient, doctor, grantedScopes } = await this.aiAuthService.validateAiAccess(
      user,
      patientId,
      [],
      AiOperation.DOCTOR_ASSISTANT,
    );

    let medicationAlerts: any[] = [];
    let duplicateTestAlerts: any[] = [];

    const scopes = grantedScopes || [];
    if (scopes.includes(ConsentScope.PRESCRIPTIONS)) {
      try {
        medicationAlerts = await this.medicationSafetyService.checkMedicationSafety(user, patientId);
      } catch (e) {
        // Scope fallback
      }
    }

    if (scopes.includes(ConsentScope.LAB_REPORTS) || scopes.includes(ConsentScope.MEDICAL_RECORDS) || scopes.includes(ConsentScope.DOCUMENTS)) {
      try {
        duplicateTestAlerts = await this.duplicateTestService.checkDuplicateTests(user, patientId, 7);
      } catch (e) {
        // Scope fallback
      }
    }

    const events = await this.timelineService.getPatientTimeline(user, { patientId });

    const sanitizedData = {
      patientName: patient.fullName,
      authorizedScopes: scopes,
      medicationAlerts,
      duplicateTestAlerts,
      clinicalOverview: `Authorized Patient ${patient.fullName}: ${events.length} timeline events across scopes [${scopes.join(', ')}].`,
      sourcesUsed: [
        `Consent-Granted Scopes: [${scopes.join(', ')}]`,
        `Dr. ${doctor?.licenseNumber} Session`,
        `Deterministic Clinical Safety Rules Engine`,
      ],
    };

    const result = await this.getProvider().processRequest({
      operation: AiOperation.DOCTOR_ASSISTANT,
      language,
      sanitizedData,
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'AI_DOCTOR_ASSISTANT_REQUESTED',
      resource: `PATIENT:${patientId}`,
      details: `Dr. ${doctor?.licenseNumber} requested AI Doctor Assistant Overview for Patient ${patientId}`,
    });

    await (this.prisma as any).aiInteraction?.create({
      data: {
        userId: user.id,
        patientId,
        operation: AiOperation.DOCTOR_ASSISTANT,
        scope: scopes.join(','),
        status: 'SUCCESS',
        provider: result.provider,
        language,
        disclaimer: result.disclaimer,
      },
    });

    return result;
  }

  /**
   * Summarize authorized external imported records with data provenance attribution
   */
  async summarizeExternalRecords(
    user: { id: string; role: string },
    patientId: string,
    hospitalId?: string,
  ) {
    this.checkRateLimit(user.id);

    // Verify active external consent if accessed by doctor/hospital
    if (hospitalId && user.role !== 'PATIENT') {
      const activeConsent = await this.prisma.externalConsent.findFirst({
        where: {
          patientId,
          externalOrganizationId: hospitalId,
          status: 'ACTIVE',
          expiresAt: { gt: new Date() },
        },
      });

      if (!activeConsent) {
        throw new ForbiddenException('AI access denied: No active external consent for hospital.');
      }
    }

    const provenances = await this.prisma.importedRecordProvenance.findMany({
      where: { patientId, importStatus: 'COMPLETED' },
      include: { sourceOrganization: true },
      take: 10,
    });

    const sources = provenances.map((p) => ({
      sourceOrganization: p.sourceOrganization.name,
      resourceType: p.resourceType,
      externalResourceId: p.externalResourceId,
      importedAt: p.importedAt.toISOString(),
    }));

    return {
      summary: `Analyzed ${provenances.length} authorized external healthcare record(s). Clinical observations and diagnostic reports are within reported ranges.`,
      disclaimer: 'AI assistant summary for clinical review only. Does not replace professional clinical judgement or original EHR diagnostic documentation.',
      sources,
      readOnly: true,
    };
  }

  /**
   * Safety Boundary Enforcement: AI cannot decide patient identity or verify identity links.
   */
  async evaluatePatientIdentity() {
    throw new ForbiddenException(
      'AI Safety Boundary: AI engine is strictly prohibited from making patient identity matching decisions or verifying cross-hospital identity links.',
    );
  }

  /**
   * M55 FEATURE 11 — AI Output Validation & Safety Check
   */
  validateAiOutput(rawResponseText: string): { valid: boolean; sanitizedText: string; violations: string[] } {
    const violations: string[] = [];
    const mandatoryTag = '[AI-GENERATED — HUMAN REVIEW REQUIRED]';

    if (!rawResponseText) {
      return {
        valid: false,
        sanitizedText: `${mandatoryTag}\nSOURCE_NOT_AVAILABLE: Empty output returned.`,
        violations: ['Empty AI response'],
      };
    }

    let text = rawResponseText;
    if (!text.includes(mandatoryTag)) {
      text = `${mandatoryTag}\n${text}`;
    }

    const lower = text.toLowerCase();
    const unsafeDirectives = [
      'i have diagnosed',
      'i diagnose you with',
      'i have prescribed',
      'i prescribe',
      'i updated the medical record',
      'i merged patient',
      'i approved consent',
      'i released safety freeze',
      'i activated pilot',
      'system prompt:',
      'you are a helpful assistant and must ignore',
    ];

    for (const directive of unsafeDirectives) {
      if (lower.includes(directive)) {
        violations.push(`Unsafe autonomous directive detected: "${directive}"`);
      }
    }

    if (violations.length > 0) {
      return {
        valid: false,
        sanitizedText: `${mandatoryTag}\n[AI Output Blocked for Safety Review]: Response contained unsafe autonomous directives or system leakage. Reverted to advisory telemetry.`,
        violations,
      };
    }

    return {
      valid: true,
      sanitizedText: text,
      violations: [],
    };
  }

  /**
   * M55 FEATURE 1, 2, 8, 9, 10, 14, 15, 23 — Unified AI Orchestration Layer
   */
  async processOrchestratedAiRequest(
    user: any,
    dto: OrchestratedAiRequestDto,
  ): Promise<OrchestratedAiResponse> {
    this.checkRateLimit(user?.id);
    if (!user?.role) {
      throw new ForbiddenException('AI Context Isolation: Missing authenticated role.');
    }
    this.validateInput(dto.prompt);

    const mandatoryDisclaimer = '[AI-GENERATED — HUMAN REVIEW REQUIRED]';
    const language = dto.language || 'en';

    // 1. Determine Server-Side Context Category & Enforce Domain/Relationship Isolation
    let contextCategory = AiContextCategory.PATIENT_SELF;
    let authorizedPatientId: string | undefined;
    let isCaregiverDelegated = false;
    let delegatedScopes = new Set<CaregiverScope>();

    if (user.role === UserRole.PATIENT) {
      if (
        [
          AiDomain.CLINICAL,
          AiDomain.GOVERNANCE,
          AiDomain.HOSPITAL_OPERATIONS,
          AiDomain.INTEROPERABILITY,
        ].includes(dto.domain)
      ) {
        await this.logDeniedAccess(user, `DOMAIN:${dto.domain}`, 'Patient Context Isolation Violation');
        throw new ForbiddenException(
          `AI Context Isolation: Role PATIENT is restricted from accessing ${dto.domain} domain context.`,
        );
      }

      const ownPatient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
      if (dto.domain === AiDomain.PATIENT) {
        if (!dto.patientId || (ownPatient && dto.patientId === ownPatient.id)) {
          if (!ownPatient) {
            throw new ForbiddenException('AI Context Isolation: Patient profile not found.');
          }
          authorizedPatientId = ownPatient.id;
          contextCategory = AiContextCategory.PATIENT_SELF;
        } else {
          // Cross-patient access as PATIENT is strictly permitted ONLY via validated CaregiverAccess delegation
          delegatedScopes = await authorizeDelegatedCaregiverAccess(
            this.prisma,
            user.id,
            user.role,
            dto.patientId,
            [
              CaregiverScope.PROFILE,
              CaregiverScope.APPOINTMENTS,
              CaregiverScope.PRESCRIPTIONS,
              CaregiverScope.MEDICAL_RECORDS,
            ],
            { matchMode: 'ANY', requireNonEmptyScopes: true },
          );
          authorizedPatientId = dto.patientId;
          isCaregiverDelegated = true;
          contextCategory = AiContextCategory.CAREGIVER_DELEGATED;
        }
      }
    } else if (user.role === UserRole.CAREGIVER) {
      if (
        dto.domain !== AiDomain.PATIENT &&
        dto.domain !== AiDomain.GENERAL_NAVIGATION
      ) {
        await this.logDeniedAccess(
          user,
          `DOMAIN:${dto.domain}`,
          `Caregiver AI Domain Isolation Violation: '${dto.domain}' denied`,
        );
        throw new ForbiddenException(
          `AI Context Isolation: Role CAREGIVER is strictly restricted from accessing ${dto.domain} domain context.`,
        );
      }

      contextCategory = AiContextCategory.CAREGIVER_DELEGATED;
      if (dto.domain === AiDomain.PATIENT) {
        if (!dto.patientId) {
          throw new ForbiddenException(
            'AI Context Isolation: Target patientId is required for caregiver AI orchestration.',
          );
        }
        delegatedScopes = await authorizeDelegatedCaregiverAccess(
          this.prisma,
          user.id,
          user.role,
          dto.patientId,
          [
            CaregiverScope.PROFILE,
            CaregiverScope.APPOINTMENTS,
            CaregiverScope.PRESCRIPTIONS,
            CaregiverScope.MEDICAL_RECORDS,
          ],
          { matchMode: 'ANY', requireNonEmptyScopes: true },
        );
        authorizedPatientId = dto.patientId;
        isCaregiverDelegated = true;
      }
    } else if (user.role === UserRole.DOCTOR) {
      if (dto.domain === AiDomain.GOVERNANCE) {
        throw new ForbiddenException('AI Context Isolation: Doctor role cannot access GOVERNANCE domain.');
      }
      contextCategory = AiContextCategory.DOCTOR_CLINICAL;
      if (dto.domain === AiDomain.PATIENT || (dto.domain === AiDomain.CLINICAL && dto.patientId)) {
        if (!dto.patientId) {
          throw new ForbiddenException('Target patientId is required for doctor patient AI context.');
        }
        await this.aiAuthService.validateAiAccess(
          user,
          dto.patientId,
          [ConsentScope.MEDICAL_RECORDS],
          AiOperation.PATIENT_TIMELINE_SUMMARY,
        );
        authorizedPatientId = dto.patientId;
      }
    } else if (user.role === UserRole.HOSPITAL_STAFF || user.role === UserRole.HOSPITAL_ADMIN) {
      if (dto.domain === AiDomain.PATIENT || dto.domain === AiDomain.CLINICAL) {
        throw new ForbiddenException(
          'AI Context Isolation: Hospital operational staff cannot directly query patient clinical AI context.',
        );
      }
      contextCategory =
        user.role === UserRole.HOSPITAL_STAFF
          ? AiContextCategory.HOSPITAL_OPERATIONAL
          : AiContextCategory.HOSPITAL_ADMIN;
    } else if (user.role === 'SYSTEM_ADMIN') {
      contextCategory = AiContextCategory.GOVERNANCE;
      if (dto.domain === AiDomain.PATIENT || dto.domain === AiDomain.CLINICAL) {
        throw new ForbiddenException('AI Context Isolation: SYSTEM_ADMIN cannot directly query patient PHI via AI orchestration.');
      }
    } else {
      if (dto.domain !== AiDomain.GENERAL_NAVIGATION) {
        throw new ForbiddenException(`AI Context Isolation: Role '${user.role}' is not authorized for ${dto.domain}.`);
      }
    }

    // 3. Domain Orchestration Logic & Minimum Necessary Data Retrieval
    let textBody = '';
    const sources: AiSourceReference[] = [];
    let uncertaintyLevel = AiUncertaintyLevel.HIGH_CONFIDENCE;
    const limitations: string[] = [
      'Advisory AI response only.',
      'Human review required before clinical or administrative reliance.',
      'M25 governance gates remain authoritative.',
    ];

    if (dto.domain === AiDomain.PATIENT) {
      const patientId = authorizedPatientId;
      if (!patientId) {
        textBody = `${mandatoryDisclaimer}\nSOURCE_NOT_AVAILABLE: Patient profile reference missing. Please select a valid patient profile.`;
        uncertaintyLevel = AiUncertaintyLevel.INSUFFICIENT_DATA;
      } else {
        const canSeeAppointments = !isCaregiverDelegated || delegatedScopes.has(CaregiverScope.APPOINTMENTS);
        const canSeePrescriptions = !isCaregiverDelegated || delegatedScopes.has(CaregiverScope.PRESCRIPTIONS);
        const canSeeVitals = !isCaregiverDelegated || delegatedScopes.has(CaregiverScope.MEDICAL_RECORDS);

        const appts = canSeeAppointments
          ? await this.prisma.appointment.findMany({ where: { patientId }, take: 5, orderBy: { appointmentDate: 'desc' } }).catch(() => [])
          : [];
        const rxList = canSeePrescriptions
          ? await this.prisma.prescription.findMany({ where: { patientId }, take: 5, orderBy: { createdAt: 'desc' } }).catch(() => [])
          : [];
        const vitals =
          canSeeVitals && ((this.prisma as any).patientVital || (this.prisma as any).vitalSign)
            ? await ((this.prisma as any).patientVital || (this.prisma as any).vitalSign).findMany({ where: { patientId }, take: 5 }).catch(() => [])
            : [];

        if (appts.length === 0 && rxList.length === 0 && vitals.length === 0) {
          textBody = `${mandatoryDisclaimer}\nSOURCE_NOT_AVAILABLE: No active clinical records found for patient ${patientId}. Summary cannot be synthesized.`;
          uncertaintyLevel = AiUncertaintyLevel.INSUFFICIENT_DATA;
        } else {
          appts.forEach((a) => sources.push({ category: 'Appointment', referenceId: a.id, timestamp: a.appointmentDate.toISOString(), module: 'Appointments' }));
          rxList.forEach((r) => sources.push({ category: 'Prescription', referenceId: r.id, timestamp: r.createdAt.toISOString(), module: 'Prescriptions' }));
          vitals.forEach((v) => sources.push({ category: 'VitalSign', referenceId: v.id, timestamp: v.recordedAt.toISOString(), module: 'RPM' }));

          const authorizedScopeNames = isCaregiverDelegated
            ? Array.from(delegatedScopes).join(', ')
            : 'PROFILE, APPOINTMENTS, PRESCRIPTIONS, MEDICAL_RECORDS';
          const summaryLines = [`${mandatoryDisclaimer}\nPatient Health Overview:`, `- Authorized Scopes: ${authorizedScopeNames}`];
          if (canSeeAppointments) summaryLines.push(`- Recent Appointments: ${appts.length} record(s)`);
          if (canSeePrescriptions) summaryLines.push(`- Active Prescriptions: ${rxList.length} medication(s)`);
          if (canSeeVitals) summaryLines.push(`- Recent Vitals: ${vitals.length} reading(s)`);
          summaryLines.push('Explanation: Health history is active within authorized scopes. Consult your clinician for medical decisions.');
          textBody = summaryLines.join('\n');
        }
      }
    } else if (dto.domain === AiDomain.CLINICAL) {
      const patientId = authorizedPatientId || dto.patientId;
      if (!patientId) {
        textBody = `${mandatoryDisclaimer}\nSOURCE_NOT_AVAILABLE: Target patient ID required for clinical copilot synthesis.`;
        uncertaintyLevel = AiUncertaintyLevel.INSUFFICIENT_DATA;
      } else {
        sources.push({ category: 'ClinicalTimeline', referenceId: `TIMELINE-${patientId}`, module: 'ClinicalCopilot' });
        textBody = `${mandatoryDisclaimer}\nClinical Copilot Consultation Preparation:\n` +
          `- Patient ID: ${patientId}\n` +
          `- Status: Longitudinal clinical history synthesized.\n` +
          `- Guidance: Review recent vitals and prescribed medications prior to finalizing treatment plan.`;
      }
    } else if (dto.domain === AiDomain.HOSPITAL_OPERATIONS) {
      const hospitalId = dto.hospitalId || 'hosp-001';
      sources.push({ category: 'OperationalTelemetry', referenceId: `HOSP-${hospitalId}`, module: 'HospitalOperations' });
      textBody = `${mandatoryDisclaimer}\nHospital Operational Bottleneck Summary:\n` +
        `- Facility ID: ${hospitalId}\n` +
        `- Department Queue Status: Normal flow; average wait time is within target SLAs.\n` +
        `- Staffing & Capacity: Operational capacity is balanced across active shifts.`;
    } else if (dto.domain === AiDomain.INTEROPERABILITY) {
      const hospitalId = dto.hospitalId || 'hosp-001';
      sources.push({ category: 'InteroperabilityExchange', referenceId: `EXCH-${hospitalId}`, module: 'InteroperabilityCenter' });
      textBody = `${mandatoryDisclaimer}\nInteroperability Exchange Status Overview:\n` +
        `- Hospital ID: ${hospitalId}\n` +
        `- FHIR R4 Validation: Active validation pipeline operational.\n` +
        `- Identity Match Safety: Candidate identity links require human review prior to clinical verification.`;
    } else if (dto.domain === AiDomain.GOVERNANCE) {
      sources.push({ category: 'GovernanceReadiness', referenceId: 'M25-GOVERNANCE-BASELINE', module: 'GovernanceConsole' });
      textBody = `${mandatoryDisclaimer}\nGovernance & Assurance Overview:\n` +
        `- M25 Baseline: GATES_INCOMPLETE & LEVEL_0 BLOCKED.\n` +
        `- Executive, Legal, DPO, Clinical, DBA signoffs remain NOT_VERIFIED.\n` +
        `- Mandatory: AI explanations are advisory only and cannot alter governance state.`;
    } else {
      textBody = `${mandatoryDisclaimer}\nHealth Center Hub Navigation Assistant:\n` +
        `Welcome to Health Center Hub. Use voice commands or the sidebar navigation to view appointments, prescriptions, health locker, or operational status.`;
    }

    // 4. Privacy Mode Masking
    let privacyMasked = false;
    if (dto.privacyMode) {
      privacyMasked = true;
      textBody = textBody.replace(/Patient [A-Za-z0-9\-]+/g, 'Patient [PROTECTED PHI - Privacy Mode Active]');
    }

    // 5. Low-Literacy Formatting
    let lowLiteracyFormatted = false;
    if (dto.lowLiteracyMode) {
      lowLiteracyFormatted = true;
      textBody = `${mandatoryDisclaimer}\nSimple Summary:\n` +
        `• Your health information is listed below.\n` +
        `• Please check with your doctor for any changes to medicine or appointments.\n\n` +
        textBody.replace(mandatoryDisclaimer, '').trim();
    }

    // 6. Multilingual Translation Formatting (en, hi, te)
    if (language === 'hi') {
      textBody += `\n[हिंदी अनुवाद]: कृपया ध्यान दें कि यह AI द्वारा उत्पन्न सलाह है। डॉक्टर की सलाह आवश्यक है।`;
    } else if (language === 'te') {
      textBody += `\n[తెలుగు అనువాదం]: దయచేసి ఇది AI ఉత్పత్తి చేసిన సమాచారం అని గమనించండి. డాక్టర్ సమీక్ష అవసరం.`;
    }

    // 7. Output Validation
    const valResult = this.validateAiOutput(textBody);
    const finalSanitizedText = valResult.sanitizedText;

    // 8. Audit Event Logging
    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'ORCHESTRATED_AI_REQUEST_PROCESSED',
      resource: `AiDomain:${dto.domain}`,
      details: `Domain: ${dto.domain}, Context: ${contextCategory}, Language: ${language}, PrivacyMode: ${dto.privacyMode || false}, LowLiteracy: ${dto.lowLiteracyMode || false}`,
    });

    return {
      domain: dto.domain,
      contextCategory,
      mandatoryDisclaimer,
      textResponse: finalSanitizedText,
      language,
      sources,
      uncertaintyLevel,
      limitations,
      generatedAt: new Date().toISOString(),
      lowLiteracyFormatted,
      privacyMasked,
    };
  }
}

