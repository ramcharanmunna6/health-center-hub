import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConsentService } from '../consent/consent.service';
import { CreatePrescriptionDto } from './dto/create-prescription.dto';
import { UserRole } from '../common/enums/user-role.enum';
import { ConsentScope } from '../common/enums/consent-scope.enum';

@Injectable()
export class PrescriptionsService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private consentService: ConsentService,
  ) {}

  async create(user: any, dto: CreatePrescriptionDto) {
    if (user.role !== UserRole.DOCTOR) {
      throw new ForbiddenException('Only authorized doctors can issue prescriptions');
    }

    const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
    if (!doctor) throw new NotFoundException('Doctor record not found');

    const patient = await this.prisma.patient.findUnique({ where: { id: dto.patientId } });
    if (!patient) throw new NotFoundException('Patient record not found');

    const prescription = await this.prisma.prescription.create({
      data: {
        patientId: patient.id,
        doctorId: doctor.id,
        hospitalId: doctor.hospitalId,
        prescriptionDate: new Date(),
        followUpDate: dto.followUpDate ? new Date(dto.followUpDate) : null,
        notes: dto.notes || null,
        medications: {
          create: dto.medications.map((m) => ({
            medicineName: m.medicineName,
            dosage: m.dosage,
            frequency: m.frequency,
            duration: m.duration,
            instructions: m.instructions || null,
          })),
        },
      },
      include: {
        medications: true,
        doctor: { select: { id: true, specialization: true, department: true } },
        hospital: { select: { id: true, name: true, code: true } },
      },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'PRESCRIPTION_CREATED',
      resource: `PRESCRIPTION:${prescription.id}`,
      details: `Prescription issued with ${prescription.medications.length} medications for Patient ${patient.id}`,
    });

    return prescription;
  }

  async findAllForUser(user: any) {
    if (user.role === UserRole.PATIENT) {
      const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
      if (!patient) return [];
      return this.prisma.prescription.findMany({
        where: { patientId: patient.id },
        include: {
          medications: true,
          doctor: { select: { id: true, specialization: true, department: true } },
          hospital: { select: { id: true, name: true, code: true } },
        },
        orderBy: { prescriptionDate: 'desc' },
      });
    }

    if (user.role === UserRole.DOCTOR) {
      const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
      if (!doctor) return [];

      const prescriptions = await this.prisma.prescription.findMany({
        where: { doctorId: doctor.id },
        include: {
          medications: true,
          patient: { select: { id: true, fullName: true, phone: true } },
        },
        orderBy: { prescriptionDate: 'desc' },
      });

      // Filter prescriptions by active consent scope
      const authorizedPrescriptions: any[] = [];
      for (const rx of prescriptions) {
        try {
          await this.consentService.authorize(user, rx.patientId, ConsentScope.PRESCRIPTIONS);
          authorizedPrescriptions.push(rx);
        } catch {
          // Exclude if consent missing/expired/revoked
        }
      }
      return authorizedPrescriptions;
    }

    throw new ForbiddenException('Access Denied: Administrative roles are prohibited from viewing patient prescriptions');
  }

  async findOne(id: string, user: any) {
    if (user.role === UserRole.HOSPITAL_STAFF || user.role === UserRole.HOSPITAL_ADMIN) {
      throw new ForbiddenException('Access Denied: Hospital staff cannot view clinical prescriptions');
    }

    const prescription = await this.prisma.prescription.findUnique({
      where: { id },
      include: {
        medications: true,
        patient: true,
        doctor: { include: { hospital: true } },
        hospital: true,
      },
    });

    if (!prescription) throw new NotFoundException('Prescription not found');

    // Authorize via Consent Engine
    await this.consentService.authorize(user, prescription.patientId, ConsentScope.PRESCRIPTIONS);

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'PRESCRIPTION_READ',
      resource: `PRESCRIPTION:${prescription.id}`,
      details: `Prescription ${prescription.id} read by ${user.role}`,
    });

    return prescription;
  }
}
