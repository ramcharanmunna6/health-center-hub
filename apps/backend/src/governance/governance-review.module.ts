import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { ClinicalModule } from '../clinical/clinical.module';
import { InteroperabilityModule } from '../interoperability/interoperability.module';
import { AiModule } from '../ai/ai.module';
import { GovernanceReviewService } from './governance-review.service';
import { GovernanceReviewController } from './governance-review.controller';
import { GovernanceDecisionIntegrityService } from './governance-decision-integrity.service';
import { GovernanceDecisionIntegrityController } from './governance-decision-integrity.controller';
import { EnvironmentSafetyService } from '../common/environment-safety.service';

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    ClinicalModule,
    InteroperabilityModule,
    AiModule,
  ],
  controllers: [
    GovernanceReviewController,
    GovernanceDecisionIntegrityController,
  ],
  providers: [
    GovernanceReviewService,
    GovernanceDecisionIntegrityService,
    EnvironmentSafetyService,
  ],
  exports: [
    GovernanceReviewService,
    GovernanceDecisionIntegrityService,
  ],
})
export class GovernanceReviewModule {}
