import { IsString, IsNotEmpty, IsOptional, IsEnum, IsBoolean } from 'class-validator';

export enum AiDomain {
  PATIENT = 'PATIENT',
  CLINICAL = 'CLINICAL',
  HOSPITAL_OPERATIONS = 'HOSPITAL_OPERATIONS',
  INTEROPERABILITY = 'INTEROPERABILITY',
  GOVERNANCE = 'GOVERNANCE',
  GENERAL_NAVIGATION = 'GENERAL_NAVIGATION',
}

export enum AiContextCategory {
  PATIENT_SELF = 'PATIENT_SELF',
  CAREGIVER_DELEGATED = 'CAREGIVER_DELEGATED',
  DOCTOR_CLINICAL = 'DOCTOR_CLINICAL',
  HOSPITAL_OPERATIONAL = 'HOSPITAL_OPERATIONAL',
  HOSPITAL_ADMIN = 'HOSPITAL_ADMIN',
  INTEROPERABILITY = 'INTEROPERABILITY',
  GOVERNANCE = 'GOVERNANCE',
}

export enum AiUncertaintyLevel {
  HIGH_CONFIDENCE = 'HIGH_CONFIDENCE',
  MODERATE_CONFIDENCE = 'MODERATE_CONFIDENCE',
  LOW_CONFIDENCE = 'LOW_CONFIDENCE',
  INSUFFICIENT_DATA = 'INSUFFICIENT_DATA',
}

export class OrchestratedAiRequestDto {
  @IsEnum(AiDomain)
  domain: AiDomain;

  @IsString()
  @IsNotEmpty()
  prompt: string;

  @IsOptional()
  @IsString()
  patientId?: string;

  @IsOptional()
  @IsString()
  hospitalId?: string;

  @IsOptional()
  @IsString()
  language?: string; // 'en' | 'hi' | 'te'

  @IsOptional()
  @IsBoolean()
  lowLiteracyMode?: boolean;

  @IsOptional()
  @IsBoolean()
  privacyMode?: boolean;
}

export interface AiSourceReference {
  category: string;
  referenceId?: string;
  timestamp?: string;
  module?: string;
}

export interface OrchestratedAiResponse {
  domain: AiDomain;
  contextCategory: AiContextCategory;
  mandatoryDisclaimer: string;
  textResponse: string;
  language: string;
  sources: AiSourceReference[];
  uncertaintyLevel: AiUncertaintyLevel;
  limitations: string[];
  generatedAt: string;
  lowLiteracyFormatted?: boolean;
  privacyMasked?: boolean;
}
