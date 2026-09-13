import { IsString, IsNotEmpty, IsArray, IsEnum, IsOptional } from 'class-validator';
import { CaregiverScope } from '../../common/enums/caregiver-scope.enum';

export class InviteCaregiverDto {
  @IsString()
  @IsNotEmpty()
  emailOrPhone: string;

  @IsString()
  @IsNotEmpty()
  relationshipType: string;

  @IsArray()
  @IsEnum(CaregiverScope, { each: true })
  grantedScopes: CaregiverScope[];

  @IsString()
  @IsOptional()
  duration?: string;

  @IsString()
  @IsOptional()
  customExpiresAt?: string;
}
