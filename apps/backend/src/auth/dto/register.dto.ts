import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';
import { UserRole } from '../../common/enums/user-role.enum';

export const SELF_REGISTER_ROLES = [
  UserRole.PATIENT,
  UserRole.DOCTOR,
  UserRole.HOSPITAL_STAFF,
  UserRole.HOSPITAL_ADMIN,
] as const;

export class RegisterDto {
  @IsEmail({}, { message: 'Please provide a valid email address' })
  @IsNotEmpty()
  email: string;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters long' })
  password: string;

  @IsIn(SELF_REGISTER_ROLES, {
    message: 'Role must be PATIENT, DOCTOR, HOSPITAL_STAFF, or HOSPITAL_ADMIN',
  })
  role: UserRole;

  // Patient Fields
  @IsOptional()
  @IsString()
  fullName?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  dateOfBirth?: string;

  @IsOptional()
  @IsString()
  gender?: string;

  @IsOptional()
  @IsString()
  bloodGroup?: string;

  // Doctor / Staff Fields
  @IsOptional()
  @IsString()
  hospitalId?: string;

  @IsOptional()
  @IsString()
  specialization?: string;

  @IsOptional()
  @IsString()
  licenseNumber?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsOptional()
  @IsString()
  roleTitle?: string;
}
