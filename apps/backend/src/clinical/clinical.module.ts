import { Module } from '@nestjs/common';
import { MedicationSafetyService } from './medication-safety.service';
import { DuplicateTestService } from './duplicate-test.service';
import { ClinicalController } from './clinical.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { ConsentModule } from '../consent/consent.module';
import { CaregiversModule } from '../caregivers/caregivers.module';

@Module({
  imports: [PrismaModule, AuditModule, ConsentModule, CaregiversModule],
  controllers: [ClinicalController],
  providers: [MedicationSafetyService, DuplicateTestService],
  exports: [MedicationSafetyService, DuplicateTestService],
})
export class ClinicalModule {}
