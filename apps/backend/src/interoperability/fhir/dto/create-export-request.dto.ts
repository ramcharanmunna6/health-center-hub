import { IsString, IsNotEmpty, IsOptional, IsArray } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateExportRequestDto {
  @ApiProperty({ description: 'Target hospital organization ID' })
  @IsString()
  @IsNotEmpty()
  targetOrganizationId!: string;

  @ApiPropertyOptional({ description: 'Optional Hospital Integration ID' })
  @IsString()
  @IsOptional()
  integrationId?: string;

  @ApiProperty({ description: 'Source Patient ID' })
  @IsString()
  @IsNotEmpty()
  patientId!: string;

  @ApiPropertyOptional({ description: 'Purpose of export' })
  @IsString()
  @IsOptional()
  purpose?: string;

  @ApiPropertyOptional({ description: 'Requested FHIR export scopes (e.g., PROFILE, MEDICAL_RECORDS, LAB_REPORTS, PRESCRIPTIONS, DOCUMENTS, APPOINTMENTS)' })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  requestedScopes?: string[];

  @ApiPropertyOptional({ description: 'Requested specific FHIR resource types (e.g., Patient, Encounter, Observation, DiagnosticReport, MedicationRequest, DocumentReference, Appointment)' })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  resourceTypes?: string[];
}

export class ExecuteExportDto {
  @ApiPropertyOptional({ description: 'Optional override receipt ID for adapter testing' })
  @IsString()
  @IsOptional()
  overrideReceiptId?: string;
}
