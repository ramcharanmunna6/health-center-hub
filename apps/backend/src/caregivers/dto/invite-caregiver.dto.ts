import { IsString, IsNotEmpty, IsArray, IsEnum, IsOptional, IsEmail, ArrayNotEmpty } from 'class-validator';
import { CaregiverScope } from '../../common/enums/caregiver-scope.enum';
import { CaregiverRelationship } from '../../common/enums/caregiver-relationship.enum';

export class InviteCaregiverDto {
  @IsEmail({}, { message: 'Please provide a valid caregiver email address' })
  @IsOptional()
  email?: string;

  @IsString()
  @IsOptional()
  emailOrPhone?: string;

  @IsEnum(CaregiverRelationship, {
    message:
      'relationshipType must be one of PARENT, CHILD, SPOUSE, SIBLING, RELATIVE, FAMILY_MEMBER, FRIEND, PROFESSIONAL_CAREGIVER, GUARDIAN, OTHER',
  })
  @IsNotEmpty()
  relationshipType: CaregiverRelationship;

  @IsArray()
  @ArrayNotEmpty({ message: 'At least one permission scope must be selected' })
  @IsEnum(CaregiverScope, { each: true })
  grantedScopes: CaregiverScope[];

  @IsString()
  @IsOptional()
  duration?: string;

  @IsString()
  @IsOptional()
  customExpiresAt?: string;
}
