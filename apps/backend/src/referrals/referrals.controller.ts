import { Controller, Get, Post, Patch, Body, Param, UseGuards, Request } from '@nestjs/common';
import { ReferralsService } from './referrals.service';
import { CreateReferralDto } from './dto/create-referral.dto';
import { ApproveReferralDto } from './dto/approve-referral.dto';
import { UpdateReferralStatusDto } from './dto/update-referral-status.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('v1/referrals')
@UseGuards(JwtAuthGuard)
export class ReferralsController {
  constructor(private readonly referralsService: ReferralsService) {}

  @Post()
  async createReferral(@Request() req: any, @Body() dto: CreateReferralDto) {
    return this.referralsService.createReferral(req.user, dto);
  }

  @Get('patient')
  async getPatientReferrals(@Request() req: any) {
    return this.referralsService.getPatientReferrals(req.user);
  }

  @Get('incoming')
  async getIncomingReferrals(@Request() req: any) {
    return this.referralsService.getIncomingReferrals(req.user);
  }

  @Get('outgoing')
  async getOutgoingReferrals(@Request() req: any) {
    return this.referralsService.getOutgoingReferrals(req.user);
  }

  @Post(':id/approve')
  async approveReferral(@Request() req: any, @Param('id') id: string, @Body() dto: ApproveReferralDto) {
    return this.referralsService.approveReferral(req.user, id, dto);
  }

  @Post(':id/deny')
  async denyReferral(@Request() req: any, @Param('id') id: string) {
    return this.referralsService.denyReferral(req.user, id);
  }

  @Patch(':id/status')
  async updateStatus(@Request() req: any, @Param('id') id: string, @Body() dto: UpdateReferralStatusDto) {
    return this.referralsService.updateReferralStatus(req.user, id, dto);
  }

  @Get(':id/shared-records')
  async getSharedRecords(@Request() req: any, @Param('id') id: string) {
    return this.referralsService.getReferralSharedRecords(req.user, id);
  }
}
