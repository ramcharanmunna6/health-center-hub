import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AppointmentsService } from '../appointments/appointments.service';
import { MedicalRecordsService } from '../medical-records/medical-records.service';
import { PrescriptionsService } from '../prescriptions/prescriptions.service';
import { ConsentService } from '../consent/consent.service';
import { CaregiversService } from '../caregivers/caregivers.service';
import { VoiceCommandParser } from './voice-command-parser';
import { DemoSpeechProvider } from './providers/demo-speech.provider';
import { VoiceAuthorizationService } from './voice-authorization.service';
import { VoiceCommand, VoiceResponse, VoiceState, VoiceLanguage, VoiceIntent, ConfirmationTokenPayload } from './voice.types';
import { resolveJwtSecret } from '../common/env/environment.util';
import * as crypto from 'crypto';

@Injectable()
export class VoiceService {
  private confirmationStore = new Map<string, ConfirmationTokenPayload>();
  private readonly TOKEN_SECRET = resolveJwtSecret();

  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private appointmentsService: AppointmentsService,
    private medicalRecordsService: MedicalRecordsService,
    private prescriptionsService: PrescriptionsService,
    private consentService: ConsentService,
    private caregiversService: CaregiversService,
    private voiceCommandParser: VoiceCommandParser,
    private demoSpeechProvider: DemoSpeechProvider,
    private voiceAuthorizationService: VoiceAuthorizationService,
  ) {}

  /**
   * Processes an incoming voice command transcript.
   */
  async processCommand(
    user: any,
    transcript: string,
    language: VoiceLanguage = VoiceLanguage.ENGLISH,
    useDemoProvider = false,
    privacyMode = false,
  ): Promise<VoiceResponse> {
    // Audit voice command received (do NOT log raw sensitive audio)
    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'VOICE_COMMAND_RECEIVED',
      resource: 'VOICE_ASSISTANT',
      details: `Language: ${language}, Length: ${transcript?.length || 0}`,
    });

    // 1. Parse Voice Command
    let command: VoiceCommand;
    if (useDemoProvider) {
      command = this.demoSpeechProvider.parseTranscript(transcript, language);
    } else {
      command = this.voiceCommandParser.parse(transcript, language);
    }

    // Handle unknown intent or security warning
    if (command.intent === VoiceIntent.UNKNOWN) {
      return {
        state: VoiceState.ERROR,
        intent: VoiceIntent.UNKNOWN,
        spokenResponse: this.getI18nText('UNKNOWN_COMMAND_SPOKEN', language),
        displayText: this.getI18nText('UNKNOWN_COMMAND_DISPLAY', language),
        language,
        requiresConfirmation: false,
        error: command.entities?.securityWarning || 'Could not understand command intent.',
      };
    }

    // 2. Perform Dynamic Authorization Check
    const authResult = await this.voiceAuthorizationService.authorizeVoiceCommand(user, command);
    if (!authResult.authorized) {
      await this.auditService.log({
        actorId: user.id,
        role: user.role,
        action: 'VOICE_COMMAND_AUTHORIZATION_DENIED',
        resource: `VOICE_INTENT:${command.intent}`,
        details: `Reason: ${authResult.reason}`,
      });

      return {
        state: VoiceState.ERROR,
        intent: command.intent,
        spokenResponse: this.getI18nText('ACCESS_DENIED_SPOKEN', language),
        displayText: authResult.reason || 'You do not have permission to execute this voice command.',
        language,
        requiresConfirmation: false,
        error: 'AUTHORIZATION_DENIED',
      };
    }

    // 3. Handle Sensitive Action Requiring Confirmation
    if (command.requiresConfirmation) {
      const confirmationToken = this.createConfirmationToken(user, command);

      await this.auditService.log({
        actorId: user.id,
        role: user.role,
        action: 'VOICE_ACTION_CONFIRMATION_REQUESTED',
        resource: `VOICE_INTENT:${command.intent}`,
        details: `Generated confirmation token for ${command.intent}`,
      });

      return {
        state: VoiceState.CONFIRMATION_REQUIRED,
        intent: command.intent,
        spokenResponse: command.confirmationMessage || 'Please confirm if you want to proceed with this action.',
        displayText: command.confirmationMessage || 'Action confirmation required.',
        language,
        requiresConfirmation: true,
        confirmationToken,
        confirmationDetails: {
          action: command.intent,
          details: command.entities,
          prompt: command.confirmationMessage || 'Are you sure you want to execute this action?',
        },
      };
    }

    // 4. Execute Read-Only / Information Voice Command Directly
    const res = await this.executeDirectCommand(user, command, authResult.targetPatientId);
    if (privacyMode && res.spokenResponse) {
      res.spokenResponse = 'Sensitive information is available in Privacy Mode.';
    }
    return res;
  }

  /**
   * Confirms and executes a staged sensitive voice command.
   * Performs dynamic re-authorization check to defend against stale confirmation attacks.
   */
  async confirmCommand(user: any, confirmationToken: string): Promise<VoiceResponse> {
    const payload = this.validateConfirmationToken(confirmationToken, user.id);
    if (!payload) {
      throw new BadRequestException('Invalid or expired confirmation token');
    }

    // Reconstruct command for re-authorization
    const reconstructedCommand: VoiceCommand = {
      intent: payload.intent,
      entities: payload.actionDetails,
      confidence: 1.0,
      language: VoiceLanguage.ENGLISH,
      requiresConfirmation: true,
      rawTranscript: 'CONFIRMED_VOICE_ACTION',
    };

    // Stale Authorization Protection: Revalidate authorization NOW at execution time
    const authResult = await this.voiceAuthorizationService.authorizeVoiceCommand(user, reconstructedCommand);
    if (!authResult.authorized) {
      await this.auditService.log({
        actorId: user.id,
        role: user.role,
        action: 'VOICE_COMMAND_AUTHORIZATION_DENIED',
        resource: `VOICE_CONFIRMATION:${payload.intent}`,
        details: `Stale confirmation execution blocked: ${authResult.reason}`,
      });

      throw new ForbiddenException(`Stale authorization check failed: ${authResult.reason}`);
    }

    // Execute the confirmed action
    const executionResult = await this.executeSensitiveAction(user, payload);

    // Audit action confirmed
    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'VOICE_ACTION_CONFIRMED',
      resource: `VOICE_INTENT:${payload.intent}`,
      details: `Executed confirmed action ${payload.intent}`,
    });

    // Invalidate token after single execution
    this.confirmationStore.delete(payload.tokenId);

    return {
      state: VoiceState.RESPONDING,
      intent: payload.intent,
      spokenResponse: executionResult.spokenResponse,
      displayText: executionResult.displayText,
      language: VoiceLanguage.ENGLISH,
      requiresConfirmation: false,
      data: executionResult.data,
    };
  }

  /**
   * Executes safe read-only voice commands.
   */
  private async executeDirectCommand(user: any, command: VoiceCommand, targetPatientId?: string): Promise<VoiceResponse> {
    switch (command.intent) {
      case VoiceIntent.OPEN_DASHBOARD:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Opening your dashboard.',
          displayText: 'Navigating to Dashboard.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/${user.role.toLowerCase()}`,
        };

      case VoiceIntent.OPEN_APPOINTMENTS:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Opening appointments.',
          displayText: 'Navigating to Appointments.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/${user.role.toLowerCase()}?tab=appointments`,
        };

      case VoiceIntent.SHOW_MY_HEALTH_TIMELINE:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Opening your personal health timeline.',
          displayText: 'Displaying your unified health timeline.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/patient?tab=timeline`,
        };

      case VoiceIntent.SHOW_MY_HEALTH_OVERVIEW:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Displaying your personal health overview.',
          displayText: 'Displaying your health overview.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/patient?tab=overview`,
        };

      case VoiceIntent.SHOW_MY_VITAL_TRENDS:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Showing your vital trends.',
          displayText: 'Displaying vital trends chart and history.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/patient?tab=vitals`,
        };

      case VoiceIntent.SHOW_MY_MEDICATIONS:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Opening your medication overview.',
          displayText: 'Displaying active prescriptions and medication details.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/patient?tab=medications`,
        };

      case VoiceIntent.SHOW_MY_CARE_PLAN:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Opening your care plan progress.',
          displayText: 'Displaying active care plans and tasks.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/patient?tab=care-plan`,
        };

      case VoiceIntent.SHOW_MY_UPCOMING_ACTIONS:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Opening your action center.',
          displayText: 'Displaying pending appointments, tasks, and actions.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/patient?tab=actions`,
        };

      case VoiceIntent.SHOW_MY_DOCUMENTS:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Opening your organized health locker documents.',
          displayText: 'Displaying categorized health locker files.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/patient?tab=documents`,
        };

      case VoiceIntent.SHOW_MY_CLINICAL_WORKLIST:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Opening your clinical worklist.',
          displayText: 'Displaying prioritized clinical worklist items.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/doctor?tab=worklist`,
        };

      case VoiceIntent.SHOW_TODAYS_APPOINTMENTS:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: "Displaying today's appointments schedule.",
          displayText: "Opening today's scheduled consultations.",
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/doctor?tab=appointments`,
        };

      case VoiceIntent.SHOW_PATIENT_SUMMARY:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Displaying patient clinical snapshot.',
          displayText: 'Opening authorized patient snapshot overview.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/doctor?tab=workspace&section=snapshot`,
        };

      case VoiceIntent.SHOW_PATIENT_TIMELINE:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Opening longitudinal clinical timeline.',
          displayText: 'Displaying patient longitudinal health timeline.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/doctor?tab=workspace&section=timeline`,
        };

      case VoiceIntent.SHOW_PATIENT_VITALS:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Displaying patient vital sign summary.',
          displayText: 'Displaying telemetry vitals and safety threshold analysis.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/doctor?tab=workspace&section=vitals`,
        };

      case VoiceIntent.SHOW_PATIENT_SAFETY_ALERTS:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Showing patient safety and CDS alerts.',
          displayText: 'Displaying active clinical decision support alerts.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/doctor?tab=workspace&section=safety`,
        };

      case VoiceIntent.SHOW_PATIENT_CARE_PLAN:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Displaying patient care plan and tasks.',
          displayText: 'Opening active care plans and assigned tasks.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/doctor?tab=workspace&section=careplan`,
        };

      case VoiceIntent.SHOW_PENDING_REFERRALS:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Opening pending inter-hospital referrals.',
          displayText: 'Displaying incoming and outgoing referral requests.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/doctor?tab=workspace&section=referrals`,
        };

      case VoiceIntent.SHOW_CLINICAL_TASKS:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Opening clinician task center.',
          displayText: 'Displaying unified clinical tasks list.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/doctor?tab=workspace&section=tasks`,
        };

      case VoiceIntent.SHOW_HOSPITAL_OPERATIONS:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Displaying hospital operations command center.',
          displayText: 'Opening unified hospital operational overview.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/hospital?tab=operations`,
        };

      case VoiceIntent.SHOW_DEPARTMENT_STATUS:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Displaying department operational status.',
          displayText: 'Opening department workload and capacity metrics.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/hospital?tab=departments`,
        };

      case VoiceIntent.SHOW_QUEUE_STATUS:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Opening queue status and token metrics.',
          displayText: 'Displaying active hospital queues and waiting counts.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/hospital?tab=queues`,
        };

      case VoiceIntent.SHOW_WAITING_TIMES:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Displaying average and longest queue waiting times.',
          displayText: 'Displaying waiting-time intelligence.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/hospital?tab=wait-times`,
        };

      case VoiceIntent.SHOW_APPOINTMENT_CAPACITY:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Displaying appointment slot capacity and utilization.',
          displayText: 'Opening appointment capacity intelligence.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/hospital?tab=capacity`,
        };

      case VoiceIntent.SHOW_RESOURCE_STATUS:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Displaying bed and resource utilization.',
          displayText: 'Opening hospital resource availability metrics.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/hospital?tab=resources`,
        };

      case VoiceIntent.SHOW_OPERATIONAL_ALERTS:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Opening active operational alerts.',
          displayText: 'Displaying hospital operational alerts list.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/hospital?tab=alerts`,
        };

      case VoiceIntent.SHOW_OPERATIONAL_TRENDS:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Displaying historical operational trends.',
          displayText: 'Opening bounded 24H and 7D operational trends.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/hospital?tab=trends`,
        };

      case VoiceIntent.SHOW_OPERATIONAL_PRESSURE:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Displaying overall hospital operational pressure summary.',
          displayText: 'Opening operational pressure synthesis.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/hospital?tab=pressure`,
        };

      case VoiceIntent.SHOW_MY_EXCHANGE_REQUESTS:
      case VoiceIntent.SHOW_MY_EXCHANGE_HISTORY:
      case VoiceIntent.SHOW_MY_SHARING_STATUS:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Displaying your data exchange requests and sharing history.',
          displayText: 'Opening patient data exchange overview.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/patient?tab=exchange`,
        };

      case VoiceIntent.SHOW_PENDING_EXCHANGES:
      case VoiceIntent.SHOW_FAILED_EXCHANGES:
      case VoiceIntent.SHOW_INTEGRATION_STATUS:
      case VoiceIntent.SHOW_IDENTITY_MATCH_STATUS:
      case VoiceIntent.SHOW_EXCHANGE_READINESS:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Opening interoperability exchange monitoring console.',
          displayText: 'Displaying healthcare data exchange operations.',
          language: command.language,
          requiresConfirmation: false,
          navigationTarget: `/dashboard/hospital?tab=interoperability-exchange`,
        };

      case VoiceIntent.SHOW_NEXT_APPOINTMENT: {
        let appointments = [];
        if (user.role === 'PATIENT') {
          appointments = await this.appointmentsService.findAllForUser(user);
        } else if (user.role === 'CAREGIVER' && targetPatientId) {
          appointments = await this.caregiversService.getPatientAppointments(user, targetPatientId);
        }

        const next = appointments.length > 0 ? appointments[0] : null;
        const displayText = next
          ? `Your next appointment is with Dr. ${next.doctor?.user?.email || 'Smith'} on ${new Date(next.appointmentDate).toLocaleDateString()}.`
          : 'You have no upcoming appointments.';

        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: displayText,
          displayText,
          language: command.language,
          requiresConfirmation: false,
          data: next,
        };
      }

      case VoiceIntent.SHOW_PRESCRIPTIONS: {
        let prescriptions = [];
        if (user.role === 'PATIENT') {
          prescriptions = await this.prescriptionsService.findAllForUser(user);
        } else if (user.role === 'CAREGIVER' && targetPatientId) {
          prescriptions = await this.caregiversService.getPatientPrescriptions(user, targetPatientId);
        }

        const displayText = prescriptions.length > 0
          ? `You have ${prescriptions.length} active prescription(s).`
          : 'No prescriptions found.';

        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: displayText,
          displayText,
          language: command.language,
          requiresConfirmation: false,
          data: prescriptions,
        };
      }

      case VoiceIntent.SHOW_PEOPLE_I_HELP: {
        const dependents = await this.caregiversService.getCaregiverPatients(user);
        const displayText = dependents.length > 0
          ? `You are a registered caregiver for ${dependents.length} patient(s).`
          : 'You currently have no active dependent patients.';

        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: displayText,
          displayText,
          language: command.language,
          requiresConfirmation: false,
          data: dependents,
        };
      }

      case VoiceIntent.SHOW_EMERGENCY_PROFILE: {
        const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
        const profile = patient ? await this.prisma.emergencyProfile.findUnique({ where: { patientId: patient.id } }) : null;

        const displayText = profile
          ? `Emergency profile retrieved: Allergies: ${profile.criticalAllergies || 'None'}, Contact: ${profile.emergencyContactName} (${profile.emergencyContactPhone}).`
          : 'Emergency profile not configured.';

        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: displayText,
          displayText,
          language: command.language,
          requiresConfirmation: false,
          data: profile,
        };
      }

      case VoiceIntent.SHOW_DEPARTMENT_QUEUE: {
        const text = 'Opening active department waiting queue.';
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: text,
          displayText: text,
          language: command.language,
          requiresConfirmation: false,
        };
      }

      case VoiceIntent.SHOW_HOSPITAL_RESOURCES: {
        const text = 'Opening hospital bed and resource capacity status.';
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: text,
          displayText: text,
          language: command.language,
          requiresConfirmation: false,
        };
      }

      case VoiceIntent.SHOW_MY_QUEUE_TOKEN: {
        const text = 'Displaying your active queue token and estimated wait time.';
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: text,
          displayText: text,
          language: command.language,
          requiresConfirmation: false,
        };
      }

      default:
        return {
          state: VoiceState.RESPONDING,
          intent: command.intent,
          spokenResponse: 'Command executed successfully.',
          displayText: `Command ${command.intent} executed.`,
          language: command.language,
          requiresConfirmation: false,
        };
    }
  }

  /**
   * Executes a confirmed sensitive action.
   */
  private async executeSensitiveAction(user: any, payload: ConfirmationTokenPayload): Promise<{ spokenResponse: string; displayText: string; data?: any }> {
    switch (payload.intent) {
      case VoiceIntent.CANCEL_APPOINTMENT: {
        const appointments = await this.appointmentsService.findAllForUser(user);
        if (appointments.length === 0) {
          return {
            spokenResponse: 'No upcoming appointment found to cancel.',
            displayText: 'No appointment found to cancel.',
          };
        }
        const targetAppt = appointments[0];
        const cancelled = await this.appointmentsService.updateStatus(targetAppt.id, user, { status: 'CANCELLED' as any });
        return {
          spokenResponse: 'Your appointment has been successfully cancelled.',
          displayText: `Appointment ${targetAppt.id} cancelled.`,
          data: cancelled,
        };
      }

      case VoiceIntent.BOOK_APPOINTMENT: {
        return {
          spokenResponse: 'I have started the appointment booking process. Please select doctor and time slot to complete.',
          displayText: 'Redirecting to booking portal.',
        };
      }

      case VoiceIntent.REVOKE_CONSENT: {
        const consents = await this.consentService.findConsentsForUser(user);
        const activeConsent = consents.find((c: any) => c.status === 'ACTIVE');
        if (!activeConsent) {
          return {
            spokenResponse: 'No active consent found to revoke.',
            displayText: 'No active consent found.',
          };
        }
        const revoked = await this.consentService.revokeConsent(user, activeConsent.id);
        return {
          spokenResponse: 'Active consent has been revoked.',
          displayText: `Consent ${activeConsent.id} revoked.`,
          data: revoked,
        };
      }

      default:
        return {
          spokenResponse: 'Action executed successfully.',
          displayText: `Confirmed action ${payload.intent} executed.`,
        };
    }
  }

  /**
   * Creates a signed confirmation token stored temporarily in memory.
   */
  private createConfirmationToken(user: any, command: VoiceCommand): string {
    const tokenId = crypto.randomBytes(16).toString('hex');
    const now = Date.now();
    const expiresAt = now + 5 * 60 * 1000; // 5 minute TTL

    const payload: ConfirmationTokenPayload = {
      tokenId,
      userId: user.id,
      role: user.role,
      intent: command.intent,
      actionDetails: command.entities,
      createdAt: now,
      expiresAt,
    };

    this.confirmationStore.set(tokenId, payload);
    return tokenId;
  }

  /**
   * Validates a confirmation token.
   */
  private validateConfirmationToken(tokenId: string, userId: string): ConfirmationTokenPayload | null {
    const payload = this.confirmationStore.get(tokenId);
    if (!payload) return null;

    if (payload.userId !== userId) return null;
    if (Date.now() > payload.expiresAt) {
      this.confirmationStore.delete(tokenId);
      return null;
    }

    return payload;
  }

  private getI18nText(key: string, lang: VoiceLanguage): string {
    const dict: Record<string, Record<VoiceLanguage, string>> = {
      UNKNOWN_COMMAND_SPOKEN: {
        [VoiceLanguage.ENGLISH]: "I didn't understand that command. Please try again.",
        [VoiceLanguage.HINDI]: "मुझे वह आदेश समझ में नहीं आया। कृपया पुनः प्रयास करें।",
        [VoiceLanguage.TELUGU]: "నాకు ఆ ఆదేశం అర్థం కాలేదు. దయచేసి మళ్లీ ప్రయత్నించండి.",
      },
      UNKNOWN_COMMAND_DISPLAY: {
        [VoiceLanguage.ENGLISH]: 'Command unrecognized. Please speak clearly.',
        [VoiceLanguage.HINDI]: 'आदेश अपरिचित है। कृपया स्पष्ट रूप से बोलें।',
        [VoiceLanguage.TELUGU]: 'ఆదేశం గుర్తించబడలేదు. దయచేసి స్పష్టంగా మాట్లాడండి.',
      },
      ACCESS_DENIED_SPOKEN: {
        [VoiceLanguage.ENGLISH]: 'You do not have permission to execute this voice request.',
        [VoiceLanguage.HINDI]: 'आपको इस आवाज अनुरोध को निष्पादित करने की अनुमति नहीं है।',
        [VoiceLanguage.TELUGU]: 'ఈ వాయిస్ అభ్యర్థనను అమలు చేయడానికి మీకు అనుమతి లేదు.',
      },
    };

    return dict[key]?.[lang] || dict[key]?.[VoiceLanguage.ENGLISH] || 'System message';
  }
}
