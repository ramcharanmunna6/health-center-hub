import { IsArray, IsEnum, IsOptional, IsString } from 'class-validator';
import { CaregiverScope } from '../../common/enums/caregiver-scope.enum';

export class UpdateCaregiverScopesDto {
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
