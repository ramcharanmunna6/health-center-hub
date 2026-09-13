import { IsNotEmpty, IsString } from 'class-validator';

export class TriggerEmergencyDto {
  @IsNotEmpty()
  @IsString()
  patientId: string;

  @IsNotEmpty({ message: 'Emergency access requires a valid clinical justification reason' })
  @IsString()
  reason: string;
}
