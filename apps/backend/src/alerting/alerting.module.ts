import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { ObservabilityModule } from '../common/observability/observability.module';
import { SsrfValidatorService } from './security/ssrf-validator.service';
import { PayloadSanitizerService } from './payload-sanitizer.service';
import { AlertRuleService } from './alert-rule.service';
import { IncidentService } from './incident.service';
import { WebhookDispatcherService } from './webhook-dispatcher.service';
import { AlertingController } from './alerting.controller';
import { EnvironmentSafetyService } from '../common/environment-safety.service';

@Module({
  imports: [PrismaModule, AuditModule, ObservabilityModule],
  controllers: [AlertingController],
  providers: [
    SsrfValidatorService,
    PayloadSanitizerService,
    AlertRuleService,
    IncidentService,
    WebhookDispatcherService,
    EnvironmentSafetyService,
  ],
  exports: [
    SsrfValidatorService,
    PayloadSanitizerService,
    AlertRuleService,
    IncidentService,
    WebhookDispatcherService,
  ],
})
export class AlertingModule {}
