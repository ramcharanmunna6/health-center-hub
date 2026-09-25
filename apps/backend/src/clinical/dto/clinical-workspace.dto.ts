import { IsString, IsNotEmpty, IsOptional, IsEnum, IsArray } from 'class-validator';

export enum SummaryType {
  GENERAL = 'GENERAL',
  TIMELINE = 'TIMELINE',
  ENCOUNTERS = 'ENCOUNTERS',
  REFERRALS = 'REFERRALS',
  CARE_PLAN = 'CARE_PLAN',
}

export class GenerateAiSummaryDto {
  @IsString()
  @IsNotEmpty()
  patientId: string;

  @IsOptional()
  @IsEnum(SummaryType)
  summaryType?: SummaryType;
}

export class ReviewNoteDraftDto {
  @IsString()
  @IsEnum(['APPROVED', 'REJECTED'])
  status: 'APPROVED' | 'REJECTED';

  @IsOptional()
  @IsString()
  chiefConcern?: string;

  @IsOptional()
  @IsString()
  historyPresentIllness?: string;

  @IsOptional()
  @IsString()
  assessmentDraft?: string;

  @IsOptional()
  @IsString()
  planDraft?: string;
}

export class TimelineQueryDto {
  @IsOptional()
  @IsString()
  eventType?: string;

  @IsOptional()
  @IsString()
  startDate?: string;

  @IsOptional()
  @IsString()
  endDate?: string;

  @IsOptional()
  page?: number;

  @IsOptional()
  limit?: number;
}
