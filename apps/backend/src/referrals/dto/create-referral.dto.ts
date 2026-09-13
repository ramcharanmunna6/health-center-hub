import { IsString, IsNotEmpty, IsOptional, IsArray, IsEnum } from 'class-validator';
import { ReferralPriority } from '../../common/enums/referral-priority.enum';
import { ConsentScope } from '../../common/enums/consent-scope.enum';

export class CreateReferralDto {
  @IsString()
  @IsNotEmpty()
  patientId: string;

  @IsString()
  @IsNotEmpty()
  receivingHospitalId: string;

  @IsString()
  @IsOptional()
  receivingDoctorId?: string;

  @IsString()
  @IsNotEmpty()
  receivingDepartment: string;

  @IsEnum(ReferralPriority)
  @IsOptional()
  priority?: ReferralPriority;

  @IsString()
  @IsNotEmpty()
  clinicalReason: string;

  @IsArray()
  @IsEnum(ConsentScope, { each: true })
  requestedScopes: ConsentScope[];
}
