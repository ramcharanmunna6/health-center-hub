import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CheckInDto } from './dto/check-in.dto';
import { UpdateQueueStatusDto } from './dto/update-queue-status.dto';
import { UpdateQueuePriorityDto } from './dto/update-queue-priority.dto';
import { UserRole } from '../common/enums/user-role.enum';
import { NotificationType } from '../common/enums/notification-type.enum';

@Injectable()
export class QueuesService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private notificationsService: NotificationsService,
  ) {}

  /**
   * Patient check-in workflow.
   * Creates QueueEntry and updates Appointment status transactionally.
   */
  async checkIn(user: any, dto: CheckInDto) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: dto.appointmentId },
      include: { patient: true, doctor: true, hospital: true },
    });

    if (!appointment) {
      throw new NotFoundException('Appointment record not found');
    }

    // Role-based authorization check
    if (user.role === UserRole.PATIENT) {
      const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
      if (!patient || appointment.patientId !== patient.id) {
        throw new ForbiddenException('You can only check in for your own appointments');
      }
    } else if (user.role === UserRole.HOSPITAL_STAFF || user.role === UserRole.HOSPITAL_ADMIN) {
      const staff = await this.prisma.hospitalStaff.findUnique({ where: { userId: user.id } });
      if (!staff || appointment.hospitalId !== staff.hospitalId) {
        throw new ForbiddenException('You can only check in appointments for your own hospital');
      }
    }

    // Prevent duplicate check-in
    const existingQueue = await this.prisma.queueEntry.findUnique({
      where: { appointmentId: appointment.id },
    });

    if (existingQueue) {
      throw new ConflictException(`Appointment ${appointment.id} is already checked in with token '${existingQueue.tokenNumber}'.`);
    }

    // Generate Token Number
    const deptPrefix = (appointment.department || 'GEN').substring(0, 1).toUpperCase();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const countToday = await this.prisma.queueEntry.count({
      where: {
        hospitalId: appointment.hospitalId,
        createdAt: { gte: todayStart },
      },
    });

    const tokenNumber = `${deptPrefix}-${String(countToday + 1).padStart(3, '0')}`;

    // Calculate initial estimated wait time
    const waitingAhead = await this.prisma.queueEntry.count({
      where: {
        hospitalId: appointment.hospitalId,
        doctorId: appointment.doctorId,
        status: 'WAITING',
      },
    });

    const estimatedWaitMinutes = (waitingAhead + 1) * 15;

    // Transactional Execution
    const runInTx = this.prisma.$transaction ? (cb: any) => this.prisma.$transaction(cb) : (cb: any) => cb(this.prisma);
    const queueEntry = await runInTx(async (tx: any) => {
      await tx.appointment.update({
        where: { id: appointment.id },
        data: { status: 'CHECKED_IN' },
      });

      return tx.queueEntry.create({
        data: {
          hospitalId: appointment.hospitalId,
          doctorId: appointment.doctorId,
          appointmentId: appointment.id,
          patientId: appointment.patientId,
          tokenNumber,
          priority: dto.priority || 'NORMAL',
          status: 'WAITING',
          checkInTime: new Date(),
          estimatedWaitMinutes,
        },
        include: { appointment: true, patient: true, doctor: true },
      });
    });

    // Notify patient
    await this.notificationsService.createNotification({
      userId: appointment.patient.userId,
      title: 'Check-In Confirmed',
      message: `Your token ${tokenNumber} has been checked in. Estimated wait: ${estimatedWaitMinutes} minutes.`,
      type: NotificationType.QUEUE_UPDATE,
    });

    // Audit log
    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'QUEUE_PATIENT_CHECKED_IN',
      resource: `QUEUE_ENTRY:${queueEntry.id}`,
      details: `Token ${tokenNumber} checked in for Patient ${appointment.patientId} (Priority: ${queueEntry.priority})`,
    });

    return queueEntry;
  }

  /**
   * Get queue token for authenticated patient.
   */
  async getPatientQueueToken(user: any, appointmentId: string) {
    if (user.role !== UserRole.PATIENT) {
      throw new ForbiddenException('Only patients can query their queue token status');
    }

    const patient = await this.prisma.patient.findUnique({ where: { userId: user.id } });
    if (!patient) throw new NotFoundException('Patient profile not found');

    const queueEntry = await this.prisma.queueEntry.findUnique({
      where: { appointmentId },
      include: { appointment: true },
    });

    if (!queueEntry || queueEntry.patientId !== patient.id) {
      throw new NotFoundException('Queue token not found for this appointment');
    }

    // Calculate current people ahead dynamically
    const peopleAhead = await this.prisma.queueEntry.count({
      where: {
        hospitalId: queueEntry.hospitalId,
        doctorId: queueEntry.doctorId,
        status: 'WAITING',
        createdAt: { lt: queueEntry.createdAt },
      },
    });

    return {
      tokenNumber: queueEntry.tokenNumber,
      status: queueEntry.status,
      peopleAhead,
      estimatedWaitMinutes: (peopleAhead + 1) * 15,
      checkInTime: queueEntry.checkInTime,
      department: queueEntry.appointment.department,
    };
  }

  /**
   * Hospital staff / doctor view active queues for their hospital.
   */
  async getHospitalQueue(user: any, doctorId?: string, status?: string) {
    let hospitalId: string | null = null;

    if (user.role === UserRole.HOSPITAL_STAFF || user.role === UserRole.HOSPITAL_ADMIN) {
      const staff = await this.prisma.hospitalStaff.findUnique({ where: { userId: user.id } });
      if (staff) hospitalId = staff.hospitalId;
    } else if (user.role === UserRole.DOCTOR) {
      const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
      if (doctor) {
        hospitalId = doctor.hospitalId;
        doctorId = doctor.id; // Doctors strictly view their own queue
      }
    }

    if (!hospitalId) {
      throw new ForbiddenException('Access Denied: Unassociated hospital personnel');
    }

    const where: any = { hospitalId };
    if (doctorId) where.doctorId = doctorId;
    if (status) where.status = status;

    return this.prisma.queueEntry.findMany({
      where,
      include: {
        doctor: { select: { id: true, specialization: true } },
        patient: { select: { id: true, fullName: true, phone: true } },
        appointment: { select: { id: true, department: true, slotTime: true, reason: true } },
      },
      orderBy: [
        { priority: 'desc' },
        { checkInTime: 'asc' },
      ],
    });
  }

  /**
   * Update Queue Entry Status (e.g. WAITING -> CALLED -> IN_SERVICE -> COMPLETED).
   */
  async updateStatus(user: any, queueId: string, dto: UpdateQueueStatusDto) {
    const queueEntry = await this.prisma.queueEntry.findUnique({
      where: { id: queueId },
      include: { patient: true },
    });

    if (!queueEntry) throw new NotFoundException('Queue entry not found');

    // Hospital Isolation Guard
    if (user.role === UserRole.HOSPITAL_STAFF || user.role === UserRole.HOSPITAL_ADMIN) {
      const staff = await this.prisma.hospitalStaff.findUnique({ where: { userId: user.id } });
      if (!staff || staff.hospitalId !== queueEntry.hospitalId) {
        throw new ForbiddenException('Hospital Isolation Violation: You cannot alter queue status for another hospital');
      }
    } else if (user.role === UserRole.DOCTOR) {
      const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
      if (!doctor || doctor.id !== queueEntry.doctorId) {
        throw new ForbiddenException('Doctors can only manage their own patient queue');
      }
    } else {
      throw new ForbiddenException('Only hospital staff or doctors can update queue status');
    }

    // Invalid Transition Guard: COMPLETED -> WAITING is prohibited
    if (queueEntry.status === 'COMPLETED' && dto.status === 'WAITING') {
      throw new BadRequestException('Invalid State Transition: Cannot revert completed queue entry to waiting status');
    }

    const now = new Date();
    const updateData: any = { status: dto.status };
    if (dto.status === 'CALLED') updateData.calledTime = now;
    if (dto.status === 'IN_SERVICE') updateData.serviceStartTime = now;
    if (dto.status === 'COMPLETED') updateData.serviceEndTime = now;

    const runInTx = this.prisma.$transaction ? (cb: any) => this.prisma.$transaction(cb) : (cb: any) => cb(this.prisma);
    const updated = await runInTx(async (tx: any) => {
      const q = await tx.queueEntry.update({
        where: { id: queueId },
        data: updateData,
      });

      if (dto.status === 'COMPLETED') {
        await tx.appointment.update({
          where: { id: queueEntry.appointmentId },
          data: { status: 'COMPLETED' },
        });
      }

      return q;
    });

    // Notify patient when called
    if (dto.status === 'CALLED') {
      await this.notificationsService.createNotification({
        userId: queueEntry.patient.userId,
        title: 'Token Called',
        message: `Token ${queueEntry.tokenNumber} is now called for consultation. Please proceed to the doctor office.`,
        type: NotificationType.QUEUE_UPDATE,
      });
    }

    // Audit log
    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'QUEUE_STATUS_CHANGED',
      resource: `QUEUE_ENTRY:${queueId}`,
      details: `Queue token ${queueEntry.tokenNumber} status updated to ${dto.status}`,
    });

    return updated;
  }

  /**
   * Update Queue Priority (NORMAL | PRIORITY | EMERGENCY).
   */
  async updatePriority(user: any, queueId: string, dto: UpdateQueuePriorityDto) {
    if (user.role !== UserRole.HOSPITAL_STAFF && user.role !== UserRole.HOSPITAL_ADMIN) {
      throw new ForbiddenException('Only hospital staff or admin can assign queue priority');
    }

    const queueEntry = await this.prisma.queueEntry.findUnique({ where: { id: queueId } });
    if (!queueEntry) throw new NotFoundException('Queue entry not found');

    const staff = await this.prisma.hospitalStaff.findUnique({ where: { userId: user.id } });
    if (!staff || staff.hospitalId !== queueEntry.hospitalId) {
      throw new ForbiddenException('Hospital Isolation Violation');
    }

    const updated = await this.prisma.queueEntry.update({
      where: { id: queueId },
      data: { priority: dto.priority },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'QUEUE_PRIORITY_CHANGED',
      resource: `QUEUE_ENTRY:${queueId}`,
      details: `Priority for token ${queueEntry.tokenNumber} changed to ${dto.priority}`,
    });

    return updated;
  }
}
