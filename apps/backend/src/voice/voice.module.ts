import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { ConsentModule } from '../consent/consent.module';
import { CaregiversModule } from '../caregivers/caregivers.module';
import { AiModule } from '../ai/ai.module';
import { AppointmentsModule } from '../appointments/appointments.module';
import { MedicalRecordsModule } from '../medical-records/medical-records.module';
import { PrescriptionsModule } from '../prescriptions/prescriptions.module';
import { VoiceController } from './voice.controller';
import { VoiceService } from './voice.service';
import { VoiceCommandParser } from './voice-command-parser';
import { DemoSpeechProvider } from './providers/demo-speech.provider';
import { VoiceAuthorizationService } from './voice-authorization.service';

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    ConsentModule,
    CaregiversModule,
    AiModule,
    AppointmentsModule,
    MedicalRecordsModule,
    PrescriptionsModule,
  ],
  controllers: [VoiceController],
  providers: [
    VoiceService,
    VoiceCommandParser,
    DemoSpeechProvider,
    VoiceAuthorizationService,
  ],
  exports: [
    VoiceService,
    VoiceCommandParser,
    VoiceAuthorizationService,
  ],
})
export class VoiceModule {}
