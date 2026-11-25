import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ProductionExceptionFilter } from './common/filters/production-exception.filter';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { PatientsModule } from './patients/patients.module';
import { HospitalsModule } from './hospitals/hospitals.module';
import { DoctorsModule } from './doctors/doctors.module';
import { AuditModule } from './audit/audit.module';
import { AppointmentsModule } from './appointments/appointments.module';
import { MedicalRecordsModule } from './medical-records/medical-records.module';
import { DocumentsModule } from './documents/documents.module';
import { PrescriptionsModule } from './prescriptions/prescriptions.module';
import { ConsentModule } from './consent/consent.module';
import { EmergencyModule } from './emergency/emergency.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ReferralsModule } from './referrals/referrals.module';
import { AiModule } from './ai/ai.module';
import { CaregiversModule } from './caregivers/caregivers.module';
import { VoiceModule } from './voice/voice.module';
import { DepartmentsModule } from './departments/departments.module';
import { SchedulesModule } from './schedules/schedules.module';
import { QueuesModule } from './queues/queues.module';
import { ResourcesModule } from './resources/resources.module';
import { OperationsModule } from './operations/operations.module';
import { TimelineModule } from './timeline/timeline.module';
import { ClinicalModule } from './clinical/clinical.module';
import { HealthModule } from './health/health.module';
import { InteroperabilityModule } from './interoperability/interoperability.module';
import { GovernanceReviewModule } from './governance/governance-review.module';
import { ObservabilityModule } from './common/observability/observability.module';
import { AlertingModule } from './alerting/alerting.module';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { SafeLoggerMiddleware } from './common/middleware/safe-logger.middleware';
import { SecurityHeadersMiddleware } from './common/middleware/security-headers.middleware';

@Module({
  imports: [
    ObservabilityModule,
    AlertingModule,
    PrismaModule,
    AuditModule,
    AuthModule,
    PatientsModule,
    HospitalsModule,
    DoctorsModule,
    AppointmentsModule,
    MedicalRecordsModule,
    DocumentsModule,
    PrescriptionsModule,
    ConsentModule,
    EmergencyModule,
    NotificationsModule,
    ReferralsModule,
    AiModule,
    CaregiversModule,
    VoiceModule,
    DepartmentsModule,
    SchedulesModule,
    QueuesModule,
    ResourcesModule,
    OperationsModule,
    TimelineModule,
    ClinicalModule,
    HealthModule,
    InteroperabilityModule,
    GovernanceReviewModule,
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: ProductionExceptionFilter,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware, SafeLoggerMiddleware, SecurityHeadersMiddleware).forRoutes('*');
  }
}
