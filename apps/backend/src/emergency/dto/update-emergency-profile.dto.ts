import { IsOptional, IsString } from 'class-validator';

export class UpdateEmergencyProfileDto {
  @IsOptional()
  @IsString()
  criticalAllergies?: string;

  @IsOptional()
  @IsString()
  importantConditions?: string;

  @IsOptional()
  @IsString()
  criticalMedications?: string;

  @IsOptional()
  @IsString()
  emergencyContactName?: string;

  @IsOptional()
  @IsString()
  emergencyContactPhone?: string;
}
