import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { EnvironmentSafetyService } from '../common/environment-safety.service';

@Module({
  controllers: [HealthController],
  providers: [EnvironmentSafetyService],
  exports: [EnvironmentSafetyService],
})
export class HealthModule {}
