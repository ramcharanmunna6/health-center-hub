import { IsString, IsNotEmpty, IsOptional, IsEnum, IsBoolean } from 'class-validator';
import { VoiceLanguage } from '../voice.types';

export class VoiceCommandDto {
  @IsString()
  @IsNotEmpty()
  transcript: string;

  @IsOptional()
  @IsEnum(VoiceLanguage)
  language?: VoiceLanguage = VoiceLanguage.ENGLISH;

  @IsOptional()
  @IsBoolean()
  useDemoProvider?: boolean = false;

  @IsOptional()
  @IsBoolean()
  privacyMode?: boolean = false;
}
