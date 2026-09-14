import { Module, Global } from '@nestjs/common';
import { MetricsService } from './metrics.service';
import { ErrorReporterService } from './error-reporter.service';
import { TracerService } from './tracer.service';

@Global()
@Module({
  providers: [MetricsService, ErrorReporterService, TracerService],
  exports: [MetricsService, ErrorReporterService, TracerService],
})
export class ObservabilityModule {}
