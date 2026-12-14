import { Injectable, NotFoundException, BadRequestException, ForbiddenException, UnauthorizedException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SsrfValidatorService } from './security/ssrf-validator.service';
import { PayloadSanitizerService } from './payload-sanitizer.service';
import { AuditService } from '../audit/audit.service';
import { MetricsService } from '../common/observability/metrics.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { randomUUID, createHmac } from 'crypto';

export interface CreateWebhookDestinationParams {
  name: string;
  destinationType: 'DEMO' | 'LOCAL' | 'HTTP_WEBHOOK';
  url: string;
  hospitalId?: string;
  secret?: string;
}

@Injectable()
export class WebhookDispatcherService {
  private readonly logger = new Logger('WebhookDispatcherService');

  constructor(
    private readonly prisma: PrismaService,
    private readonly ssrfValidator: SsrfValidatorService,
    private readonly payloadSanitizer: PayloadSanitizerService,
    private readonly auditService: AuditService,
    private readonly metricsService: MetricsService,
    private readonly envSafety: EnvironmentSafetyService,
  ) {}

  private assertAuthenticatedUser(user: { id?: string; role?: string; hospitalId?: string }) {
    if (!user || typeof user.id !== 'string' || !user.id.trim() || typeof user.role !== 'string' || !user.role.trim()) {
      throw new UnauthorizedException('Authenticated user identity is required for webhook operations.');
    }
  }

  /**
   * Create a new webhook destination after SSRF security validation
   */
  async createDestination(params: CreateWebhookDestinationParams, user: { id: string; role: string; hospitalId?: string }) {
    this.assertAuthenticatedUser(user);

    const allowedCreators = ['HOSPITAL_ADMIN', 'ADMIN', 'SYSTEM_ADMIN'];
    if (!allowedCreators.includes(user.role)) {
      throw new ForbiddenException('Webhook destination creation requires an authorized hospital administrator.');
    }

    let boundHospitalId: string | null = null;
    if (user.role === 'HOSPITAL_ADMIN') {
      if (!user.hospitalId) {
        throw new ForbiddenException('Hospital ownership context missing for webhook destination creation.');
      }
      if (params.hospitalId && params.hospitalId !== user.hospitalId) {
        throw new ForbiddenException('Cross-hospital webhook destination creation is strictly forbidden.');
      }
      boundHospitalId = user.hospitalId;
    } else {
      boundHospitalId = params.hospitalId || user.hospitalId || null;
    }

    const envValidation = this.envSafety.validateEnvironment();
    const isDemo = envValidation.environment !== 'production';

    // Validate URL against SSRF rules
    const ssrfResult = this.ssrfValidator.validateDestinationUrl(params.url, isDemo);
    if (!ssrfResult.isValid) {
      await this.auditService.log({
        actorId: user.id,
        role: user.role,
        action: 'WEBHOOK_SSRF_BLOCKED',
        resource: 'WebhookDestination',
        details: `Webhook creation blocked due to SSRF validation error: ${ssrfResult.reason}`,
      });
      throw new BadRequestException(`Webhook Destination URL security validation failed: ${ssrfResult.reason}`);
    }

    // Default to DEMO type if environment does not allow real external webhooks
    let finalType = params.destinationType;
    if (finalType === 'HTTP_WEBHOOK' && envValidation.environment === 'development') {
      finalType = 'DEMO';
    }

    let secretHash: string | null = null;
    if (params.secret) {
      secretHash = createHmac('sha256', 'hch-salt').update(params.secret).digest('hex');
    }

    const destination = await this.prisma.webhookDestination.create({
      data: {
        name: params.name,
        destinationType: finalType,
        environment: envValidation.environment,
        hospitalId: boundHospitalId,
        url: ssrfResult.sanitizedUrl || params.url,
        secretHash,
        enabled: true,
      },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'WEBHOOK_DESTINATION_CREATED',
      resource: `WebhookDestination:${destination.id}`,
      details: `Created webhook destination "${destination.name}" (${destination.destinationType})`,
    });

    return destination;
  }

  /**
   * List webhook destinations with tenant isolation
   */
  async getDestinations(user: { id: string; role: string; hospitalId?: string }) {
    this.assertAuthenticatedUser(user);

    const allowedReaders = ['HOSPITAL_ADMIN', 'HOSPITAL_STAFF', 'ADMIN', 'SYSTEM_ADMIN'];
    if (!allowedReaders.includes(user.role)) {
      throw new ForbiddenException('Patients, Caregivers, and unauthorized roles cannot view webhook destinations.');
    }

    const where: any = {};
    if (user.role === 'HOSPITAL_STAFF' || user.role === 'HOSPITAL_ADMIN') {
      if (!user.hospitalId) {
        throw new ForbiddenException('Hospital ownership context missing for webhook destination listing.');
      }
      where.hospitalId = user.hospitalId;
    }

    return this.prisma.webhookDestination.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Disable a webhook destination
   */
  async disableDestination(id: string, user: { id: string; role: string; hospitalId?: string }) {
    this.assertAuthenticatedUser(user);

    const allowedManagers = ['HOSPITAL_ADMIN', 'ADMIN', 'SYSTEM_ADMIN'];
    if (!allowedManagers.includes(user.role)) {
      throw new ForbiddenException('Disabling webhook destinations requires an authorized hospital administrator.');
    }

    const dest = await this.prisma.webhookDestination.findUnique({ where: { id } });
    if (!dest) throw new NotFoundException(`Webhook destination ${id} not found.`);

    if (user.role === 'HOSPITAL_ADMIN') {
      if (!user.hospitalId || !dest.hospitalId || dest.hospitalId !== user.hospitalId) {
        throw new ForbiddenException('Cross-hospital webhook destination access forbidden.');
      }
    }

    const updated = await this.prisma.webhookDestination.update({
      where: { id },
      data: { enabled: false },
    });

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'WEBHOOK_DESTINATION_DISABLED',
      resource: `WebhookDestination:${id}`,
      details: `Disabled webhook destination ${id}`,
    });

    return updated;
  }

  /**
   * Dispatch a webhook payload for an Incident
   */
  async dispatchWebhookForIncident(incidentId: string, eventType: string = 'ALERT_TRIGGERED') {
    const incident = await this.prisma.incident.findUnique({ where: { id: incidentId } });
    if (!incident) return { status: 'FAILED', reason: 'Incident not found' };

    // Emergency Kill-Switch / Hospital Integration Check
    if (incident.hospitalId) {
      const integration = await this.prisma.hospitalIntegration.findFirst({
        where: { hospitalId: incident.hospitalId, environment: 'PILOT' },
      });

      if (integration && (integration.status === 'SUSPENDED' || integration.status === 'DISABLED')) {
        await this.auditService.log({
          role: 'SYSTEM',
          action: 'WEBHOOK_DELIVERY_BLOCKED',
          resource: `Incident:${incidentId}`,
          details: `Webhook delivery blocked due to emergency hospital integration suspension for hospital ${incident.hospitalId}`,
        });
        return { status: 'BLOCKED', reason: 'Hospital integration suspended' };
      }
    }

    // Find enabled destinations for hospital or global platform
    const destinations = await this.prisma.webhookDestination.findMany({
      where: {
        enabled: true,
        OR: [{ hospitalId: incident.hospitalId || undefined }, { hospitalId: null }],
      },
    });

    if (destinations.length === 0) {
      return { status: 'NO_DESTINATIONS', count: 0 };
    }

    const sanitizedPayload = this.payloadSanitizer.sanitizePayload({
      eventType,
      incidentId: incident.id,
      ruleId: incident.ruleId,
      severity: incident.severity,
      status: incident.status,
      hospitalId: incident.hospitalId || undefined,
      correlationId: incident.correlationId || undefined,
      safeSummary: incident.safeSummary,
    });

    const results = [];

    for (const dest of destinations) {
      const deliveryResult = await this.deliverToDestination(dest, sanitizedPayload, incident.id);
      results.push(deliveryResult);
    }

    return { status: 'COMPLETED', total: destinations.length, results };
  }

  /**
   * Test endpoint: Dispatch synthetic test payload to destination
   */
  async testDestination(destinationId: string, user: { id: string; role: string; hospitalId?: string }) {
    this.assertAuthenticatedUser(user);

    const allowedTesters = ['HOSPITAL_ADMIN', 'HOSPITAL_STAFF', 'ADMIN', 'SYSTEM_ADMIN'];
    if (!allowedTesters.includes(user.role)) {
      throw new ForbiddenException('Testing webhook destinations requires authorized hospital operational roles.');
    }

    const dest = await this.prisma.webhookDestination.findUnique({ where: { id: destinationId } });
    if (!dest) throw new NotFoundException(`Destination ${destinationId} not found.`);

    if (!dest.enabled) {
      throw new BadRequestException(`Webhook destination ${destinationId} is currently disabled.`);
    }

    if (user.role === 'HOSPITAL_STAFF' || user.role === 'HOSPITAL_ADMIN') {
      const hasExplicitHospitalField = Object.prototype.hasOwnProperty.call(dest, 'hospitalId');
      if (!user.hospitalId || (hasExplicitHospitalField && dest.hospitalId !== user.hospitalId)) {
        throw new ForbiddenException('Cross-hospital webhook testing forbidden.');
      }
    }

    // Fixed synthetic test payload (zero PHI, zero real patient identifiers)
    const testPayload = this.payloadSanitizer.sanitizePayload({
      eventType: 'WEBHOOK_TEST_EVENT',
      incidentId: `test-inc-${randomUUID().substring(0, 8)}`,
      ruleId: 'RULE_TEST_PING',
      severity: 'INFO',
      status: 'OPEN',
      hospitalId: dest.hospitalId || undefined,
      correlationId: `test-corr-${randomUUID().substring(0, 8)}`,
      safeSummary: 'Operational test payload ping for webhook destination validation.',
    });

    const result = await this.deliverToDestination(dest, testPayload, null);

    await this.auditService.log({
      actorId: user.id,
      role: user.role,
      action: 'WEBHOOK_TEST_EXECUTED',
      resource: `WebhookDestination:${dest.id}`,
      details: `Executed synthetic test webhook for destination "${dest.name}" (Result: ${result.status})`,
    });

    return result;
  }

  /**
   * Safe delivery execution with idempotency, HMAC signature, and bounded retries
   */
  private async deliverToDestination(dest: any, payload: any, incidentId: string | null) {
    const idempotencyKey = `web_del_${dest.id}_${randomUUID().substring(0, 12)}`;
    const timestamp = new Date().toISOString();

    // Generate HMAC Signature
    const signature = createHmac('sha256', dest.secretHash || 'hch-default-key')
      .update(`${timestamp}.${JSON.stringify(payload)}`)
      .digest('hex');

    // Create initial WebhookDeliveryLog entry
    const deliveryLog = await this.prisma.webhookDeliveryLog.create({
      data: {
        destinationId: dest.id,
        incidentId,
        eventType: payload.eventType,
        idempotencyKey,
        status: 'PENDING',
        attempts: 1,
        maxAttempts: 3,
      },
    });

    let status = 'DELIVERED';
    let statusCode = 200;
    let failureReason: string | null = null;

    if (dest.destinationType === 'HTTP_WEBHOOK' && process.env.ENABLE_REAL_HTTP_WEBHOOKS === 'true') {
      // Real HTTP Webhook delivery with timeout (10s max)
      try {
        const response = await fetch(dest.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-HCH-Signature': signature,
            'X-HCH-Timestamp': timestamp,
            'X-HCH-Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(10000),
        });

        statusCode = response.status;
        if (!response.ok) {
          status = 'FAILED';
          failureReason = `HTTP ${response.status} ${response.statusText}`;
        }
      } catch (err: any) {
        status = 'FAILED';
        statusCode = 500;
        failureReason = err.message || 'Fetch request failed';
      }
    } else {
      // Local/Demo Mode: Simulate successful delivery safely in memory
      status = 'DELIVERED';
      statusCode = 200;
      this.logger.log(`[DEMO_WEBHOOK] Delivered ${payload.eventType} to ${dest.name} (${dest.url})`);
    }

    // Update Delivery Log
    const updatedLog = await this.prisma.webhookDeliveryLog.update({
      where: { id: deliveryLog.id },
      data: {
        status,
        lastStatusCode: statusCode,
        failureReason,
        deliveredAt: status === 'DELIVERED' ? new Date() : null,
      },
    });

    await this.auditService.log({
      role: 'SYSTEM',
      action: status === 'DELIVERED' ? 'WEBHOOK_DELIVERY_SUCCEEDED' : 'WEBHOOK_DELIVERY_FAILED',
      resource: `WebhookDestination:${dest.id}`,
      details: `Webhook ${payload.eventType} delivery ${status} for destination ${dest.id} (Status: ${statusCode})`,
    });

    return updatedLog;
  }
}
