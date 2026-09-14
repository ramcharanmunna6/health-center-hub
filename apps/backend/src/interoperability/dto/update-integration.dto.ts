import {
  IsString,
  IsOptional,
  IsIn,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * M11.1 — Update Integration DTO
 * Partial PATCH DTO for modifying an integration's name/type/environment.
 * Status changes must go through the dedicated /status endpoint.
 */
export class UpdateIntegrationDto {
  @ApiPropertyOptional({ description: 'Updated name for this integration', example: 'Updated HIS Link' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @ApiPropertyOptional({
    description: 'Integration type (extensible)',
    enum: ['FHIR', 'HIS', 'EMR', 'OTHER'],
  })
  @IsOptional()
  @IsString()
  @IsIn(['FHIR', 'HIS', 'EMR', 'OTHER'])
  integrationType?: string;

  @ApiPropertyOptional({
    description: 'Environment classification (backend-enforced)',
    enum: ['DEMO', 'SANDBOX', 'PILOT', 'PRODUCTION'],
  })
  @IsOptional()
  @IsString()
  @IsIn(['DEMO', 'SANDBOX', 'PILOT', 'PRODUCTION'])
  environment?: string;

  @ApiPropertyOptional({ description: 'Base URL of the external system' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  baseUrl?: string;
}
