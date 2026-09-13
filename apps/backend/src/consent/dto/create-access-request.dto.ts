import { IsNotEmpty, IsString, IsArray, IsEnum, IsOptional, IsDateString } from 'class-validator';

export class CreateAccessRequestDto {
  @IsNotEmpty()
  @IsString()
  patientId: string;

  @IsNotEmpty()
  @IsString()
  purpose: string;

  @IsArray()
  @IsString({ each: true })
  requestedScopes: string[];

  @IsNotEmpty()
  @IsString()
  duration: string; // CURRENT_VISIT | 1_HOUR | 24_HOURS | CUSTOM

  @IsOptional()
  @IsDateString()
  customExpiresAt?: string;
}
