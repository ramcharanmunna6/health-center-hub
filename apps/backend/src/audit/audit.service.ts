import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface CreateAuditLogParams {
  actorId?: string;
  role: string;
  action: string;
  resource: string;
  details?: string;
}

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  async log(params: CreateAuditLogParams) {
    try {
      return await this.prisma.auditLog.create({
        data: {
          actorId: params.actorId || null,
          role: params.role,
          action: params.action,
          resource: params.resource,
          details: params.details || null,
        },
      });
    } catch (error) {
      console.error('Failed to create audit log entry:', error);
    }
  }

  async findAll(limit = 50) {
    return this.prisma.auditLog.findMany({
      take: limit,
      orderBy: { timestamp: 'desc' },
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
  }

  async findPatientAccessHistory(userId: string) {
    const patient = await this.prisma.patient.findUnique({ where: { userId } });
    if (!patient) throw new NotFoundException('Patient record not found');

    const logs = await this.prisma.auditLog.findMany({
      where: {
        OR: [
          { actorId: userId },
          { resource: { contains: patient.id } },
        ],
      },
      orderBy: { timestamp: 'desc' },
      take: 30,
      include: {
        user: {
          select: {
            email: true,
            role: true,
          },
        },
      },
    });

    return logs;
  }
}
