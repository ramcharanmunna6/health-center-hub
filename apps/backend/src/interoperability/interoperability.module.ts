import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { InteroperabilityController } from './interoperability.controller';
import { InteroperabilityService } from './interoperability.service';
import { FhirModule } from './fhir/fhir.module';
import { IdentityMatcherService } from './identity/identity-matcher.service';
import { IntegrationLifecycleService } from './integrations/integration-lifecycle.service';
import { PilotCohortService } from './integrations/pilot-cohort.service';
import { SimulatedHospitalAdapter } from './adapters/simulated-hospital.adapter';
import { DemoIntegrationAdapter } from './adapters/demo.adapter';
import { FhirR4Adapter } from './adapters/fhir-r4.adapter';
import { AdapterRegistryService } from './adapters/adapter-registry.service';
import { NetworkSafetyService } from './adapters/network-safety.service';

import { PilotOnboardingService } from './integrations/pilot-onboarding.service';
import { PrePilotSyntheticTestService } from './integrations/pre-pilot-synthetic-test.service';
import { FhirCapabilityService } from './fhir/fhir-capability.service';
import { PilotMetricsService } from './integrations/pilot-metrics.service';
import { PilotFeedbackService } from './integrations/pilot-feedback.service';

/**
 * M11 / M12 Interoperability Module
 *
 * Provides the full interoperability stack including:
 * - Integration lifecycle & pilot governance (M11.1, M11.7, M12)
 * - Adapter registry & site-specific adapters (M11.1, M11.7)
 * - External identifier foundation (M11.1)
 * - Data provenance foundation (M11.1)
 * - FHIR R4 layer & validation (M11.2)
 * - External Consent & Authorization (M11.3)
 * - Patient identity matching (M11.4)
 * - FHIR Import & Export (M11.5, M11.6)
 * - Hospital Pilot & Real Integration Readiness (M11.7)
 * - Controlled Hospital Pilot Onboarding, Synthetic Tests & Operational Monitoring (M12)
 */
@Module({
  imports: [PrismaModule, AuditModule, FhirModule],
  controllers: [InteroperabilityController],
  providers: [
    InteroperabilityService,
    IntegrationLifecycleService,
    PilotCohortService,
    PilotOnboardingService,
    PrePilotSyntheticTestService,
    FhirCapabilityService,
    PilotMetricsService,
    PilotFeedbackService,
    AdapterRegistryService,
    NetworkSafetyService,
    DemoIntegrationAdapter,
    SimulatedHospitalAdapter,
    FhirR4Adapter,
    IdentityMatcherService,
  ],
  exports: [
    InteroperabilityService,
    IntegrationLifecycleService,
    PilotCohortService,
    PilotOnboardingService,
    PrePilotSyntheticTestService,
    FhirCapabilityService,
    PilotMetricsService,
    PilotFeedbackService,
    AdapterRegistryService,
    NetworkSafetyService,
    DemoIntegrationAdapter,
    SimulatedHospitalAdapter,
    FhirR4Adapter,
    FhirModule,
    IdentityMatcherService,
  ],
})
export class InteroperabilityModule {}

