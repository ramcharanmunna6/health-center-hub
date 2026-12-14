import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { CaregiversService } from './caregivers.service';
import { CaregiversController } from './caregivers.controller';
import { CaregiverOnboardingController } from './caregiver-onboarding.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';
import { ObservabilityModule } from '../common/observability/observability.module';
import { resolveJwtExpiresIn, resolveJwtSecret } from '../common/env/environment.util';

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    NotificationsModule,
    AuthModule,
    ObservabilityModule,
    JwtModule.registerAsync({
      useFactory: () => ({
        secret: resolveJwtSecret(),
        signOptions: { expiresIn: resolveJwtExpiresIn() },
      }),
    }),
  ],
  controllers: [CaregiversController, CaregiverOnboardingController],
  providers: [CaregiversService],
  exports: [CaregiversService],
})
export class CaregiversModule {}
