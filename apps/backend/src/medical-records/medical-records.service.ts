import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ConsentService } from '../consent/consent.service';
import { CreateMedicalRecordDto } from './dto/create-medical-record.dto';
import { UserRole } from '../common/enums/user-role.enum';
import { ConsentScope } from '../common/enums/consent-scope.enum';

@Injectable()
export class MedicalRecordsService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private consentService: ConsentService,
  ) {}

  async create(user: any, dto: CreateMedicalRecordDto) {
    if (user.role !== UserRole.DOCTOR) {
      throw new ForbiddenException('Only authorized doctors can create clinical medical records');
    }

    const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
    if (!doctor) throw new NotFoundException('Doctor record not found');

    const patient = await this.prisma.patient.findUnique({ where: { id: dto.patientId } });
    if (!patient) throw new NotFoundException('Patient record not found');

    const record = await this.prisma.medicalRecord.create({
      data: {
        patientId: patient.id,
        doctorId: doctor.id,
        hospitalId: doctor.hospitalId,
        type: dto.type,
        title: dto.title,
        summary: dto.summary,
        clinicalNotes: dto.clinicalNotes || null,
        recordDate: new Date(),
      },
      include: {
        doctor: { select: { id: true, specialization: true, department: true } },
        hospital: { select: { id: true, name: true } },
      },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'MEDICAL_RECORD_CREATED',
      resource: `MEDICAL_RECORD:${record.id}`,
      details: `Medical record '${record.title}' added for Patient ${patient.id}`,
    });

    return record;
  }

  async findAllForUser(user: any) {
    if (user.role === UserRole.PATIENT) {
      const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
      if (!patient) return [];
      const records = await this.prisma.medicalRecord.findMany({
        where: { patientId: patient.id },
        include: {
          doctor: { select: { id: true, specialization: true, department: true } },
          hospital: { select: { id: true, name: true } },
        },
        orderBy: { recordDate: 'desc' },
      });

      return records;
    }

    if (user.role === UserRole.DOCTOR) {
      const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
      if (!doctor) return [];
      const records = await this.prisma.medicalRecord.findMany({
        where: { doctorId: doctor.id },
        include: {
          patient: { select: { id: true, fullName: true, dateOfBirth: true, bloodGroup: true } },
        },
        orderBy: { recordDate: 'desc' },
      });

      const authorizedRecords: any[] = [];
      for (const rec of records) {
        try {
          await this.consentService.authorize(user, rec.patientId, ConsentScope.MEDICAL_RECORDS);
          authorizedRecords.push(rec);
        } catch {
          // Exclude if consent for MEDICAL_RECORDS scope missing/expired
        }
      }
      return authorizedRecords;
    }

    throw new ForbiddenException('Access Denied: Hospital Staff and Administrators do not have access to clinical medical records');
  }

  async findOne(id: string, user: any) {
    if (user.role === UserRole.HOSPITAL_STAFF || user.role === UserRole.HOSPITAL_ADMIN) {
      throw new ForbiddenException('Access Denied: Administrative roles are prohibited from viewing individual clinical records');
    }

    const record = await this.prisma.medicalRecord.findUnique({
      where: { id },
      include: {
        patient: true,
        doctor: { include: { hospital: true } },
        hospital: true,
      },
    });

    if (!record) throw new NotFoundException('Medical record not found');

    // Authorize via Consent Engine
    await this.consentService.authorize(user, record.patientId, ConsentScope.MEDICAL_RECORDS);

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'MEDICAL_RECORD_READ',
      resource: `MEDICAL_RECORD:${record.id}`,
      details: `Medical record '${record.title}' read by ${user.role}`,
    });

    return record;
  }
}
