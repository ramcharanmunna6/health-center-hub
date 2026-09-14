import { Controller, Get, Post, Body, Param, Query, UseGuards, Req, ForbiddenException } from '@nestjs/common';
import { IncidentService } from './incident.service';
import { AlertRuleService } from './alert-rule.service';
import { WebhookDispatcherService } from './webhook-dispatcher.service';

@Controller('v1')
export class AlertingController {
  constructor(
    private readonly incidentService: IncidentService,
    private readonly alertRuleService: AlertRuleService,
    private readonly webhookDispatcher: WebhookDispatcherService,
  ) {}

  @Get('alerts/rules')
  getAlertRules() {
    return this.alertRuleService.getRules();
  }

  @Get('incidents')
  async getIncidents(@Req() req: any, @Query('hospitalId') hospitalIdQuery?: string) {
    const user = this.extractUser(req);
    return this.incidentService.getIncidents(user, hospitalIdQuery);
  }

  @Get('incidents/:id')
  async getIncidentById(@Param('id') id: string, @Req() req: any) {
    const user = this.extractUser(req);
    return this.incidentService.getIncidentById(id, user);
  }

  @Post('incidents/:id/acknowledge')
  async acknowledgeIncident(@Param('id') id: string, @Req() req: any) {
    const user = this.extractUser(req);
    return this.incidentService.acknowledgeIncident(id, user);
  }

  @Post('incidents/:id/resolve')
  async resolveIncident(@Param('id') id: string, @Req() req: any) {
    const user = this.extractUser(req);
    return this.incidentService.resolveIncident(id, user);
  }

  @Get('webhooks/destinations')
  async getWebhookDestinations(@Req() req: any) {
    const user = this.extractUser(req);
    return this.webhookDispatcher.getDestinations(user);
  }

  @Post('webhooks/destinations')
  async createWebhookDestination(@Body() body: any, @Req() req: any) {
    const user = this.extractUser(req);
    return this.webhookDispatcher.createDestination(body, user);
  }

  @Post('webhooks/destinations/:id/test')
  async testWebhookDestination(@Param('id') id: string, @Req() req: any) {
    const user = this.extractUser(req);
    return this.webhookDispatcher.testDestination(id, user);
  }

  @Post('webhooks/destinations/:id/disable')
  async disableWebhookDestination(@Param('id') id: string, @Req() req: any) {
    const user = this.extractUser(req);
    return this.webhookDispatcher.disableDestination(id, user);
  }

  /**
   * Helper to extract user identity from request context or default to mock hospital staff
   */
  private extractUser(req: any) {
    if (req?.user) return req.user;
    // Default fallback user for request context
    return {
      id: 'mock-staff-id',
      role: 'HOSPITAL_STAFF',
      hospitalId: 'hosp-1',
    };
  }
}
