import { Controller, Get, Post, Patch, Body, Param, Query, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { QueuesService } from './queues.service';
import { CheckInDto } from './dto/check-in.dto';
import { UpdateQueueStatusDto } from './dto/update-queue-status.dto';
import { UpdateQueuePriorityDto } from './dto/update-queue-priority.dto';

@ApiTags('Hospital Queues & Tokens')
@Controller('v1/queues')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class QueuesController {
  constructor(private readonly queuesService: QueuesService) {}

  @Post('check-in')
  @ApiOperation({ summary: 'Check in for appointment and receive queue token' })
  async checkIn(@Request() req: any, @Body() dto: CheckInDto) {
    return this.queuesService.checkIn(req.user, dto);
  }

  @Get('token/:appointmentId')
  @ApiOperation({ summary: 'Get queue token and estimated wait time (Patient only)' })
  async getPatientToken(@Request() req: any, @Param('appointmentId') appointmentId: string) {
    return this.queuesService.getPatientQueueToken(req.user, appointmentId);
  }

  @Get()
  @ApiOperation({ summary: 'Get active queue list for hospital (Staff/Doctor)' })
  async getHospitalQueue(
    @Request() req: any,
    @Query('doctorId') doctorId?: string,
    @Query('status') status?: string,
  ) {
    return this.queuesService.getHospitalQueue(req.user, doctorId, status);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update queue entry status (CALLED, IN_SERVICE, COMPLETED)' })
  async updateStatus(@Request() req: any, @Param('id') id: string, @Body() dto: UpdateQueueStatusDto) {
    return this.queuesService.updateStatus(req.user, id, dto);
  }

  @Patch(':id/priority')
  @ApiOperation({ summary: 'Update operational queue priority (Staff/Admin only)' })
  async updatePriority(@Request() req: any, @Param('id') id: string, @Body() dto: UpdateQueuePriorityDto) {
    return this.queuesService.updatePriority(req.user, id, dto);
  }
}
