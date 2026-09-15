import { Module } from '@nestjs/common';
import { MedicationSafetyService } from './medication-safety.service';
import { DuplicateTestService } from './duplicate-test.service';
import { CdsSafetyService } from './cds-safety.service';
import { ClinicalController } from './clinical.controller';
import { CdsSafetyController } from './cds-safety.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { ConsentModule } from '../consent/consent.module';
import { CaregiversModule } from '../caregivers/caregivers.module';

@Module({
  imports: [PrismaModule, AuditModule, ConsentModule, CaregiversModule],
  controllers: [ClinicalController, CdsSafetyController],
  providers: [MedicationSafetyService, DuplicateTestService, CdsSafetyService],
  exports: [MedicationSafetyService, DuplicateTestService, CdsSafetyService],
})
export class ClinicalModule {}
