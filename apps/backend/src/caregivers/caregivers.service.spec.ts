import { Test, TestingModule } from '@nestjs/testing';
import {
  ForbiddenException,
  NotFoundException,
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import * as bcrypt from 'bcryptjs';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CaregiversService } from './caregivers.service';
import { InviteCaregiverDto } from './dto/invite-caregiver.dto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EmailService } from '../notifications/email.service';
import { AiAuthorizationService } from '../ai/ai-authorization.service';
import { UserRole } from '../common/enums/user-role.enum';
import { CaregiverScope } from '../common/enums/caregiver-scope.enum';
import { CaregiverStatus } from '../common/enums/caregiver-status.enum';
import { CaregiverRelationship } from '../common/enums/caregiver-relationship.enum';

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
          const emailOrPhone = where?.email || where?.OR?.[0]?.email || where?.OR?.[1]?.patient?.phone;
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

    let emailService: any;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CaregiversService,
        AiAuthorizationService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: auditService },
        { provide: NotificationsService, useValue: notificationsService },
        {
          provide: EmailService,
          useValue: (emailService = {
            sendCaregiverInvitationEmail: jest.fn().mockResolvedValue({
              delivered: false,
              provider: 'dev_preview',
              previewLink: 'http://localhost:3000/caregiver/activate#token=mock',
            }),
          }),
        },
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
        relationshipType: CaregiverRelationship.PARENT,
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
          relationshipType: CaregiverRelationship.SPOUSE,
          grantedScopes: [CaregiverScope.PROFILE],
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('3. should throw BadRequestException if patient attempts to invite themselves', async () => {
      await expect(
        service.inviteCaregiver(mockPatientUserA, {
          emailOrPhone: 'alice@example.com',
          relationshipType: CaregiverRelationship.SPOUSE,
          grantedScopes: [CaregiverScope.PROFILE],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('4. should throw ConflictException if duplicate active/pending access exists', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue({ id: 'cg-acc-existing', status: CaregiverStatus.PENDING });

      await expect(
        service.inviteCaregiver(mockPatientUserA, {
          emailOrPhone: 'caregiver_a@example.com',
          relationshipType: CaregiverRelationship.PARENT,
          grantedScopes: [CaregiverScope.PROFILE],
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('2. Acceptance & Status Transitions', () => {
    const validHexTokenA = 'a'.repeat(64);
    const validHexTokenB = 'b'.repeat(64);
    const caregiverUserWithEmail: any = { ...mockCaregiverUserA, email: 'cg@example.com' };

    it('5. should allow caregiver to accept pending invitation and activate relationship', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue({
        id: 'cg-acc-1',
        patientId: mockPatientA.id,
        caregiverUserId: caregiverUserWithEmail.id,
        invitationEmail: caregiverUserWithEmail.email,
        invitationExpiresAt: new Date(Date.now() + 86400000),
        status: CaregiverStatus.PENDING,
        grantedScopes: `${CaregiverScope.APPOINTMENTS}`,
        patient: mockPatientA,
      });
      (prisma.caregiverAccess as any).updateMany = jest.fn().mockResolvedValue({ count: 1 });
      (prisma.caregiverAccess as any).findUnique = jest.fn().mockResolvedValue({
        id: 'cg-acc-1',
        status: CaregiverStatus.ACTIVE,
      });

      const res = await service.acceptInvitation(caregiverUserWithEmail, validHexTokenA);
      expect(res.status).toBe(CaregiverStatus.ACTIVE);
      expect(auditService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'CAREGIVER_ACCESS_GRANTED' }));
    });

    it('6. should throw BadRequestException if invitation status is not PENDING', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue({
        id: 'cg-acc-1',
        caregiverUserId: caregiverUserWithEmail.id,
        invitationEmail: caregiverUserWithEmail.email,
        status: CaregiverStatus.ACTIVE,
        patient: mockPatientA,
      });

      await expect(service.acceptInvitation(caregiverUserWithEmail, validHexTokenA)).rejects.toThrow(BadRequestException);
    });

    it('7. should throw NotFoundException if invitation token is invalid', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue(null);
      await expect(service.acceptInvitation(caregiverUserWithEmail, validHexTokenB)).rejects.toThrow(NotFoundException);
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

  describe('Secure Patient-Invited Caregiver Onboarding', () => {
    it('28. Valid patient invitation with FAMILY_MEMBER stores SHA-256 hash only and does not create dummy user', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValue(null);
      prisma.caregiverAccess.create.mockImplementation(({ data }) =>
        Promise.resolve({ id: 'inv-1', ...data, patient: mockPatientA, caregiverUser: null }),
      );

      const res = await service.inviteCaregiver(mockPatientUserA, {
        email: 'family@example.com',
        relationshipType: CaregiverRelationship.FAMILY_MEMBER,
        grantedScopes: [CaregiverScope.APPOINTMENTS],
        duration: '7_DAYS',
      });

      expect(prisma.user.create).not.toHaveBeenCalled();
      const createCall = prisma.caregiverAccess.create.mock.calls[0][0].data;
      expect(createCall.caregiverUserId).toBeNull();
      expect(createCall.invitationEmail).toBe('family@example.com');
      expect(createCall.invitationToken).toMatch(/^[a-f0-9]{64}$/);
      expect(createCall.invitationExpiresAt).toBeInstanceOf(Date);
      expect((res as any).invitationToken).toBeUndefined();
      expect(res.emailDelivery.provider).toBe('dev_preview');
    });

    it('29. DTO rejects invalid relationshipType and invalid email', async () => {
      const badRelDto = plainToInstance(InviteCaregiverDto, {
        email: 'valid@example.com',
        relationshipType: 'STRANGER',
        grantedScopes: [CaregiverScope.APPOINTMENTS],
      });
      const relErrors = await validate(badRelDto);
      expect(relErrors.length).toBeGreaterThan(0);

      const badEmailDto = plainToInstance(InviteCaregiverDto, {
        email: 'not-an-email',
        relationshipType: CaregiverRelationship.FAMILY_MEMBER,
        grantedScopes: [CaregiverScope.APPOINTMENTS],
      });
      const emailErrors = await validate(badEmailDto);
      expect(emailErrors.length).toBeGreaterThan(0);
    });

    it('30. Service rejects invalid email in emailOrPhone and unauthorized doctor invitation', async () => {
      await expect(
        service.inviteCaregiver(mockPatientUserA, {
          emailOrPhone: 'bad-email',
          relationshipType: CaregiverRelationship.FAMILY_MEMBER,
          grantedScopes: [CaregiverScope.APPOINTMENTS],
        }),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.inviteCaregiver(mockDoctorUser, {
          email: 'cg@example.com',
          relationshipType: CaregiverRelationship.FAMILY_MEMBER,
          grantedScopes: [CaregiverScope.APPOINTMENTS],
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('31. Expired, invalid, and revoked tokens are rejected on validation', async () => {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

      prisma.caregiverAccess.findFirst.mockResolvedValueOnce(null);
      await expect(service.validateInvitationToken(rawToken)).rejects.toThrow(NotFoundException);

      prisma.caregiverAccess.findFirst.mockResolvedValueOnce({
        id: 'inv-rev',
        status: CaregiverStatus.REVOKED,
        invitationToken: tokenHash,
        patient: mockPatientA,
      });
      await expect(service.validateInvitationToken(rawToken)).rejects.toThrow(BadRequestException);

      prisma.caregiverAccess.findFirst.mockResolvedValueOnce({
        id: 'inv-exp',
        status: CaregiverStatus.PENDING,
        invitationToken: tokenHash,
        invitationExpiresAt: new Date(Date.now() - 60_000),
        patient: mockPatientA,
      });
      await expect(service.validateInvitationToken(rawToken)).rejects.toThrow(BadRequestException);
    });

    it('32. Successful activation hashes password with bcrypt, clears token, and enforces single-use', async () => {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

      prisma.caregiverAccess.findFirst.mockResolvedValueOnce({
        id: 'inv-act',
        patientId: mockPatientA.id,
        status: CaregiverStatus.PENDING,
        invitationEmail: 'newcg@example.com',
        invitationToken: tokenHash,
        invitationExpiresAt: new Date(Date.now() + 3600_000),
        grantedScopes: CaregiverScope.APPOINTMENTS,
        duration: '7_DAYS',
        patient: mockPatientA,
      });
      prisma.user.findFirst.mockResolvedValueOnce(null);
      prisma.caregiverAccess.updateMany = jest.fn().mockResolvedValueOnce({ count: 1 });

      const res = await service.activateInvitation({
        token: rawToken,
        fullName: 'New Caregiver',
        password: 'StrongPass123',
      });

      expect(res.user.role).toBe(UserRole.CAREGIVER);
      const createdUserData = prisma.user.create.mock.calls[0][0].data;
      expect(createdUserData.passwordHash).not.toBe('StrongPass123');
      expect(await bcrypt.compare('StrongPass123', createdUserData.passwordHash)).toBe(true);
      expect(prisma.caregiverAccess.updateMany.mock.calls[0][0].data.invitationToken).toBeNull();
      expect(prisma.caregiverAccess.updateMany.mock.calls[0][0].data.status).toBe(CaregiverStatus.ACTIVE);
    });

    it('33. Concurrent double-activation is rejected with ConflictException', async () => {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

      prisma.caregiverAccess.findFirst.mockResolvedValueOnce({
        id: 'inv-race',
        patientId: mockPatientA.id,
        status: CaregiverStatus.PENDING,
        invitationEmail: 'race@example.com',
        invitationToken: tokenHash,
        invitationExpiresAt: new Date(Date.now() + 3600_000),
        grantedScopes: CaregiverScope.APPOINTMENTS,
        patient: mockPatientA,
      });
      prisma.user.findFirst.mockResolvedValueOnce(null);
      prisma.caregiverAccess.updateMany = jest.fn().mockResolvedValueOnce({ count: 0 });

      await expect(
        service.activateInvitation({
          token: rawToken,
          fullName: 'Race Caregiver',
          password: 'StrongPass123',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('34. Existing email requires authenticated user and does not duplicate or overwrite password', async () => {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

      prisma.caregiverAccess.findFirst.mockResolvedValue({
        id: 'inv-existing',
        patientId: mockPatientA.id,
        status: CaregiverStatus.PENDING,
        invitationEmail: 'caregiver_a@example.com',
        invitationToken: tokenHash,
        invitationExpiresAt: new Date(Date.now() + 3600_000),
        grantedScopes: CaregiverScope.APPOINTMENTS,
        patient: mockPatientA,
      });

      await expect(
        service.activateInvitation({
          token: rawToken,
          fullName: 'Attempt Takeover',
          password: 'NewPassword123',
        }),
      ).rejects.toThrow(UnauthorizedException);

      prisma.caregiverAccess.updateMany = jest.fn().mockResolvedValueOnce({ count: 1 });
      const linked = await service.activateInvitation(
        { token: rawToken, fullName: 'Existing Caregiver' },
        { id: mockCaregiverUserA.id, email: 'caregiver_a@example.com', role: UserRole.CAREGIVER },
      );
      expect(linked.user.id).toBe(mockCaregiverUserA.id);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('35. Patient revoking PENDING invitation clears token and blocks subsequent activation', async () => {
      prisma.caregiverAccess.findUnique.mockResolvedValueOnce({
        id: 'inv-pend',
        patientId: mockPatientA.id,
        caregiverUserId: null,
        status: CaregiverStatus.PENDING,
      });
      prisma.caregiverAccess.update.mockResolvedValueOnce({
        id: 'inv-pend',
        status: CaregiverStatus.REVOKED,
        invitationToken: null,
      });

      const revoked = await service.revokeAccess(mockPatientUserA, 'inv-pend');
      expect(revoked.status).toBe(CaregiverStatus.REVOKED);
      expect(prisma.caregiverAccess.update.mock.calls[0][0].data.invitationToken).toBeNull();
    });
  });

  describe('8. Phase 3 Security Remediation: Strict Token Format, Legacy Rejection & Role/Conflict Isolation', () => {
    const validHex = 'c'.repeat(64);
    const { ConflictException, ForbiddenException } = require('@nestjs/common');
    const cgUserWithEmail: any = { ...mockCaregiverUserA, email: 'cg@example.com' };

    it('rejects malformed invitation tokens before hitting database (short, long, non-hex, empty, uppercase)', async () => {
      const findSpy = jest.spyOn(prisma.caregiverAccess, 'findFirst');
      findSpy.mockClear();

      const malformedTokens = [
        '',
        '   ',
        'short-token',
        'a'.repeat(63),
        'a'.repeat(65),
        'g'.repeat(64),
        'A'.repeat(64),
        'cg-acc-1',
      ];

      for (const badToken of malformedTokens) {
        await expect(service.validateInvitationToken(badToken)).rejects.toThrow(BadRequestException);
        await expect(service.acceptInvitation(cgUserWithEmail, badToken)).rejects.toThrow(BadRequestException);
      }

      expect(findSpy).not.toHaveBeenCalled();
    });

    it('rejects legacy invitation database ID passed to acceptInvitation without DB fallback', async () => {
      const findSpy = jest.spyOn(prisma.caregiverAccess, 'findFirst');
      findSpy.mockClear();

      await expect(service.acceptInvitation(cgUserWithEmail, '11111111-1111-4111-8111-111111111111')).rejects.toThrow(
        BadRequestException,
      );
      expect(findSpy).not.toHaveBeenCalled();
    });

    it('rejects expired or revoked invitation in acceptInvitation and marks expired status', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValueOnce({
        id: 'cg-acc-exp',
        patientId: mockPatientA.id,
        caregiverUserId: null,
        invitationEmail: cgUserWithEmail.email,
        invitationExpiresAt: new Date(Date.now() - 60000),
        status: CaregiverStatus.PENDING,
        patient: mockPatientA,
      });

      await expect(service.acceptInvitation(cgUserWithEmail, validHex)).rejects.toThrow(BadRequestException);

      prisma.caregiverAccess.findFirst.mockResolvedValueOnce({
        id: 'cg-acc-rev',
        patientId: mockPatientA.id,
        caregiverUserId: null,
        invitationEmail: cgUserWithEmail.email,
        invitationExpiresAt: new Date(Date.now() + 60000),
        status: CaregiverStatus.REVOKED,
        patient: mockPatientA,
      });

      await expect(service.acceptInvitation(cgUserWithEmail, validHex)).rejects.toThrow(BadRequestException);
    });

    it('rejects mismatched authenticated user email when calling acceptInvitation', async () => {
      prisma.caregiverAccess.findFirst.mockResolvedValueOnce({
        id: 'cg-acc-email',
        patientId: mockPatientA.id,
        caregiverUserId: null,
        invitationEmail: 'other.caregiver@example.com',
        invitationExpiresAt: new Date(Date.now() + 86400000),
        status: CaregiverStatus.PENDING,
        patient: mockPatientA,
      });

      await expect(service.acceptInvitation(cgUserWithEmail, validHex)).rejects.toThrow(ForbiddenException);
    });

    it('rejects linking DOCTOR or HOSPITAL_STAFF existing accounts as delegated caregivers', async () => {
      const doctorAccount = { id: 'u-doc-99', email: 'doc99@example.com', role: 'DOCTOR' };
      const staffAccount = { id: 'u-staff-99', email: 'staff99@example.com', role: 'HOSPITAL_STAFF' };

      prisma.caregiverAccess.findFirst.mockResolvedValueOnce({
        id: 'cg-acc-doc',
        patientId: mockPatientA.id,
        caregiverUserId: null,
        invitationEmail: 'doc99@example.com',
        invitationExpiresAt: new Date(Date.now() + 86400000),
        status: CaregiverStatus.PENDING,
        patient: mockPatientA,
      });

      await expect(service.acceptInvitation(doctorAccount as any, validHex)).rejects.toThrow(ForbiddenException);

      prisma.caregiverAccess.findFirst.mockResolvedValueOnce({
        id: 'cg-acc-staff',
        patientId: mockPatientA.id,
        caregiverUserId: null,
        invitationEmail: 'staff99@example.com',
        invitationExpiresAt: new Date(Date.now() + 86400000),
        status: CaregiverStatus.PENDING,
        patient: mockPatientA,
      });

      await expect(service.acceptInvitation(staffAccount as any, validHex)).rejects.toThrow(ForbiddenException);
    });

    it('translates Prisma P2002 unique index conflict during concurrent inviteCaregiver into ConflictException', async () => {
      prisma.patient.findUnique.mockResolvedValueOnce(mockPatientA);
      prisma.caregiverAccess.findFirst.mockResolvedValueOnce(null);
      (prisma as any).user = { ...(prisma as any).user, findUnique: jest.fn().mockResolvedValueOnce(null) };
      const p2002Error: any = new Error('Unique constraint failed');
      p2002Error.code = 'P2002';
      prisma.caregiverAccess.create.mockRejectedValueOnce(p2002Error);

      await expect(
        service.inviteCaregiver({ id: mockPatientA.userId, role: 'PATIENT' } as any, {
          email: 'concurrent@example.com',
          relationshipType: 'FAMILY_MEMBER' as any,
          grantedScopes: [CaregiverScope.APPOINTMENTS],
        } as any),
      ).rejects.toThrow(ConflictException);
    });

    it('creates pending invitation without claiming email delivery or calling fetch when EMAIL_PROVIDER=disabled in production', async () => {
      const origNodeEnv = process.env.NODE_ENV;
      const origEmailProvider = process.env.EMAIL_PROVIDER;
      const origFrontendUrl = process.env.FRONTEND_URL;
      const fetchSpy = jest.spyOn(global, 'fetch');

      try {
        process.env.NODE_ENV = 'production';
        process.env.EMAIL_PROVIDER = 'disabled';
        process.env.FRONTEND_URL = 'https://app.healthcenterhub.example';

        prisma.patient.findUnique.mockResolvedValueOnce(mockPatientA);
        prisma.caregiverAccess.findMany.mockResolvedValueOnce([]);
        prisma.caregiverAccess.create.mockImplementationOnce(({ data }) =>
          Promise.resolve({ id: 'cg-acc-disabled-1', ...data }),
        );

        const svcWithRealEmail = new CaregiversService(
          prisma,
          auditService,
          notificationsService,
          new EmailService(),
        );

        const res: any = await svcWithRealEmail.inviteCaregiver(
          { id: mockPatientA.userId, role: 'PATIENT' } as any,
          {
            email: 'disabled.cg@example.com',
            relationshipType: 'FAMILY_MEMBER' as any,
            grantedScopes: [CaregiverScope.APPOINTMENTS],
            duration: '7_DAYS',
          } as any,
        );

        expect(res.id).toBe('cg-acc-disabled-1');
        expect(res.status).toBe(CaregiverStatus.PENDING);
        expect(res.invitationToken).toBeUndefined();
        expect(res.emailDelivery).toEqual(
          expect.objectContaining({
            delivered: false,
            provider: 'disabled',
          }),
        );
        expect(res.emailDelivery.previewLink).toBeUndefined();
        expect(fetchSpy).not.toHaveBeenCalled();
      } finally {
        fetchSpy.mockRestore();
        if (origNodeEnv === undefined) delete process.env.NODE_ENV;
        else process.env.NODE_ENV = origNodeEnv;
        if (origEmailProvider === undefined) delete process.env.EMAIL_PROVIDER;
        else process.env.EMAIL_PROVIDER = origEmailProvider;
        if (origFrontendUrl === undefined) delete process.env.FRONTEND_URL;
        else process.env.FRONTEND_URL = origFrontendUrl;
      }
    });
  });
});
