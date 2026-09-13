import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateResourceDto } from './dto/create-resource.dto';
import { UpdateResourceDto } from './dto/update-resource.dto';
import { UserRole } from '../common/enums/user-role.enum';

@Injectable()
export class ResourcesService {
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

    throw new ForbiddenException('Access Denied: Unassociated hospital account');
  }

  async create(user: any, dto: CreateResourceDto) {
    if (user.role !== UserRole.HOSPITAL_ADMIN && user.role !== UserRole.HOSPITAL_STAFF) {
      throw new ForbiddenException('Only hospital staff or administrators can add resources');
    }

    const hospitalId = await this.getHospitalIdForUser(user);

    const capacity = dto.capacity !== undefined ? dto.capacity : 1;
    const availableCount = dto.availableCount !== undefined ? dto.availableCount : capacity;

    // Validation Invariant: 0 <= availableCount <= capacity
    if (availableCount < 0) {
      throw new BadRequestException('Validation Error: availableCount cannot be negative');
    }

    if (availableCount > capacity) {
      throw new BadRequestException(`Validation Error: availableCount (${availableCount}) cannot exceed total capacity (${capacity})`);
    }

    const resource = await this.prisma.hospitalResource.create({
      data: {
        hospitalId,
        departmentId: dto.departmentId || null,
        name: dto.name,
        type: dto.type || 'BED',
        status: dto.status || 'AVAILABLE',
        capacity,
        availableCount,
        description: dto.description || null,
      },
      include: { department: true },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'RESOURCE_CREATED',
      resource: `HOSPITAL_RESOURCE:${resource.id}`,
      details: `Created resource ${resource.name} (${resource.type}) with capacity ${capacity}`,
    });

    return resource;
  }

  async findAllForHospital(user: any, type?: string, status?: string) {
    const hospitalId = await this.getHospitalIdForUser(user);

    const where: any = { hospitalId };
    if (type) where.type = type;
    if (status) where.status = status;

    return this.prisma.hospitalResource.findMany({
      where,
      include: { department: true },
      orderBy: { name: 'asc' },
    });
  }

  async findOne(user: any, id: string) {
    const hospitalId = await this.getHospitalIdForUser(user);
    const resource = await this.prisma.hospitalResource.findUnique({
      where: { id },
      include: { department: true },
    });

    if (!resource || resource.hospitalId !== hospitalId) {
      throw new NotFoundException('Resource not found in your hospital');
    }

    return resource;
  }

  async update(user: any, id: string, dto: UpdateResourceDto) {
    if (user.role !== UserRole.HOSPITAL_ADMIN && user.role !== UserRole.HOSPITAL_STAFF) {
      throw new ForbiddenException('Only hospital staff or administrators can update resources');
    }

    const resource = await this.findOne(user, id);

    const targetCapacity = dto.capacity !== undefined ? dto.capacity : resource.capacity;
    const targetAvailable = dto.availableCount !== undefined ? dto.availableCount : resource.availableCount;

    // Server-side Invariant Check
    if (targetAvailable < 0) {
      throw new BadRequestException('Validation Error: availableCount cannot be negative');
    }

    if (targetAvailable > targetCapacity) {
      throw new BadRequestException(`Validation Error: availableCount (${targetAvailable}) cannot exceed capacity (${targetCapacity})`);
    }

    const updated = await this.prisma.hospitalResource.update({
      where: { id: resource.id },
      data: {
        ...(dto.name ? { name: dto.name } : {}),
        ...(dto.type ? { type: dto.type } : {}),
        ...(dto.status ? { status: dto.status } : {}),
        capacity: targetCapacity,
        availableCount: targetAvailable,
        ...(dto.description !== undefined ? { description: dto.description } : {}),
      },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'RESOURCE_STATUS_CHANGED',
      resource: `HOSPITAL_RESOURCE:${id}`,
      details: `Updated resource ${updated.name} (Status: ${updated.status}, Avail: ${targetAvailable}/${targetCapacity})`,
    });

    return updated;
  }
}
