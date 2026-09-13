import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ReferralStatus } from '../../common/enums/referral-status.enum';

export class UpdateReferralStatusDto {
  @IsEnum(ReferralStatus)
  @IsNotEmpty()
  status: ReferralStatus;

  @IsString()
  @IsOptional()
  notes?: string;
}
