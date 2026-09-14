import { Injectable, Logger } from '@nestjs/common';
import { URL } from 'url';

export interface SsrfValidationResult {
  isValid: boolean;
  reason?: string;
  sanitizedUrl?: string;
}

@Injectable()
export class SsrfValidatorService {
  private readonly logger = new Logger('SsrfValidatorService');

  // Private IPv4 CIDR / Subnet checks
  private readonly PRIVATE_IP_PATTERNS = [
    /^127\./,                     // Loopback
    /^10\./,                      // 10.0.0.0/8
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./, // 172.16.0.0/12
    /^192\.168\./,                // 192.168.0.0/16
    /^169\.254\./,                // 169.254.0.0/16 (Link Local & AWS/Cloud Metadata 169.254.169.254)
    /^0\./,                       // 0.0.0.0/8
  ];

  // Private IPv6 Patterns
  private readonly PRIVATE_IPV6_PATTERNS = [
    /^::1$/,                      // Loopback
    /^fc00:/i,                    // Unique local unicast
    /^fe80:/i,                    // Link local
  ];

  // Forbidden hostnames
  private readonly BLOCKED_HOSTNAMES = [
    'localhost',
    'localhost.localdomain',
    'loopback',
    'metadata.google.internal',
    '169.254.169.254',
  ];

  /**
   * Validate a destination URL for SSRF security risks.
   * Enforces protocol safety, IP range blocking, hostname validation, and credential protection.
   */
  validateDestinationUrl(rawUrl: string, allowHttpForLocalDemo = true): SsrfValidationResult {
    if (!rawUrl || typeof rawUrl !== 'string') {
      return { isValid: false, reason: 'URL string is required and cannot be empty.' };
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl.trim());
    } catch {
      return { isValid: false, reason: 'Malformed URL structure.' };
    }

    const protocol = parsedUrl.protocol.toLowerCase();

    // Protocol check: Allow https, or http strictly if demo mode permits
    if (protocol !== 'https:' && protocol !== 'http:') {
      return { isValid: false, reason: `Forbidden URL scheme "${protocol}". Only http/https supported.` };
    }

    if (protocol === 'http:' && !allowHttpForLocalDemo) {
      return { isValid: false, reason: 'HTTP protocol disallowed in production/pilot environments. HTTPS is required.' };
    }

    // Credentials in URL check (e.g. http://user:pass@host)
    if (parsedUrl.username || parsedUrl.password) {
      return { isValid: false, reason: 'URL must not embed user credentials or passwords.' };
    }

    const hostname = parsedUrl.hostname.toLowerCase();

    // Blocked hostname check
    if (this.BLOCKED_HOSTNAMES.includes(hostname)) {
      this.logger.warn(`SSRF Blocked: Destination URL matches blocked hostname "${hostname}"`);
      return { isValid: false, reason: `Blocked hostname "${hostname}". Localhost and cloud metadata access are forbidden.` };
    }

    // Private IPv4 check
    for (const pattern of this.PRIVATE_IP_PATTERNS) {
      if (pattern.test(hostname)) {
        this.logger.warn(`SSRF Blocked: Destination IP matches private range "${hostname}"`);
        return { isValid: false, reason: `Blocked IP address "${hostname}". Private network access is forbidden.` };
      }
    }

    // Private IPv6 check
    for (const pattern of this.PRIVATE_IPV6_PATTERNS) {
      if (pattern.test(hostname)) {
        this.logger.warn(`SSRF Blocked: Destination IPv6 matches private range "${hostname}"`);
        return { isValid: false, reason: `Blocked IPv6 address "${hostname}". Private network access is forbidden.` };
      }
    }

    // Port check: Block sensitive internal management ports (e.g. 22, 6379, 9200, 2375)
    const port = parsedUrl.port ? parseInt(parsedUrl.port, 10) : (protocol === 'https:' ? 443 : 80);
    const BLOCKED_PORTS = [22, 23, 25, 6379, 11211, 9200, 2375, 2376, 3306, 5432, 27017];

    if (BLOCKED_PORTS.includes(port)) {
      return { isValid: false, reason: `Blocked destination port ${port}. Internal infrastructure ports are forbidden.` };
    }

    return {
      isValid: true,
      sanitizedUrl: parsedUrl.origin + parsedUrl.pathname + parsedUrl.search,
    };
  }
}
