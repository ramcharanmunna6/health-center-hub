import { IsString, IsNotEmpty, IsOptional, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class PilotCohortEnrollDto {
  @ApiProperty({ description: 'Hospital ID conducting the pilot' })
  @IsString()
  @IsNotEmpty()
  hospitalId: string;

  @ApiProperty({ description: 'Patient ID to enroll' })
  @IsString()
  @IsNotEmpty()
  patientId: string;

  @ApiPropertyOptional({ description: 'Enrollment notes or rationale' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class PilotCohortWithdrawDto {
  @ApiProperty({ description: 'Hospital ID conducting the pilot' })
  @IsString()
  @IsNotEmpty()
  hospitalId: string;

  @ApiProperty({ description: 'Patient ID to withdraw' })
  @IsString()
  @IsNotEmpty()
  patientId: string;

  @ApiPropertyOptional({ description: 'Withdrawal notes or rationale' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
