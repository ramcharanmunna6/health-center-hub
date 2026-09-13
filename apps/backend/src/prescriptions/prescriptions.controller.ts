import { Controller, Get, Post, Param, Body, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { PrescriptionsService } from './prescriptions.service';
import { CreatePrescriptionDto } from './dto/create-prescription.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';

@ApiTags('Prescriptions')
@Controller('v1/prescriptions')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class PrescriptionsController {
  constructor(private prescriptionsService: PrescriptionsService) {}

  @Post()
  @Roles(UserRole.DOCTOR)
  @ApiOperation({ summary: 'Issue a structured multi-medicine prescription (Doctor only)' })
  async create(@Request() req: any, @Body() dto: CreatePrescriptionDto) {
    return this.prescriptionsService.create(req.user, dto);
  }

  @Get()
  @Roles(UserRole.PATIENT, UserRole.DOCTOR)
  @ApiOperation({ summary: 'Get prescriptions for patient or prescribing doctor' })
  async findAll(@Request() req: any) {
    return this.prescriptionsService.findAllForUser(req.user);
  }

  @Get(':id')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR)
  @ApiOperation({ summary: 'Get prescription details by ID' })
  async findOne(@Param('id') id: string, @Request() req: any) {
    return this.prescriptionsService.findOne(id, req.user);
  }
}
