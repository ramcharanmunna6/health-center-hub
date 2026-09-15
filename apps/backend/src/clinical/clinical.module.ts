import { Module } from '@nestjs/common';
import { MedicationSafetyService } from './medication-safety.service';
import { DuplicateTestService } from './duplicate-test.service';
import { CdsSafetyService } from './cds-safety.service';
import { ClinicalCopilotService } from './clinical-copilot.service';
import { CarePlanService } from './care-plan.service';
import { ClinicalController } from './clinical.controller';
import { CdsSafetyController } from './cds-safety.controller';
import { ClinicalCopilotController } from './clinical-copilot.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { ConsentModule } from '../consent/consent.module';
import { CaregiversModule } from '../caregivers/caregivers.module';
import { AiModule } from '../ai/ai.module';

@Module({
  imports: [PrismaModule, AuditModule, ConsentModule, CaregiversModule, AiModule],
  controllers: [ClinicalController, CdsSafetyController, ClinicalCopilotController],
  providers: [MedicationSafetyService, DuplicateTestService, CdsSafetyService, ClinicalCopilotService, CarePlanService],
  exports: [MedicationSafetyService, DuplicateTestService, CdsSafetyService, ClinicalCopilotService, CarePlanService],
})
export class ClinicalModule {}
