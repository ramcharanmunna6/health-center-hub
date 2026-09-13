import { IsEnum, IsOptional, IsString } from 'class-validator';
import { AppointmentStatus } from '../../common/enums/appointment-status.enum';

export class UpdateAppointmentDto {
  @IsOptional()
  @IsEnum(AppointmentStatus)
  status?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
