export interface AiPromptPayload {
  operation: string;
  language?: string; // 'en' | 'hi' | 'te'
  patientContext?: {
    fullName?: string;
    ageOrDob?: string;
    gender?: string;
  };
  sanitizedData: any;
  userPrompt?: string;
}

export interface AiResponseResult {
  summary: string;
  disclaimer: string;
  language: string;
  sourcesUsed: string[];
  structuredHighlights?: {
    keyFindings?: string[];
    medicationsExplained?: Array<{
      name: string;
      purpose: string;
      dosage: string;
      instructions: string;
    }>;
    abnormalLabValues?: Array<{
      test: string;
      result: string;
      referenceRange: string;
      status: string;
    }>;
    questionsForDoctor?: string[];
    safetyAlertsCount?: number;
  };
  provider: string;
}

export interface IAiProvider {
  readonly providerName: string;
  processRequest(payload: AiPromptPayload): Promise<AiResponseResult>;
}
