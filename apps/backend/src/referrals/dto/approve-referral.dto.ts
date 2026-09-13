import { IsArray, IsEnum, IsString, IsOptional } from 'class-validator';
import { ConsentScope } from '../../common/enums/consent-scope.enum';

export class ApproveReferralDto {
  @IsArray()
  @IsEnum(ConsentScope, { each: true })
  approvedScopes: ConsentScope[];

  @IsString()
  @IsOptional()
  duration?: string;
}
