import { Controller, Get, Post, Patch, Body, Param, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { DepartmentsService } from './departments.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';

@ApiTags('Hospital Departments')
@Controller('v1/departments')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class DepartmentsController {
  constructor(private readonly departmentsService: DepartmentsService) {}

  @Post()
  @ApiOperation({ summary: 'Create hospital department (Hospital Admin only)' })
  async create(@Request() req: any, @Body() dto: CreateDepartmentDto) {
    return this.departmentsService.create(req.user, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get departments for authenticated hospital' })
  async findAll(@Request() req: any) {
    return this.departmentsService.findAllForHospital(req.user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get department details' })
  async findOne(@Request() req: any, @Param('id') id: string) {
    return this.departmentsService.findOne(id, req.user);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update department details' })
  async update(@Request() req: any, @Param('id') id: string, @Body() dto: UpdateDepartmentDto) {
    return this.departmentsService.update(id, req.user, dto);
  }
}
