import { IsString, IsNotEmpty, IsOptional, IsEnum } from 'class-validator';

export enum TimeWindow {
  H24 = '24H',
  D7 = '7D',
  D30 = '30D',
  D90 = '90D',
}

export class CapacityQueryDto {
  @IsOptional()
  @IsEnum(TimeWindow)
  timeWindow?: TimeWindow;
}

export class GenerateAiOperationalSummaryDto {
  @IsOptional()
  @IsEnum(TimeWindow)
  timeWindow?: TimeWindow;

  @IsOptional()
  @IsString()
  focusCategory?: string;
}

export class OperationsSearchDto {
  @IsString()
  @IsNotEmpty()
  query: string;

  @IsOptional()
  @IsString()
  category?: string;
}
