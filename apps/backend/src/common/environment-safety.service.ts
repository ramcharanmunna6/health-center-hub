import { Injectable, Logger } from '@nestjs/common';

export interface EnvironmentValidationResult {
  isValid: boolean;
  environment: string;
  missingRequired: string[];
  missingOptional: string[];
  warnings: string[];
  isProductionIntegrationsEnabled: boolean;
  isPilotModeEnabled: boolean;
}

/**
 * M13.1 Environment Safety & Secret Redaction Service
 *
 * Enforces production/pilot environment safety rules, secret redaction,
 * and safe configuration inspection without exposing credentials.
 */
@Injectable()
export class EnvironmentSafetyService {
  private readonly logger = new Logger(EnvironmentSafetyService.name);

  private readonly REQUIRED_VARS = ['DATABASE_URL', 'JWT_SECRET'];
  private readonly OPTIONAL_VARS = ['DIRECT_URL', 'PORT', 'FRONTEND_URL', 'FILE_STORAGE_PATH', 'NODE_ENV'];
  private readonly PILOT_PROD_VARS = ['PILOT_MODE_ENABLED', 'PRODUCTION_INTEGRATIONS_ENABLED'];

  /**
   * Validate runtime environment configuration.
   */
  validateEnvironment(): EnvironmentValidationResult {
    const missingRequired: string[] = [];
    const missingOptional: string[] = [];
    const warnings: string[] = [];

    for (const v of this.REQUIRED_VARS) {
      if (!process.env[v] || process.env[v]?.trim() === '') {
        missingRequired.push(v);
      }
    }

    for (const v of this.OPTIONAL_VARS) {
      if (!process.env[v] || process.env[v]?.trim() === '') {
        missingOptional.push(v);
      }
    }

    // Check placeholders in required vars
    if (process.env.DATABASE_URL?.includes('[YOUR-PASSWORD]')) {
      missingRequired.push('DATABASE_URL (Contains placeholder [YOUR-PASSWORD])');
    }

    if (process.env.JWT_SECRET === 'replace_with_high_entropy_secret_min_64_chars_in_production') {
      if (process.env.NODE_ENV === 'production') {
        warnings.push('JWT_SECRET is using default template string in production environment.');
      }
    }

    const isProductionIntegrationsEnabled = process.env.PRODUCTION_INTEGRATIONS_ENABLED === 'true';
    const isPilotModeEnabled = process.env.PILOT_MODE_ENABLED === 'true' || process.env.PILOT_MODE === 'true';

    if (isProductionIntegrationsEnabled && process.env.NODE_ENV !== 'production') {
      warnings.push('PRODUCTION_INTEGRATIONS_ENABLED is set to true in a non-production environment.');
    }

    const isValid = missingRequired.length === 0;

    return {
      isValid,
      environment: process.env.NODE_ENV || 'development',
      missingRequired,
      missingOptional,
      warnings,
      isProductionIntegrationsEnabled,
      isPilotModeEnabled,
    };
  }

  /**
   * Redact sensitive credentials (connection strings, passwords, tokens, API keys) from text.
   */
  redactSecrets(input: string): string {
    if (!input || typeof input !== 'string') return input;

    let redacted = input;

    // Redact PostgreSQL connection strings: postgresql://user:password@host...
    redacted = redacted.replace(
      /postgresql:\/\/[^:\s]+:[^@\s]+@[^\s"']+/gi,
      'postgresql://[REDACTED_USER]:[REDACTED_PASSWORD]@[REDACTED_HOST]',
    );

    // Redact Bearer tokens
    redacted = redacted.replace(/Bearer\s+[A-Za-z0-9-_=]+\.[A-Za-z0-9-_=]+\.?[A-Za-z0-9-_.+/=]*/gi, 'Bearer [REDACTED_JWT_TOKEN]');

    // Redact OpenAI API keys (sk-...)
    redacted = redacted.replace(/sk-[A-Za-z0-9]{20,}/gi, 'sk-[REDACTED_API_KEY]');

    // Redact password parameters
    redacted = redacted.replace(/(password|pass|secret|token)=["']?[^"'\s&]+["']?/gi, '$1=[REDACTED]');

    return redacted;
  }

  /**
   * Return non-sensitive configuration summary (safe for telemetry/health).
   */
  getSafeConfigSummary(): Record<string, any> {
    const val = this.validateEnvironment();
    return {
      environment: val.environment,
      isValidConfig: val.isValid,
      isPilotModeEnabled: val.isPilotModeEnabled,
      isProductionIntegrationsEnabled: val.isProductionIntegrationsEnabled,
      postgresqlCanonical: true,
      sqliteFallback: false,
      missingOptionalCount: val.missingOptional.length,
      warningCount: val.warnings.length,
    };
  }
}
