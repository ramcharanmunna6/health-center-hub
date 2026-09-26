import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { InteroperabilityController } from './interoperability.controller';
import { InteroperabilityService } from './interoperability.service';
import { InteroperabilityExchangeController } from './interoperability-exchange.controller';
import { InteroperabilityExchangeService } from './interoperability-exchange.service';
import { FhirModule } from './fhir/fhir.module';
import { CaregiversModule } from '../caregivers/caregivers.module';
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
import { PilotExecutionReadinessService } from './integrations/pilot-execution-readiness.service';
import { FirstPatientGateService } from './integrations/first-patient-gate.service';
import { ControlledPilotActivationService } from './integrations/controlled-pilot-activation.service';
import { PilotEvaluationService } from './integrations/pilot-evaluation.service';
import { PilotDecisionService } from './integrations/pilot-decision.service';
import { PilotContinuationService } from './integrations/pilot-continuation.service';
import { PilotOperationsService } from './integrations/pilot-operations.service';
import { GovernanceReadinessService } from './integrations/governance-readiness.service';
import { GovernanceController } from './governance.controller';
import { VitalsService } from './integrations/vitals.service';
import { VitalsController } from './vitals.controller';
import { SsrfValidatorService } from '../alerting/security/ssrf-validator.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { AiModule } from '../ai/ai.module';

/**
 * M11 / M12 / M16 / M17 / M20 / M21 / M22 / M24 / M25 / M26 / M54 Interoperability & Exchange Module
 */
@Module({
  imports: [PrismaModule, AuditModule, FhirModule, AiModule, CaregiversModule],
  controllers: [InteroperabilityController, GovernanceController, VitalsController, InteroperabilityExchangeController],
  providers: [
    InteroperabilityService,
    InteroperabilityExchangeService,
    IntegrationLifecycleService,
    PilotCohortService,
    PilotOnboardingService,
    PrePilotSyntheticTestService,
    FhirCapabilityService,
    PilotMetricsService,
    PilotFeedbackService,
    PilotExecutionReadinessService,
    FirstPatientGateService,
    ControlledPilotActivationService,
    PilotEvaluationService,
    PilotDecisionService,
    PilotContinuationService,
    PilotOperationsService,
    GovernanceReadinessService,
    VitalsService,
    SsrfValidatorService,
    AdapterRegistryService,
    NetworkSafetyService,
    DemoIntegrationAdapter,
    SimulatedHospitalAdapter,
    FhirR4Adapter,
    IdentityMatcherService,
    EnvironmentSafetyService,
  ],
  exports: [
    InteroperabilityService,
    InteroperabilityExchangeService,
    IntegrationLifecycleService,
    PilotCohortService,
    PilotOnboardingService,
    PrePilotSyntheticTestService,
    FhirCapabilityService,
    PilotMetricsService,
    PilotFeedbackService,
    PilotExecutionReadinessService,
    FirstPatientGateService,
    ControlledPilotActivationService,
    PilotEvaluationService,
    PilotDecisionService,
    PilotContinuationService,
    PilotOperationsService,
    GovernanceReadinessService,
    VitalsService,
    AdapterRegistryService,
    NetworkSafetyService,
    DemoIntegrationAdapter,
    SimulatedHospitalAdapter,
    FhirR4Adapter,
    FhirModule,
    IdentityMatcherService,
    EnvironmentSafetyService,
  ],
})
export class InteroperabilityModule {}
