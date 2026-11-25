import { Controller, Get, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { OperationsService } from './operations.service';

@ApiTags('Hospital Operations Dashboard')
@Controller('v1/operations')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class OperationsController {
  constructor(private readonly operationsService: OperationsService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Get operational metrics and workload summary for hospital' })
  async getDashboardMetrics(@Request() req: any) {
    return this.operationsService.getDashboardMetrics(req.user);
  }
}
