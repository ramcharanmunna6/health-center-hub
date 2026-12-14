import { CookieOptions, Response } from 'express';
import { isProductionOrPilotEnv, resolveJwtExpiresIn } from '../common/env/environment.util';

export const AUTH_COOKIE_NAME = 'hch_session';

/**
 * Parse JWT_EXPIRES_IN (e.g. '1d', '12h', '3600s') into milliseconds for cookie maxAge.
 * Matches JwtModule's configured expiration via resolveJwtExpiresIn().
 */
export function resolveSessionMaxAgeMs(): number {
  const raw = resolveJwtExpiresIn();
  const match = raw.match(/^(\d+)([smhd]?)$/i);
  if (!match) {
    return 24 * 60 * 60 * 1000;
  }
  const value = parseInt(match[1], 10);
  const unit = (match[2] || 's').toLowerCase();
  switch (unit) {
    case 'd':
      return value * 24 * 60 * 60 * 1000;
    case 'h':
      return value * 60 * 60 * 1000;
    case 'm':
      return value * 60 * 1000;
    case 's':
    default:
      return value * 1000;
  }
}

export function getAuthCookieOptions(): CookieOptions {
  const isProdOrPilot = isProductionOrPilotEnv();
  const configuredSameSite = (process.env.COOKIE_SAMESITE || 'lax').toLowerCase();
  const sameSite: 'lax' | 'strict' | 'none' =
    configuredSameSite === 'strict'
      ? 'strict'
      : configuredSameSite === 'none' && isProdOrPilot
        ? 'none'
        : 'lax';

  return {
    httpOnly: true,
    // In production/pilot, cookies must only travel over HTTPS; localhost HTTP dev allows secure=false.
    secure: isProdOrPilot || sameSite === 'none',
    sameSite,
    path: '/',
    maxAge: resolveSessionMaxAgeMs(),
  };
}

export function setAuthCookie(res: Response, jwtToken: string): void {
  res.cookie(AUTH_COOKIE_NAME, jwtToken, getAuthCookieOptions());
}

export function clearAuthCookie(res: Response): void {
  const { maxAge: _maxAge, ...clearOptions } = getAuthCookieOptions();
  res.clearCookie(AUTH_COOKIE_NAME, clearOptions);
}
