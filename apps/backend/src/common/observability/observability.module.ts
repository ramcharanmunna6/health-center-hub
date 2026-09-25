import { Module, Global } from '@nestjs/common';
import { MetricsService } from './metrics.service';
import { ErrorReporterService } from './error-reporter.service';
import { TracerService } from './tracer.service';
import { EnvironmentSafetyService } from '../environment-safety.service';

@Global()
@Module({
  providers: [MetricsService, ErrorReporterService, TracerService, EnvironmentSafetyService],
  exports: [MetricsService, ErrorReporterService, TracerService, EnvironmentSafetyService],
})
export class ObservabilityModule {}

