import { Test, TestingModule } from '@nestjs/testing';
import {
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { CaregiversService } from './caregivers.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AiAuthorizationService } from '../ai/ai-authorization.service';
import { UserRole } from '../common/enums/user-role.enum';
import { CaregiverScope } from '../common/enums/caregiver-scope.enum';
import { CaregiverStatus } from '../common/enums/caregiver-status.enum';

describe('CaregiversService & Caregiver Security Architecture', () => {
  let service: CaregiversService;
  let aiAuthService: AiAuthorizationService;
  let prisma: any;
  let auditService: any;
  let notificationsService: any;

  const mockPatientUserA = { id: 'user-patient-a-id', role: UserRole.PATIENT };
  const mockPatientUserB = { id: 'user-patient-b-id', role: UserRole.PATIENT };
  const mockCaregiverUserA = { id: 'user-caregiver-a-id', role: UserRole.CAREGIVER };
  const mockCaregiverUserB = { id: 'user-caregiver-b-id', role: UserRole.CAREGIVER };
  const mockDoctorUser = { id: 'user-doctor-id', role: UserRole.DOCTOR };

  const mockPatientA = { id: 'patient-a-id', userId: 'user-patient-a-id', fullName: 'Alice Patient', phone: '1234567890' };
  const mockPatientB = { id: 'patient-b-id', userId: 'user-patient-b-id', fullName: 'Bob Patient', phone: '0987654321' };

  beforeEach(async () => {
    prisma = {
      patient: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.userId === mockPatientUserA.id || where.id === mockPatientA.id) return Promise.resolve(mockPatientA);
          if (where.userId === mockPatientUserB.id || where.id === mockPatientB.id) return Promise.resolve(mockPatientB);
          return Promise.resolve(null);
        }),
      },
      user: {
        findFirst: jest.fn().mockImplementation(({ where }) => {
          const emailOrPhone = where.OR?.[0]?.email || where.OR?.[1]?.patient?.phone;
          if (emailOrPhone === 'caregiver_a@example.com' || emailOrPhone === '1234567890') {
            return Promise.resolve({ id: mockCaregiverUserA.id, email: 'caregiver_a@example.com', role: UserRole.CAREGIVER });
          }
          if (emailOrPhone === 'caregiver_b@example.com') {
            return Promise.resolve({ id: mockCaregiverUserB.id, email: 'caregiver_b@example.com', role: UserRole.CAREGIVER });
          }
          if (emailOrPhone === 'alice@example.com') {
            return Promise.resolve({ id: mockPatientUserA.id, email: 'alice@example.com', role: UserRole.PATIENT });
          }
          return Promise.resolve(null);
        }),
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'new-user-id', ...data })),
        update: jest.fn().mockResolvedValue({}),
      },
      $transaction: jest.fn().mockImplementation((cb) => typeof cb === 'function' ? cb(prisma) : Promise.all(cb)),
      caregiverAccess: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      appointment: { findMany: jest.fn().mockResolvedValue([]) },
      prescription: { findMany: jest.fn().mockResolvedValue([]) },
      medicalRecord: { findMany: jest.fn().mockResolvedValue([]) },
      document: { findMany: jest.fn().mockResolvedValue([]) },
      referral: { findMany: jest.fn().mockResolvedValue([]) },
      emergencyProfile: { findUnique: jest.fn().mockResolvedValue({}) },
      auditLog: { findMany: jest.fn().mockResolvedValue([]) },
    };

    auditService = { log: jest.fn().mockResolvedValue({}) };
    notificationsService = { createNotification: jest.fn().mockResolvedValue({}) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CaregiversService,
        AiAuthorizationService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: auditService },
        { provide: NotificationsService, useValue: notificationsService },
      ],
    }).compile();

    service = module.get<CaregiversService>(CaregiversService);
    aiAuthService = module.get<AiAuthorizationService>(AiAuthorizationService);
  });

  describe('1. Invitation Workflow & Security', () => {
    it('1. should allow patient to invite caregiver with explicit scopes and duration', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue(null);
      prisma.caregiverAccess.create.mockResolvedValue({
        id: 'cg-acc-1',
        patientId: mockPatientA.id,
        caregiverUserId: mockCaregiverUserA.id,
        status: CaregiverStatus.PENDING,
        grantedScopes: `${CaregiverScope.APPOINTMENTS},${CaregiverScope.PRESCRIPTIONS}`,
      });

      const result = await service.inviteCaregiver(mockPatientUserA, {
        emailOrPhone: 'caregiver_a@example.com',
        relationshipType: 'PARENT',
        grantedScopes: [CaregiverScope.APPOINTMENTS, CaregiverScope.PRESCRIPTIONS],
        duration: '7_DAYS',
      });

      expect(result.id).toBe('cg-acc-1');
      expect(notificationsService.createNotification).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'CAREGIVER_INVITED' }),
      );
    });

    it('2. should throw ForbiddenException if inviter is not a PATIENT', async () => {
      await expect(
        service.inviteCaregiver(mockDoctorUser, {
          emailOrPhone: 'caregiver_a@example.com',
          relationshipType: 'SPOUSE',
          grantedScopes: [CaregiverScope.PROFILE],
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('3. should throw BadRequestException if patient attempts to invite themselves', async () => {
      await expect(
        service.inviteCaregiver(mockPatientUserA, {
          emailOrPhone: 'alice@example.com',
          relationshipType: 'SPOUSE',
          grantedScopes: [CaregiverScope.PROFILE],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('4. should throw ConflictException if duplicate active/pending access exists', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue({ id: 'cg-acc-existing', status: CaregiverStatus.PENDING });

      await expect(
        service.inviteCaregiver(mockPatientUserA, {
          emailOrPhone: 'caregiver_a@example.com',
          relationshipType: 'PARENT',
          grantedScopes: [CaregiverScope.PROFILE],
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('2. Acceptance & Status Transitions', () => {
    it('5. should allow caregiver to accept pending invitation and activate relationship', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue({
        id: 'cg-acc-1',
        patientId: mockPatientA.id,
        caregiverUserId: mockCaregiverUserA.id,
        status: CaregiverStatus.PENDING,
        grantedScopes: `${CaregiverScope.APPOINTMENTS}`,
        patient: mockPatientA,
      });
      prisma.caregiverAccess.update.mockResolvedValue({
        id: 'cg-acc-1',
        status: CaregiverStatus.ACTIVE,
      });

      const res = await service.acceptInvitation(mockCaregiverUserA, 'token-123');
      expect(res.status).toBe(CaregiverStatus.ACTIVE);
      expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'CAREGIVER_ACCESS_GRANTED' }));
    });

    it('6. should throw BadRequestException if invitation status is not PENDING', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue({
        id: 'cg-acc-1',
        caregiverUserId: mockCaregiverUserA.id,
        status: CaregiverStatus.ACTIVE,
        patient: mockPatientA,
      });

      await expect(service.acceptInvitation(mockCaregiverUserA, 'token-123')).rejects.toThrow(BadRequestException);
    });

    it('7. should throw NotFoundException if invitation token is invalid', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue(null);
      await expect(service.acceptInvitation(mockCaregiverUserA, 'invalid-token')).rejects.toThrow(NotFoundException);
    });

    it('8. should allow caregiver to decline pending invitation', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue({
        id: 'cg-acc-1',
        caregiverUserId: mockCaregiverUserA.id,
        status: CaregiverStatus.PENDING,
        patient: mockPatientA,
      });
      prisma.caregiverAccess.update.mockResolvedValue({ id: 'cg-acc-1', status: CaregiverStatus.DECLINED });

      const res = await service.declineInvitation(mockCaregiverUserA, 'token-123');
      expect(res.status).toBe(CaregiverStatus.DECLINED);
    });
  });

  describe('3. Revocation & Permission Updates', () => {
    it('9. should allow patient to immediately revoke active caregiver access', async () => {
      prisma.caregiverAccess.findUnique.mockResolvedValue({
        id: 'cg-acc-1',
        patientId: mockPatientA.id,
        caregiverUserId: mockCaregiverUserA.id,
        status: CaregiverStatus.ACTIVE,
      });
      prisma.caregiverAccess.update.mockResolvedValue({ id: 'cg-acc-1', status: CaregiverStatus.REVOKED });

      const res = await service.revokeAccess(mockPatientUserA, 'cg-acc-1');
      expect(res.status).toBe(CaregiverStatus.REVOKED);
      expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'CAREGIVER_ACCESS_REVOKED' }));
    });

    it('10. should throw ForbiddenException if non-patient attempts to revoke access', async () => {
      await expect(service.revokeAccess(mockDoctorUser, 'cg-acc-1')).rejects.toThrow(ForbiddenException);
    });

    it('11. should throw NotFoundException if caregiver access does not belong to patient', async () => {
      prisma.caregiverAccess.findUnique.mockResolvedValue({
        id: 'cg-acc-1',
        patientId: 'different-patient-id',
      });

      await expect(service.revokeAccess(mockPatientUserA, 'cg-acc-1')).rejects.toThrow(NotFoundException);
    });

    it('12. should allow patient to update caregiver granted scopes', async () => {
      prisma.caregiverAccess.findUnique.mockResolvedValue({
        id: 'cg-acc-1',
        patientId: mockPatientA.id,
        status: CaregiverStatus.ACTIVE,
      });
      prisma.caregiverAccess.update.mockResolvedValue({
        id: 'cg-acc-1',
        grantedScopes: `${CaregiverScope.APPOINTMENTS},${CaregiverScope.DOCUMENTS}`,
      });

      const res = await service.updateCaregiverScopes(mockPatientUserA, 'cg-acc-1', {
        grantedScopes: [CaregiverScope.APPOINTMENTS, CaregiverScope.DOCUMENTS],
      });

      expect(res.grantedScopes).toContain(CaregiverScope.DOCUMENTS);
    });

    it('13. should throw BadRequestException if updating scopes of a revoked relationship', async () => {
      prisma.caregiverAccess.findUnique.mockResolvedValue({
        id: 'cg-acc-1',
        patientId: mockPatientA.id,
        status: CaregiverStatus.REVOKED,
      });

      await expect(
        service.updateCaregiverScopes(mockPatientUserA, 'cg-acc-1', {
          grantedScopes: [CaregiverScope.PROFILE],
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('4. Dynamic Scope & Expiration Isolation Guards', () => {
    it('14. should ALLOW access when relationship is ACTIVE, non-expired, and requested scope is granted', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue({
        id: 'cg-acc-1',
        patientId: mockPatientA.id,
        caregiverUserId: mockCaregiverUserA.id,
        status: CaregiverStatus.ACTIVE,
        grantedScopes: `${CaregiverScope.APPOINTMENTS},${CaregiverScope.PRESCRIPTIONS}`,
        expiresAt: new Date(Date.now() + 86400000), // tomorrow
        revokedAt: null,
      });

      const access = await service.authorizeCaregiverAccess(mockCaregiverUserA, mockPatientA.id, CaregiverScope.PRESCRIPTIONS);
      expect(access.id).toBe('cg-acc-1');
    });

    it('15. should throw ForbiddenException if caregiver access is REVOKED', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue(null); // findFirst filters status: ACTIVE and revokedAt: null

      await expect(
        service.authorizeCaregiverAccess(mockCaregiverUserA, mockPatientA.id, CaregiverScope.PRESCRIPTIONS),
      ).rejects.toThrow(ForbiddenException);
    });

    it('16. should throw ForbiddenException if caregiver access is dynamically EXPIRED', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue({
        id: 'cg-acc-1',
        patientId: mockPatientA.id,
        caregiverUserId: mockCaregiverUserA.id,
        status: CaregiverStatus.ACTIVE,
        grantedScopes: `${CaregiverScope.APPOINTMENTS}`,
        expiresAt: new Date(Date.now() - 3600000), // 1 hour ago
        revokedAt: null,
      });

      await expect(
        service.authorizeCaregiverAccess(mockCaregiverUserA, mockPatientA.id, CaregiverScope.APPOINTMENTS),
      ).rejects.toThrow(ForbiddenException);
    });

    it('17. Scope Isolation: APPOINTMENTS scope should DENY access to MEDICAL_RECORDS', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue({
        id: 'cg-acc-1',
        patientId: mockPatientA.id,
        caregiverUserId: mockCaregiverUserA.id,
        status: CaregiverStatus.ACTIVE,
        grantedScopes: `${CaregiverScope.APPOINTMENTS}`,
        expiresAt: null,
        revokedAt: null,
      });

      await expect(
        service.authorizeCaregiverAccess(mockCaregiverUserA, mockPatientA.id, CaregiverScope.MEDICAL_RECORDS),
      ).rejects.toThrow(ForbiddenException);
    });

    it('18. Scope Isolation: PRESCRIPTIONS scope should DENY access to DOCUMENTS', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue({
        id: 'cg-acc-1',
        patientId: mockPatientA.id,
        caregiverUserId: mockCaregiverUserA.id,
        status: CaregiverStatus.ACTIVE,
        grantedScopes: `${CaregiverScope.PRESCRIPTIONS}`,
        expiresAt: null,
        revokedAt: null,
      });

      await expect(
        service.authorizeCaregiverAccess(mockCaregiverUserA, mockPatientA.id, CaregiverScope.DOCUMENTS),
      ).rejects.toThrow(ForbiddenException);
    });

    it('19. Cross-Patient Isolation: Caregiver A cannot access Patient B without consent', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue(null);

      await expect(
        service.authorizeCaregiverAccess(mockCaregiverUserA, mockPatientB.id, CaregiverScope.APPOINTMENTS),
      ).rejects.toThrow(ForbiddenException);
    });

    it('20. Role Isolation: Doctor user cannot invoke caregiver authorization method', async () => {
      await expect(
        service.authorizeCaregiverAccess(mockDoctorUser, mockPatientA.id, CaregiverScope.APPOINTMENTS),
      ).rejects.toThrow(ForbiddenException);
    });

    it('21. Relationship SPOUSE does NOT grant automatic access without explicit consent scope', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue({
        id: 'cg-acc-1',
        patientId: mockPatientA.id,
        caregiverUserId: mockCaregiverUserA.id,
        relationshipType: 'SPOUSE',
        status: CaregiverStatus.ACTIVE,
        grantedScopes: `${CaregiverScope.PROFILE}`, // Only PROFILE granted
        expiresAt: null,
        revokedAt: null,
      });

      await expect(
        service.authorizeCaregiverAccess(mockCaregiverUserA, mockPatientA.id, CaregiverScope.MEDICAL_RECORDS),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('5. Delegated APIs & Resource Audit Logging', () => {
    it('22. getPatientAppointments enforces APPOINTMENTS scope and logs audit action', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue({
        id: 'cg-acc-1',
        patientId: mockPatientA.id,
        caregiverUserId: mockCaregiverUserA.id,
        status: CaregiverStatus.ACTIVE,
        grantedScopes: `${CaregiverScope.APPOINTMENTS}`,
      });

      await service.getPatientAppointments(mockCaregiverUserA, mockPatientA.id);

      expect(prisma.appointment.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { patientId: mockPatientA.id } }));
      expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'CAREGIVER_APPOINTMENT_ACCESSED' }));
    });

    it('23. getPatientPrescriptions enforces PRESCRIPTIONS scope and logs audit action', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue({
        id: 'cg-acc-1',
        patientId: mockPatientA.id,
        caregiverUserId: mockCaregiverUserA.id,
        status: CaregiverStatus.ACTIVE,
        grantedScopes: `${CaregiverScope.PRESCRIPTIONS}`,
      });

      await service.getPatientPrescriptions(mockCaregiverUserA, mockPatientA.id);

      expect(prisma.prescription.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { patientId: mockPatientA.id } }));
      expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'CAREGIVER_PRESCRIPTION_ACCESSED' }));
    });

    it('24. getPatientRecords enforces MEDICAL_RECORDS scope and logs audit action', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue({
        id: 'cg-acc-1',
        patientId: mockPatientA.id,
        caregiverUserId: mockCaregiverUserA.id,
        status: CaregiverStatus.ACTIVE,
        grantedScopes: `${CaregiverScope.MEDICAL_RECORDS}`,
      });

      await service.getPatientRecords(mockCaregiverUserA, mockPatientA.id);

      expect(prisma.medicalRecord.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { patientId: mockPatientA.id } }));
      expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'CAREGIVER_MEDICAL_RECORD_ACCESSED' }));
    });
  });

  describe('6. Caregiver AI Authorization Bounding', () => {
    it('25. Caregiver with PRESCRIPTIONS scope is ALLOWED for prescription AI explanation', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue({
        id: 'cg-acc-1',
        patientId: mockPatientA.id,
        caregiverUserId: mockCaregiverUserA.id,
        status: CaregiverStatus.ACTIVE,
        grantedScopes: `${CaregiverScope.PRESCRIPTIONS}`,
        expiresAt: null,
        revokedAt: null,
      });

      const authRes = await aiAuthService.validateAiAccess(
        mockCaregiverUserA,
        mockPatientA.id,
        [CaregiverScope.PRESCRIPTIONS],
        'PRESCRIPTION_EXPLANATION',
      );

      expect(authRes.patient.id).toBe(mockPatientA.id);
    });

    it('26. Caregiver with PRESCRIPTIONS scope is DENIED for medical record AI summary', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue({
        id: 'cg-acc-1',
        patientId: mockPatientA.id,
        caregiverUserId: mockCaregiverUserA.id,
        status: CaregiverStatus.ACTIVE,
        grantedScopes: `${CaregiverScope.PRESCRIPTIONS}`,
        expiresAt: null,
        revokedAt: null,
      });

      await expect(
        aiAuthService.validateAiAccess(
          mockCaregiverUserA,
          mockPatientA.id,
          [CaregiverScope.MEDICAL_RECORDS],
          'MEDICAL_RECORD_SUMMARY',
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('27. Caregiver with revoked access is DENIED for all AI operations immediately', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue(null);

      await expect(
        aiAuthService.validateAiAccess(
          mockCaregiverUserA,
          mockPatientA.id,
          [CaregiverScope.PRESCRIPTIONS],
          'PRESCRIPTION_EXPLANATION',
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
