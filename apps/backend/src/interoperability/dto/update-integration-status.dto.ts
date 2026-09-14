import { IsString, IsNotEmpty, IsIn, IsOptional, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * M11.1 — Update Integration Status DTO
 * Enforces controlled status transitions through class-validator.
 * Invalid transitions are caught at the service layer (lifecycle service).
 */
export class UpdateIntegrationStatusDto {
  @ApiProperty({
    description: 'Target integration status',
    enum: ['UNDER_REVIEW', 'APPROVED', 'TESTING', 'ACTIVE', 'SUSPENDED', 'REVOKED'],
    example: 'UNDER_REVIEW',
  })
  @IsString()
  @IsNotEmpty()
  @IsIn(['UNDER_REVIEW', 'APPROVED', 'TESTING', 'ACTIVE', 'SUSPENDED', 'REVOKED'])
  status: string;

  @ApiPropertyOptional({ description: 'Optional notes about this status change', maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
