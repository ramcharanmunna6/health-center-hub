import { Controller, Get, Post, Patch, Param, Body, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AppointmentsService } from './appointments.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { UpdateAppointmentDto } from './dto/update-appointment.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';

@ApiTags('Appointments')
@Controller('v1/appointments')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AppointmentsController {
  constructor(private appointmentsService: AppointmentsService) {}

  @Post()
  @Roles(UserRole.PATIENT)
  @ApiOperation({ summary: 'Book a new appointment (Patient only)' })
  async create(@Request() req: any, @Body() dto: CreateAppointmentDto) {
    return this.appointmentsService.create(req.user, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get appointments for current authenticated role' })
  async findAll(@Request() req: any) {
    return this.appointmentsService.findAllForUser(req.user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get appointment details by ID' })
  async findOne(@Param('id') id: string, @Request() req: any) {
    return this.appointmentsService.findOne(id, req.user);
  }

  @Patch(':id')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  @ApiOperation({ summary: 'Update appointment status (Cancel / Complete / Reschedule)' })
  async updateStatus(@Param('id') id: string, @Request() req: any, @Body() dto: UpdateAppointmentDto) {
    return this.appointmentsService.updateStatus(id, req.user, dto);
  }
}
