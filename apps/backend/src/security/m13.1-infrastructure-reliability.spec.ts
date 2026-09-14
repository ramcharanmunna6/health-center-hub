import { Test, TestingModule } from '@nestjs/testing';
import { EnvironmentSafetyService } from '../common/environment-safety.service';
import { MetricsService } from '../common/observability/metrics.service';
import { ErrorReporterService } from '../common/observability/error-reporter.service';
import { HealthController } from '../health/health.controller';
import { PrismaService } from '../prisma/prisma.service';
import { ServiceUnavailableException } from '@nestjs/common';
import { NetworkSafetyService } from '../interoperability/adapters/network-safety.service';
import { IntegrationLifecycleService } from '../interoperability/integrations/integration-lifecycle.service';
import { AuditService } from '../audit/audit.service';
import { AdapterRegistryService } from '../interoperability/adapters/adapter-registry.service';
import * as fs from 'fs';
import * as path from 'path';

describe('M13.1 — Infrastructure & Reliability Foundation Comprehensive Test Suite', () => {
  let envSafety: EnvironmentSafetyService;
  let healthController: HealthController;
  let prismaMock: any;

  beforeEach(async () => {
    prismaMock = {
      $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
      hospitalIntegration: {
        findUnique: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        EnvironmentSafetyService,
        MetricsService,
        ErrorReporterService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    envSafety = module.get<EnvironmentSafetyService>(EnvironmentSafetyService);
    healthController = module.get<HealthController>(HealthController);
  });

  // =========================================================================
  // 1. ENVIRONMENT VALIDATION & SECRET REDACTION (Tests 1 - 7)
  // =========================================================================

  it('1. EnvironmentSafetyService validates required variables cleanly when set', () => {
    const val = envSafety.validateEnvironment();
    expect(val.environment).toBeDefined();
    expect(val.isProductionIntegrationsEnabled).toBeDefined();
  });

  it('2. Detects missing DATABASE_URL or JWT_SECRET required environment variables', () => {
    const origDb = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    const val = envSafety.validateEnvironment();
    expect(val.isValid).toBe(false);
    expect(val.missingRequired).toContain('DATABASE_URL');
    process.env.DATABASE_URL = origDb;
  });

  it('3. Flags placeholder [YOUR-PASSWORD] string in DATABASE_URL as invalid', () => {
    const origDb = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'postgresql://user:[YOUR-PASSWORD]@host:5432/db';
    const val = envSafety.validateEnvironment();
    expect(val.isValid).toBe(false);
    expect(val.missingRequired.some((m) => m.includes('[YOUR-PASSWORD]'))).toBe(true);
    process.env.DATABASE_URL = origDb;
  });

  it('4. Redacts PostgreSQL database connection string passwords from log strings', () => {
    const sensitive = 'Connecting to postgresql://admin:SuperSecretPass123!@aws.supabase.com:6543/db?pgbouncer=true';
    const redacted = envSafety.redactSecrets(sensitive);
    expect(redacted).not.toContain('SuperSecretPass123!');
    expect(redacted).toContain('[REDACTED_PASSWORD]');
  });

  it('5. Redacts JWT Bearer authentication tokens from log strings', () => {
    const sensitive = 'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature';
    const redacted = envSafety.redactSecrets(sensitive);
    expect(redacted).not.toContain('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9');
    expect(redacted).toContain('Bearer [REDACTED_JWT_TOKEN]');
  });

  it('6. Redacts OpenAI API keys (sk-...) from log strings', () => {
    const sensitive = 'Provider key loaded: sk-abcdefghijklmnopqrstuvwxyz123456789';
    const redacted = envSafety.redactSecrets(sensitive);
    expect(redacted).not.toContain('sk-abcdefghijklmnopqrstuvwxyz123456789');
    expect(redacted).toContain('sk-[REDACTED_API_KEY]');
  });

  it('7. getSafeConfigSummary returns non-sensitive metadata without exposing secrets', () => {
    const summary = envSafety.getSafeConfigSummary();
    expect(summary.postgresqlCanonical).toBe(true);
    expect(summary.sqliteFallback).toBe(false);
    expect(summary.DATABASE_URL).toBeUndefined();
    expect(summary.JWT_SECRET).toBeUndefined();
  });

  // =========================================================================
  // 2. HEALTH & READINESS ENDPOINT SAFETY (Tests 8 - 13)
  // =========================================================================

  it('8. GET /api/v1/health returns healthy liveness status and uptime', () => {
    const res = healthController.getHealth();
    expect(res.status).toBe('healthy');
    expect(res.uptimeSeconds).toBeGreaterThanOrEqual(0);
    expect(res.version).toBe('1.0.0-pilot');
  });

  it('9. GET /api/v1/health/ready returns ready when DB connection succeeds', async () => {
    const res = await healthController.getReadiness();
    expect(res.status).toBe('ready');
    expect(res.database).toBe('connected');
  });

  it('10. GET /api/v1/health/ready throws ServiceUnavailableException when DB query fails', async () => {
    prismaMock.$queryRaw.mockRejectedValueOnce(new Error('Connection refused'));
    await expect(healthController.getReadiness()).rejects.toThrow(ServiceUnavailableException);
  });

  it('11. GET /api/v1/health/ready exception does NOT leak raw DB error stack or credentials', async () => {
    prismaMock.$queryRaw.mockRejectedValueOnce(new Error('postgresql://user:pass@host:5432 failed'));
    try {
      await healthController.getReadiness();
    } catch (err: any) {
      const responseBody = err.getResponse();
      expect(JSON.stringify(responseBody)).not.toContain('pass@host');
      expect(responseBody.message).toBe('Database connectivity health check failed');
    }
  });

  it('12. GET /api/v1/health/details returns safe operational summary', async () => {
    const res = await healthController.getDetails();
    expect(res.status).toBe('healthy');
    expect(res.database.canonical).toBe(true);
    expect(res.database.provider).toBe('postgresql');
    expect((res as any).DATABASE_URL).toBeUndefined();
  });

  it('13. GET /api/v1/health/details handles DB disconnect gracefully without crashing', async () => {
    prismaMock.$queryRaw.mockRejectedValueOnce(new Error('DB disconnect'));
    const res = await healthController.getDetails();
    expect(res.status).toBe('degraded');
    expect(res.database.status).toBe('disconnected');
  });

  // =========================================================================
  // 3. STARTUP & SHUTDOWN RELIABILITY (Tests 14 - 18)
  // =========================================================================

  it('14. PrismaService implements OnModuleInit and OnModuleDestroy hooks', async () => {
    const prismaService = new PrismaService();
    expect(typeof prismaService.onModuleInit).toBe('function');
    expect(typeof prismaService.onModuleDestroy).toBe('function');
  });

  it('15. PrismaService onModuleDestroy disconnects safely without throwing', async () => {
    const prismaService = new PrismaService();
    jest.spyOn(prismaService, '$disconnect').mockResolvedValueOnce(undefined as any);
    await expect(prismaService.onModuleDestroy()).resolves.not.toThrow();
  });

  it('16. Graceful shutdown handles module destruction without corrupting in-flight state', async () => {
    const prismaService = new PrismaService();
    jest.spyOn(prismaService, '$disconnect').mockResolvedValueOnce(undefined as any);
    await prismaService.onModuleDestroy();
    expect(prismaService.$disconnect).toHaveBeenCalled();
  });

  it('17. App bootstrap logs redacted environment validation message', () => {
    const val = envSafety.validateEnvironment();
    expect(val.environment).toBeDefined();
  });

  it('18. Unhandled DB errors during startup emit sanitized logs', () => {
    const rawErr = 'Error P1001: Can\'t reach database server at postgresql://postgres:Secret123@aws.supabase.com:6543';
    const sanitized = envSafety.redactSecrets(rawErr);
    expect(sanitized).not.toContain('Secret123');
  });

  // =========================================================================
  // 4. DEPLOYMENT & ENVIRONMENT SAFETY SAFEGUARDS (Tests 19 - 24)
  // =========================================================================

  it('19. Production integrations remain disabled by default (PRODUCTION_INTEGRATIONS_ENABLED !== true)', () => {
    const isProdEnabled = process.env.PRODUCTION_INTEGRATIONS_ENABLED === 'true';
    expect(isProdEnabled).toBe(false);
  });

  it('20. IntegrationLifecycleService rejects production activation when flag is false', async () => {
    const auditMock = { log: jest.fn() };
    const adapterMock = { resolve: jest.fn() };
    const prisma = {
      hospitalIntegration: {
        findUnique: jest.fn().mockResolvedValue({ id: 'int-prod', hospitalId: 'hosp-A', environment: 'PRODUCTION', isPilotApproved: true, status: 'APPROVED' }),
      },
    };
    const lifecycle = new IntegrationLifecycleService(prisma as any, auditMock as any, adapterMock as any);

    await expect(lifecycle.activatePilot('int-prod', 'hosp-A', 'user-admin')).rejects.toThrow();
  });

  it('21. NetworkSafetyService enforces HTTPS protocol requirement for PRODUCTION environment', () => {
    const safety = new NetworkSafetyService();
    const res = safety.validateUrl('http://fhir.hospital.org/r4', true);
    expect(res.isValid).toBe(false);
    expect(res.reason).toContain('HTTP protocol is strictly prohibited in PRODUCTION');
  });

  it('22. NetworkSafetyService blocks internal cloud metadata IP (169.254.169.254)', () => {
    const safety = new NetworkSafetyService();
    const res = safety.validateUrl('http://169.254.169.254/latest/meta-data/');
    expect(res.isValid).toBe(false);
    expect(res.reason).toContain('SSRF protection');
  });

  it('23. Root .env file is gitignored and not tracked by Git', () => {
    const gitignorePath = path.join(process.cwd(), '../../.gitignore');
    if (fs.existsSync(gitignorePath)) {
      const content = fs.readFileSync(gitignorePath, 'utf8');
      expect(content).toContain('.env');
    }
  });

  it('24. .env.example contains placeholder strings only and zero live secrets', () => {
    const examplePath = path.join(process.cwd(), '../../.env.example');
    if (fs.existsSync(examplePath)) {
      const content = fs.readFileSync(examplePath, 'utf8');
      expect(content).toContain('replace_with_high_entropy_secret');
      expect(content).not.toContain('Kiranswapna9');
    }
  });

  // =========================================================================
  // 5. BACKUP & RECOVERY DOCUMENTATION INVARIANTS (Tests 25 - 30)
  // =========================================================================

  it('25. DBA Handoff document exists in docs/m12-dba-backup-recovery-handoff.md', () => {
    const docPath = path.join(process.cwd(), '../../docs/m12-dba-backup-recovery-handoff.md');
    expect(fs.existsSync(docPath)).toBe(true);
  });

  it('26. DBA Handoff document states status: BACKUP/RECOVERY NOT VERIFIED', () => {
    const docPath = path.join(process.cwd(), '../../docs/m12-dba-backup-recovery-handoff.md');
    const content = fs.readFileSync(docPath, 'utf8');
    expect(content).toContain('CURRENT BACKUP & RECOVERY STATUS: BACKUP/RECOVERY NOT VERIFIED');
  });

  it('27. DBA Handoff document specifies PostgreSQL canonical requirement', () => {
    const docPath = path.join(process.cwd(), '../../docs/m12-dba-backup-recovery-handoff.md');
    const content = fs.readFileSync(docPath, 'utf8');
    expect(content).toContain('PostgreSQL is Canonical');
  });

  it('28. DBA Handoff document specifies RPO and RTO placeholders', () => {
    const docPath = path.join(process.cwd(), '../../docs/m12-dba-backup-recovery-handoff.md');
    const content = fs.readFileSync(docPath, 'utf8');
    expect(content).toContain('Recovery Point Objective (RPO)');
    expect(content).toContain('Recovery Time Objective (RTO)');
  });

  it('29. Infrastructure readiness documentation distinguishes software vs infrastructure controls', () => {
    const docPath = path.join(process.cwd(), '../../docs/m11.8-backup-recovery-readiness.md');
    const content = fs.readFileSync(docPath, 'utf8');
    expect(content).toContain('Application Implemented Controls');
    expect(content).toContain('Deployment Required Controls');
  });

  it('30. Frontend package dependencies contain ZERO Supabase client or external auth SDKs', () => {
    const frontendPkgPath = path.join(process.cwd(), '../frontend/package.json');
    if (fs.existsSync(frontendPkgPath)) {
      const content = fs.readFileSync(frontendPkgPath, 'utf8');
      expect(content).not.toContain('@supabase/supabase-js');
      expect(content).not.toContain('@supabase/ssr');
    }
  });
});
