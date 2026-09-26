import {
  Controller,
  Get,
  Post,
  Query,
  Body,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';
import { HospitalOperationsService } from './hospital-operations.service';
import {
  CapacityQueryDto,
  GenerateAiOperationalSummaryDto,
  OperationsSearchDto,
} from './dto/hospital-operations.dto';

@Controller('v1/hospital-operations')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
export class HospitalOperationsController {
  constructor(private readonly operationsService: HospitalOperationsService) {}

  @Get('overview')
  async getOverview(@Req() req: any) {
    return this.operationsService.getOverview(req.user);
  }

  @Get('departments')
  async getDepartmentMetrics(@Req() req: any) {
    return this.operationsService.getDepartmentMetrics(req.user);
  }

  @Get('queues')
  async getQueueMetrics(@Req() req: any) {
    return this.operationsService.getQueueMetrics(req.user);
  }

  @Get('capacity')
  async getAppointmentCapacity(@Req() req: any, @Query() query: CapacityQueryDto) {
    return this.operationsService.getAppointmentCapacity(req.user, query.timeWindow);
  }

  @Get('workload')
  async getWorkloadMetrics(@Req() req: any) {
    return this.operationsService.getWorkloadMetrics(req.user);
  }

  @Get('doctors')
  async getDoctorWorkloadMetrics(@Req() req: any) {
    return this.operationsService.getWorkloadMetrics(req.user);
  }

  @Get('resources')
  async getResourceMetrics(@Req() req: any) {
    return this.operationsService.getResourceMetrics(req.user);
  }

  @Get('bottlenecks')
  async detectBottlenecks(@Req() req: any) {
    return this.operationsService.detectBottlenecks(req.user);
  }

  @Get('capacity-summary')
  async getCapacitySummary(@Req() req: any) {
    return this.operationsService.getCapacitySummary(req.user);
  }

  @Get('alerts')
  async getOperationalAlerts(@Req() req: any) {
    return this.operationsService.getOperationalAlerts(req.user);
  }

  @Get('trends')
  async getOperationalTrends(@Req() req: any, @Query() query: CapacityQueryDto) {
    return this.operationsService.getOperationalTrends(req.user, query.timeWindow);
  }

  @Get('pressure-summary')
  async getPressureSummary(@Req() req: any) {
    return this.operationsService.getPressureSummary(req.user);
  }

  @Get('pressure')
  async getPressureAlias(@Req() req: any) {
    return this.operationsService.getPressureSummary(req.user);
  }

  @Post('ai-summary')
  async generateAiOperationalSummary(@Req() req: any, @Body() dto: GenerateAiOperationalSummaryDto) {
    return this.operationsService.generateAiOperationalSummary(req.user, dto.timeWindow);
  }

  @Get('search')
  async searchOperationalEntities(@Req() req: any, @Query() query: OperationsSearchDto) {
    return this.operationsService.searchOperationalEntities(req.user, query.query, query.category);
  }

  @Get('metrics')
  async getMetrics(@Req() req: any) {
    return this.operationsService.getMetrics(req.user);
  }
}
