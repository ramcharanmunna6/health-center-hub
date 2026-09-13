import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UserRole } from '../common/enums/user-role.enum';

@Injectable()
export class OperationsService {
  constructor(private prisma: PrismaService) {}

  private async getHospitalIdForUser(user: any): Promise<string> {
    if (user.role === UserRole.HOSPITAL_STAFF || user.role === UserRole.HOSPITAL_ADMIN) {
      const staff = await this.prisma.hospitalStaff.findUnique({ where: { userId: user.id } });
      if (staff) return staff.hospitalId;
    }

    if (user.role === UserRole.DOCTOR) {
      const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
      if (doctor) return doctor.hospitalId;
    }

    throw new ForbiddenException('Access Denied: Operational metrics are restricted to hospital personnel');
  }

  /**
   * Aggregates real-time hospital operational metrics.
   */
  async getDashboardMetrics(user: any) {
    const hospitalId = await this.getHospitalIdForUser(user);

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    // 1. Today's Appointments Count
    const totalAppointmentsToday = await this.prisma.appointment.count({
      where: {
        hospitalId,
        createdAt: { gte: todayStart },
      },
    });

    // 2. Queue Status Breakdown
    const checkedInCount = await this.prisma.queueEntry.count({
      where: { hospitalId, createdAt: { gte: todayStart } },
    });

    const waitingCount = await this.prisma.queueEntry.count({
      where: { hospitalId, status: 'WAITING' },
    });

    const inConsultationCount = await this.prisma.queueEntry.count({
      where: { hospitalId, status: 'IN_SERVICE' },
    });

    const completedCount = await this.prisma.queueEntry.count({
      where: { hospitalId, status: 'COMPLETED', createdAt: { gte: todayStart } },
    });

    // 3. Average Wait Time Calculation
    const waitingEntries = await this.prisma.queueEntry.findMany({
      where: { hospitalId, status: 'WAITING' },
      select: { estimatedWaitMinutes: true },
    });

    const avgWaitMinutes =
      waitingEntries.length > 0
        ? Math.round(waitingEntries.reduce((acc, curr) => acc + curr.estimatedWaitMinutes, 0) / waitingEntries.length)
        : 15;

    // 4. Department Workload Summary
    const departments = await this.prisma.department.findMany({
      where: { hospitalId, isActive: true },
    });

    const departmentWorkload = await Promise.all(
      departments.map(async (dept) => {
        const deptWaiting = await this.prisma.queueEntry.count({
          where: { hospitalId, departmentId: dept.id, status: 'WAITING' },
        });

        return {
          departmentId: dept.id,
          departmentName: dept.name,
          departmentCode: dept.code,
          waitingCount: deptWaiting,
          estimatedDelayMinutes: (deptWaiting + 1) * 15,
        };
      }),
    );

    // 5. Resource & Bed Occupancy Metrics
    const bedResources = await this.prisma.hospitalResource.findMany({
      where: { hospitalId, type: 'BED' },
    });

    let totalBeds = 0;
    let availableBeds = 0;

    bedResources.forEach((res) => {
      totalBeds += res.capacity;
      availableBeds += res.availableCount;
    });

    const occupiedBeds = totalBeds - availableBeds;
    const bedOccupancyRate = totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0;

    return {
      hospitalId,
      todayMetrics: {
        totalAppointmentsToday,
        checkedInCount,
        waitingCount,
        inConsultationCount,
        completedCount,
        avgWaitMinutes,
      },
      departmentWorkload,
      resourceMetrics: {
        totalBeds,
        availableBeds,
        occupiedBeds,
        bedOccupancyRate,
      },
    };
  }
}
