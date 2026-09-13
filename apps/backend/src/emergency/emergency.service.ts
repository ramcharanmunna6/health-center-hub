import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { TriggerEmergencyDto } from './dto/trigger-emergency.dto';
import { UpdateEmergencyProfileDto } from './dto/update-emergency-profile.dto';
import { UserRole } from '../common/enums/user-role.enum';
import { NotificationType } from '../common/enums/notification-type.enum';

@Injectable()
export class EmergencyService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private notificationsService: NotificationsService,
  ) {}

  async triggerEmergencyAccess(user: any, dto: TriggerEmergencyDto) {
    if (user.role !== UserRole.DOCTOR) {
      throw new ForbiddenException('Emergency access override is restricted to authorized clinicians');
    }

    if (!dto.reason || dto.reason.trim().length === 0) {
      throw new BadRequestException('Emergency access requires an explicit clinical justification reason');
    }

    const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
    if (!doctor) throw new NotFoundException('Doctor profile not found');

    const patient = await this.prisma.patient.findUnique({
      where: { id: dto.patientId },
      include: { emergencyProfile: true, user: true },
    });
    if (!patient) throw new NotFoundException('Patient record not found');

    // Create High-Priority Audit Log
    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'EMERGENCY_ACCESS_TRIGGERED',
      resource: `PATIENT_EMERGENCY:${patient.id}`,
      details: `🚨 EMERGENCY OVERRIDE by Dr. ${doctor.licenseNumber}. Clinical Reason: "${dto.reason}"`,
    });

    // Send high-priority notification to patient
    await this.notificationsService.createNotification({
      userId: patient.userId,
      title: '🚨 Emergency Access Triggered',
      message: `Emergency access was used by Dr. ${doctor.licenseNumber} at ${new Date().toLocaleTimeString()}. Reason: "${dto.reason}".`,
      type: NotificationType.EMERGENCY_ALERT,
    });

    // Return ONLY predefined emergency profile fields
    return {
      alertStatus: 'EMERGENCY_ACCESS_AUTHORIZED',
      reason: dto.reason,
      timestamp: new Date(),
      patientInfo: {
        id: patient.id,
        fullName: patient.fullName,
        dateOfBirth: patient.dateOfBirth,
        gender: patient.gender,
        bloodGroup: patient.bloodGroup,
        emergencyContact: patient.emergencyContact,
      },
      emergencyProfile: patient.emergencyProfile || {
        criticalAllergies: 'None recorded',
        importantConditions: 'None recorded',
        criticalMedications: 'None recorded',
        emergencyContactName: patient.emergencyContact,
        emergencyContactPhone: patient.phone,
      },
    };
  }

  async getMyEmergencyProfile(user: any) {
    const patient = await this.prisma.patient.findUnique({
      where: { userId: user.id },
      include: { emergencyProfile: true },
    });

    if (!patient) throw new NotFoundException('Patient record not found');

    return {
      patient,
      emergencyProfile: patient.emergencyProfile,
    };
  }

  async updateEmergencyProfile(user: any, dto: UpdateEmergencyProfileDto) {
    const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
    if (!patient) throw new ForbiddenException('Only patients can edit emergency cards');

    const profile = await this.prisma.emergencyProfile.upsert({
      where: { patientId: patient.id },
      update: {
        criticalAllergies: dto.criticalAllergies,
        importantConditions: dto.importantConditions,
        criticalMedications: dto.criticalMedications,
        emergencyContactName: dto.emergencyContactName,
        emergencyContactPhone: dto.emergencyContactPhone,
      },
      create: {
        patientId: patient.id,
        criticalAllergies: dto.criticalAllergies || 'None recorded',
        importantConditions: dto.importantConditions || 'None recorded',
        criticalMedications: dto.criticalMedications || 'None recorded',
        emergencyContactName: dto.emergencyContactName || patient.emergencyContact,
        emergencyContactPhone: dto.emergencyContactPhone || patient.phone,
      },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'EMERGENCY_PROFILE_UPDATED',
      resource: `EMERGENCY_PROFILE:${profile.id}`,
      details: 'Patient updated Emergency Health Card details',
    });

    return profile;
  }

  async getEmergencyCardByPatientId(patientId: string) {
    const patient = await this.prisma.patient.findUnique({
      where: { id: patientId },
      include: { emergencyProfile: true },
    });

    if (!patient) throw new NotFoundException('Emergency health card not found');

    return {
      cardType: 'HEALTH_CENTER_HUB_EMERGENCY_CARD',
      demoNotice: 'DEMO DATA ONLY - FOR AUTHORIZED EMERGENCY ACCESS',
      patientName: patient.fullName,
      bloodGroup: patient.bloodGroup || 'Not Specified',
      emergencyContact: patient.emergencyContact || 'Not Specified',
      allergies: patient.emergencyProfile?.criticalAllergies || 'None recorded',
      conditions: patient.emergencyProfile?.importantConditions || 'None recorded',
      medications: patient.emergencyProfile?.criticalMedications || 'None recorded',
    };
  }
}
