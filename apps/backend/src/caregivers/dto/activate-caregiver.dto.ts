import { IsString, IsNotEmpty, IsOptional, MinLength, Matches } from 'class-validator';

export class ValidateCaregiverTokenDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/^[a-f0-9]{64}$/, { message: 'Invalid invitation token format.' })
  token: string;
}

export class ActivateCaregiverDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/^[a-f0-9]{64}$/, { message: 'Invalid invitation token format.' })
  token: string;

  @IsString()
  @IsOptional()
  fullName?: string;

  @IsString()
  @IsOptional()
  @MinLength(8, { message: 'Password must be at least 8 characters long' })
  password?: string;
}
