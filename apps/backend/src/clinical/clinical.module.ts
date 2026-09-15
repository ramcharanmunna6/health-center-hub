import { Module } from '@nestjs/common';
import { MedicationSafetyService } from './medication-safety.service';
import { DuplicateTestService } from './duplicate-test.service';
import { CdsSafetyService } from './cds-safety.service';
import { ClinicalCopilotService } from './clinical-copilot.service';
import { CarePlanService } from './care-plan.service';
import { QualityMetricsService } from './quality-metrics.service';
import { ClinicalRiskService } from './clinical-risk.service';
import { SafetyRemediationService } from './safety-remediation.service';
import { AuditVerificationService } from './audit-verification.service';
import { ClinicalController } from './clinical.controller';
import { CdsSafetyController } from './cds-safety.controller';
import { ClinicalCopilotController } from './clinical-copilot.controller';
import { QualityMetricsController } from './quality-metrics.controller';
import { ClinicalRiskController } from './clinical-risk.controller';
import { SafetyRemediationController } from './safety-remediation.controller';
import { AuditVerificationController } from './audit-verification.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { ConsentModule } from '../consent/consent.module';
import { CaregiversModule } from '../caregivers/caregivers.module';
import { AiModule } from '../ai/ai.module';

@Module({
  imports: [PrismaModule, AuditModule, ConsentModule, CaregiversModule, AiModule],
  controllers: [
    ClinicalController,
    CdsSafetyController,
    ClinicalCopilotController,
    QualityMetricsController,
    ClinicalRiskController,
    SafetyRemediationController,
    AuditVerificationController,
  ],
  providers: [
    MedicationSafetyService,
    DuplicateTestService,
    CdsSafetyService,
    ClinicalCopilotService,
    CarePlanService,
    QualityMetricsService,
    ClinicalRiskService,
    SafetyRemediationService,
    AuditVerificationService,
  ],
  exports: [
    MedicationSafetyService,
    DuplicateTestService,
    CdsSafetyService,
    ClinicalCopilotService,
    CarePlanService,
    QualityMetricsService,
    ClinicalRiskService,
    SafetyRemediationService,
    AuditVerificationService,
  ],
})
export class ClinicalModule {}
