import * as net from 'net';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'loopback',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  '::',
  '169.254.169.254',
  'metadata.google.internal',
]);

function isPrivateOrReservedIpv4Octets(a: number, b: number, c: number, d: number): boolean {
  if ([a, b, c, d].some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 169 && b === 254) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  return false;
}

/**
 * Expand a valid IPv6 literal into 8 16-bit integer groups (0..65535), or null if invalid.
 */
function parseIpv6Groups(rawHost: string): number[] | null {
  let addr = rawHost.toLowerCase();
  const zoneIdx = addr.indexOf('%');
  if (zoneIdx !== -1) {
    addr = addr.slice(0, zoneIdx);
  }
  if (!net.isIPv6(addr)) {
    return null;
  }

  // Handle dotted IPv4 tail if present (e.g. ::ffff:127.0.0.1)
  const lastColon = addr.lastIndexOf(':');
  const tail = lastColon !== -1 ? addr.slice(lastColon + 1) : '';
  if (tail.includes('.')) {
    const octets = tail.split('.').map(Number);
    if (octets.length !== 4 || octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) {
      return null;
    }
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    addr = `${addr.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const doubleColonParts = addr.split('::');
  if (doubleColonParts.length > 2) return null;

  const left = doubleColonParts[0] ? doubleColonParts[0].split(':').filter(Boolean) : [];
  const right = doubleColonParts.length === 2 && doubleColonParts[1] ? doubleColonParts[1].split(':').filter(Boolean) : [];

  const totalExplicit = left.length + right.length;
  if (doubleColonParts.length === 1 && totalExplicit !== 8) return null;
  if (doubleColonParts.length === 2 && totalExplicit >= 8) return null;

  const missingZeros = doubleColonParts.length === 2 ? new Array(8 - totalExplicit).fill(0) : [];
  const allHex = [...left, ...missingZeros.map(() => '0'), ...right];
  if (allHex.length !== 8) return null;

  const groups = allHex.map((h) => parseInt(h, 16));
  if (groups.some((g) => Number.isNaN(g) || g < 0 || g > 0xffff)) return null;
  return groups;
}

/**
 * Determine whether a URL hostname points to localhost, loopback, link-local,
 * unique-local IPv6, IPv4-mapped private IPv4, metadata endpoints, or private IPv4 ranges.
 *
 * NOTE: Checks parsed literals/hostnames deterministically without performing DNS lookups;
 * environment-controlled URLs (like EMAIL_WEBHOOK_URL) must remain operator-managed.
 */
export function isLocalOrPrivateHost(hostname: string): boolean {
  const cleaned = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const withoutZone = cleaned.split('%')[0];

  if (
    BLOCKED_HOSTNAMES.has(withoutZone) ||
    withoutZone.endsWith('.local') ||
    withoutZone.endsWith('.localhost') ||
    withoutZone.endsWith('.internal')
  ) {
    return true;
  }

  if (net.isIPv4(withoutZone)) {
    const octets = withoutZone.split('.').map(Number);
    return isPrivateOrReservedIpv4Octets(octets[0], octets[1], octets[2], octets[3]);
  }

  const ipv6 = parseIpv6Groups(withoutZone);
  if (ipv6) {
    const allZeroExceptLast = ipv6.slice(0, 7).every((g) => g === 0);
    // :: (unspecified) and ::1 (loopback)
    if (allZeroExceptLast && (ipv6[7] === 0 || ipv6[7] === 1)) {
      return true;
    }

    // fc00::/7 Unique-Local IPv6 (fc00..fdff)
    if ((ipv6[0] & 0xfe00) === 0xfc00) {
      return true;
    }

    // fe80::/10 Link-Local IPv6 (fe80..febf)
    if ((ipv6[0] & 0xffc0) === 0xfe80) {
      return true;
    }

    // ::ffff:0:0/96 IPv4-mapped IPv6 addresses
    const isIpv4Mapped = ipv6.slice(0, 5).every((g) => g === 0) && ipv6[5] === 0xffff;
    if (isIpv4Mapped) {
      const a = (ipv6[6] >> 8) & 0xff;
      const b = ipv6[6] & 0xff;
      const c = (ipv6[7] >> 8) & 0xff;
      const d = ipv6[7] & 0xff;
      return isPrivateOrReservedIpv4Octets(a, b, c, d);
    }

    // Also block IPv4-compatible IPv6 ::w.x.y.z (0:0:0:0:0:0:xxxx:yyyy)
    const isIpv4Compatible = ipv6.slice(0, 6).every((g) => g === 0);
    if (isIpv4Compatible) {
      const a = (ipv6[6] >> 8) & 0xff;
      const b = ipv6[6] & 0xff;
      const c = (ipv6[7] >> 8) & 0xff;
      const d = ipv6[7] & 0xff;
      if (isPrivateOrReservedIpv4Octets(a, b, c, d)) {
        return true;
      }
    }
  }

  return false;
}

export function validateExternalServiceUrl(
  rawUrl: string | undefined,
  requirePublicHttps: boolean,
  label: string,
): { valid: boolean; normalized?: string; reason?: string } {
  const value = (rawUrl || '').trim();
  if (!value) {
    return {
      valid: false,
      reason: requirePublicHttps
        ? `${label} is required in production/pilot environments.`
        : `${label} is missing.`,
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return { valid: false, reason: `${label} is not a valid URL.` };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: `${label} must not embed credentials.` };
  }

  if (requirePublicHttps) {
    if (parsed.protocol !== 'https:') {
      return { valid: false, reason: `${label} must use https:// in production/pilot environments.` };
    }
    if (isLocalOrPrivateHost(parsed.hostname)) {
      return {
        valid: false,
        reason: `${label} cannot point to localhost, loopback, link-local, or private IP addresses.`,
      };
    }
  } else if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, reason: `${label} must use http:// or https://.` };
  }

  return { valid: true, normalized: value.replace(/\/+$/, '') };
}
