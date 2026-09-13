import { Injectable, NotFoundException, ConflictException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { UpdateAppointmentDto } from './dto/update-appointment.dto';
import { UserRole } from '../common/enums/user-role.enum';
import { AppointmentStatus } from '../common/enums/appointment-status.enum';

@Injectable()
export class AppointmentsService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
  ) {}

  async create(user: any, dto: CreateAppointmentDto) {
    // Determine patient ID
    let patientId: string;
    if (user.role === UserRole.PATIENT) {
      const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
      if (!patient) throw new NotFoundException('Patient record not found for user');
      patientId = patient.id;
    } else {
      throw new ForbiddenException('Only patients can initiate appointment bookings');
    }

    const appointmentDate = new Date(dto.appointmentDate);

    // Check for double booking
    const existing = await this.prisma.appointment.findFirst({
      where: {
        doctorId: dto.doctorId,
        appointmentDate,
        slotTime: dto.slotTime,
        status: { in: [AppointmentStatus.SCHEDULED, AppointmentStatus.RESCHEDULED] },
      },
    });

    if (existing) {
      throw new ConflictException('The selected doctor time slot is already booked. Please select another slot.');
    }

    const appointment = await this.prisma.appointment.create({
      data: {
        patientId,
        doctorId: dto.doctorId,
        hospitalId: dto.hospitalId,
        department: dto.department,
        appointmentDate,
        slotTime: dto.slotTime,
        reason: dto.reason || null,
        notes: dto.notes || null,
        status: AppointmentStatus.SCHEDULED,
      },
      include: {
        doctor: { include: { hospital: true } },
        patient: true,
        hospital: true,
      },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'APPOINTMENT_CREATED',
      resource: `APPOINTMENT:${appointment.id}`,
      details: `Appointment booked with Dr. ${appointment.doctor.id} at ${appointment.slotTime}`,
    });

    return appointment;
  }

  async findAllForUser(user: any) {
    if (user.role === UserRole.PATIENT) {
      const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
      if (!patient) return [];
      return this.prisma.appointment.findMany({
        where: { patientId: patient.id },
        include: {
          doctor: { select: { id: true, specialization: true, department: true } },
          hospital: { select: { id: true, name: true, code: true, address: true } },
        },
        orderBy: { appointmentDate: 'asc' },
      });
    }

    if (user.role === UserRole.DOCTOR) {
      const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
      if (!doctor) return [];
      return this.prisma.appointment.findMany({
        where: { doctorId: doctor.id },
        include: {
          patient: { select: { id: true, fullName: true, phone: true, bloodGroup: true, dateOfBirth: true } },
          hospital: { select: { id: true, name: true } },
        },
        orderBy: { appointmentDate: 'asc' },
      });
    }

    if (user.role === UserRole.HOSPITAL_STAFF || user.role === UserRole.HOSPITAL_ADMIN) {
      const staff = await this.prisma.hospitalStaff.findUnique({ where: { userId: user.id } });
      if (!staff) return [];
      return this.prisma.appointment.findMany({
        where: { hospitalId: staff.hospitalId },
        include: {
          doctor: { select: { id: true, specialization: true } },
          patient: { select: { id: true, fullName: true } },
        },
        orderBy: { appointmentDate: 'asc' },
      });
    }

    return [];
  }

  async findOne(id: string, user: any) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id },
      include: {
        patient: true,
        doctor: { include: { hospital: true } },
        hospital: true,
      },
    });

    if (!appointment) throw new NotFoundException('Appointment not found');

    // Security Check
    if (user.role === UserRole.PATIENT && appointment.patient.userId !== user.id) {
      throw new ForbiddenException('Security Violation: You are not authorized to view this appointment');
    }

    return appointment;
  }

  async updateStatus(id: string, user: any, dto: UpdateAppointmentDto) {
    const appointment = await this.findOne(id, user);

    const updated = await this.prisma.appointment.update({
      where: { id: appointment.id },
      data: {
        status: dto.status || appointment.status,
        notes: dto.notes ? `${appointment.notes || ''}\n[Update]: ${dto.notes}` : appointment.notes,
      },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'APPOINTMENT_UPDATED',
      resource: `APPOINTMENT:${id}`,
      details: `Appointment status updated to ${updated.status}`,
    });

    return updated;
  }
}
