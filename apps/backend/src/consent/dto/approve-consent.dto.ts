import { IsArray, IsNotEmpty, IsOptional, IsString, IsDateString } from 'class-validator';

export class ApproveConsentDto {
  @IsArray()
  @IsString({ each: true })
  @IsNotEmpty()
  approvedScopes: string[];

  @IsNotEmpty()
  @IsString()
  duration: string; // CURRENT_VISIT | 1_HOUR | 24_HOURS | CUSTOM

  @IsOptional()
  @IsDateString()
  customExpiresAt?: string;
}
