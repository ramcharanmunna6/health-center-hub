import { Test, TestingModule } from '@nestjs/testing';
import { ConsentService } from './consent.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { UserRole } from '../common/enums/user-role.enum';
import { ConsentStatus } from '../common/enums/consent-status.enum';
import { ConsentScope } from '../common/enums/consent-scope.enum';
import { ForbiddenException, NotFoundException } from '@nestjs/common';

describe('ConsentService Security & Authorization', () => {
  let service: ConsentService;
  let prisma: any;
  let auditService: any;
  let notificationsService: any;

  beforeEach(async () => {
    prisma = {
      doctor: { findUnique: jest.fn() },
      patient: { findUnique: jest.fn() },
      accessRequest: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        findMany: jest.fn(),
      },
      $transaction: jest.fn().mockImplementation((cb) => typeof cb === 'function' ? cb(prisma) : Promise.all(cb)),
      consent: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        findMany: jest.fn(),
      },
    };

    auditService = { log: jest.fn().mockResolvedValue({}) };
    notificationsService = { createNotification: jest.fn().mockResolvedValue({}) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConsentService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: auditService },
        { provide: NotificationsService, useValue: notificationsService },
      ],
    }).compile();

    service = module.get<ConsentService>(ConsentService);
  });

  describe('createAccessRequest', () => {
    it('should throw ForbiddenException if user is not a doctor', async () => {
      const patientUser = { id: 'u1', role: UserRole.PATIENT };
      await expect(
        service.createAccessRequest(patientUser, {
          patientId: 'p1',
          purpose: 'General checkup',
          requestedScopes: [ConsentScope.PRESCRIPTIONS],
          duration: 'CURRENT_VISIT',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should create access request and send notification if user is a doctor', async () => {
      const doctorUser = { id: 'u-doc', role: UserRole.DOCTOR };
      prisma.doctor.findUnique.mockResolvedValue({ id: 'doc-1', hospitalId: 'hosp-1', licenseNumber: 'DOC-123' });
      prisma.patient.findUnique.mockResolvedValue({ id: 'p1', userId: 'u-patient', fullName: 'John Doe' });
      prisma.accessRequest.create.mockResolvedValue({
        id: 'req-1',
        doctorId: 'doc-1',
        hospitalId: 'hosp-1',
        patientId: 'p1',
        purpose: 'Checkup',
        requestedScopes: 'PRESCRIPTIONS',
        duration: 'CURRENT_VISIT',
        status: 'PENDING',
      });

      const result = await service.createAccessRequest(doctorUser, {
        patientId: 'p1',
        purpose: 'Checkup',
        requestedScopes: [ConsentScope.PRESCRIPTIONS],
        duration: 'CURRENT_VISIT',
      });

      expect(result.id).toBe('req-1');
      expect(notificationsService.createNotification).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'ACCESS_REQUEST_CREATED' }),
      );
    });
  });

  describe('revokeConsent', () => {
    it('should throw ForbiddenException if actor is not patient', async () => {
      const doctorUser = { id: 'u-doc', role: UserRole.DOCTOR };
      await expect(service.revokeConsent(doctorUser, 'c1')).rejects.toThrow(ForbiddenException);
    });

    it('should mark consent as REVOKED and log audit', async () => {
      const patientUser = { id: 'u-patient', role: UserRole.PATIENT };
      prisma.patient.findUnique.mockResolvedValue({ id: 'p1', userId: 'u-patient' });
      prisma.consent.findUnique.mockResolvedValue({ id: 'c1', patientId: 'p1', requestingDoctorId: 'doc-1' });
      prisma.consent.update.mockResolvedValue({ id: 'c1', status: ConsentStatus.REVOKED });

      const result = await service.revokeConsent(patientUser, 'c1');
      expect(result.status).toBe(ConsentStatus.REVOKED);
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'CONSENT_REVOKED' }),
      );
    });
  });

  describe('authorize central gatekeeper', () => {
    it('PATIENT SELF-ACCESS: allows patient to access own records', async () => {
      const patientUser = { id: 'u-patient', role: UserRole.PATIENT };
      prisma.patient.findUnique.mockResolvedValue({ id: 'p1', userId: 'u-patient' });

      const allowed = await service.authorize(patientUser, 'p1', ConsentScope.PRESCRIPTIONS);
      expect(allowed).toBe(true);
    });

    it('PATIENT CROSS-ACCESS: prevents patient from accessing another patient record', async () => {
      const patientUser = { id: 'u-patient', role: UserRole.PATIENT };
      prisma.patient.findUnique.mockResolvedValue({ id: 'p1', userId: 'u-patient' });

      await expect(service.authorize(patientUser, 'p2', ConsentScope.PRESCRIPTIONS)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('STAFF CLINICAL SCOPE BLOCKED: hospital staff blocked from clinical scopes', async () => {
      const staffUser = { id: 'u-staff', role: UserRole.HOSPITAL_STAFF };
      await expect(service.authorize(staffUser, 'p1', ConsentScope.PRESCRIPTIONS)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('DOCTOR NO CONSENT: throws ForbiddenException if no active consent exists', async () => {
      const doctorUser = { id: 'u-doc', role: UserRole.DOCTOR };
      prisma.doctor.findUnique.mockResolvedValue({ id: 'doc-1', licenseNumber: 'DOC-123' });
      prisma.consent.findFirst.mockResolvedValue(null);

      await expect(service.authorize(doctorUser, 'p1', ConsentScope.PRESCRIPTIONS)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('SCOPE ISOLATION: throws ForbiddenException if requested scope was not granted', async () => {
      const doctorUser = { id: 'u-doc', role: UserRole.DOCTOR };
      prisma.doctor.findUnique.mockResolvedValue({ id: 'doc-1', licenseNumber: 'DOC-123' });
      prisma.consent.findFirst.mockResolvedValue({
        id: 'c1',
        patientId: 'p1',
        requestingDoctorId: 'doc-1',
        grantedScopes: 'PROFILE,APPOINTMENTS',
        status: ConsentStatus.ACTIVE,
      });

      await expect(service.authorize(doctorUser, 'p1', ConsentScope.PRESCRIPTIONS)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('AUTHORIZED: returns true when active consent covers requested scope', async () => {
      const doctorUser = { id: 'u-doc', role: UserRole.DOCTOR };
      prisma.doctor.findUnique.mockResolvedValue({ id: 'doc-1', licenseNumber: 'DOC-123' });
      prisma.consent.findFirst.mockResolvedValue({
        id: 'c1',
        patientId: 'p1',
        requestingDoctorId: 'doc-1',
        grantedScopes: 'PROFILE,PRESCRIPTIONS,MEDICAL_RECORDS',
        status: ConsentStatus.ACTIVE,
      });

      const allowed = await service.authorize(doctorUser, 'p1', ConsentScope.PRESCRIPTIONS);
      expect(allowed).toBe(true);
    });
  });
});
