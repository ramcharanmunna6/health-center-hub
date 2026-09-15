import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AuditModule } from '../../audit/audit.module';
import { FhirVersionService } from './fhir-version.service';
import { FhirResourceTypeRegistry } from './fhir-resource-type.registry';
import { FhirReferenceBuilder } from './references/fhir-reference.builder';
import { FhirIdentifierBuilder } from './identifiers/fhir-identifier.builder';
import { FhirResourceMapper } from './fhir-resource.mapper';
import { FhirValidatorService } from './fhir-validator.service';
import { FhirImportService } from './fhir-import.service';
import { FhirExportService } from './fhir-export.service';
import { DemoFhirImportAdapter } from '../adapters/fhir-import.adapter';
import { DemoFhirExportAdapter } from '../adapters/fhir-export.adapter';
import { IdentityMatcherService } from '../identity/identity-matcher.service';

/**
 * Dedicated FHIR Module for Health Center Hub Interoperability
 */
@Module({
  imports: [PrismaModule, AuditModule],
  providers: [
    FhirVersionService,
    FhirResourceTypeRegistry,
    FhirReferenceBuilder,
    FhirIdentifierBuilder,
    FhirResourceMapper,
    FhirValidatorService,
    FhirImportService,
    FhirExportService,
    DemoFhirImportAdapter,
    DemoFhirExportAdapter,
    IdentityMatcherService,
  ],
  exports: [
    FhirVersionService,
    FhirResourceTypeRegistry,
    FhirReferenceBuilder,
    FhirIdentifierBuilder,
    FhirResourceMapper,
    FhirValidatorService,
    FhirImportService,
    FhirExportService,
    DemoFhirImportAdapter,
    DemoFhirExportAdapter,
    IdentityMatcherService,
  ],
})
export class FhirModule {}
