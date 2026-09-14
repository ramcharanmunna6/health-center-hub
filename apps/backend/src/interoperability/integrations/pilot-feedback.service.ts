import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';

export enum FeedbackCategory {
  USABILITY = 'USABILITY',
  CONSENT_CLARITY = 'CONSENT_CLARITY',
  IDENTITY_VERIFICATION = 'IDENTITY_VERIFICATION',
  DOCTOR_WORKFLOW = 'DOCTOR_WORKFLOW',
  CAREGIVER_WORKFLOW = 'CAREGIVER_WORKFLOW',
  DATA_QUALITY = 'DATA_QUALITY',
  INTEROPERABILITY = 'INTEROPERABILITY',
  PERFORMANCE = 'PERFORMANCE',
  ACCESSIBILITY = 'ACCESSIBILITY',
  VOICE_EXPERIENCE = 'VOICE_EXPERIENCE',
  AI_SAFETY = 'AI_SAFETY',
  SECURITY_PRIVACY = 'SECURITY_PRIVACY',
  CLINICAL_WORKFLOW = 'CLINICAL_WORKFLOW',
  TECHNICAL_ISSUE = 'TECHNICAL_ISSUE',
}

export interface SubmitFeedbackDto {
  hospitalId: string;
  category: FeedbackCategory;
  rating: number; // 1 to 5
  comments: string;
  role: string;
}

export interface PilotFeedbackEntry {
  id: string;
  hospitalId: string;
  category: FeedbackCategory;
  rating: number;
  comments: string;
  submittedByRole: string;
  submittedAt: Date;
}

@Injectable()
export class PilotFeedbackService {
  private feedbackStore: PilotFeedbackEntry[] = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Submit non-sensitive operational pilot feedback
   */
  async submitFeedback(dto: SubmitFeedbackDto, actorId: string): Promise<PilotFeedbackEntry> {
    if (!dto.rating || dto.rating < 1 || dto.rating > 5) {
      throw new BadRequestException('Feedback rating must be an integer between 1 and 5.');
    }

    if (!dto.comments || dto.comments.length < 5) {
      throw new BadRequestException('Feedback comments must be at least 5 characters long.');
    }

    // Sanitize medical text check
    const sensitiveKeywords = ['diagnosis', 'prescription', 'ssn', 'medical record content'];
    const lowerComments = dto.comments.toLowerCase();
    for (const kw of sensitiveKeywords) {
      if (lowerComments.includes(kw)) {
        throw new BadRequestException(
          'Privacy Protection: Pilot feedback must not contain sensitive patient medical data or PII/PHI.',
        );
      }
    }

    const entry: PilotFeedbackEntry = {
      id: `fb-${Date.now()}-${Math.random().toString(36).substring(7)}`,
      hospitalId: dto.hospitalId,
      category: dto.category,
      rating: dto.rating,
      comments: dto.comments,
      submittedByRole: dto.role || 'USER',
      submittedAt: new Date(),
    };

    this.feedbackStore.push(entry);

    await this.auditService.log({
      actorId,
      role: dto.role || 'USER',
      action: 'PILOT_FEEDBACK_SUBMITTED',
      resource: `PilotFeedback/${entry.id}`,
      details: `Submitted pilot feedback for hospital ${dto.hospitalId} (Category: ${dto.category}, Rating: ${dto.rating}/5)`,
    });

    return entry;
  }

  /**
   * Get non-sensitive feedback summary for a hospital
   */
  async getHospitalFeedback(hospitalId: string): Promise<PilotFeedbackEntry[]> {
    return this.feedbackStore.filter((f) => f.hospitalId === hospitalId);
  }
}
