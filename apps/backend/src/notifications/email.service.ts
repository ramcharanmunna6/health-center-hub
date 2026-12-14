import { Injectable, Logger } from '@nestjs/common';
import { validateExternalServiceUrl } from '../common/validation/public-url.util';

export interface CaregiverInvitationEmailInput {
  toEmail: string;
  patientName: string;
  relationshipType: string;
  grantedScopes: string[];
  expiresAt: Date;
  rawToken: string;
}

export interface PasswordResetEmailInput {
  toEmail: string;
  rawToken: string;
  expiresMinutes: number;
}

export interface EmailDeliveryResult {
  delivered: boolean;
  provider: 'resend' | 'webhook' | 'dev_preview' | 'disabled';
  reason?: string;
  previewLink?: string;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  private isRestrictedEnv(): boolean {
    const env = (process.env.NODE_ENV || 'development').trim().toUpperCase();
    return env.includes('PROD') || env.includes('PILOT');
  }

  private validateExternalUrl(
    rawUrl: string | undefined,
    isProdOrPilot: boolean,
    label: string,
  ): { ok: boolean; normalized?: string; reason?: string } {
    const res = validateExternalServiceUrl(rawUrl, isProdOrPilot, label);
    return { ok: res.valid, normalized: res.normalized, reason: res.reason };
  }

  private validateResendFromAddress(rawFrom: string | undefined, restricted: boolean): { ok: boolean; normalized?: string; reason?: string } {
    const value = (rawFrom || '').trim();
    if (!value) {
      if (restricted) {
        return { ok: false, reason: 'EMAIL_FROM is required in production/pilot when EMAIL_PROVIDER=resend.' };
      }
      return { ok: true, normalized: 'Health Center Hub <no-reply@healthcenterhub.local>' };
    }
    const bracketMatch = value.match(/<([^<>]+)>/);
    const emailPart = (bracketMatch ? bracketMatch[1] : value).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailPart)) {
      return { ok: false, reason: 'EMAIL_FROM is not a valid sender email address.' };
    }
    const domain = emailPart.split('@')[1] || '';
    if (restricted && (domain === 'localhost' || domain.endsWith('.local') || domain.endsWith('.internal'))) {
      return { ok: false, reason: 'EMAIL_FROM cannot use .local, .internal, or localhost domains in production/pilot.' };
    }
    return { ok: true, normalized: value };
  }

  private resolveProvider(): 'resend' | 'webhook' | 'dev_preview' | 'disabled' {
    const configured = (process.env.EMAIL_PROVIDER || '').trim().toLowerCase();
    const restricted = this.isRestrictedEnv();

    if (restricted && configured === 'dev_preview') {
      this.logger.error('EMAIL_PROVIDER=dev_preview is prohibited in production/pilot environments.');
      return 'disabled';
    }

    if (configured === 'resend' || configured === 'webhook' || configured === 'disabled') {
      return configured;
    }
    if (!restricted && (configured === 'dev_preview' || configured === '')) {
      return 'dev_preview';
    }
    if (restricted && configured) {
      this.logger.error(`Unsupported EMAIL_PROVIDER="${configured}" in production/pilot.`);
      return 'disabled';
    }
    if (restricted) {
      this.logger.error('EMAIL_PROVIDER is required in production/pilot environments (must be "resend" or "webhook").');
      return 'disabled';
    }
    return 'dev_preview';
  }

  private resolveFrontendBaseUrl(): { ok: boolean; url?: string; reason?: string } {
    const restricted = this.isRestrictedEnv();
    const raw = (process.env.FRONTEND_URL || '').trim();
    if (!raw && !restricted) {
      return { ok: true, url: 'http://localhost:3000' };
    }
    const check = this.validateExternalUrl(raw, restricted, 'FRONTEND_URL');
    return { ok: check.ok, url: check.normalized, reason: check.reason };
  }

  private maskEmail(email: string): string {
    const [local, domain] = email.split('@');
    if (!local || !domain) return '***';
    const prefix = local.slice(0, 2);
    return `${prefix}***@${domain}`;
  }

  private buildInvitationHtml(input: CaregiverInvitationEmailInput, activationUrl: string): string {
    const expiryText = input.expiresAt.toUTCString();
    const scopesText = input.grantedScopes.join(', ');
    return `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff; color: #0f172a;">
        <div style="border-bottom: 2px solid #047857; padding-bottom: 12px; margin-bottom: 20px;">
          <h2 style="margin: 0; color: #047857;">Health Center Hub</h2>
          <p style="margin: 4px 0 0; font-size: 12px; color: #64748b;">Patient-Controlled Healthcare Platform</p>
        </div>
        <p style="font-size: 14px; line-height: 1.6;">
          <strong>${this.escapeHtml(input.patientName)}</strong> has invited you to act as their authorized caregiver
          (<strong>${this.escapeHtml(input.relationshipType)}</strong>) on Health Center Hub.
        </p>
        <p style="font-size: 13px; color: #475569;">
          <strong>Approved Permissions:</strong> ${this.escapeHtml(scopesText)}
        </p>
        <p style="font-size: 13px; color: #475569;">
          <strong>Invitation Expires:</strong> ${this.escapeHtml(expiryText)}
        </p>
        <div style="margin: 24px 0;">
          <a href="${activationUrl}" style="display: inline-block; background: #047857; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600; font-size: 14px;">
            Accept &amp; Activate Caregiver Access
          </a>
        </div>
        <p style="font-size: 12px; color: #64748b;">
          If you did not expect this invitation, you can safely ignore this email. This link is single-use and expires in 24 hours.
        </p>
      </div>
    `.trim();
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private buildPasswordResetHtml(resetUrl: string, expiresMinutes: number): string {
    return `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff; color: #0f172a;">
        <div style="border-bottom: 2px solid #047857; padding-bottom: 12px; margin-bottom: 20px;">
          <h2 style="margin: 0; color: #047857;">Health Center Hub</h2>
          <p style="margin: 4px 0 0; font-size: 12px; color: #64748b;">Account Security &amp; Password Reset</p>
        </div>
        <p style="font-size: 14px; line-height: 1.6;">
          We received a request to reset your Health Center Hub account password.
        </p>
        <p style="font-size: 13px; color: #475569;">
          This link is single-use and expires in <strong>${this.escapeHtml(String(expiresMinutes))} minutes</strong>.
        </p>
        <div style="margin: 24px 0;">
          <a href="${resetUrl}" style="display: inline-block; background: #047857; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600; font-size: 14px;">
            Reset Password
          </a>
        </div>
        <p style="font-size: 12px; color: #64748b;">
          If you did not request a password reset, you can safely ignore this email.
        </p>
      </div>
    `.trim();
  }

  private async dispatchHtmlEmail(params: {
    toEmail: string;
    subject: string;
    html: string;
    previewLink: string;
    logLabel: string;
    expiresAt?: Date;
  }): Promise<EmailDeliveryResult> {
    const restricted = this.isRestrictedEnv();
    const configured = (process.env.EMAIL_PROVIDER || '').trim().toLowerCase();
    const maskedRecipient = this.maskEmail(params.toEmail);

    if (restricted && configured === 'dev_preview') {
      this.logger.error(`Rejected EMAIL_PROVIDER=dev_preview in production/pilot for ${maskedRecipient}.`);
      return {
        delivered: false,
        provider: 'disabled',
        reason: 'EMAIL_PROVIDER=dev_preview is prohibited in production/pilot environments.',
      };
    }

    const provider = this.resolveProvider();

    if (provider === 'disabled') {
      this.logger.warn(`Email delivery disabled; ${params.logLabel} not emailed to ${maskedRecipient}.`);
      return {
        delivered: false,
        provider: 'disabled',
        reason: 'No email provider is configured (set EMAIL_PROVIDER and credentials).',
      };
    }

    if (provider === 'dev_preview') {
      const expiryInfo = params.expiresAt ? ` (expires ${params.expiresAt.toISOString()})` : '';
      this.logger.log(`[DevPreview] ${params.logLabel} prepared for ${maskedRecipient}${expiryInfo}. Token omitted from logs.`);
      return {
        delivered: false,
        provider: 'dev_preview',
        reason: 'Development preview mode: no external email sent.',
        previewLink: params.previewLink,
      };
    }

    if (provider === 'resend') {
      const apiKey = (process.env.RESEND_API_KEY || '').trim();
      const fromCheck = this.validateResendFromAddress(process.env.EMAIL_FROM, restricted);
      if (!apiKey) {
        this.logger.error('EMAIL_PROVIDER=resend but RESEND_API_KEY is missing.');
        return {
          delivered: false,
          provider: 'resend',
          reason: 'RESEND_API_KEY is not configured.',
        };
      }
      if (!fromCheck.ok || !fromCheck.normalized) {
        this.logger.error(`EMAIL_PROVIDER=resend invalid sender configuration: ${fromCheck.reason}`);
        return {
          delivered: false,
          provider: 'resend',
          reason: fromCheck.reason || 'EMAIL_FROM is not safely configured.',
        };
      }
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromCheck.normalized,
            to: [params.toEmail],
            subject: params.subject,
            html: params.html,
          }),
        });
        if (!res.ok) {
          this.logger.error(`Resend API returned status ${res.status} for ${maskedRecipient}`);
          return {
            delivered: false,
            provider: 'resend',
            reason: `Email provider returned status ${res.status}.`,
          };
        }
        this.logger.log(`${params.logLabel} dispatched via Resend to ${maskedRecipient}`);
        return { delivered: true, provider: 'resend' };
      } catch (err: any) {
        this.logger.error(`Resend delivery error for ${maskedRecipient}: ${err?.message || 'unknown'}`);
        return {
          delivered: false,
          provider: 'resend',
          reason: 'Email provider network failure.',
        };
      }
    }

    if (provider === 'webhook') {
      const webhookCheck = this.validateExternalUrl(process.env.EMAIL_WEBHOOK_URL, restricted, 'EMAIL_WEBHOOK_URL');
      if (!webhookCheck.ok || !webhookCheck.normalized) {
        this.logger.error(`Invalid EMAIL_WEBHOOK_URL: ${webhookCheck.reason}`);
        return {
          delivered: false,
          provider: 'webhook',
          reason: webhookCheck.reason || 'EMAIL_WEBHOOK_URL is not safely configured.',
        };
      }
      try {
        const res = await fetch(webhookCheck.normalized, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: params.toEmail,
            subject: params.subject,
            html: params.html,
            ...(params.expiresAt ? { expiresAt: params.expiresAt.toISOString() } : {}),
          }),
        });
        if (!res.ok) {
          this.logger.error(`Email webhook returned status ${res.status} for ${maskedRecipient}`);
          return {
            delivered: false,
            provider: 'webhook',
            reason: `Email webhook returned status ${res.status}.`,
          };
        }
        this.logger.log(`${params.logLabel} dispatched via webhook to ${maskedRecipient}`);
        return { delivered: true, provider: 'webhook' };
      } catch (err: any) {
        this.logger.error(`Email webhook delivery error for ${maskedRecipient}: ${err?.message || 'unknown'}`);
        return {
          delivered: false,
          provider: 'webhook',
          reason: 'Email webhook network failure.',
        };
      }
    }

    return { delivered: false, provider: 'disabled', reason: 'Unsupported email provider.' };
  }

  async sendPasswordResetEmail(input: PasswordResetEmailInput): Promise<EmailDeliveryResult> {
    const restricted = this.isRestrictedEnv();
    const configured = (process.env.EMAIL_PROVIDER || '').trim().toLowerCase();
    const maskedRecipient = this.maskEmail(input.toEmail);

    if (restricted && configured === 'dev_preview') {
      this.logger.error(`Rejected EMAIL_PROVIDER=dev_preview in production/pilot for ${maskedRecipient}.`);
      return {
        delivered: false,
        provider: 'disabled',
        reason: 'EMAIL_PROVIDER=dev_preview is prohibited in production/pilot environments.',
      };
    }

    const frontendCheck = this.resolveFrontendBaseUrl();
    if (!frontendCheck.ok || !frontendCheck.url) {
      this.logger.error(`Invalid FRONTEND_URL for password reset email to ${maskedRecipient}: ${frontendCheck.reason}`);
      return {
        delivered: false,
        provider: 'disabled',
        reason: frontendCheck.reason || 'FRONTEND_URL is invalid.',
      };
    }

    const resetUrl = `${frontendCheck.url}/reset-password#token=${encodeURIComponent(input.rawToken)}`;
    const html = this.buildPasswordResetHtml(resetUrl, input.expiresMinutes);
    return this.dispatchHtmlEmail({
      toEmail: input.toEmail,
      subject: 'Health Center Hub: Password Reset Request',
      html,
      previewLink: resetUrl,
      logLabel: 'Password reset email',
      expiresAt: new Date(Date.now() + input.expiresMinutes * 60 * 1000),
    });
  }

  async sendCaregiverInvitationEmail(input: CaregiverInvitationEmailInput): Promise<EmailDeliveryResult> {
    const restricted = this.isRestrictedEnv();
    const configured = (process.env.EMAIL_PROVIDER || '').trim().toLowerCase();
    const maskedRecipient = this.maskEmail(input.toEmail);

    if (restricted && configured === 'dev_preview') {
      this.logger.error(`Rejected EMAIL_PROVIDER=dev_preview in production/pilot for ${maskedRecipient}.`);
      return {
        delivered: false,
        provider: 'disabled',
        reason: 'EMAIL_PROVIDER=dev_preview is prohibited in production/pilot environments.',
      };
    }

    const frontendCheck = this.resolveFrontendBaseUrl();
    if (!frontendCheck.ok || !frontendCheck.url) {
      this.logger.error(`Invalid FRONTEND_URL for invitation email to ${maskedRecipient}: ${frontendCheck.reason}`);
      return {
        delivered: false,
        provider: 'disabled',
        reason: frontendCheck.reason || 'FRONTEND_URL is invalid.',
      };
    }

    const activationUrl = `${frontendCheck.url}/caregiver/activate#token=${encodeURIComponent(input.rawToken)}`;
    const html = this.buildInvitationHtml(input, activationUrl);
    return this.dispatchHtmlEmail({
      toEmail: input.toEmail,
      subject: `Health Center Hub: Caregiver Invitation from ${input.patientName}`,
      html,
      previewLink: activationUrl,
      logLabel: 'Caregiver invitation',
      expiresAt: input.expiresAt,
    });
  }
}
