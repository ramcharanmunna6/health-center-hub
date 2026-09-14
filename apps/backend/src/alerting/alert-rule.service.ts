import { Injectable, Logger } from '@nestjs/common';
import { MetricsService } from '../common/observability/metrics.service';

export interface AlertRule {
  id: string;
  name: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  description: string;
  enabled: boolean;
  cooldownSeconds: number;
}

export interface RuleEvaluationResult {
  ruleId: string;
  name: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  triggered: boolean;
  safeSummary: string;
  deduplicationKey: string;
}

@Injectable()
export class AlertRuleService {
  private readonly logger = new Logger('AlertRuleService');

  // Pre-defined, deterministic alert rules
  private readonly rules: Map<string, AlertRule> = new Map([
    [
      'RULE_REPEATED_ERRORS',
      {
        id: 'RULE_REPEATED_ERRORS',
        name: 'Elevated HTTP Error Rate',
        severity: 'WARNING',
        description: 'Triggered when HTTP error rate exceeds threshold (>= 5%).',
        enabled: true,
        cooldownSeconds: 300,
      },
    ],
    [
      'RULE_READINESS_FAILURE',
      {
        id: 'RULE_READINESS_FAILURE',
        name: 'Database Readiness Failure',
        severity: 'CRITICAL',
        description: 'Triggered when PostgreSQL database readiness probe fails.',
        enabled: true,
        cooldownSeconds: 60,
      },
    ],
    [
      'RULE_INTEGRATION_FAILURE',
      {
        id: 'RULE_INTEGRATION_FAILURE',
        name: 'Hospital Integration Health Failure',
        severity: 'CRITICAL',
        description: 'Triggered when a hospital integration health state transitions to UNHEALTHY or DISCONNECTED.',
        enabled: true,
        cooldownSeconds: 180,
      },
    ],
    [
      'RULE_SECURITY_DENIALS',
      {
        id: 'RULE_SECURITY_DENIALS',
        name: 'Abnormal Security Authorization Denials',
        severity: 'WARNING',
        description: 'Triggered when RBAC or consent authorization denials spike.',
        enabled: true,
        cooldownSeconds: 300,
      },
    ],
    [
      'RULE_EMERGENCY_SUSPENSION',
      {
        id: 'RULE_EMERGENCY_SUSPENSION',
        name: 'Emergency Integration Suspension Activated',
        severity: 'CRITICAL',
        description: 'Triggered when emergency kill-switch suspends a hospital integration.',
        enabled: true,
        cooldownSeconds: 60,
      },
    ],
    [
      'RULE_WEBHOOK_DELIVERY_FAILURE',
      {
        id: 'RULE_WEBHOOK_DELIVERY_FAILURE',
        name: 'Repeated Webhook Delivery Failure',
        severity: 'WARNING',
        description: 'Triggered when webhook delivery attempts persistently fail or are blocked.',
        enabled: true,
        cooldownSeconds: 300,
      },
    ],
  ]);

  constructor(private readonly metricsService: MetricsService) {}

  /**
   * Get all registered alert rules
   */
  getRules(): AlertRule[] {
    return Array.from(this.rules.values());
  }

  /**
   * Evaluate operational conditions and return triggered alerts
   */
  evaluateSystemHealth(isDbConnected: boolean, hospitalId?: string): RuleEvaluationResult[] {
    const results: RuleEvaluationResult[] = [];
    const metrics = this.metricsService.getMetricsSummary();

    // Evaluate Rule 1: Database Readiness Failure
    if (!isDbConnected && this.rules.get('RULE_READINESS_FAILURE')?.enabled) {
      results.push({
        ruleId: 'RULE_READINESS_FAILURE',
        name: 'Database Readiness Failure',
        severity: 'CRITICAL',
        triggered: true,
        safeSummary: 'Database connectivity probe failed. System database is unavailable.',
        deduplicationKey: `RULE_READINESS_FAILURE:${hospitalId || 'GLOBAL'}`,
      });
    }

    // Evaluate Rule 2: Elevated HTTP Error Rate
    if (metrics.http.errorRatePercentage >= 5 && metrics.http.totalRequests >= 10 && this.rules.get('RULE_REPEATED_ERRORS')?.enabled) {
      results.push({
        ruleId: 'RULE_REPEATED_ERRORS',
        name: 'Elevated HTTP Error Rate',
        severity: 'WARNING',
        triggered: true,
        safeSummary: `HTTP error rate has reached ${metrics.http.errorRatePercentage}% over ${metrics.http.totalRequests} requests.`,
        deduplicationKey: `RULE_REPEATED_ERRORS:${hospitalId || 'GLOBAL'}`,
      });
    }

    // Evaluate Rule 3: Abnormal Security Authorization Denials
    if (metrics.security.authorizationDenialCount >= 10 && this.rules.get('RULE_SECURITY_DENIALS')?.enabled) {
      results.push({
        ruleId: 'RULE_SECURITY_DENIALS',
        name: 'Abnormal Security Authorization Denials',
        severity: 'WARNING',
        triggered: true,
        safeSummary: `Spike in RBAC authorization denials detected (${metrics.security.authorizationDenialCount} denials).`,
        deduplicationKey: `RULE_SECURITY_DENIALS:${hospitalId || 'GLOBAL'}`,
      });
    }

    return results;
  }

  /**
   * Manually trigger an event-based rule (e.g. Emergency Suspension or Integration Failure)
   */
  triggerEventRule(
    ruleId: string,
    hospitalId?: string,
    customSummary?: string,
  ): RuleEvaluationResult | null {
    const rule = this.rules.get(ruleId);
    if (!rule || !rule.enabled) return null;

    const safeSummary = customSummary || rule.description;
    const dedupKey = `${ruleId}:${hospitalId || 'GLOBAL'}`;

    return {
      ruleId: rule.id,
      name: rule.name,
      severity: rule.severity,
      triggered: true,
      safeSummary,
      deduplicationKey: dedupKey,
    };
  }
}
