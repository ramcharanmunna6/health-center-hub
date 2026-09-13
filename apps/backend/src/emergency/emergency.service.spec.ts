import { Test, TestingModule } from '@nestjs/testing';
import { EmergencyService } from './emergency.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { UserRole } from '../common/enums/user-role.enum';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';

describe('EmergencyService Security & Controlled Access', () => {
  let service: EmergencyService;
  let prisma: any;
  let auditService: any;
  let notificationsService: any;

  beforeEach(async () => {
    prisma = {
      doctor: { findUnique: jest.fn() },
      patient: { findUnique: jest.fn() },
      emergencyProfile: { upsert: jest.fn() },
    };

    auditService = { log: jest.fn().mockResolvedValue({}) };
    notificationsService = { createNotification: jest.fn().mockResolvedValue({}) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmergencyService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: auditService },
        { provide: NotificationsService, useValue: notificationsService },
      ],
    }).compile();

    service = module.get<EmergencyService>(EmergencyService);
  });

  describe('triggerEmergencyAccess', () => {
    it('RESTRICTED TO CLINICIANS: throws ForbiddenException if user is not a doctor', async () => {
      const patientUser = { id: 'u-patient', role: UserRole.PATIENT };
      await expect(
        service.triggerEmergencyAccess(patientUser, {
          patientId: 'p1',
          reason: 'Patient un-responsive in ER',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('MANDATORY CLINICAL REASON: throws BadRequestException if reason is empty', async () => {
      const doctorUser = { id: 'u-doc', role: UserRole.DOCTOR };
      await expect(
        service.triggerEmergencyAccess(doctorUser, {
          patientId: 'p1',
          reason: '   ',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('AUDIT LOG & LIMITED EMERGENCY DATA: logs high-priority audit and returns emergency fields only', async () => {
      const doctorUser = { id: 'u-doc', role: UserRole.DOCTOR };
      prisma.doctor.findUnique.mockResolvedValue({ id: 'doc-1', licenseNumber: 'ER-DOC-999' });
      prisma.patient.findUnique.mockResolvedValue({
        id: 'p1',
        userId: 'u-patient',
        fullName: 'Jane Emergency',
        dateOfBirth: '1985-05-15',
        gender: 'FEMALE',
        bloodGroup: 'O_POSITIVE',
        emergencyContact: 'John Emergency +1-555-0199',
        phone: '+1-555-0100',
        emergencyProfile: {
          criticalAllergies: 'Severe Penicillin Allergy',
          importantConditions: 'Type 1 Diabetes',
          criticalMedications: 'Insulin Glargine',
          emergencyContactName: 'John Emergency',
          emergencyContactPhone: '+1-555-0199',
        },
      });

      const result = await service.triggerEmergencyAccess(doctorUser, {
        patientId: 'p1',
        reason: 'Unconscious patient in Trauma Ward',
      });

      expect(result.alertStatus).toBe('EMERGENCY_ACCESS_AUTHORIZED');
      expect(result.reason).toBe('Unconscious patient in Trauma Ward');
      expect(result.patientInfo.fullName).toBe('Jane Emergency');
      expect(result.emergencyProfile.criticalAllergies).toContain('Penicillin');
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'EMERGENCY_ACCESS_TRIGGERED' }),
      );
      expect(notificationsService.createNotification).toHaveBeenCalled();
    });
  });

  describe('updateEmergencyProfile', () => {
    it('PATIENT ONLY: throws ForbiddenException if doctor tries to update patient emergency profile', async () => {
      const doctorUser = { id: 'u-doc', role: UserRole.DOCTOR };
      prisma.patient.findUnique.mockResolvedValue(null);

      await expect(
        service.updateEmergencyProfile(doctorUser, {
          criticalAllergies: 'Latex allergy',
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
