import { Module } from '@nestjs/common';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { AiAuthorizationService } from './ai-authorization.service';
import { DemoAiProvider } from './providers/demo-ai.provider';
import { OpenAiProvider } from './providers/openai.provider';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { ConsentModule } from '../consent/consent.module';
import { NotificationsModule } from '../notifications/notifications.module';

import { ClinicalModule } from '../clinical/clinical.module';
import { TimelineModule } from '../timeline/timeline.module';

@Module({
  imports: [PrismaModule, AuditModule, ConsentModule, NotificationsModule, ClinicalModule, TimelineModule],
  controllers: [AiController],
  providers: [AiService, AiAuthorizationService, DemoAiProvider, OpenAiProvider],
  exports: [AiService, AiAuthorizationService],
})
export class AiModule {}
