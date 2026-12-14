import { Injectable, Logger } from '@nestjs/common';
import { validateExternalServiceUrl } from './validation/public-url.util';
import {
  ApplicationEnvironment,
  isProductionOrPilotEnv,
  resolveApplicationEnvironment,
  validateJwtSecret,
  validatePostgresTlsUrl,
} from './env/environment.util';

export type { ApplicationEnvironment };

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
    return resolveApplicationEnvironment();
  }

  private validateEmailFromAddress(rawFrom: string | undefined): { valid: boolean; reason?: string } {
    const value = (rawFrom || '').trim();
    if (!value) {
      return { valid: false, reason: 'EMAIL_FROM is required when EMAIL_PROVIDER=resend.' };
    }
    const bracketMatch = value.match(/<([^<>]+)>/);
    const emailPart = (bracketMatch ? bracketMatch[1] : value).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailPart)) {
      return { valid: false, reason: 'EMAIL_FROM must contain a valid sender email address.' };
    }
    const domain = emailPart.split('@')[1] || '';
    if (domain === 'localhost' || domain.endsWith('.local') || domain.endsWith('.internal')) {
      return { valid: false, reason: 'EMAIL_FROM cannot use .local, .internal, or localhost domains in production/pilot.' };
    }
    return { valid: true };
  }

  /**
   * Validate an external HTTPS origin or webhook URL for production/pilot use.
   */
  validatePublicHttpsUrl(rawUrl: string | undefined, label: string): { valid: boolean; reason?: string } {
    const result = validateExternalServiceUrl(rawUrl, true, label);
    return { valid: result.valid, reason: result.reason };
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

    const jwtValidation = validateJwtSecret(process.env.JWT_SECRET);
    if (!jwtValidation.missing && !jwtValidation.valid) {
      if (isProductionOrPilotEnv(env)) {
        missingRequired.push(`JWT_SECRET (${jwtValidation.reason})`);
        warnings.push(`${jwtValidation.reason} in production/pilot environment.`);
      } else {
        warnings.push(`${jwtValidation.reason} in non-production environment.`);
      }
    }

    if (isProductionOrPilotEnv(env)) {
      if (process.env.DATABASE_URL && process.env.DATABASE_URL.trim() !== '') {
        const dbTlsCheck = validatePostgresTlsUrl(process.env.DATABASE_URL, 'DATABASE_URL');
        if (!dbTlsCheck.valid && !dbTlsCheck.reason?.includes('[YOUR-PASSWORD]')) {
          missingRequired.push(`DATABASE_URL (${dbTlsCheck.reason})`);
        }
      }

      const directTlsCheck = validatePostgresTlsUrl(process.env.DIRECT_URL, 'DIRECT_URL');
      if (!directTlsCheck.valid) {
        missingRequired.push(`DIRECT_URL (${directTlsCheck.reason})`);
      }

      if ((process.env.BACKEND_INTERNAL_URL || '').trim()) {
        const internalBackendCheck = this.validatePublicHttpsUrl(
          process.env.BACKEND_INTERNAL_URL,
          'BACKEND_INTERNAL_URL',
        );
        if (!internalBackendCheck.valid) {
          missingRequired.push(`BACKEND_INTERNAL_URL (${internalBackendCheck.reason})`);
        }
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

      const frontendCheck = this.validatePublicHttpsUrl(process.env.FRONTEND_URL, 'FRONTEND_URL');
      if (!frontendCheck.valid) {
        missingRequired.push(`FRONTEND_URL (${frontendCheck.reason})`);
      }

      if (process.env.SKIP_SCHEMA_READINESS_CHECK === 'true') {
        missingRequired.push('SKIP_SCHEMA_READINESS_CHECK (Bypassing DB schema readiness check is prohibited in production/pilot)');
      }

      const emailProvider = (process.env.EMAIL_PROVIDER || '').trim().toLowerCase();
      if (!emailProvider) {
        missingRequired.push(
          'EMAIL_PROVIDER (Explicit EMAIL_PROVIDER ["resend" | "webhook" | "disabled"] is required in production/pilot)',
        );
      } else if (emailProvider === 'dev_preview') {
        missingRequired.push('EMAIL_PROVIDER (dev_preview is prohibited in production/pilot environments)');
      } else if (emailProvider === 'disabled') {
        warnings.push('EMAIL_PROVIDER=disabled configured in production/pilot; outbound email delivery is disabled.');
      } else if (emailProvider === 'resend') {
        if (!(process.env.RESEND_API_KEY || '').trim()) {
          missingRequired.push('RESEND_API_KEY (Required when EMAIL_PROVIDER=resend)');
        }
        const fromCheck = this.validateEmailFromAddress(process.env.EMAIL_FROM);
        if (!fromCheck.valid) {
          missingRequired.push(`EMAIL_FROM (${fromCheck.reason})`);
        }
      } else if (emailProvider === 'webhook') {
        const webhookCheck = this.validatePublicHttpsUrl(process.env.EMAIL_WEBHOOK_URL, 'EMAIL_WEBHOOK_URL');
        if (!webhookCheck.valid) {
          missingRequired.push(`EMAIL_WEBHOOK_URL (${webhookCheck.reason})`);
        }
      } else {
        missingRequired.push(
          `EMAIL_PROVIDER (Unsupported email provider "${emailProvider}"; supported production providers: "resend", "webhook", "disabled")`,
        );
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
