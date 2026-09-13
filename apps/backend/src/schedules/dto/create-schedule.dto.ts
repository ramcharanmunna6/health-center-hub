import { IsString, IsNotEmpty, IsOptional, IsBoolean, IsDateString, IsInt, Min } from 'class-validator';

export class CreateScheduleDto {
  @IsString()
  @IsNotEmpty()
  doctorId: string;

  @IsOptional()
  @IsString()
  departmentId?: string;

  @IsDateString()
  scheduleDate: string;

  @IsString()
  @IsNotEmpty()
  startTime: string; // "09:00"

  @IsString()
  @IsNotEmpty()
  endTime: string; // "17:00"

  @IsOptional()
  @IsInt()
  @Min(5)
  slotDuration?: number = 15;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxAppointments?: number = 20;

  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean = true;
}
