import { Controller, Get, Post, Param, Body, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ConsentService } from './consent.service';
import { CreateAccessRequestDto } from './dto/create-access-request.dto';
import { ApproveConsentDto } from './dto/approve-consent.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';

@ApiTags('Consent Management')
@Controller('v1')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class ConsentController {
  constructor(private consentService: ConsentService) {}

  @Post('access-requests')
  @Roles(UserRole.DOCTOR)
  @ApiOperation({ summary: 'Request granular access to patient health records (Doctor only)' })
  async createAccessRequest(@Request() req: any, @Body() dto: CreateAccessRequestDto) {
    return this.consentService.createAccessRequest(req.user, dto);
  }

  @Get('access-requests')
  @Roles(UserRole.PATIENT, UserRole.DOCTOR)
  @ApiOperation({ summary: 'List pending access requests for patient or submitted requests by doctor' })
  async getAccessRequests(@Request() req: any) {
    return this.consentService.findRequestsForUser(req.user);
  }

  @Post('access-requests/:id/approve')
  @Roles(UserRole.PATIENT)
  @ApiOperation({ summary: 'Approve access request with specific approved scopes & duration (Patient only)' })
  async approveAccessRequest(@Param('id') id: string, @Request() req: any, @Body() dto: ApproveConsentDto) {
    return this.consentService.approveAccessRequest(req.user, id, dto);
  }

  @Post('access-requests/:id/deny')
  @Roles(UserRole.PATIENT)
  @ApiOperation({ summary: 'Deny access request (Patient only)' })
  async denyAccessRequest(@Param('id') id: string, @Request() req: any) {
    return this.consentService.denyAccessRequest(req.user, id);
  }

  @Get('consents')
  @Roles(UserRole.PATIENT)
  @ApiOperation({ summary: 'List active and historical consent grants (Patient only)' })
  async getConsents(@Request() req: any) {
    return this.consentService.findConsentsForUser(req.user);
  }

  @Post('consents/:id/revoke')
  @Roles(UserRole.PATIENT)
  @ApiOperation({ summary: 'Immediately revoke active consent grant (Patient only)' })
  async revokeConsent(@Param('id') id: string, @Request() req: any) {
    return this.consentService.revokeConsent(req.user, id);
  }
}
