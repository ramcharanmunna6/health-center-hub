import { Injectable, NotFoundException, ForbiddenException, BadRequestException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateScheduleDto } from './dto/create-schedule.dto';
import { UpdateScheduleDto } from './dto/update-schedule.dto';
import { UserRole } from '../common/enums/user-role.enum';

@Injectable()
export class SchedulesService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
  ) {}

  private async getHospitalIdForUser(user: any): Promise<string> {
    if (user.role === UserRole.HOSPITAL_STAFF || user.role === UserRole.HOSPITAL_ADMIN) {
      const staff = await this.prisma.hospitalStaff.findUnique({ where: { userId: user.id } });
      if (staff) return staff.hospitalId;
    }

    if (user.role === UserRole.DOCTOR) {
      const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
      if (doctor) return doctor.hospitalId;
    }

    throw new ForbiddenException('Access Denied: Only hospital personnel can manage schedules');
  }

  async create(user: any, dto: CreateScheduleDto) {
    const hospitalId = await this.getHospitalIdForUser(user);

    // Verify doctor belongs to this hospital
    const doctor = await this.prisma.doctor.findUnique({ where: { id: dto.doctorId } });
    if (!doctor || doctor.hospitalId !== hospitalId) {
      throw new ForbiddenException('Doctor does not belong to your hospital');
    }

    // Doctor role can only create schedule for themselves
    if (user.role === UserRole.DOCTOR) {
      const selfDoctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
      if (!selfDoctor || selfDoctor.id !== dto.doctorId) {
        throw new ForbiddenException('Doctors can only create schedules for themselves');
      }
    }

    // Validate time bounds
    if (dto.startTime >= dto.endTime) {
      throw new BadRequestException('startTime must be earlier than endTime');
    }

    const scheduleDate = new Date(dto.scheduleDate);

    // Check for overlapping schedule for same doctor & date
    const existing = await this.prisma.doctorSchedule.findFirst({
      where: {
        doctorId: doctor.id,
        scheduleDate,
      },
    });

    if (existing) {
      throw new ConflictException(`A schedule already exists for Dr. ${doctor.id} on ${scheduleDate.toISOString().split('T')[0]}`);
    }

    const schedule = await this.prisma.doctorSchedule.create({
      data: {
        doctorId: doctor.id,
        hospitalId,
        departmentId: dto.departmentId || null,
        scheduleDate,
        startTime: dto.startTime,
        endTime: dto.endTime,
        slotDuration: dto.slotDuration || 15,
        maxAppointments: dto.maxAppointments || 20,
        isAvailable: dto.isAvailable !== undefined ? dto.isAvailable : true,
      },
      include: {
        doctor: true,
        department: true,
      },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'DOCTOR_SCHEDULE_CREATED',
      resource: `DOCTOR_SCHEDULE:${schedule.id}`,
      details: `Created schedule for Doctor ${doctor.id} on ${scheduleDate.toISOString().split('T')[0]} (${dto.startTime}-${dto.endTime})`,
    });

    return schedule;
  }

  async findAllForHospital(user: any, doctorId?: string, date?: string) {
    const hospitalId = await this.getHospitalIdForUser(user);

    const where: any = { hospitalId };
    if (doctorId) where.doctorId = doctorId;
    if (date) where.scheduleDate = new Date(date);

    return this.prisma.doctorSchedule.findMany({
      where,
      include: {
        doctor: { select: { id: true, specialization: true, department: true, user: { select: { email: true } } } },
        department: true,
      },
      orderBy: { scheduleDate: 'asc' },
    });
  }

  async findOne(id: string, user: any) {
    const hospitalId = await this.getHospitalIdForUser(user);
    const schedule = await this.prisma.doctorSchedule.findUnique({
      where: { id },
      include: { doctor: true, department: true },
    });

    if (!schedule || schedule.hospitalId !== hospitalId) {
      throw new NotFoundException('Schedule not found in your hospital');
    }

    return schedule;
  }

  async update(id: string, user: any, dto: UpdateScheduleDto) {
    const schedule = await this.findOne(id, user);

    if (user.role === UserRole.DOCTOR) {
      const selfDoctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
      if (!selfDoctor || selfDoctor.id !== schedule.doctorId) {
        throw new ForbiddenException('Doctors can only update their own schedule');
      }
    }

    const updated = await this.prisma.doctorSchedule.update({
      where: { id: schedule.id },
      data: {
        ...(dto.startTime ? { startTime: dto.startTime } : {}),
        ...(dto.endTime ? { endTime: dto.endTime } : {}),
        ...(dto.isAvailable !== undefined ? { isAvailable: dto.isAvailable } : {}),
        ...(dto.maxAppointments !== undefined ? { maxAppointments: dto.maxAppointments } : {}),
      },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'DOCTOR_SCHEDULE_UPDATED',
      resource: `DOCTOR_SCHEDULE:${id}`,
      details: `Updated schedule for Doctor ${schedule.doctorId}`,
    });

    return updated;
  }
}
