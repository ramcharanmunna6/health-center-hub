import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsIn,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * M11.1 — Create Integration DTO
 * Validated input for registering a new hospital integration connection.
 * Environment and type values are enforced server-side; frontend cannot override allowed values.
 */
export class CreateIntegrationDto {
  @ApiProperty({ description: 'Human-readable name for this integration', example: 'Central City Hospital DEMO Link' })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @ApiPropertyOptional({
    description: 'Integration type (extensible)',
    enum: ['FHIR', 'HIS', 'EMR', 'OTHER'],
    default: 'OTHER',
  })
  @IsOptional()
  @IsString()
  @IsIn(['FHIR', 'HIS', 'EMR', 'OTHER'])
  integrationType?: string;

  /**
   * Environment is enforced on the backend.
   * Frontend cannot promote to non-DEMO environments arbitrarily.
   */
  @ApiPropertyOptional({
    description: 'Integration environment classification (backend-enforced)',
    enum: ['DEMO', 'SANDBOX', 'PILOT', 'PRODUCTION'],
    default: 'DEMO',
  })
  @IsOptional()
  @IsString()
  @IsIn(['DEMO', 'SANDBOX', 'PILOT', 'PRODUCTION'])
  environment?: string;

  @ApiPropertyOptional({
    description: 'Adapter type for integration',
    enum: ['DEMO', 'FHIR_R4', 'SIMULATED', 'CUSTOM_HIS'],
    default: 'DEMO',
  })
  @IsOptional()
  @IsString()
  @IsIn(['DEMO', 'FHIR_R4', 'SIMULATED', 'CUSTOM_HIS'])
  adapterType?: string;

  @ApiPropertyOptional({ description: 'Base URL of the external system (optional, not used for DEMO)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  baseUrl?: string;
}
