import { IsString, IsNotEmpty } from 'class-validator';

export class VoiceConfirmDto {
  @IsString()
  @IsNotEmpty()
  confirmationToken: string;
}
