import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { IncidentService } from './incident.service';
import { AlertRuleService } from './alert-rule.service';
import { WebhookDispatcherService } from './webhook-dispatcher.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../common/enums/user-role.enum';

@Controller('v1')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AlertingController {
  constructor(
    private readonly incidentService: IncidentService,
    private readonly alertRuleService: AlertRuleService,
    private readonly webhookDispatcher: WebhookDispatcherService,
  ) {}

  @Get('alerts/rules')
  @Roles(UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  getAlertRules() {
    return this.alertRuleService.getRules();
  }

  @Get('incidents')
  @Roles(UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  async getIncidents(@Req() req: any, @Query('hospitalId') hospitalIdQuery?: string) {
    const user = this.extractUser(req);
    return this.incidentService.getIncidents(user, hospitalIdQuery);
  }

  @Get('incidents/:id')
  @Roles(UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  async getIncidentById(@Param('id') id: string, @Req() req: any) {
    const user = this.extractUser(req);
    return this.incidentService.getIncidentById(id, user);
  }

  @Post('incidents/:id/acknowledge')
  @Roles(UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  async acknowledgeIncident(@Param('id') id: string, @Req() req: any) {
    const user = this.extractUser(req);
    return this.incidentService.acknowledgeIncident(id, user);
  }

  @Post('incidents/:id/resolve')
  @Roles(UserRole.HOSPITAL_STAFF, UserRole.HOSPITAL_ADMIN, UserRole.DOCTOR)
  async resolveIncident(@Param('id') id: string, @Req() req: any) {
    const user = this.extractUser(req);
    return this.incidentService.resolveIncident(id, user);
  }

  @Get('webhooks/destinations')
  @Roles(UserRole.HOSPITAL_ADMIN, UserRole.HOSPITAL_STAFF)
  async getWebhookDestinations(@Req() req: any) {
    const user = this.extractUser(req);
    return this.webhookDispatcher.getDestinations(user);
  }

  @Post('webhooks/destinations')
  @Roles(UserRole.HOSPITAL_ADMIN)
  async createWebhookDestination(@Body() body: any, @Req() req: any) {
    const user = this.extractUser(req);
    return this.webhookDispatcher.createDestination(body, user);
  }

  @Post('webhooks/destinations/:id/test')
  @Roles(UserRole.HOSPITAL_ADMIN)
  async testWebhookDestination(@Param('id') id: string, @Req() req: any) {
    const user = this.extractUser(req);
    return this.webhookDispatcher.testDestination(id, user);
  }

  @Post('webhooks/destinations/:id/disable')
  @Roles(UserRole.HOSPITAL_ADMIN)
  async disableWebhookDestination(@Param('id') id: string, @Req() req: any) {
    const user = this.extractUser(req);
    return this.webhookDispatcher.disableDestination(id, user);
  }

  /**
   * Extract verified authenticated user identity and bound hospital ownership.
   */
  private extractUser(req: any): { id: string; role: string; hospitalId?: string } {
    const u = req?.user;
    if (!u || typeof u.id !== 'string' || !u.id.trim() || typeof u.role !== 'string' || !u.role.trim()) {
      throw new UnauthorizedException('Authenticated user identity is required for alerting operations.');
    }
    return {
      id: u.id,
      role: u.role,
      hospitalId: u.doctor?.hospitalId || u.staff?.hospitalId || u.hospitalId,
    };
  }
}
