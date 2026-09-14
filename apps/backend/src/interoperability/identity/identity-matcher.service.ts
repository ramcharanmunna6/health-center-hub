import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';

export type IdentityMatchConfidence = 'HIGH' | 'MEDIUM' | 'LOW' | 'UNMATCHED';
export type VerificationStatus =
  | 'VERIFIED'
  | 'PENDING_VERIFICATION'
  | 'CANDIDATE'
  | 'UNMATCHED'
  | 'REJECTED';

export interface PatientIdentityAttributes {
  fullName?: string;
  dateOfBirth?: string | Date;
  phone?: string;
  email?: string;
  externalHospitalId?: string;
  externalSystem?: string;
  externalPatientId?: string;
}

export interface IdentityMatchResult {
  confidence: IdentityMatchConfidence;
  matchedPatientId?: string;
  matchedPatientName?: string;
  score: number; // 0 to 100
  reasons: string[];
  signals: string[];
}

export function normalizePhone(phone?: string): string {
  if (!phone) return '';
  return phone.trim().replace(/\D/g, '');
}

export function normalizeEmail(email?: string): string {
  if (!email) return '';
  return email.trim().toLowerCase();
}

export function normalizeName(name?: string): string {
  if (!name) return '';
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function normalizeId(id?: string): string {
  if (!id) return '';
  return id.trim().toUpperCase();
}

@Injectable()
export class IdentityMatcherService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Safe normalization helpers exposed on class for dependency injection/utility usage
   */
  normalizePhone(phone?: string): string {
    return normalizePhone(phone);
  }

  normalizeEmail(email?: string): string {
    return normalizeEmail(email);
  }

  normalizeName(name?: string): string {
    return normalizeName(name);
  }

  normalizeId(id?: string): string {
    return normalizeId(id);
  }

  /**
   * Legacy wrapper for matchPatientIdentity
   */
  async matchPatientIdentity(
    hospitalId: string,
    attributes: PatientIdentityAttributes,
    actorId?: string,
  ): Promise<IdentityMatchResult> {
    return this.evaluateIdentityMatch(hospitalId, attributes, actorId);
  }

  /**
   * Evaluate incoming external patient attributes against Health Center Hub records
   */
  async evaluateIdentityMatch(
    hospitalId: string,
    attributes: PatientIdentityAttributes,
    actorId?: string,
  ): Promise<IdentityMatchResult> {
    const reasons: string[] = [];
    const signals: string[] = [];

    // 1. Check existing VERIFIED ExternalIdentifier mapping first
    if (attributes.externalSystem && attributes.externalPatientId) {
      const existingMapping = await this.prisma.externalIdentifier.findUnique({
        where: {
          hospitalId_entityType_externalSystem_externalId: {
            hospitalId,
            entityType: 'PATIENT',
            externalSystem: attributes.externalSystem,
            externalId: attributes.externalPatientId,
          },
        },
      });

      if (
        existingMapping &&
        (existingMapping.verificationStatus === 'VERIFIED' || !existingMapping.verificationStatus)
      ) {
        const patient = await this.prisma.patient.findUnique({
          where: { id: existingMapping.internalEntityId },
        });

        if (patient) {
          reasons.push('Verified external identifier mapping match.');
          signals.push('VERIFIED_EXTERNAL_IDENTIFIER');

          await this.auditService.log({
            actorId: actorId || null,
            role: 'SYSTEM',
            action: 'IDENTITY_MATCH_ATTEMPTED',
            resource: `Patient/${patient.id}`,
            details: `Matched existing verified ExternalIdentifier ${attributes.externalPatientId} (Confidence HIGH)`,
          });

          return {
            confidence: 'HIGH',
            matchedPatientId: patient.id,
            matchedPatientName: patient.fullName,
            score: 100,
            reasons,
            signals,
          };
        }
      }
    }

    // 2. Query candidates in database
    const candidates =
      (await this.prisma.patient.findMany({
        include: { user: true },
        take: 50,
      })) || [];

    let bestCandidate: any = null;
    let bestScore = 0;
    let bestConfidence: IdentityMatchConfidence = 'UNMATCHED';
    let bestReasons: string[] = [];
    let bestSignals: string[] = [];

    const normAttrPhone = normalizePhone(attributes.phone);
    const normAttrEmail = normalizeEmail(attributes.email);
    const normAttrName = normalizeName(attributes.fullName);
    const normAttrDob = attributes.dateOfBirth
      ? attributes.dateOfBirth instanceof Date
        ? attributes.dateOfBirth.toISOString().split('T')[0]
        : String(attributes.dateOfBirth).split('T')[0]
      : null;

    for (const cand of candidates) {
      let candScore = 0;
      const candReasons: string[] = [];
      const candSignals: string[] = [];

      const candPhone = normalizePhone(cand.phone);
      const candEmail = normalizeEmail(cand.user?.email);
      const candName = normalizeName(cand.fullName);
      const candDob = cand.dateOfBirth ? cand.dateOfBirth.toISOString().split('T')[0] : null;

      const hasPhoneMatch =
        normAttrPhone.length >= 7 &&
        (normAttrPhone === candPhone || normAttrPhone.slice(-10) === candPhone.slice(-10));
      const hasEmailMatch = normAttrEmail.length > 3 && normAttrEmail === candEmail;
      const hasDobMatch = normAttrDob && candDob && normAttrDob === candDob;
      const hasNameMatch = normAttrName.length > 1 && normAttrName === candName;

      let matchedAttributeCount = 0;

      // Compound signal: Phone + DOB (+50)
      if (hasPhoneMatch && hasDobMatch) {
        candScore += 50;
        candSignals.push('VERIFIED_PHONE_AND_DOB');
        candReasons.push('Verified Phone and DOB match (+50)');
        matchedAttributeCount += 2;
      } else if (hasPhoneMatch) {
        candScore += 20;
        candSignals.push('PHONE_ONLY');
        candReasons.push('Phone number match (+20)');
        matchedAttributeCount += 1;
      }

      // Compound signal: Email + DOB (+50)
      if (hasEmailMatch && hasDobMatch) {
        candScore += 50;
        candSignals.push('VERIFIED_EMAIL_AND_DOB');
        candReasons.push('Verified Email and DOB match (+50)');
        if (!hasPhoneMatch) matchedAttributeCount += 2;
      } else if (hasEmailMatch) {
        candScore += 15;
        candSignals.push('EMAIL_ONLY');
        candReasons.push('Email address match (+15)');
        matchedAttributeCount += 1;
      }

      // DOB alone
      if (hasDobMatch && !hasPhoneMatch && !hasEmailMatch) {
        candScore += 10;
        candSignals.push('DOB_ONLY');
        candReasons.push('Date of Birth match (+10)');
        matchedAttributeCount += 1;
      }

      // Name match
      if (hasNameMatch) {
        candScore += 15;
        candSignals.push('EXACT_NAME_MATCH');
        candReasons.push('Full name exact match (+15)');
        matchedAttributeCount += 1;
      }

      // Conflict penalty: DOB mismatch
      if (normAttrDob && candDob && normAttrDob !== candDob) {
        candScore -= 50;
        candSignals.push('CONFLICTING_DOB');
        candReasons.push('Conflicting Date of Birth (-50)');
      }

      // Conflict penalty: Contact mismatch
      const isPhoneMismatch =
        normAttrPhone.length >= 7 &&
        candPhone.length >= 7 &&
        normAttrPhone.slice(-10) !== candPhone.slice(-10);
      const isEmailMismatch =
        normAttrEmail.length > 3 && candEmail.length > 3 && normAttrEmail !== candEmail;

      if (isPhoneMismatch || isEmailMismatch) {
        candScore -= 30;
        candSignals.push('CONFLICTING_CONTACT');
        candReasons.push('Conflicting contact information (-30)');
      }

      // Single-attribute match capping: MAX score < 50
      if (matchedAttributeCount <= 1) {
        candScore = Math.min(candScore, 45);
      }

      if (candScore <= 0) {
        candScore = 0;
      }

      // Confidence classification
      let candConfidence: IdentityMatchConfidence = 'UNMATCHED';
      if (candScore >= 80 && candSignals.length >= 2 && matchedAttributeCount >= 2) {
        candConfidence = 'HIGH';
      } else if (candScore >= 50 && matchedAttributeCount >= 2) {
        candConfidence = 'MEDIUM';
      } else if (candScore >= 20) {
        candConfidence = 'LOW';
      }

      if (bestCandidate === null || candScore > bestScore) {
        bestScore = candScore;
        bestCandidate = cand;
        bestConfidence = candConfidence;
        bestReasons = candReasons;
        bestSignals = candSignals;
      }
    }

    await this.auditService.log({
      actorId: actorId || null,
      role: 'SYSTEM',
      action: 'IDENTITY_MATCH_ATTEMPTED',
      resource: bestCandidate ? `Patient/${bestCandidate.id}` : 'Patient/Unmatched',
      details: `Identity match score ${bestScore} (${bestConfidence}) for ${attributes.fullName || 'Unknown'}`,
    });

    return {
      confidence: bestConfidence,
      matchedPatientId:
        bestConfidence !== 'UNMATCHED' && bestCandidate ? bestCandidate.id : undefined,
      matchedPatientName:
        bestConfidence !== 'UNMATCHED' && bestCandidate ? bestCandidate.fullName : undefined,
      score: bestScore,
      reasons: bestReasons,
      signals: bestSignals,
    };
  }

  /**
   * Search candidate patients for hospital integration
   */
  async searchCandidates(
    hospitalId: string,
    attributes: PatientIdentityAttributes,
    actorId?: string,
  ) {
    const evalResult = await this.evaluateIdentityMatch(hospitalId, attributes, actorId);

    if (!evalResult.matchedPatientId) {
      return [];
    }

    return [
      {
        patientId: evalResult.matchedPatientId,
        patientName: evalResult.matchedPatientName,
        confidence: evalResult.confidence,
        score: evalResult.score,
        signals: evalResult.signals,
        reasons: evalResult.reasons,
      },
    ];
  }

  /**
   * Create an identity link candidate record
   */
  async createIdentityLinkCandidate(
    hospitalId: string,
    internalPatientId: string,
    externalSystem: string,
    externalId: string,
    confidence: IdentityMatchConfidence,
    signals: string[] = [],
    actorId?: string,
  ) {
    const patient = await this.prisma.patient.findUnique({
      where: { id: internalPatientId },
    });

    if (!patient) {
      throw new NotFoundException(`Patient with ID "${internalPatientId}" not found.`);
    }

    // Determine initial verification status
    let initialStatus: VerificationStatus = 'CANDIDATE';
    if (confidence === 'HIGH') {
      initialStatus = 'PENDING_VERIFICATION';
    } else if (confidence === 'MEDIUM') {
      initialStatus = 'PENDING_VERIFICATION';
    } else if (confidence === 'LOW') {
      initialStatus = 'CANDIDATE';
    } else {
      initialStatus = 'UNMATCHED';
    }

    const mapping = await this.prisma.externalIdentifier.upsert({
      where: {
        hospitalId_entityType_externalSystem_externalId: {
          hospitalId,
          entityType: 'PATIENT',
          externalSystem,
          externalId,
        },
      },
      update: {
        internalEntityId: internalPatientId,
        confidenceScore: confidence,
        verificationStatus: initialStatus,
        matchingSignals: signals.join(','),
      },
      create: {
        hospitalId,
        entityType: 'PATIENT',
        internalEntityId: internalPatientId,
        externalSystem,
        externalId,
        confidenceScore: confidence,
        verificationStatus: initialStatus,
        matchingSignals: signals.join(','),
      },
    });

    await this.auditService.log({
      actorId: actorId || null,
      role: 'SYSTEM',
      action: 'IDENTITY_LINK_CREATED',
      resource: `Patient/${internalPatientId}`,
      details: `Created identity link candidate for system "${externalSystem}" ID "${externalId}" (Confidence: ${confidence})`,
    });

    return mapping;
  }

  /**
   * Verify identity link by hospital staff / admin
   */
  async verifyIdentityLink(
    hospitalId: string,
    linkId: string,
    verifierUserId: string,
    verifierRole: string,
  ) {
    const link = await this.prisma.externalIdentifier.findUnique({
      where: { id: linkId },
    });

    if (!link) {
      throw new NotFoundException(`Identity link with ID "${linkId}" not found.`);
    }

    if (link.hospitalId !== hospitalId) {
      throw new ForbiddenException('Hospital tenant isolation error: Identity link access denied.');
    }

    if (link.confidenceScore === 'LOW') {
      throw new BadRequestException(
        'LOW confidence identity matches cannot be verified or linked automatically.',
      );
    }

    if (link.verificationStatus === 'REJECTED') {
      throw new BadRequestException('Cannot verify a rejected identity link.');
    }

    const updated = await this.prisma.externalIdentifier.update({
      where: { id: linkId },
      data: {
        verificationStatus: 'VERIFIED',
        verifiedBy: verifierUserId,
        verifiedAt: new Date(),
      },
    });

    await this.auditService.log({
      actorId: verifierUserId,
      role: verifierRole || 'HOSPITAL_ADMIN',
      action: 'IDENTITY_LINK_VERIFIED',
      resource: `ExternalIdentifier/${linkId}`,
      details: `Verified identity link ${link.externalSystem}:${link.externalId} for Patient ${link.internalEntityId}`,
    });

    return updated;
  }

  /**
   * Confirm identity link by patient
   */
  async confirmIdentityLinkByPatient(patientUserId: string, linkId: string) {
    const link = await this.prisma.externalIdentifier.findUnique({
      where: { id: linkId },
    });

    if (!link) {
      throw new NotFoundException(`Identity link with ID "${linkId}" not found.`);
    }

    const patient = await this.prisma.patient.findUnique({
      where: { id: link.internalEntityId },
    });

    if (!patient || patient.userId !== patientUserId) {
      throw new ForbiddenException('Identity link does not belong to the requesting patient.');
    }

    if (link.confidenceScore === 'LOW') {
      throw new BadRequestException(
        'LOW confidence identity matches cannot be verified or linked.',
      );
    }

    if (link.verificationStatus === 'REJECTED') {
      throw new BadRequestException('Cannot verify a rejected identity link.');
    }

    const updated = await this.prisma.externalIdentifier.update({
      where: { id: linkId },
      data: {
        verificationStatus: 'VERIFIED',
        verifiedBy: patientUserId,
        verifiedAt: new Date(),
      },
    });

    await this.auditService.log({
      actorId: patientUserId,
      role: 'PATIENT',
      action: 'IDENTITY_LINK_VERIFIED',
      resource: `ExternalIdentifier/${linkId}`,
      details: `Patient confirmed identity link ${link.externalSystem}:${link.externalId}`,
    });

    return updated;
  }

  /**
   * Reject an identity link candidate or pending request
   */
  async rejectIdentityLink(
    hospitalIdOrPatientUserId: string,
    linkId: string,
    reason: string,
    actorId?: string,
  ) {
    const link = await this.prisma.externalIdentifier.findUnique({
      where: { id: linkId },
    });

    if (!link) {
      throw new NotFoundException(`Identity link with ID "${linkId}" not found.`);
    }

    const patient = await this.prisma.patient.findUnique({
      where: { id: link.internalEntityId },
    });

    const isHospitalOwner = link.hospitalId === hospitalIdOrPatientUserId;
    const isPatientOwner = patient && patient.userId === hospitalIdOrPatientUserId;

    if (!isHospitalOwner && !isPatientOwner) {
      throw new ForbiddenException('Access denied: You do not own this identity link.');
    }

    const updated = await this.prisma.externalIdentifier.update({
      where: { id: linkId },
      data: {
        verificationStatus: 'REJECTED',
        rejectionReason: reason || 'Rejected by user or administrator',
      },
    });

    await this.auditService.log({
      actorId: actorId || hospitalIdOrPatientUserId,
      role: isPatientOwner ? 'PATIENT' : 'HOSPITAL_ADMIN',
      action: 'IDENTITY_LINK_REJECTED',
      resource: `ExternalIdentifier/${linkId}`,
      details: `Rejected identity link ${link.externalSystem}:${link.externalId}. Reason: ${reason}`,
    });

    return updated;
  }

  /**
   * Get all identity links for a hospital
   */
  async getHospitalIdentityLinks(hospitalId: string) {
    return this.prisma.externalIdentifier.findMany({
      where: {
        hospitalId,
        entityType: 'PATIENT',
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Get all identity links for a patient
   */
  async getPatientIdentityLinks(patientUserId: string) {
    const patient = await this.prisma.patient.findUnique({
      where: { userId: patientUserId },
    });

    if (!patient) {
      return [];
    }

    return this.prisma.externalIdentifier.findMany({
      where: {
        internalEntityId: patient.id,
        entityType: 'PATIENT',
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Explicitly confirm identity association and create ExternalIdentifier mapping (Legacy)
   */
  async confirmIdentityAssociation(
    hospitalId: string,
    internalPatientId: string,
    externalSystem: string,
    externalPatientId: string,
    confidenceScore: IdentityMatchConfidence = 'HIGH',
    actorId?: string,
  ) {
    const patient = await this.prisma.patient.findUnique({
      where: { id: internalPatientId },
    });

    if (!patient) {
      throw new NotFoundException(`Patient with ID "${internalPatientId}" not found.`);
    }

    const mapping = await this.prisma.externalIdentifier.upsert({
      where: {
        hospitalId_entityType_externalSystem_externalId: {
          hospitalId,
          entityType: 'PATIENT',
          externalSystem,
          externalId: externalPatientId,
        },
      },
      update: {
        internalEntityId: internalPatientId,
        verificationStatus: 'VERIFIED',
        confidenceScore,
      },
      create: {
        hospitalId,
        entityType: 'PATIENT',
        internalEntityId: internalPatientId,
        externalSystem,
        externalId: externalPatientId,
        verificationStatus: 'VERIFIED',
        confidenceScore,
      },
    });

    await this.auditService.log({
      actorId: actorId || null,
      role: 'SYSTEM',
      action: 'IDENTITY_MATCH_CONFIRMED',
      resource: `Patient/${internalPatientId}`,
      details: `Confirmed identity association with external system "${externalSystem}" ID "${externalPatientId}"`,
    });

    return mapping;
  }
}

