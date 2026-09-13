import { Injectable, NotFoundException, ForbiddenException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';
import { UserRole } from '../common/enums/user-role.enum';

@Injectable()
export class DepartmentsService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
  ) {}

  /**
   * Helper: Resolves authenticated user's hospitalId.
   */
  private async getHospitalIdForUser(user: any): Promise<string> {
    if (user.role === UserRole.HOSPITAL_STAFF || user.role === UserRole.HOSPITAL_ADMIN) {
      const staff = await this.prisma.hospitalStaff.findUnique({ where: { userId: user.id } });
      if (staff) return staff.hospitalId;
    }

    if (user.role === UserRole.DOCTOR) {
      const doctor = await this.prisma.doctor.findUnique({ where: { userId: user.id } });
      if (doctor) return doctor.hospitalId;
    }

    throw new ForbiddenException('Access Denied: Only hospital personnel are associated with a hospital');
  }

  async create(user: any, dto: CreateDepartmentDto) {
    if (user.role !== UserRole.HOSPITAL_ADMIN) {
      throw new ForbiddenException('Only hospital administrators can create departments');
    }

    const hospitalId = await this.getHospitalIdForUser(user);

    // Prevent duplicate department code within same hospital
    const existing = await this.prisma.department.findUnique({
      where: {
        hospitalId_code: {
          hospitalId,
          code: dto.code.toUpperCase(),
        },
      },
    });

    if (existing) {
      throw new ConflictException(`Department code '${dto.code}' already exists in your hospital`);
    }

    const department = await this.prisma.department.create({
      data: {
        hospitalId,
        name: dto.name,
        code: dto.code.toUpperCase(),
        description: dto.description || null,
        isActive: dto.isActive !== undefined ? dto.isActive : true,
      },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'DEPARTMENT_CREATED',
      resource: `DEPARTMENT:${department.id}`,
      details: `Created department ${department.name} (${department.code})`,
    });

    return department;
  }

  async findAllForHospital(user: any) {
    const hospitalId = await this.getHospitalIdForUser(user);
    return this.prisma.department.findMany({
      where: { hospitalId },
      orderBy: { name: 'asc' },
    });
  }

  async findOne(id: string, user: any) {
    const hospitalId = await this.getHospitalIdForUser(user);
    const department = await this.prisma.department.findUnique({ where: { id } });

    if (!department || department.hospitalId !== hospitalId) {
      throw new NotFoundException('Department not found in your hospital');
    }

    return department;
  }

  async update(id: string, user: any, dto: UpdateDepartmentDto) {
    if (user.role !== UserRole.HOSPITAL_ADMIN) {
      throw new ForbiddenException('Only hospital administrators can update department configuration');
    }

    const department = await this.findOne(id, user);

    const updated = await this.prisma.department.update({
      where: { id: department.id },
      data: {
        ...(dto.name ? { name: dto.name } : {}),
        ...(dto.code ? { code: dto.code.toUpperCase() } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'DEPARTMENT_UPDATED',
      resource: `DEPARTMENT:${id}`,
      details: `Updated department ${updated.name}`,
    });

    return updated;
  }
}
