import { IsString, IsNotEmpty, IsOptional } from 'class-validator';

export class CheckInDto {
  @IsString()
  @IsNotEmpty()
  appointmentId: string;

  @IsOptional()
  @IsString()
  priority?: string = 'NORMAL'; // NORMAL | PRIORITY | EMERGENCY
}
