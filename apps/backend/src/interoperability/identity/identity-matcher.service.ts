import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';

export type IdentityMatchConfidence = 'HIGH' | 'MEDIUM' | 'LOW' | 'UNMATCHED';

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
}

@Injectable()
export class IdentityMatcherService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Match incoming external patient attributes against Health Center Hub patient database
   */
  async matchPatientIdentity(
    hospitalId: string,
    attributes: PatientIdentityAttributes,
    actorId?: string,
  ): Promise<IdentityMatchResult> {
    const reasons: string[] = [];
    let matchedPatient: any = null;
    let score = 0;

    // 1. Check existing explicit ExternalIdentifier mapping first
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
        include: { hospital: true },
      });

      if (existingMapping) {
        const patient = await this.prisma.patient.findUnique({
          where: { id: existingMapping.internalEntityId },
        });
        if (patient) {
          reasons.push('Verified external identifier mapping match.');
          await this.auditService.log({
            actorId: actorId || null,
            role: 'SYSTEM',
            action: 'IDENTITY_MATCH_ATTEMPTED',
            resource: `Patient/${patient.id}`,
            details: `Matched existing ExternalIdentifier ${attributes.externalPatientId} (Confidence HIGH)`,
          });

          return {
            confidence: 'HIGH',
            matchedPatientId: patient.id,
            matchedPatientName: patient.fullName,
            score: 100,
            reasons,
          };
        }
      }
    }

    // 2. Query candidates by phone, email, or DOB
    const candidates = await this.prisma.patient.findMany({
      include: { user: true },
      take: 20,
    });

    let bestCandidate: any = null;
    let bestScore = 0;

    for (const candidate of candidates) {
      let candidateScore = 0;
      const candidateReasons: string[] = [];

      // Phone match (+50)
      if (
        attributes.phone &&
        candidate.phone &&
        attributes.phone.trim().replace(/\D/g, '') === candidate.phone.trim().replace(/\D/g, '')
      ) {
        candidateScore += 50;
        candidateReasons.push('Phone number match (+50)');
      }

      // Email match (+30)
      if (
        attributes.email &&
        candidate.user?.email &&
        attributes.email.trim().toLowerCase() === candidate.user.email.trim().toLowerCase()
      ) {
        candidateScore += 30;
        candidateReasons.push('Email address match (+30)');
      }

      // Date of Birth match (+20)
      if (attributes.dateOfBirth && candidate.dateOfBirth) {
        const attrDob =
          attributes.dateOfBirth instanceof Date
            ? attributes.dateOfBirth.toISOString().split('T')[0]
            : String(attributes.dateOfBirth).split('T')[0];

        const candDob = candidate.dateOfBirth.toISOString().split('T')[0];

        if (attrDob === candDob) {
          candidateScore += 20;
          candidateReasons.push('Date of birth match (+20)');
        }
      }

      // Name similarity bonus (+10 if name matches)
      if (
        attributes.fullName &&
        candidate.fullName &&
        attributes.fullName.trim().toLowerCase() === candidate.fullName.trim().toLowerCase()
      ) {
        candidateScore += 10;
        candidateReasons.push('Full name exact match (+10)');
      }

      if (candidateScore > bestScore) {
        bestScore = candidateScore;
        bestCandidate = candidate;
        reasons.length = 0;
        reasons.push(...candidateReasons);
      }
    }

    let confidence: IdentityMatchConfidence = 'UNMATCHED';
    if (bestScore >= 80) {
      confidence = 'HIGH';
    } else if (bestScore >= 50) {
      confidence = 'MEDIUM';
    } else if (bestScore >= 25) {
      confidence = 'LOW';
    }

    await this.auditService.log({
      actorId: actorId || null,
      role: 'SYSTEM',
      action: 'IDENTITY_MATCH_ATTEMPTED',
      resource: bestCandidate ? `Patient/${bestCandidate.id}` : 'Patient/Unmatched',
      details: `Identity match score ${bestScore} (${confidence}) for ${attributes.fullName || 'Unknown'}`,
    });

    return {
      confidence,
      matchedPatientId: confidence !== 'UNMATCHED' && bestCandidate ? bestCandidate.id : undefined,
      matchedPatientName: confidence !== 'UNMATCHED' && bestCandidate ? bestCandidate.fullName : undefined,
      score: bestScore,
      reasons,
    };
  }

  /**
   * Explicitly confirm identity association and create ExternalIdentifier mapping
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
