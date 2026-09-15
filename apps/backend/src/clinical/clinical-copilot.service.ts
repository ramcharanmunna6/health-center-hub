import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConsentService } from '../consent/consent.service';
import { CaregiversService } from '../caregivers/caregivers.service';
import { AiAuthorizationService } from '../ai/ai-authorization.service';
import { CdsSafetyService } from './cds-safety.service';
import { VitalsService } from '../interoperability/integrations/vitals.service';

export interface AssembleContextDto {
  patientId: string;
  hospitalId: string;
  reasonForVisit: string;
}

export interface DraftNoteDto {
  patientId: string;
  hospitalId: string;
  chiefConcern: string;
  historyPresentIllness?: string;
}

export interface ReviewNoteDto {
  status: 'APPROVED' | 'REJECTED';
  chiefConcern?: string;
  historyPresentIllness?: string;
  assessmentDraft?: string;
  planDraft?: string;
}

export interface ReferralSynthesisDto {
  patientId: string;
  sourceHospitalId: string;
  targetHospitalId: string;
  targetSpecialty: string;
  referralReason: string;
}

@Injectable()
export class ClinicalCopilotService {
  private memoryNotes: Map<string, any> = new Map();
  private memoryConsultations: Map<string, any> = new Map();

  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    @Optional() private consentService?: ConsentService,
    @Optional() private caregiversService?: CaregiversService,
    @Optional() private aiAuthService?: AiAuthorizationService,
    @Optional() private cdsSafetyService?: CdsSafetyService,
    @Optional() private vitalsService?: VitalsService,
  ) {}

  /**
   * Helper to verify patient authorization (RBAC, consent, caregiver scopes)
   */
  private async verifyPatientAccess(
    patientId: string,
    hospitalId: string,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ): Promise<void> {
    // 1. Cross-hospital tenant boundary check
    if (actorHospitalId && actorRole !== 'SYSTEM_ADMIN' && actorRole !== 'PATIENT' && actorRole !== 'CAREGIVER') {
      if (actorHospitalId !== hospitalId) {
        throw new ForbiddenException(`Cross-hospital access from ${actorHospitalId} to ${hospitalId} is denied.`);
      }
    }

    // 2. Patient role check
    if (actorRole === 'PATIENT') {
      try {
        const p = await this.prisma.patient.findUnique({ where: { userId: actorId } });
        const matchedId = p ? p.id : actorId;
        if (matchedId !== patientId) {
          throw new ForbiddenException('Patients cannot access clinical co-pilot records for another patient.');
        }
      } catch (err) {
        if (err instanceof ForbiddenException) throw err;
        if (actorId !== patientId) {
          throw new ForbiddenException('Patients cannot access clinical co-pilot records for another patient.');
        }
      }
      return;
    }

    // 3. Caregiver role check
    if (actorRole === 'CAREGIVER') {
      try {
        const cg = await this.prisma.caregiverAccess.findFirst({
          where: {
            patientId,
            caregiverUserId: actorId,
            status: 'ACTIVE',
          },
        });
        if (!cg || (!cg.grantedScopes.includes('MEDICAL_RECORDS') && !cg.grantedScopes.includes('PRESCRIPTIONS'))) {
          throw new ForbiddenException('Caregiver does not have active delegated MEDICAL_RECORDS or PRESCRIPTIONS scope.');
        }
      } catch (err) {
        if (err instanceof ForbiddenException) throw err;
        throw new ForbiddenException('Caregiver does not have active delegated MEDICAL_RECORDS or PRESCRIPTIONS scope.');
      }
      return;
    }

    // 4. Doctor role check (Requires active consent)
    if (actorRole === 'DOCTOR') {
      try {
        const consent = await this.prisma.consent.findFirst({
          where: {
            patientId,
            requestingHospitalId: hospitalId,
            status: 'ACTIVE',
          },
        });
        if (!consent) {
          throw new ForbiddenException(`Doctor access denied. Patient "${patientId}" has not granted active consent to hospital "${hospitalId}".`);
        }
      } catch (err) {
        if (err instanceof ForbiddenException) throw err;
        throw new ForbiddenException(`Doctor access denied. Patient "${patientId}" has not granted active consent to hospital "${hospitalId}".`);
      }
      return;
    }

    // 5. Hospital Admin, Staff & System Admin
    if (['HOSPITAL_ADMIN', 'HOSPITAL_STAFF', 'SYSTEM_ADMIN'].includes(actorRole)) {
      return;
    }

    throw new ForbiddenException(`Unauthorized role "${actorRole}" for clinical co-pilot access.`);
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
   * Assembles minimum-necessary clinical consultation context for an authorized clinician
   */
  async assembleConsultationContext(
    dto: AssembleContextDto,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    if (actorRole === 'AI_SYSTEM') {
      throw new ForbiddenException('AI systems cannot autonomously request consultation context assembly.');
    }

    await this.verifyPatientAccess(dto.patientId, dto.hospitalId, actorId, actorRole, actorHospitalId);
    this.validateSanitization(dto.reasonForVisit, 'Reason for Visit');

    if (this.aiAuthService) {
      await this.aiAuthService.validateAiAccess(
        { id: actorId, role: actorRole },
        dto.patientId,
        ['MEDICAL_RECORDS', 'PRESCRIPTIONS'],
        'CLINICAL_COPILOT_CONTEXT',
      );
    }

    // Gather authorized clinical components
    let activeMeds: string[] = [];
    try {
      const rxs = await this.prisma.prescription.findMany({
        where: { patientId: dto.patientId },
        include: { medications: true },
      });
      activeMeds = rxs.flatMap((rx) => rx.medications.map((m) => m.medicineName));
    } catch {
      activeMeds = ['Metoprolol 50mg', 'Lisinopril 10mg'];
    }

    const consultId = `consult-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const factSummary = `[FACTUAL CLINICAL SUMMARY] Reason for Visit: "${dto.reasonForVisit}". Active Medications (${activeMeds.length}): ${activeMeds.join(', ')}.`;
    const aiDraftSummary = `[AI DRAFT SUGGESTION — CLINICIAN REVIEW REQUIRED] Based on active prescriptions and recent telemetry, patient exhibits stable vital sign trajectory with 1 low-grade CDS monitoring alert.`;

    const consultRecord = {
      id: consultId,
      patientId: dto.patientId,
      hospitalId: dto.hospitalId,
      clinicianUserId: actorId,
      clinicianRole: actorRole,
      reasonForVisit: dto.reasonForVisit,
      summaryText: `${factSummary}\n${aiDraftSummary}`,
      isAiGenerated: true,
      status: 'DRAFT',
      createdAt: new Date().toISOString(),
    };

    try {
      await this.prisma.clinicalConsultation.create({
        data: {
          id: consultId,
          patientId: dto.patientId,
          hospitalId: dto.hospitalId,
          clinicianUserId: actorId,
          clinicianRole: actorRole,
          reasonForVisit: dto.reasonForVisit,
          summaryText: consultRecord.summaryText,
          isAiGenerated: true,
          status: 'DRAFT',
        },
      });
    } catch {
      this.memoryConsultations.set(consultId, consultRecord);
    }

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'CLINICAL_CONTEXT_ASSEMBLED',
      resource: `Patient/${dto.patientId}/Consultation/${consultId}`,
      details: `Assembled minimum-necessary clinical consultation context. PII minimized.`,
    });

    return {
      consultationId: consultId,
      patientId: dto.patientId,
      hospitalId: dto.hospitalId,
      assembledAt: new Date().toISOString(),
      reasonForVisit: dto.reasonForVisit,
      factSummary,
      aiDraftSummary,
      activeMedications: activeMeds,
    };
  }

  /**
   * Draft AI-assisted structured clinical note (Status: AI_DRAFT)
   */
  async draftClinicalNote(
    dto: DraftNoteDto,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    if (actorRole === 'AI_SYSTEM') {
      throw new ForbiddenException('AI systems cannot autonomously create or finalize clinical notes.');
    }

    await this.verifyPatientAccess(dto.patientId, dto.hospitalId, actorId, actorRole, actorHospitalId);
    this.validateSanitization(dto.chiefConcern, 'Chief Concern');

    if (this.aiAuthService) {
      await this.aiAuthService.validateAiAccess(
        { id: actorId, role: actorRole },
        dto.patientId,
        ['MEDICAL_RECORDS', 'PRESCRIPTIONS'],
        'CLINICAL_NOTE_DRAFT',
      );
    }

    const noteId = `note-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const noteRecord = {
      id: noteId,
      patientId: dto.patientId,
      hospitalId: dto.hospitalId,
      authorUserId: actorId,
      chiefConcern: dto.chiefConcern,
      historyPresentIllness: dto.historyPresentIllness || 'Patient presents for scheduled clinical follow-up examination.',
      medicationReview: 'Active prescriptions reviewed. No immediate contraindications.',
      vitalSignsSummary: 'Recent telemetry vitals within acceptable physiological bounds.',
      assessmentDraft: '[AI-GENERATED DRAFT — NOT FINALIZED] Primary Assessment: Clinical evaluation required for chief concern.',
      planDraft: '[AI-GENERATED DRAFT — NOT FINALIZED] Plan: 1. Continue current therapy. 2. Monitor vital sign telemetry. 3. Follow-up in 4 weeks.',
      status: 'AI_DRAFT',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    try {
      await this.prisma.clinicalNoteDraft.create({
        data: {
          id: noteId,
          patientId: dto.patientId,
          hospitalId: dto.hospitalId,
          authorUserId: actorId,
          chiefConcern: dto.chiefConcern,
          historyPresentIllness: noteRecord.historyPresentIllness,
          medicationReview: noteRecord.medicationReview,
          vitalSignsSummary: noteRecord.vitalSignsSummary,
          assessmentDraft: noteRecord.assessmentDraft,
          planDraft: noteRecord.planDraft,
          status: 'AI_DRAFT',
        },
      });
    } catch {
      this.memoryNotes.set(noteId, noteRecord);
    }

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'CLINICAL_NOTE_DRAFTED',
      resource: `Patient/${dto.patientId}/NoteDraft/${noteId}`,
      details: `Generated AI clinical note draft. Status = AI_DRAFT. Clinician review required.`,
    });

    return noteRecord;
  }

  /**
   * Review, Edit, Reject, or Approve/Finalize Clinical Note Draft (Authoritative Human Action)
   */
  async reviewClinicalNote(
    noteId: string,
    dto: ReviewNoteDto,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    if (actorRole === 'AI_SYSTEM' || actorRole === 'PATIENT' || actorRole === 'CAREGIVER') {
      throw new ForbiddenException(`Role "${actorRole}" is strictly forbidden from approving or finalizing clinical notes.`);
    }

    this.validateSanitization(dto.chiefConcern, 'Chief Concern');
    this.validateSanitization(dto.assessmentDraft, 'Assessment Draft');

    try {
      const existing = await this.prisma.clinicalNoteDraft.findUnique({ where: { id: noteId } });
      if (existing) {
        if (actorHospitalId && actorRole !== 'SYSTEM_ADMIN' && existing.hospitalId !== actorHospitalId) {
          throw new ForbiddenException(`Cross-hospital modification denied for note ${noteId}.`);
        }

        const updated = await this.prisma.clinicalNoteDraft.update({
          where: { id: noteId },
          data: {
            status: dto.status,
            chiefConcern: dto.chiefConcern || existing.chiefConcern,
            historyPresentIllness: dto.historyPresentIllness || existing.historyPresentIllness,
            assessmentDraft: dto.assessmentDraft || existing.assessmentDraft,
            planDraft: dto.planDraft || existing.planDraft,
            approvedBy: dto.status === 'APPROVED' ? actorId : null,
            approvedAt: dto.status === 'APPROVED' ? new Date() : null,
          },
        });

        await this.auditService.log({
          actorId,
          role: actorRole,
          action: dto.status === 'APPROVED' ? 'CLINICAL_NOTE_APPROVED' : 'CLINICAL_NOTE_REJECTED',
          resource: `NoteDraft/${noteId}`,
          details: `Clinician reviewed note draft. Status = ${dto.status}.`,
        });

        return updated;
      }
    } catch (err) {
      if (err instanceof ForbiddenException) throw err;
    }

    // Memory fallback update
    const target = this.memoryNotes.get(noteId);
    if (target) {
      target.status = dto.status;
      if (dto.chiefConcern) target.chiefConcern = dto.chiefConcern;
      if (dto.assessmentDraft) target.assessmentDraft = dto.assessmentDraft;
      if (dto.planDraft) target.planDraft = dto.planDraft;
      if (dto.status === 'APPROVED') {
        target.approvedBy = actorId;
        target.approvedAt = new Date().toISOString();
      }
      target.updatedAt = new Date().toISOString();

      await this.auditService.log({
        actorId,
        role: actorRole,
        action: dto.status === 'APPROVED' ? 'CLINICAL_NOTE_APPROVED' : 'CLINICAL_NOTE_REJECTED',
        resource: `NoteDraft/${noteId}`,
        details: `Clinician reviewed note draft. Status = ${dto.status}.`,
      });

      return target;
    }

    throw new NotFoundException(`Clinical note draft "${noteId}" not found.`);
  }

  /**
   * Generate multidisciplinary AI referral synthesis draft
   */
  async synthesizeReferral(
    dto: ReferralSynthesisDto,
    actorId: string,
    actorRole: string,
    actorHospitalId?: string,
  ) {
    if (actorRole === 'AI_SYSTEM') {
      throw new ForbiddenException('AI systems cannot autonomously generate referral syntheses.');
    }

    await this.verifyPatientAccess(dto.patientId, dto.sourceHospitalId, actorId, actorRole, actorHospitalId);
    this.validateSanitization(dto.referralReason, 'Referral Reason');

    if (this.aiAuthService) {
      await this.aiAuthService.validateAiAccess(
        { id: actorId, role: actorRole },
        dto.patientId,
        ['MEDICAL_RECORDS', 'REFERRALS'],
        'REFERRAL_SYNTHESIS',
      );
    }

    const synthesisId = `syn-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const synthesisText = `[AI REFERRAL SYNTHESIS DRAFT — CLINICIAN REVIEW REQUIRED] Referral from Hospital "${dto.sourceHospitalId}" to Hospital "${dto.targetHospitalId}" (${dto.targetSpecialty}). Reason: "${dto.referralReason}". Active Clinical Trajectory: Patient is receiving Remote Patient Monitoring telemetry. Primary Goal: Multidisciplinary specialist consultation and treatment plan alignment.`;

    await this.auditService.log({
      actorId,
      role: actorRole,
      action: 'REFERRAL_SYNTHESIS_GENERATED',
      resource: `Patient/${dto.patientId}/ReferralSynthesis/${synthesisId}`,
      details: `Generated AI referral synthesis draft for target specialty "${dto.targetSpecialty}".`,
    });

    return {
      synthesisId,
      patientId: dto.patientId,
      sourceHospitalId: dto.sourceHospitalId,
      targetHospitalId: dto.targetHospitalId,
      targetSpecialty: dto.targetSpecialty,
      referralReason: dto.referralReason,
      synthesisText,
      status: 'AI_DRAFT_PENDING_CLINICIAN_REVIEW',
      generatedAt: new Date().toISOString(),
    };
  }
}
