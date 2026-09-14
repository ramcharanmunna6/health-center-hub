import { Injectable } from '@nestjs/common';
import { ConnectionValidationResult } from './fhir-import.adapter';

export interface FhirExportAdapter {
  validateConnection(config: any): Promise<ConnectionValidationResult>;
  deliverExportBundle(
    targetOrganizationId: string,
    bundle: any,
    metadata?: any,
  ): Promise<{
    success: boolean;
    externalReceiptId: string;
    deliveredAt: string;
    resourceCount: number;
  }>;
}

/**
 * DEMO FHIR Export Adapter (M11.6)
 * Operates 100% locally by simulating secure delivery to external organization repositories.
 * Strictly performs NO external network calls.
 */
@Injectable()
export class DemoFhirExportAdapter implements FhirExportAdapter {
  async validateConnection(config: any): Promise<ConnectionValidationResult> {
    return {
      connected: true,
      details: 'Demo Adapter connected locally to simulated FHIR R4 export destination.',
      environment: config?.environment || 'DEMO',
    };
  }

  async deliverExportBundle(
    targetOrganizationId: string,
    bundle: any,
    metadata?: any,
  ): Promise<{
    success: boolean;
    externalReceiptId: string;
    deliveredAt: string;
    resourceCount: number;
  }> {
    const resourceCount = bundle?.entry?.length || 0;
    const externalReceiptId = `EXPORT-RCPT-${targetOrganizationId}-${Date.now()}`;
    const deliveredAt = new Date().toISOString();

    return {
      success: true,
      externalReceiptId,
      deliveredAt,
      resourceCount,
    };
  }
}
