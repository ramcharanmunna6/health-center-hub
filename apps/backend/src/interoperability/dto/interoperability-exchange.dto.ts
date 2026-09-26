import { IsString, IsNotEmpty, IsOptional, IsEnum, IsArray } from 'class-validator';

export enum ExchangeDirection {
  IMPORT = 'IMPORT',
  EXPORT = 'EXPORT',
}

export enum ExchangeTimeWindow {
  H24 = '24H',
  D7 = '7D',
  D30 = '30D',
  D90 = '90D',
}

export class CreateExchangeRequestDto {
  @IsEnum(ExchangeDirection)
  direction: ExchangeDirection;

  @IsString()
  @IsNotEmpty()
  hospitalId: string;

  @IsOptional()
  @IsString()
  targetOrganizationId?: string;

  @IsOptional()
  @IsString()
  integrationId?: string;

  @IsString()
  @IsNotEmpty()
  patientId: string;

  @IsOptional()
  @IsString()
  externalPatientId?: string;

  @IsOptional()
  @IsArray()
  requestedResources?: string[];

  @IsOptional()
  @IsArray()
  requestedScopes?: string[];

  @IsOptional()
  @IsString()
  purpose?: string;
}

export class ExchangeOverviewQueryDto {
  @IsOptional()
  @IsString()
  hospitalId?: string;

  @IsOptional()
  @IsEnum(ExchangeTimeWindow)
  timeWindow?: ExchangeTimeWindow;
}

export class ExecuteExchangeDto {
  @IsOptional()
  payload?: any;
}

export class DuplicateCheckDto {
  @IsString()
  @IsNotEmpty()
  resourceType: string;

  @IsOptional()
  payload?: any;

  @IsOptional()
  @IsString()
  externalResourceId?: string;
}

export class AiExchangeExplanationDto {
  @IsString()
  @IsNotEmpty()
  requestId: string;

  @IsOptional()
  @IsString()
  question?: string;
}
