import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { DemoIntegrationAdapter } from './demo.adapter';
import { SimulatedHospitalAdapter } from './simulated-hospital.adapter';
import { FhirR4Adapter } from './fhir-r4.adapter';
import { IntegrationAdapter } from './integration-adapter.interface';

/**
 * M11.1 / M11.7 — Adapter Registry Service
 *
 * Resolves the correct IntegrationAdapter implementation for a given adapterType.
 * Centralizes adapter resolution and capabilities management.
 */
@Injectable()
export class AdapterRegistryService {
  private readonly adapters: Map<string, IntegrationAdapter>;

  constructor(
    private readonly demoAdapter: DemoIntegrationAdapter,
    private readonly simulatedAdapter: SimulatedHospitalAdapter,
    @Optional() private readonly fhirR4Adapter?: FhirR4Adapter,
  ) {
    this.adapters = new Map<string, IntegrationAdapter>([
      ['DEMO', this.demoAdapter],
      ['SIMULATED', this.simulatedAdapter],
    ]);
    if (this.fhirR4Adapter) {
      this.adapters.set('FHIR_R4', this.fhirR4Adapter);
      this.adapters.set('FHIR', this.fhirR4Adapter);
    }
  }

  /**
   * Resolve an adapter for the given adapterType string.
   * Throws ADAPTER_NOT_AVAILABLE if no matching adapter exists.
   */
  resolve(adapterType: string): IntegrationAdapter {
    const adapter = this.adapters.get(adapterType?.toUpperCase());
    if (!adapter) {
      throw new NotFoundException(
        `No integration adapter available for type "${adapterType}". ` +
        `Available adapters: ${Array.from(this.adapters.keys()).join(', ')}`,
      );
    }
    return adapter;
  }

  /**
   * Returns whether an adapter is registered for a given type.
   */
  isAvailable(adapterType: string): boolean {
    return this.adapters.has(adapterType?.toUpperCase());
  }

  /**
   * Returns the list of all registered adapter types.
   */
  getAvailableAdapterTypes(): string[] {
    return Array.from(this.adapters.keys());
  }
}
