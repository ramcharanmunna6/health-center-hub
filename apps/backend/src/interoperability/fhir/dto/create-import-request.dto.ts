import { IsString, IsNotEmpty, IsOptional, IsArray } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateImportRequestDto {
  @ApiProperty({ description: 'Source hospital organization ID' })
  @IsString()
  @IsNotEmpty()
  hospitalId!: string;

  @ApiPropertyOptional({ description: 'Optional Hospital Integration ID' })
  @IsString()
  @IsOptional()
  integrationId?: string;

  @ApiProperty({ description: 'Internal Target Patient ID' })
  @IsString()
  @IsNotEmpty()
  targetPatientId!: string;

  @ApiProperty({ description: 'External Patient Identifier' })
  @IsString()
  @IsNotEmpty()
  externalPatientId!: string;

  @ApiPropertyOptional({ description: 'Purpose of use' })
  @IsString()
  @IsOptional()
  purpose?: string;

  @ApiPropertyOptional({ description: 'Requested FHIR resource types' })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  requestedResources?: string[];

  @ApiPropertyOptional({ description: 'Requested consent scopes' })
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  requestedScopes?: string[];
}

export class ExecuteImportDto {
  @ApiPropertyOptional({ description: 'Optional FHIR resource payload or bundle' })
  @IsOptional()
  payload?: any;
}
