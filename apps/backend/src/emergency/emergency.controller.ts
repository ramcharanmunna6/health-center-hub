import { Controller, Get, Post, Patch, Param, Body, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { EmergencyService } from './emergency.service';
import { TriggerEmergencyDto } from './dto/trigger-emergency.dto';
import { UpdateEmergencyProfileDto } from './dto/update-emergency-profile.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';

@ApiTags('Emergency Access & Health Card')
@Controller('v1')
export class EmergencyController {
  constructor(private emergencyService: EmergencyService) {}

  @Post('emergency-access')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.DOCTOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Trigger emergency access override (Requires clinical reason, logs high-priority audit)' })
  async triggerEmergencyAccess(@Request() req: any, @Body() dto: TriggerEmergencyDto) {
    return this.emergencyService.triggerEmergencyAccess(req.user, dto);
  }

  @Get('patients/me/emergency-profile')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.PATIENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get patient emergency health card profile' })
  async getMyEmergencyProfile(@Request() req: any) {
    return this.emergencyService.getMyEmergencyProfile(req.user);
  }

  @Patch('patients/me/emergency-profile')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.PATIENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update patient emergency health card details' })
  async updateEmergencyProfile(@Request() req: any, @Body() dto: UpdateEmergencyProfileDto) {
    return this.emergencyService.updateEmergencyProfile(req.user, dto);
  }

  @Get('emergency-card/:patientId')
  @ApiOperation({ summary: 'Get controlled emergency card profile for QR code scanning' })
  async getEmergencyCard(@Param('patientId') patientId: string) {
    return this.emergencyService.getEmergencyCardByPatientId(patientId);
  }
}
