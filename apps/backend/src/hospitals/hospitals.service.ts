import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class HospitalsService {
  constructor(private prisma: PrismaService) {}

  async findAll() {
    return this.prisma.hospital.findMany({
      where: { status: 'ACTIVE' },
      select: {
        id: true,
        name: true,
        code: true,
        address: true,
        phone: true,
        email: true,
        status: true,
        createdAt: true,
      },
    });
  }

  async findOne(id: string) {
    const hospital = await this.prisma.hospital.findUnique({
      where: { id },
      include: {
        doctors: {
          include: {
            user: {
              select: {
                email: true,
              },
            },
          },
        },
        staff: {
          select: {
            id: true,
            department: true,
            roleTitle: true,
          },
        },
      },
    });

    if (!hospital) {
      throw new NotFoundException(`Hospital with ID ${id} not found`);
    }

    return hospital;
  }

  async create(data: { name: string; code: string; address: string; phone: string; email: string }) {
    const existing = await this.prisma.hospital.findUnique({
      where: { code: data.code },
    });

    if (existing) {
      throw new ConflictException(`Hospital code ${data.code} is already registered`);
    }

    return this.prisma.hospital.create({
      data: {
        name: data.name,
        code: data.code,
        address: data.address,
        phone: data.phone,
        email: data.email,
        status: 'PENDING_VERIFICATION',
        verification: {
          create: {
            status: 'PENDING',
            notes: 'Submitted for administrative pilot onboarding review',
          },
        },
      },
      include: { verification: true },
    });
  }

  async submitVerification(hospitalId: string, notes?: string) {
    const hospital = await this.prisma.hospital.findUnique({ where: { id: hospitalId } });
    if (!hospital) throw new NotFoundException(`Hospital ${hospitalId} not found`);

    return this.prisma.hospitalVerification.upsert({
      where: { hospitalId },
      update: {
        status: 'UNDER_REVIEW',
        submittedAt: new Date(),
        notes: notes || 'Resubmitted for pilot verification review',
      },
      create: {
        hospitalId,
        status: 'PENDING',
        notes: notes || 'Submitted for administrative pilot onboarding review',
      },
    });
  }

  async reviewVerification(reviewerUserId: string, hospitalId: string, status: 'APPROVED' | 'REJECTED' | 'SUSPENDED', notes?: string) {
    const verification = await this.prisma.hospitalVerification.findUnique({ where: { hospitalId } });
    if (!verification) throw new NotFoundException(`No verification record found for Hospital ${hospitalId}`);

    const hospitalStatus = status === 'APPROVED' ? 'ACTIVE' : status === 'SUSPENDED' ? 'SUSPENDED' : 'INACTIVE';

    await this.prisma.hospital.update({
      where: { id: hospitalId },
      data: { status: hospitalStatus },
    });

    return this.prisma.hospitalVerification.update({
      where: { hospitalId },
      data: {
        status,
        reviewedAt: new Date(),
        reviewedBy: reviewerUserId,
        notes: notes || `Verification status updated to ${status}`,
      },
    });
  }

  async getVerificationStatus(hospitalId: string) {
    const verification = await this.prisma.hospitalVerification.findUnique({
      where: { hospitalId },
      include: { hospital: true },
    });

    if (!verification) {
      return {
        hospitalId,
        status: 'UNVERIFIED',
        message: 'No administrative verification record found',
      };
    }

    return verification;
  }
}
