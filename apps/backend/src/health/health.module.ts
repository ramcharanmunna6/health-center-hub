import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [HealthController],
  providers: [EnvironmentSafetyService],
  exports: [EnvironmentSafetyService],
})
export class HealthModule {}
