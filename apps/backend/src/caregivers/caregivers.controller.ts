import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  UseGuards,
  Request,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';
import { CaregiversService } from './caregivers.service';
import { InviteCaregiverDto } from './dto/invite-caregiver.dto';
import { UpdateCaregiverScopesDto } from './dto/update-caregiver-scopes.dto';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class CaregiversController {
  constructor(private readonly caregiversService: CaregiversService) {}

  // --- Patient Routes ---

  @Post('v1/caregivers/invite')
  @Roles(UserRole.PATIENT)
  async inviteCaregiver(@Request() req: any, @Body() dto: InviteCaregiverDto) {
    return this.caregiversService.inviteCaregiver(req.user, dto);
  }

  @Get('v1/caregivers')
  @Roles(UserRole.PATIENT)
  async getCaregiversForPatient(@Request() req: any) {
    return this.caregiversService.getCaregiversForPatient(req.user);
  }

  @Post('v1/caregivers/:id/revoke')
  @Roles(UserRole.PATIENT)
  async revokeAccess(@Request() req: any, @Param('id') id: string) {
    return this.caregiversService.revokeAccess(req.user, id);
  }

  @Patch('v1/caregivers/:id/scopes')
  @Roles(UserRole.PATIENT)
  async updateCaregiverScopes(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateCaregiverScopesDto,
  ) {
    return this.caregiversService.updateCaregiverScopes(req.user, id, dto);
  }

  @Get('v1/caregivers/:id/history')
  @Roles(UserRole.PATIENT)
  async getPatientAccessHistory(@Request() req: any, @Param('id') id: string) {
    return this.caregiversService.getPatientAccessHistory(req.user, id);
  }

  // --- Caregiver Invitation Management Routes ---

  @Get('v1/caregivers/invitations/pending')
  async getPendingInvitationsForCaregiver(@Request() req: any) {
    return this.caregiversService.getPendingInvitationsForCaregiver(req.user);
  }

  @Post('v1/caregivers/invitations/:id/accept')
  async acceptInvitation(@Request() req: any, @Param('id') id: string) {
    return this.caregiversService.acceptInvitation(req.user, id);
  }

  @Post('v1/caregivers/invitations/:id/decline')
  async declineInvitation(@Request() req: any, @Param('id') id: string) {
    return this.caregiversService.declineInvitation(req.user, id);
  }

  // --- Caregiver Delegated Patient Access Routes ---

  @Get('v1/caregiver/patients')
  async getCaregiverPatients(@Request() req: any) {
    return this.caregiversService.getCaregiverPatients(req.user);
  }

  @Get('v1/caregiver/patients/:patientId/appointments')
  async getPatientAppointments(@Request() req: any, @Param('patientId') patientId: string) {
    return this.caregiversService.getPatientAppointments(req.user, patientId);
  }

  @Get('v1/caregiver/patients/:patientId/prescriptions')
  async getPatientPrescriptions(@Request() req: any, @Param('patientId') patientId: string) {
    return this.caregiversService.getPatientPrescriptions(req.user, patientId);
  }

  @Get('v1/caregiver/patients/:patientId/records')
  async getPatientRecords(@Request() req: any, @Param('patientId') patientId: string) {
    return this.caregiversService.getPatientRecords(req.user, patientId);
  }

  @Get('v1/caregiver/patients/:patientId/documents')
  async getPatientDocuments(@Request() req: any, @Param('patientId') patientId: string) {
    return this.caregiversService.getPatientDocuments(req.user, patientId);
  }

  @Get('v1/caregiver/patients/:patientId/referrals')
  async getPatientReferrals(@Request() req: any, @Param('patientId') patientId: string) {
    return this.caregiversService.getPatientReferrals(req.user, patientId);
  }

  @Get('v1/caregiver/patients/:patientId/insurance')
  async getPatientInsurance(@Request() req: any, @Param('patientId') patientId: string) {
    return this.caregiversService.getPatientInsurance(req.user, patientId);
  }

  @Get('v1/caregiver/patients/:patientId/emergency')
  async getPatientEmergencyInfo(@Request() req: any, @Param('patientId') patientId: string) {
    return this.caregiversService.getPatientEmergencyInfo(req.user, patientId);
  }
}
