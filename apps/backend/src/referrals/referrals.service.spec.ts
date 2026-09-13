import { Test, TestingModule } from '@nestjs/testing';
import { ReferralsService } from './referrals.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ConsentService } from '../consent/consent.service';
import { UserRole } from '../common/enums/user-role.enum';
import { ReferralStatus } from '../common/enums/referral-status.enum';
import { ConsentScope } from '../common/enums/consent-scope.enum';
import { ForbiddenException, NotFoundException } from '@nestjs/common';

describe('ReferralsService Inter-Hospital Security & Authorization', () => {
  let service: ReferralsService;
  let prisma: any;
  let auditService: any;
  let notificationsService: any;
  let consentService: any;

  beforeEach(async () => {
    prisma = {
      doctor: { findUnique: jest.fn() },
      patient: { findUnique: jest.fn() },
      hospital: { findUnique: jest.fn() },
      hospitalStaff: { findUnique: jest.fn() },
      referral: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        findMany: jest.fn(),
      },
      $transaction: jest.fn().mockImplementation((cb) => typeof cb === 'function' ? cb(prisma) : Promise.all(cb)),
      consent: { create: jest.fn() },
      medicalRecord: { findMany: jest.fn() },
      prescription: { findMany: jest.fn() },
      document: { findMany: jest.fn() },
    };

    auditService = { log: jest.fn().mockResolvedValue({}) };
    notificationsService = { createNotification: jest.fn().mockResolvedValue({}) };
    consentService = { authorize: jest.fn().mockResolvedValue(true) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReferralsService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: auditService },
        { provide: NotificationsService, useValue: notificationsService },
        { provide: ConsentService, useValue: consentService },
      ],
    }).compile();

    service = module.get<ReferralsService>(ReferralsService);
  });

  describe('createReferral', () => {
    it('ROLE ENFORCEMENT: Patient cannot create a referral', async () => {
      const patientUser = { id: 'u-pat', role: UserRole.PATIENT };
      await expect(
        service.createReferral(patientUser, {
          patientId: 'p1',
          receivingHospitalId: 'hosp-b',
          receivingDepartment: 'Neurology',
          clinicalReason: 'Neurology consult',
          requestedScopes: [ConsentScope.MEDICAL_RECORDS],
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('SUCCESSFUL CREATION: Doctor creates referral with status PENDING_PATIENT_APPROVAL and notifies patient', async () => {
      const doctorUser = { id: 'u-doc', role: UserRole.DOCTOR };
      prisma.doctor.findUnique.mockResolvedValue({ id: 'doc-1', hospitalId: 'hosp-a', hospital: { name: 'Hospital A' }, licenseNumber: 'MD-100' });
      prisma.patient.findUnique.mockResolvedValue({ id: 'p1', userId: 'u-pat', fullName: 'John Doe' });
      prisma.hospital.findUnique.mockResolvedValue({ id: 'hosp-b', name: 'Hospital B' });

      prisma.referral.create.mockResolvedValue({
        id: 'ref-1',
        patientId: 'p1',
        referringDoctorId: 'doc-1',
        sendingHospitalId: 'hosp-a',
        receivingHospitalId: 'hosp-b',
        receivingDepartment: 'Neurology',
        status: ReferralStatus.PENDING_PATIENT_APPROVAL,
      });

      const result = await service.createReferral(doctorUser, {
        patientId: 'p1',
        receivingHospitalId: 'hosp-b',
        receivingDepartment: 'Neurology',
        clinicalReason: 'Cardiovascular workup',
        requestedScopes: [ConsentScope.PRESCRIPTIONS, ConsentScope.MEDICAL_RECORDS],
      });

      expect(result.status).toBe(ReferralStatus.PENDING_PATIENT_APPROVAL);
      expect(notificationsService.createNotification).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'REFERRAL_CREATED' }),
      );
    });
  });

  describe('approveReferral', () => {
    it('PATIENT ONLY: Doctor cannot approve referral on behalf of patient', async () => {
      const doctorUser = { id: 'u-doc', role: UserRole.DOCTOR };
      await expect(
        service.approveReferral(doctorUser, 'ref-1', {
          approvedScopes: [ConsentScope.PRESCRIPTIONS],
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('APPROVAL & CONSENT GRANT: Patient approves referral and generates consent grant for Hospital B', async () => {
      const patientUser = { id: 'u-pat', role: UserRole.PATIENT };
      prisma.patient.findUnique.mockResolvedValue({ id: 'p1', userId: 'u-pat', fullName: 'Eleanor Vance' });
      prisma.referral.findUnique.mockResolvedValue({
        id: 'ref-1',
        patientId: 'p1',
        sendingHospitalId: 'hosp-a',
        receivingHospitalId: 'hosp-b',
        receivingDoctorId: 'doc-b',
        receivingDepartment: 'Neurology',
        clinicalReason: 'Specialized MRI',
        status: ReferralStatus.PENDING_PATIENT_APPROVAL,
        receivingHospital: { name: 'St. Jude Memorial Hospital' },
        referringDoctor: { userId: 'u-doc-a' },
        receivingDoctor: { userId: 'u-doc-b' },
      });

      prisma.referral.update.mockResolvedValue({
        id: 'ref-1',
        status: ReferralStatus.APPROVED,
        approvedScopes: 'PRESCRIPTIONS,MEDICAL_RECORDS',
      });

      const result = await service.approveReferral(patientUser, 'ref-1', {
        approvedScopes: [ConsentScope.PRESCRIPTIONS, ConsentScope.MEDICAL_RECORDS],
      });

      expect(result.status).toBe(ReferralStatus.APPROVED);
      expect(prisma.consent.create).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'REFERRAL_APPROVED_BY_PATIENT' }),
      );
    });
  });

  describe('getReferralSharedRecords', () => {
    it('PATIENT AUTHORIZATION GATE: Throws ForbiddenException if referral is still pending patient approval', async () => {
      const receivingDoctorUser = { id: 'u-doc-b', role: UserRole.DOCTOR };
      prisma.referral.findUnique.mockResolvedValue({
        id: 'ref-1',
        patientId: 'p1',
        status: ReferralStatus.PENDING_PATIENT_APPROVAL,
      });

      await expect(service.getReferralSharedRecords(receivingDoctorUser, 'ref-1')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('SCOPE ISOLATION: Returns ONLY records for patient-approved scopes', async () => {
      const receivingDoctorUser = { id: 'u-doc-b', role: UserRole.DOCTOR };
      prisma.referral.findUnique.mockResolvedValue({
        id: 'ref-1',
        patientId: 'p1',
        status: ReferralStatus.APPROVED,
        approvedScopes: 'PRESCRIPTIONS', // ONLY PRESCRIPTIONS APPROVED (MEDICAL_RECORDS OMITTED)
        patient: { id: 'p1', fullName: 'Eleanor Vance' },
        sendingHospital: { name: 'Hospital A' },
        referringDoctor: { licenseNumber: 'MD-1' },
      });

      prisma.prescription.findMany.mockResolvedValue([
        { id: 'rx-1', medications: [{ medicineName: 'Atorvastatin' }] },
      ]);

      const shared = await service.getReferralSharedRecords(receivingDoctorUser, 'ref-1');

      expect(shared.prescriptions.length).toBe(1);
      expect(shared.medicalRecords.length).toBe(0); // Scope isolation verified!
      expect(shared.documents.length).toBe(0);
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'REFERRAL_RECORDS_VIEWED' }),
      );
    });
  });
});
