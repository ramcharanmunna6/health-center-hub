import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { UserRole } from '../common/enums/user-role.enum';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PatientsService {
  constructor(private prisma: PrismaService) {}

  async getPatientByUserId(userId: string) {
    const patient = await this.prisma.patient.findUnique({
      where: { userId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            role: true,
            createdAt: true,
          },
        },
      },
    });

    if (!patient) {
      throw new NotFoundException('Patient record not found for this user');
    }

    return patient;
  }

  async getPatientById(patientId: string, currentUser: any) {
    const patient = await this.prisma.patient.findUnique({
      where: { id: patientId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            role: true,
          },
        },
      },
    });

    if (!patient) {
      throw new NotFoundException('Patient record not found');
    }

    // Patient isolation check
    if (currentUser.role === UserRole.PATIENT && patient.userId !== currentUser.id) {
      throw new ForbiddenException('Security Violation: You are not authorized to view another patient data');
    }

    return patient;
  }

  async updatePatientProfile(userId: string, data: any) {
    const patient = await this.prisma.patient.findUnique({ where: { userId } });
    if (!patient) {
      throw new NotFoundException('Patient record not found');
    }

    return this.prisma.patient.update({
      where: { id: patient.id },
      data: {
        fullName: data.fullName ?? patient.fullName,
        phone: data.phone ?? patient.phone,
        bloodGroup: data.bloodGroup ?? patient.bloodGroup,
        address: data.address ?? patient.address,
        emergencyContact: data.emergencyContact ?? patient.emergencyContact,
      },
    });
  }
}
