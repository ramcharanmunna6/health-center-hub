import { Injectable, BadRequestException } from '@nestjs/common';

export interface UrlValidationResult {
  isValid: boolean;
  normalizedUrl?: string;
  rejectionReason?: string;
}

/**
 * M11.7 Network & SSRF Safety Service
 *
 * Enforces strict outbound network safety boundaries for hospital integration endpoints.
 * Protects against Server-Side Request Forgery (SSRF), loopback access, private network scanning,
 * and unsafe protocol handlers.
 */
@Injectable()
export class NetworkSafetyService {
  private readonly ALLOWED_PROTOCOLS = ['https:', 'http:'];
  private readonly BLOCKED_HOSTNAMES = [
    'localhost',
    'loopback',
    '127.0.0.1',
    '0.0.0.0',
    '::1',
    '169.254.169.254', // AWS/GCP Instance Metadata Service
    'metadata.google.internal',
  ];

  /**
   * Validates an outbound endpoint URL for SSRF, protocol safety, and IP range constraints.
   */
  validateOutboundUrl(urlStr: string, isProduction: boolean = false): UrlValidationResult {
    if (!urlStr || typeof urlStr !== 'string' || urlStr.trim() === '') {
      return {
        isValid: false,
        rejectionReason: 'URL string is required.',
      };
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(urlStr.trim());
    } catch {
      return {
        isValid: false,
        rejectionReason: 'Malformed endpoint URL.',
      };
    }

    // 1. Protocol Safety
    if (!this.ALLOWED_PROTOCOLS.includes(parsedUrl.protocol)) {
      return {
        isValid: false,
        rejectionReason: `Unsafe protocol "${parsedUrl.protocol}". Only HTTPS (or HTTP in non-production) endpoints are permitted.`,
      };
    }

    if (isProduction && parsedUrl.protocol === 'http:') {
      return {
        isValid: false,
        rejectionReason: 'HTTP protocol is strictly prohibited in PRODUCTION environment. HTTPS is required.',
      };
    }

    const hostname = parsedUrl.hostname.toLowerCase();

    // 2. Blocked Hostnames & Cloud Metadata IPs
    if (this.BLOCKED_HOSTNAMES.includes(hostname)) {
      return {
        isValid: false,
        rejectionReason: `Access to internal host/metadata endpoint "${hostname}" is prohibited (SSRF protection).`,
      };
    }

    // 3. Private IP Subnet Range Guard
    if (this.isPrivateIp(hostname)) {
      return {
        isValid: false,
        rejectionReason: `Access to private IP address range "${hostname}" is prohibited (SSRF protection).`,
      };
    }

    return {
      isValid: true,
      normalizedUrl: parsedUrl.href,
    };
  }

  /**
   * Alias for validateOutboundUrl returning { isValid, reason, normalizedUrl }.
   */
  validateUrl(urlStr: string, isProduction: boolean = false): { isValid: boolean; reason?: string; normalizedUrl?: string } {
    const res = this.validateOutboundUrl(urlStr, isProduction);
    return {
      isValid: res.isValid,
      reason: res.rejectionReason,
      normalizedUrl: res.normalizedUrl,
    };
  }

  /**
   * Asserts outbound URL safety or throws BadRequestException.
   */
  assertValidOutboundUrl(urlStr: string, isProduction: boolean = false): string {
    const result = this.validateOutboundUrl(urlStr, isProduction);
    if (!result.isValid) {
      throw new BadRequestException(`Network Security Violation: ${result.rejectionReason}`);
    }
    return result.normalizedUrl!;
  }

  /**
   * Check if hostname is an IPv4 address within RFC 1918 / RFC 3927 private ranges.
   */
  private isPrivateIp(hostname: string): boolean {
    // Regex for IPv4
    const ipv4Regex = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
    const match = hostname.match(ipv4Regex);
    if (!match) return false;

    const [, oct1, oct2] = match.map(Number);

    // 127.0.0.0/8 (Loopback)
    if (oct1 === 127) return true;
    // 10.0.0.0/8 (Private)
    if (oct1 === 10) return true;
    // 172.16.0.0/12 (Private)
    if (oct1 === 172 && oct2 >= 16 && oct2 <= 31) return true;
    // 192.168.0.0/16 (Private)
    if (oct1 === 192 && oct2 === 168) return true;
    // 169.254.0.0/16 (Link-local / Metadata)
    if (oct1 === 169 && oct2 === 254) return true;
    // 0.0.0.0/8
    if (oct1 === 0) return true;

    return false;
  }
}
