import { EmailService } from './email.service';
import { EnvironmentSafetyService } from '../common/environment-safety.service';

describe('EmailService & EnvironmentSafetyService', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('returns previewLink in development dev_preview mode without pretending external delivery', async () => {
    process.env.NODE_ENV = 'development';
    process.env.EMAIL_PROVIDER = 'dev_preview';
    process.env.FRONTEND_URL = 'http://localhost:3000';

    const svc = new EmailService();
    const rawToken = 'a'.repeat(64);
    const res = await svc.sendCaregiverInvitationEmail({
      toEmail: 'caregiver@example.com',
      patientName: 'Alice Patient',
      relationshipType: 'FAMILY_MEMBER',
      grantedScopes: ['APPOINTMENTS'],
      expiresAt: new Date(Date.now() + 86400000),
      rawToken,
    });

    expect(res.delivered).toBe(false);
    expect(res.provider).toBe('dev_preview');
    expect(res.previewLink).toBe(`http://localhost:3000/caregiver/activate#token=${rawToken}`);
  });

  it('rejects dev_preview in production and refuses HTTP/localhost/credentialed FRONTEND_URL', async () => {
    process.env.NODE_ENV = 'production';
    process.env.EMAIL_PROVIDER = 'dev_preview';
    process.env.FRONTEND_URL = 'https://healthcenterhub.example.com';

    const svc = new EmailService();
    const res = await svc.sendCaregiverInvitationEmail({
      toEmail: 'caregiver@example.com',
      patientName: 'Alice Patient',
      relationshipType: 'FAMILY_MEMBER',
      grantedScopes: ['APPOINTMENTS'],
      expiresAt: new Date(Date.now() + 86400000),
      rawToken: 'b'.repeat(64),
    });
    expect(res.delivered).toBe(false);
    expect(res.provider).toBe('disabled');
    expect(res.previewLink).toBeUndefined();
    expect(res.reason).toContain('prohibited');

    const safety = new EnvironmentSafetyService();
    process.env.DATABASE_URL = 'postgresql://user:pass@db.example.com:6543/postgres?pgbouncer=true&sslmode=require';
    process.env.DIRECT_URL = 'postgresql://user:pass@db.example.com:5432/postgres?sslmode=require';
    process.env.JWT_SECRET = 'x'.repeat(40);
    process.env.CORS_ORIGINS = 'https://healthcenterhub.example.com';
    process.env.ALLOWED_DOMAINS = 'healthcenterhub.example.com';

    // Rejects dev_preview in production
    expect(safety.validateEnvironment().isValid).toBe(false);

    // Rejects HTTP frontend URL
    process.env.EMAIL_PROVIDER = 'resend';
    process.env.RESEND_API_KEY = 're_test_123';
    process.env.FRONTEND_URL = 'http://healthcenterhub.example.com';
    expect(safety.validateEnvironment().isValid).toBe(false);

    // Rejects localhost URL in production
    process.env.FRONTEND_URL = 'https://localhost:3000';
    expect(safety.validateEnvironment().isValid).toBe(false);

    // Rejects credentials inside URL
    process.env.FRONTEND_URL = 'https://user:pass@healthcenterhub.example.com';
    expect(safety.validateEnvironment().isValid).toBe(false);
  });

  it('returns delivered=false when webhook provider fails in production', async () => {
    process.env.NODE_ENV = 'production';
    process.env.EMAIL_PROVIDER = 'webhook';
    process.env.EMAIL_WEBHOOK_URL = 'https://mailer.example.com/hook';
    process.env.FRONTEND_URL = 'https://healthcenterhub.example.com';

    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 502,
      text: async () => 'Bad Gateway',
    } as any);

    const svc = new EmailService();
    const res = await svc.sendCaregiverInvitationEmail({
      toEmail: 'caregiver@example.com',
      patientName: 'Alice Patient',
      relationshipType: 'FAMILY_MEMBER',
      grantedScopes: ['APPOINTMENTS'],
      expiresAt: new Date(Date.now() + 86400000),
      rawToken: 'c'.repeat(64),
    });

    expect(res.delivered).toBe(false);
    fetchSpy.mockRestore();
  });

  it('requires explicit supported EMAIL_PROVIDER, valid EMAIL_FROM for resend, and rejects IPv6 loopback/private URLs', async () => {
    process.env.NODE_ENV = 'production';
    process.env.DATABASE_URL = 'postgresql://user:pass@db.example.com:6543/postgres?pgbouncer=true&sslmode=require';
    process.env.DIRECT_URL = 'postgresql://user:pass@db.example.com:5432/postgres?sslmode=require';
    process.env.JWT_SECRET = 'x'.repeat(48);
    process.env.FRONTEND_URL = 'https://app.healthcenterhub.example';
    process.env.CORS_ORIGINS = 'https://app.healthcenterhub.example';
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key-test';
    delete process.env.EMAIL_PROVIDER;
    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_FROM;
    delete process.env.EMAIL_WEBHOOK_URL;
    delete process.env.SKIP_SCHEMA_READINESS_CHECK;

    const safety = new EnvironmentSafetyService();

    // Missing EMAIL_PROVIDER rejected
    let val = safety.validateEnvironment();
    expect(val.isValid).toBe(false);
    expect(val.missingRequired.some((m) => m.includes('EMAIL_PROVIDER'))).toBe(true);

    // Unsupported EMAIL_PROVIDER rejected
    process.env.EMAIL_PROVIDER = 'mailgun';
    val = safety.validateEnvironment();
    expect(val.isValid).toBe(false);
    expect(val.missingRequired.some((m) => m.includes('Unsupported email provider'))).toBe(true);

    // Resend missing RESEND_API_KEY + EMAIL_FROM rejected
    process.env.EMAIL_PROVIDER = 'resend';
    process.env.RESEND_API_KEY = 're_test_123';
    val = safety.validateEnvironment();
    expect(val.isValid).toBe(false);
    expect(val.missingRequired.some((m) => m.includes('EMAIL_FROM'))).toBe(true);

    // .local sender domain rejected in production
    process.env.EMAIL_FROM = 'Health Center Hub <no-reply@healthcenterhub.local>';
    val = safety.validateEnvironment();
    expect(val.isValid).toBe(false);

    // EmailService refuses Resend delivery when EMAIL_FROM is missing or .local in production
    const emailSvc = new EmailService();
    const incompleteSend = await emailSvc.sendCaregiverInvitationEmail({
      toEmail: 'cg@example.com',
      patientName: 'Alice Patient',
      relationshipType: 'FAMILY_MEMBER',
      grantedScopes: ['APPOINTMENTS'],
      expiresAt: new Date(Date.now() + 86400000),
      rawToken: 'd'.repeat(64),
    });
    expect(incompleteSend.delivered).toBe(false);

    // Valid Resend configuration passes in production
    process.env.EMAIL_FROM = 'Health Center Hub <noreply@healthcenterhub.example>';
    expect(safety.validateEnvironment().isValid).toBe(true);

    // SKIP_SCHEMA_READINESS_CHECK=true rejected in production and pilot
    process.env.SKIP_SCHEMA_READINESS_CHECK = 'true';
    expect(safety.validateEnvironment().isValid).toBe(false);
    process.env.NODE_ENV = 'pilot';
    expect(safety.validateEnvironment().isValid).toBe(false);
    delete process.env.SKIP_SCHEMA_READINESS_CHECK;
    process.env.NODE_ENV = 'production';

    // IPv6 loopback, ULA (fc00::/7), link-local (fe80::/10), and IPv4-mapped private IPv6 rejected
    const badUrls = [
      'https://[::1]:3000',
      'https://[::]',
      'https://[fc00::1]',
      'https://[fd12:3456:789a::1]/hook',
      'https://[fe80::1ff:fe23:4567:890a]',
      'https://[::ffff:127.0.0.1]/hook',
      'https://[::ffff:10.0.0.1]/hook',
      'https://[::ffff:169.254.169.254]/latest/meta-data',
      'https://100.64.0.1/hook',
      'https://service.internal/hook',
    ];
    for (const url of badUrls) {
      expect(safety.validatePublicHttpsUrl(url, 'EMAIL_WEBHOOK_URL').valid).toBe(false);
    }

    expect(safety.validatePublicHttpsUrl('https://hooks.healthcenterhub.example/email', 'EMAIL_WEBHOOK_URL').valid).toBe(true);
  });
});
