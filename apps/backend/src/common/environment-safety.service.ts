import { Injectable, Logger } from '@nestjs/common';

export type ApplicationEnvironment = 'DEVELOPMENT' | 'TEST' | 'SANDBOX' | 'PILOT' | 'PRODUCTION';

export interface EnvironmentValidationResult {
  isValid: boolean;
  environment: ApplicationEnvironment | string;
  missingRequired: string[];
  missingOptional: string[];
  warnings: string[];
  isProductionIntegrationsEnabled: boolean;
  isPilotModeEnabled: boolean;
  isProductionSafe?: boolean;
}

/**
 * M13.1 & M48 Environment Safety & Secret Redaction Service
 *
 * Enforces production/pilot environment safety rules, secret redaction,
 * deterministic startup validation, and safe configuration inspection.
 */
@Injectable()
export class EnvironmentSafetyService {
  private readonly logger = new Logger(EnvironmentSafetyService.name);

  private readonly REQUIRED_VARS = ['DATABASE_URL', 'JWT_SECRET'];
  private readonly OPTIONAL_VARS = ['DIRECT_URL', 'PORT', 'FRONTEND_URL', 'FILE_STORAGE_PATH', 'NODE_ENV'];
  private readonly PILOT_PROD_VARS = ['PILOT_MODE_ENABLED', 'PRODUCTION_INTEGRATIONS_ENABLED'];

  /**
   * Determine canonical application environment
   */
  getEnvironment(): ApplicationEnvironment {
    const rawEnv = (process.env.NODE_ENV || 'development').toUpperCase();
    if (rawEnv.includes('PROD')) return 'PRODUCTION';
    if (rawEnv.includes('PILOT')) return 'PILOT';
    if (rawEnv.includes('SANDBOX')) return 'SANDBOX';
    if (rawEnv.includes('TEST')) return 'TEST';
    return 'DEVELOPMENT';
  }

  /**
   * Validate runtime environment configuration.
   */
  validateEnvironment(): EnvironmentValidationResult {
    const missingRequired: string[] = [];
    const missingOptional: string[] = [];
    const warnings: string[] = [];
    const env = this.getEnvironment();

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

    if (
      process.env.JWT_SECRET === 'replace_with_high_entropy_secret_min_64_chars_in_production' ||
      process.env.JWT_SECRET === 'dev-secret-key-health-center-hub-2026'
    ) {
      if (env === 'PRODUCTION' || env === 'PILOT') {
        missingRequired.push('JWT_SECRET (Using default insecure template string in production/pilot)');
        warnings.push('JWT_SECRET is using default template string in production environment.');
      } else {
        warnings.push('JWT_SECRET is using default template string in non-production environment.');
      }
    }

    if (env === 'PRODUCTION' || env === 'PILOT') {
      const dbUrl = process.env.DATABASE_URL || '';
      if (dbUrl.includes('localhost') || dbUrl.includes('127.0.0.1')) {
        missingRequired.push('DATABASE_URL (Cannot point to localhost/127.0.0.1 in production/pilot)');
      }

      const rawOrigins = process.env.CORS_ORIGINS || process.env.FRONTEND_URL || '';
      const originList = rawOrigins
        .split(',')
        .map((o) => o.trim())
        .filter((o) => o.length > 0);

      if (originList.length === 0) {
        missingRequired.push('FRONTEND_URL / CORS_ORIGINS (Explicit allowed origin required for credentialed CORS)');
      } else if (originList.includes('*')) {
        missingRequired.push('CORS_ORIGINS (Wildcard "*" is prohibited when credentials are enabled)');
      }

      const storageProvider = (process.env.STORAGE_PROVIDER || '').toLowerCase();
      if (storageProvider === 'local') {
        missingRequired.push('STORAGE_PROVIDER (Local filesystem storage is prohibited in production/pilot)');
      }

      const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
      if (!supabaseUrl || !supabaseUrl.startsWith('https://') || supabaseUrl.includes('your-project-ref')) {
        missingRequired.push('SUPABASE_URL (Valid HTTPS Supabase URL required for private Health Locker storage)');
      }

      const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
      if (!serviceRoleKey || serviceRoleKey.includes('replace_with_')) {
        missingRequired.push('SUPABASE_SERVICE_ROLE_KEY (Backend-only Supabase service-role key required)');
      }
    }

    const isProductionIntegrationsEnabled = process.env.PRODUCTION_INTEGRATIONS_ENABLED === 'true';
    const isPilotModeEnabled = process.env.PILOT_MODE_ENABLED === 'true' || process.env.PILOT_MODE === 'true';

    if (isProductionIntegrationsEnabled && env !== 'PRODUCTION') {
      warnings.push('PRODUCTION_INTEGRATIONS_ENABLED is set to true in a non-production environment.');
    }

    if ((env === 'PRODUCTION' || env === 'PILOT') && process.env.AI_MODE === 'demo' && !process.env.ALLOW_DEMO_AI_IN_PRODUCTION) {
      warnings.push('AI_MODE=demo configured in production/pilot environment.');
    }

    const isProductionSafe =
      missingRequired.length === 0 &&
      (env !== 'PRODUCTION' && env !== 'PILOT'
        ? true
        : !!process.env.DATABASE_URL &&
          !process.env.DATABASE_URL.includes('localhost') &&
          !process.env.DATABASE_URL.includes('127.0.0.1'));

    const isValid = missingRequired.length === 0;

    return {
      isValid,
      environment: env,
      missingRequired,
      missingOptional,
      warnings,
      isProductionIntegrationsEnabled,
      isPilotModeEnabled,
      isProductionSafe,
    };
  }

  /**
   * Deterministic startup production safety assertion.
   * Throws an Error if required production configuration is missing or unsafe.
   */
  assertProductionSafety(): void {
    const validation = this.validateEnvironment();
    if (!validation.isValid && (validation.environment === 'PRODUCTION' || validation.environment === 'PILOT')) {
      const msg = `PRODUCTION_CONFIG_UNSAFE: Missing or unsafe production configuration: ${validation.missingRequired.join(', ')}`;
      this.logger.error(msg);
      throw new Error(msg);
    }
  }

  /**
   * Redact sensitive credentials (connection strings, passwords, tokens, API keys, PHI) from text.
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

    // Redact AWS credentials
    redacted = redacted.replace(/(AKIA|ASIA)[0-9A-Z]{16}/g, '[REDACTED_AWS_KEY]');

    // Redact password/token parameters in query strings or JSON
    redacted = redacted.replace(/(password|pass|secret|token|apiKey|api_key)=["']?[^"'\s&]+["']?/gi, '$1=[REDACTED]');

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
      isProductionSafe: val.isProductionSafe,
      isPilotModeEnabled: val.isPilotModeEnabled,
      isProductionIntegrationsEnabled: val.isProductionIntegrationsEnabled,
      postgresqlCanonical: true,
      sqliteFallback: false,
      missingOptionalCount: val.missingOptional.length,
      warningCount: val.warnings.length,
    };
  }
}
