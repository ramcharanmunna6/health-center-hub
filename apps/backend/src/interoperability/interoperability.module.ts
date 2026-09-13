import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { InteroperabilityController } from './interoperability.controller';
import { InteroperabilityService } from './interoperability.service';
import { FhirResourceMapper } from './fhir/fhir-resource.mapper';
import { FhirValidatorService } from './fhir/fhir-validator.service';
import { FhirImportService } from './fhir/fhir-import.service';
import { FhirExportService } from './fhir/fhir-export.service';
import { IdentityMatcherService } from './identity/identity-matcher.service';
import { IntegrationLifecycleService } from './integrations/integration-lifecycle.service';
import { SimulatedHospitalAdapter } from './adapters/simulated-hospital.adapter';

@Module({
  imports: [PrismaModule, AuditModule],
  controllers: [InteroperabilityController],
  providers: [
    InteroperabilityService,
    FhirResourceMapper,
    FhirValidatorService,
    FhirImportService,
    FhirExportService,
    IdentityMatcherService,
    IntegrationLifecycleService,
    SimulatedHospitalAdapter,
  ],
  exports: [
    InteroperabilityService,
    FhirResourceMapper,
    FhirValidatorService,
    FhirImportService,
    FhirExportService,
    IdentityMatcherService,
    IntegrationLifecycleService,
    SimulatedHospitalAdapter,
  ],
})
export class InteroperabilityModule {}
