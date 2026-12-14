/**
 * Resolve the internal backend origin for Next.js `/api/:path*` server rewrites.
 *
 * - In local non-production development, defaults cleanly to `http://localhost:4000` when unset.
 * - In production, pilot, or Vercel build environments, fails closed if `BACKEND_INTERNAL_URL`
 *   is missing, malformed, embeds credentials, uses plain HTTP, or targets localhost/loopback/private IPs.
 */
function isPrivateOrLocalHostname(rawHost) {
  const host = String(rawHost || '').trim().toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === 'localhost.localdomain' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === '0.0.0.0' ||
    host === '::' ||
    host === '::1'
  ) {
    return true;
  }

  // IPv4-mapped IPv6 addresses (e.g., ::ffff:127.0.0.1 or ::ffff:7f00:1)
  if (host.startsWith('::ffff:')) {
    const mapped = host.slice(7);
    if (/^\d+\.\d+\.\d+\.\d+$/.test(mapped)) {
      return isPrivateOrLocalHostname(mapped);
    }
    const hexMatch = mapped.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
    if (hexMatch) {
      const hi = parseInt(hexMatch[1], 16);
      const lo = parseInt(hexMatch[2], 16);
      const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isPrivateOrLocalHostname(ipv4);
    }
  }

  // IPv6 ULA (fc00::/7) and link-local (fe80::/10)
  if (/^f[cd][0-9a-f]{2}:/i.test(host) || /^fe[89ab][0-9a-f]:/i.test(host)) {
    return true;
  }

  // Private / loopback / link-local IPv4
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    const parts = host.split('.').map((p) => Number(p));
    if (parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  return false;
}

function isProductionBackendProxyCheck(env = process.env) {
  const nodeEnv = String(env.NODE_ENV || 'development').trim().toUpperCase();
  const vercelEnv = String(env.VERCEL_ENV || '').trim().toLowerCase();
  return (
    nodeEnv.includes('PROD') ||
    nodeEnv.includes('PILOT') ||
    vercelEnv === 'production' ||
    vercelEnv === 'preview'
  );
}

function resolveBackendInternalUrl(env = process.env) {
  const raw = String(env.BACKEND_INTERNAL_URL || '').trim();
  const isProd = isProductionBackendProxyCheck(env);

  if (!isProd) {
    if (!raw) {
      return 'http://localhost:4000';
    }
    let parsedDev;
    try {
      parsedDev = new URL(raw);
    } catch {
      throw new Error('BACKEND_INTERNAL_URL is not a valid URL.');
    }
    if (parsedDev.protocol !== 'http:' && parsedDev.protocol !== 'https:') {
      throw new Error('BACKEND_INTERNAL_URL must use http:// or https://.');
    }
    return raw.replace(/\/+$/, '');
  }

  if (!raw) {
    throw new Error(
      'BACKEND_INTERNAL_URL is required in production/pilot builds and cannot fall back to http://localhost:4000.',
    );
  }

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('BACKEND_INTERNAL_URL must be a valid HTTPS URL in production/pilot.');
  }

  if (parsed.protocol !== 'https:') {
    throw new Error('BACKEND_INTERNAL_URL must use https:// in production/pilot.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('BACKEND_INTERNAL_URL must not embed URL credentials.');
  }

  if (isPrivateOrLocalHostname(parsed.hostname)) {
    throw new Error('BACKEND_INTERNAL_URL cannot target localhost, loopback, or private network addresses in production/pilot.');
  }

  return raw.replace(/\/+$/, '');
}

module.exports = { resolveBackendInternalUrl, isProductionBackendProxyCheck };
