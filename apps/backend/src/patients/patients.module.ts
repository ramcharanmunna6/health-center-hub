import { Module } from '@nestjs/common';
import { PatientsService } from './patients.service';
import { PatientsController } from './patients.controller';
import { PatientHealthIntelligenceService } from './patient-health-intelligence.service';
import { PatientHealthIntelligenceController } from './patient-health-intelligence.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { AiModule } from '../ai/ai.module';

@Module({
  imports: [PrismaModule, AuditModule, AiModule],
  controllers: [PatientsController, PatientHealthIntelligenceController],
  providers: [PatientsService, PatientHealthIntelligenceService],
  exports: [PatientsService, PatientHealthIntelligenceService],
})
export class PatientsModule {}
