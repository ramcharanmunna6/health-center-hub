import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ConsentService } from '../consent/consent.service';
import { CaregiversService } from '../caregivers/caregivers.service';
import { AiAuthorizationService } from '../ai/ai-authorization.service';
import { VoiceCommand, VoiceIntent } from './voice.types';
import { UserRole } from '../common/enums/user-role.enum';
import { CaregiverScope } from '../common/enums/caregiver-scope.enum';
import { ConsentScope } from '../common/enums/consent-scope.enum';

@Injectable()
export class VoiceAuthorizationService {
  constructor(
    private prisma: PrismaService,
    private consentService: ConsentService,
    private caregiversService: CaregiversService,
    private aiAuthorizationService: AiAuthorizationService,
  ) {}

  /**
   * Evaluates if the authenticated user is authorized to execute the requested VoiceCommand.
   * Performs dynamic validation and checks scopes, active consent, caregiver delegation, and role rules.
   */
  async authorizeVoiceCommand(user: any, command: VoiceCommand): Promise<{ authorized: boolean; reason?: string; targetPatientId?: string }> {
    if (!user || !user.id || !user.role) {
      throw new ForbiddenException('Voice Access Denied: Unauthenticated user context');
    }

    const role = user.role;

    // 1. Patient Role Context
    if (role === UserRole.PATIENT) {
      const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
      if (!patient) {
        throw new NotFoundException('Patient record not found for active user');
      }

      // Patient is authorized for their own dashboard, appointments, locker, prescriptions, consent, caregivers
      const allowedPatientIntents = [
        VoiceIntent.OPEN_DASHBOARD,
        VoiceIntent.OPEN_APPOINTMENTS,
        VoiceIntent.OPEN_HEALTH_LOCKER,
        VoiceIntent.OPEN_PRESCRIPTIONS,
        VoiceIntent.OPEN_MEDICAL_RECORDS,
        VoiceIntent.OPEN_REFERRALS,
        VoiceIntent.OPEN_CAREGIVERS,
        VoiceIntent.OPEN_CONSENT_CENTER,
        VoiceIntent.SHOW_NEXT_APPOINTMENT,
        VoiceIntent.SHOW_PRESCRIPTIONS,
        VoiceIntent.SHOW_MEDICATIONS,
        VoiceIntent.SHOW_REFERRALS,
        VoiceIntent.SHOW_PENDING_REQUESTS,
        VoiceIntent.SHOW_ACCESS_HISTORY,
        VoiceIntent.BOOK_APPOINTMENT,
        VoiceIntent.CANCEL_APPOINTMENT,
        VoiceIntent.RESCHEDULE_APPOINTMENT,
        VoiceIntent.APPROVE_CONSENT,
        VoiceIntent.REVOKE_CONSENT,
        VoiceIntent.SHARE_HEALTH_RECORD,
        VoiceIntent.INVITE_CAREGIVER,
        VoiceIntent.EXPLAIN_PRESCRIPTION,
        VoiceIntent.EXPLAIN_DOCUMENT,
        VoiceIntent.SUMMARIZE_RECORD,
        VoiceIntent.SHOW_EMERGENCY_PROFILE,
        VoiceIntent.SHOW_MY_QUEUE_TOKEN,
        VoiceIntent.SHOW_MY_HEALTH_TIMELINE,
        VoiceIntent.SHOW_MY_HEALTH_OVERVIEW,
        VoiceIntent.SHOW_MY_VITAL_TRENDS,
        VoiceIntent.SHOW_MY_MEDICATIONS,
        VoiceIntent.SHOW_MY_CARE_PLAN,
        VoiceIntent.SHOW_MY_UPCOMING_ACTIONS,
        VoiceIntent.SHOW_MY_DOCUMENTS,
        VoiceIntent.SHOW_MY_EXCHANGE_REQUESTS,
        VoiceIntent.SHOW_MY_EXCHANGE_HISTORY,
        VoiceIntent.SHOW_MY_SHARING_STATUS,
        VoiceIntent.HELP,
      ];

      if (!allowedPatientIntents.includes(command.intent)) {
        return { authorized: false, reason: `Patient role cannot execute intent '${command.intent}'` };
      }

      return { authorized: true, targetPatientId: patient.id };
    }

    // 2. Caregiver Role Context
    if (role === UserRole.CAREGIVER) {
      const caregiverIntents = [
        VoiceIntent.OPEN_DASHBOARD,
        VoiceIntent.SHOW_PEOPLE_I_HELP,
        VoiceIntent.SHOW_DEPENDENT_APPOINTMENT,
        VoiceIntent.SHOW_DEPENDENT_PRESCRIPTION,
        VoiceIntent.SHOW_NEXT_APPOINTMENT,
        VoiceIntent.SHOW_PRESCRIPTIONS,
        VoiceIntent.EXPLAIN_PRESCRIPTION,
        VoiceIntent.SHOW_MY_QUEUE_TOKEN,
        VoiceIntent.SHOW_MY_EXCHANGE_REQUESTS,
        VoiceIntent.SHOW_MY_SHARING_STATUS,
        VoiceIntent.HELP,
      ];

      if (!caregiverIntents.includes(command.intent)) {
        return { authorized: false, reason: `Caregiver role cannot execute intent '${command.intent}'` };
      }

      // If command requests specific dependent data, verify caregiver access scope dynamically
      if (command.entities?.patientId) {
        const requiredScope = command.intent === VoiceIntent.SHOW_PRESCRIPTIONS || command.intent === VoiceIntent.EXPLAIN_PRESCRIPTION
          ? CaregiverScope.PRESCRIPTIONS
          : CaregiverScope.APPOINTMENTS;

        try {
          await this.caregiversService.authorizeCaregiverAccess(user, command.entities.patientId, requiredScope);
          return { authorized: true, targetPatientId: command.entities.patientId };
        } catch (error) {
          return { authorized: false, reason: error.message };
        }
      }

      return { authorized: true };
    }

    // 3. Doctor Role Context
    if (role === UserRole.DOCTOR) {
      const doctorIntents = [
        VoiceIntent.OPEN_DASHBOARD,
        VoiceIntent.OPEN_APPOINTMENTS,
        VoiceIntent.OPEN_MEDICAL_RECORDS,
        VoiceIntent.OPEN_REFERRALS,
        VoiceIntent.SUMMARIZE_RECORD,
        VoiceIntent.EXPLAIN_PRESCRIPTION,
        VoiceIntent.EXPLAIN_DOCUMENT,
        VoiceIntent.SHOW_DEPARTMENT_QUEUE,
        VoiceIntent.SHOW_HOSPITAL_RESOURCES,
        VoiceIntent.SHOW_MY_CLINICAL_WORKLIST,
        VoiceIntent.SHOW_TODAYS_APPOINTMENTS,
        VoiceIntent.SHOW_PATIENT_SUMMARY,
        VoiceIntent.SHOW_PATIENT_TIMELINE,
        VoiceIntent.SHOW_PATIENT_VITALS,
        VoiceIntent.SHOW_PATIENT_SAFETY_ALERTS,
        VoiceIntent.SHOW_PATIENT_CARE_PLAN,
        VoiceIntent.SHOW_PENDING_REFERRALS,
        VoiceIntent.SHOW_CLINICAL_TASKS,
        VoiceIntent.SHOW_HOSPITAL_OPERATIONS,
        VoiceIntent.SHOW_DEPARTMENT_STATUS,
        VoiceIntent.SHOW_QUEUE_STATUS,
        VoiceIntent.SHOW_WAITING_TIMES,
        VoiceIntent.SHOW_APPOINTMENT_CAPACITY,
        VoiceIntent.SHOW_RESOURCE_STATUS,
        VoiceIntent.SHOW_OPERATIONAL_ALERTS,
        VoiceIntent.SHOW_OPERATIONAL_TRENDS,
        VoiceIntent.SHOW_OPERATIONAL_PRESSURE,
        VoiceIntent.SHOW_MY_EXCHANGE_REQUESTS,
        VoiceIntent.SHOW_MY_EXCHANGE_HISTORY,
        VoiceIntent.SHOW_MY_SHARING_STATUS,
        VoiceIntent.SHOW_PENDING_EXCHANGES,
        VoiceIntent.SHOW_FAILED_EXCHANGES,
        VoiceIntent.SHOW_INTEGRATION_STATUS,
        VoiceIntent.SHOW_IDENTITY_MATCH_STATUS,
        VoiceIntent.SHOW_EXCHANGE_READINESS,
        VoiceIntent.HELP,
      ];

      if (!doctorIntents.includes(command.intent)) {
        return { authorized: false, reason: `Doctor role cannot execute intent '${command.intent}'` };
      }

      // If doctor accesses patient information, enforce ConsentService & AiAuthorizationService
      if (command.entities?.patientId) {
        const requiredScope = command.intent === VoiceIntent.EXPLAIN_PRESCRIPTION
          ? ConsentScope.PRESCRIPTIONS
          : ConsentScope.MEDICAL_RECORDS;

        try {
          await this.consentService.authorize(user, command.entities.patientId, requiredScope);
          // Also check AiAuthorizationService if command invokes AI processing
          if ([VoiceIntent.SUMMARIZE_RECORD, VoiceIntent.EXPLAIN_PRESCRIPTION, VoiceIntent.EXPLAIN_DOCUMENT].includes(command.intent)) {
            await this.aiAuthorizationService.validateAiAccess(user, command.entities.patientId, [requiredScope], command.intent);
          }
          return { authorized: true, targetPatientId: command.entities.patientId };
        } catch (error) {
          return { authorized: false, reason: error.message };
        }
      }

      return { authorized: true };
    }

    // 4. Hospital Staff & Hospital Admin Roles
    if (role === UserRole.HOSPITAL_STAFF || role === UserRole.HOSPITAL_ADMIN || (role as string) === 'SYSTEM_ADMIN') {
      const staffIntents = [
        VoiceIntent.OPEN_DASHBOARD,
        VoiceIntent.OPEN_APPOINTMENTS,
        VoiceIntent.SHOW_NEXT_APPOINTMENT,
        VoiceIntent.SHOW_DEPARTMENT_QUEUE,
        VoiceIntent.SHOW_HOSPITAL_RESOURCES,
        VoiceIntent.SHOW_HOSPITAL_OPERATIONS,
        VoiceIntent.SHOW_DEPARTMENT_STATUS,
        VoiceIntent.SHOW_QUEUE_STATUS,
        VoiceIntent.SHOW_WAITING_TIMES,
        VoiceIntent.SHOW_APPOINTMENT_CAPACITY,
        VoiceIntent.SHOW_RESOURCE_STATUS,
        VoiceIntent.SHOW_OPERATIONAL_ALERTS,
        VoiceIntent.SHOW_OPERATIONAL_TRENDS,
        VoiceIntent.SHOW_OPERATIONAL_PRESSURE,
        VoiceIntent.SHOW_MY_EXCHANGE_REQUESTS,
        VoiceIntent.SHOW_MY_EXCHANGE_HISTORY,
        VoiceIntent.SHOW_MY_SHARING_STATUS,
        VoiceIntent.SHOW_PENDING_EXCHANGES,
        VoiceIntent.SHOW_FAILED_EXCHANGES,
        VoiceIntent.SHOW_INTEGRATION_STATUS,
        VoiceIntent.SHOW_IDENTITY_MATCH_STATUS,
        VoiceIntent.SHOW_EXCHANGE_READINESS,
        VoiceIntent.HELP,
      ];

      if (!staffIntents.includes(command.intent)) {
        return { authorized: false, reason: `Hospital staff/admin prohibited from clinical voice intent '${command.intent}'` };
      }

      return { authorized: true };
    }

    return { authorized: false, reason: 'Unrecognized role context' };
  }
}
