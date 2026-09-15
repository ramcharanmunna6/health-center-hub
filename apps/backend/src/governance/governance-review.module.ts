import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { ClinicalModule } from '../clinical/clinical.module';
import { InteroperabilityModule } from '../interoperability/interoperability.module';
import { AiModule } from '../ai/ai.module';
import { GovernanceReviewService } from './governance-review.service';
import { GovernanceReviewController } from './governance-review.controller';

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    ClinicalModule,
    InteroperabilityModule,
    AiModule,
  ],
  controllers: [GovernanceReviewController],
  providers: [GovernanceReviewService],
  exports: [GovernanceReviewService],
})
export class GovernanceReviewModule {}
