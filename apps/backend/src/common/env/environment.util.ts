import { randomBytes } from 'crypto';

export type ApplicationEnvironment = 'DEVELOPMENT' | 'TEST' | 'SANDBOX' | 'PILOT' | 'PRODUCTION';

export const MIN_JWT_SECRET_LENGTH = 32;

export const KNOWN_INSECURE_JWT_SECRETS = new Set<string>([
  'replace_with_high_entropy_secret_min_64_chars_in_production',
  'dev-secret-key-health-center-hub-2026',
  'health_hub_voice_secret_key_2026',
  'test-jwt-secret',
  'dev-secret',
  'changeme',
  'secret',
  'your-secret-key',
  'password',
]);

let processDevJwtSecret: string | null = null;

/**
 * Canonical application environment tier resolver shared across auth cookies, headers,
 * storage guards, schema readiness, and environment validation.
 */
export function resolveApplicationEnvironment(nodeEnv = process.env.NODE_ENV): ApplicationEnvironment {
  const rawEnv = (nodeEnv || 'development').trim().toUpperCase();
  if (rawEnv.includes('PROD')) return 'PRODUCTION';
  if (rawEnv.includes('PILOT')) return 'PILOT';
  if (rawEnv.includes('SANDBOX')) return 'SANDBOX';
  if (rawEnv.includes('TEST')) return 'TEST';
  return 'DEVELOPMENT';
}

export function isProductionOrPilotEnv(nodeEnv = process.env.NODE_ENV): boolean {
  const env = resolveApplicationEnvironment(nodeEnv);
  return env === 'PRODUCTION' || env === 'PILOT';
}

export function shouldEnableSwagger(nodeEnv = process.env.NODE_ENV): boolean {
  return !isProductionOrPilotEnv(nodeEnv);
}

export interface JwtSecretValidationResult {
  valid: boolean;
  missing: boolean;
  isKnownPlaceholderOrDev: boolean;
  tooShort: boolean;
  reason?: string;
}

export function validateJwtSecret(rawSecret: string | undefined): JwtSecretValidationResult {
  const secret = (rawSecret || '').trim();
  if (!secret) {
    return {
      valid: false,
      missing: true,
      isKnownPlaceholderOrDev: false,
      tooShort: false,
      reason: 'JWT_SECRET is missing',
    };
  }

  const lower = secret.toLowerCase();
  const matchesKnownInsecure =
    KNOWN_INSECURE_JWT_SECRETS.has(secret) ||
    KNOWN_INSECURE_JWT_SECRETS.has(lower) ||
    lower.includes('replace_with_') ||
    lower.includes('placeholder') ||
    lower.includes('your-secret');

  if (matchesKnownInsecure) {
    return {
      valid: false,
      missing: false,
      isKnownPlaceholderOrDev: true,
      tooShort: secret.length < MIN_JWT_SECRET_LENGTH,
      reason: 'JWT_SECRET uses an insecure development or template placeholder secret',
    };
  }

  if (secret.length < MIN_JWT_SECRET_LENGTH) {
    return {
      valid: false,
      missing: false,
      isKnownPlaceholderOrDev: false,
      tooShort: true,
      reason: `JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters long`,
    };
  }

  return {
    valid: true,
    missing: false,
    isKnownPlaceholderOrDev: false,
    tooShort: false,
  };
}

/**
 * Resolve JWT signing/verification secret cleanly.
 * Fails closed in PRODUCTION/PILOT if missing, weak, or using placeholder/dev defaults.
 * Uses a process-local CSPRNG secret in non-production when JWT_SECRET is omitted (no hardcoded secret).
 */
export function resolveJwtSecret(): string {
  const raw = (process.env.JWT_SECRET || '').trim();
  if (isProductionOrPilotEnv()) {
    const check = validateJwtSecret(raw);
    if (!check.valid) {
      throw new Error(`JWT_SECRET_INVALID: ${check.reason} in production/pilot environment.`);
    }
    return raw;
  }

  if (raw) {
    return raw;
  }

  if (!processDevJwtSecret) {
    processDevJwtSecret = randomBytes(48).toString('hex');
  }
  return processDevJwtSecret;
}

export function resolveJwtExpiresIn(): string {
  const raw = (process.env.JWT_EXPIRES_IN || '1d').trim();
  return raw || '1d';
}

export function validatePostgresTlsUrl(
  rawUrl: string | undefined,
  varName: string,
): { valid: boolean; reason?: string } {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, reason: `${varName} is required` };
  }

  if (trimmed.includes('[YOUR-PASSWORD]')) {
    return { valid: false, reason: `${varName} contains placeholder [YOUR-PASSWORD]` };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: `${varName} is not a valid PostgreSQL connection URL` };
  }

  if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
    return { valid: false, reason: `${varName} must use postgresql:// protocol` };
  }

  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
    return { valid: false, reason: `${varName} cannot point to localhost/loopback in production/pilot` };
  }

  const sslMode = (parsed.searchParams.get('sslmode') || '').trim().toLowerCase();
  if (!['require', 'verify-ca', 'verify-full'].includes(sslMode)) {
    return {
      valid: false,
      reason: `${varName} must enforce TLS with sslmode=require (or verify-ca/verify-full) in production/pilot`,
    };
  }

  return { valid: true };
}
