import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { SchedulesService } from './schedules.service';
import { CreateScheduleDto } from './dto/create-schedule.dto';
import { UpdateScheduleDto } from './dto/update-schedule.dto';

@ApiTags('Doctor Schedules')
@Controller('v1/schedules')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class SchedulesController {
  constructor(private readonly schedulesService: SchedulesService) {}

  @Post()
  @ApiOperation({ summary: 'Create doctor schedule' })
  async create(@Request() req: any, @Body() dto: CreateScheduleDto) {
    return this.schedulesService.create(req.user, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get doctor schedules for hospital' })
  async findAll(
    @Request() req: any,
    @Query('doctorId') doctorId?: string,
    @Query('date') date?: string,
  ) {
    return this.schedulesService.findAllForHospital(req.user, doctorId, date);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get schedule details' })
  async findOne(@Request() req: any, @Param('id') id: string) {
    return this.schedulesService.findOne(id, req.user);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update schedule availability' })
  async update(@Request() req: any, @Param('id') id: string, @Body() dto: UpdateScheduleDto) {
    return this.schedulesService.update(id, req.user, dto);
  }
}
