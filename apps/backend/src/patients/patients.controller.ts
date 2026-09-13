import { Controller, Get, Patch, Param, Body, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { UserRole } from '../common/enums/user-role.enum';
import { PatientsService } from './patients.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@ApiTags('Patients')
@Controller('v1/patients')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class PatientsController {
  constructor(private patientsService: PatientsService) {}

  @Get('me')
  @Roles(UserRole.PATIENT)
  @ApiOperation({ summary: 'Get current authenticated patient health profile' })
  async getMyPatientProfile(@Request() req: any) {
    return this.patientsService.getPatientByUserId(req.user.id);
  }

  @Patch('me')
  @Roles(UserRole.PATIENT)
  @ApiOperation({ summary: 'Update current patient profile details' })
  async updateMyPatientProfile(@Request() req: any, @Body() body: any) {
    return this.patientsService.updatePatientProfile(req.user.id, body);
  }

  @Get(':id')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR, UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN)
  @ApiOperation({ summary: 'Get patient profile by ID (Requires valid role & authorization)' })
  async getPatientById(@Param('id') id: string, @Request() req: any) {
    return this.patientsService.getPatientById(id, req.user);
  }
}
