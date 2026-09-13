import { IsNotEmpty, IsString, IsOptional, IsEnum } from 'class-validator';
import { MedicalRecordType } from '../../common/enums/medical-record-type.enum';

export class CreateMedicalRecordDto {
  @IsNotEmpty()
  @IsString()
  patientId: string;

  @IsNotEmpty()
  @IsEnum(MedicalRecordType)
  type: string;

  @IsNotEmpty()
  @IsString()
  title: string;

  @IsNotEmpty()
  @IsString()
  summary: string;

  @IsOptional()
  @IsString()
  clinicalNotes?: string;
}
