import { IsString, IsNotEmpty, IsOptional, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class PilotApprovalDto {
  @ApiProperty({ description: 'Integration ID to request/approve pilot for' })
  @IsString()
  @IsNotEmpty()
  integrationId: string;

  @ApiProperty({ description: 'Hospital ID owning the integration' })
  @IsString()
  @IsNotEmpty()
  hospitalId: string;

  @ApiPropertyOptional({ description: 'Optional administrative notes' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class PilotActionDto {
  @ApiProperty({ description: 'Integration ID' })
  @IsString()
  @IsNotEmpty()
  integrationId: string;

  @ApiProperty({ description: 'Hospital ID owning the integration' })
  @IsString()
  @IsNotEmpty()
  hospitalId: string;

  @ApiPropertyOptional({ description: 'Reason for action (e.g. suspension/revocation reason)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
