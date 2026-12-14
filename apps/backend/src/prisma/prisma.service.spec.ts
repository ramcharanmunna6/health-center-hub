import { PrismaService } from './prisma.service';

describe('PrismaService Caregiver Schema Readiness', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.SKIP_SCHEMA_READINESS_CHECK;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('reports compatible when required columns, nullable caregiverUserId, and unique index exist', async () => {
    const prisma = new PrismaService();
    const sqlSpy = jest.spyOn(prisma, '$queryRawUnsafe').mockImplementation((sql: string) => {
      if (sql.includes('information_schema.columns')) {
        return Promise.resolve([
          { column_name: 'caregiverUserId', is_nullable: 'YES' },
          { column_name: 'caregiverName', is_nullable: 'YES' },
          { column_name: 'invitationExpiresAt', is_nullable: 'YES' },
          { column_name: 'invitationToken', is_nullable: 'YES' },
          { column_name: 'invitationEmail', is_nullable: 'YES' },
          { column_name: 'invitationPhone', is_nullable: 'YES' },
        ]) as any;
      }
      return Promise.resolve([
        { indexname: 'caregiver_access_invitationEmail_status_idx' },
        { indexname: 'caregiver_access_active_pending_email_uidx' },
        { indexname: 'caregiver_access_active_pending_phone_uidx' },
        { indexname: 'caregiver_access_active_pending_user_uidx' },
      ]) as any;
    });

    const readiness = await prisma.verifyCaregiverSchemaReadiness();
    expect(readiness.compatible).toBe(true);
    expect(readiness.missingColumns).toHaveLength(0);
    expect(readiness.missingIndexes).toHaveLength(0);
    expect(readiness.nonNullableCaregiverUserId).toBe(false);
    expect(sqlSpy).toHaveBeenCalledWith(expect.stringContaining('current_schema()'));

    process.env.NODE_ENV = 'production';
    await expect(prisma.assertCaregiverSchemaReadiness()).resolves.toBeUndefined();
  });

  it('rejects SKIP_SCHEMA_READINESS_CHECK=true in production and pilot while allowing local development override', async () => {
    const prisma = new PrismaService();
    process.env.SKIP_SCHEMA_READINESS_CHECK = 'true';

    process.env.NODE_ENV = 'production';
    await expect(prisma.assertCaregiverSchemaReadiness()).rejects.toThrow(/DATABASE_SCHEMA_READINESS_BYPASS_FORBIDDEN/);

    process.env.NODE_ENV = 'pilot';
    await expect(prisma.assertCaregiverSchemaReadiness()).rejects.toThrow(/DATABASE_SCHEMA_READINESS_BYPASS_FORBIDDEN/);

    process.env.NODE_ENV = 'development';
    await expect(prisma.assertCaregiverSchemaReadiness()).resolves.toBeUndefined();
  });

  it('uses validated custom schema identifier when configured and rejects invalid schema identifiers', async () => {
    const prisma = new PrismaService();
    const sqlSpy = jest.spyOn(prisma, '$queryRawUnsafe').mockImplementation((sql: string) => {
      if (sql.includes('information_schema.columns')) {
        return Promise.resolve([
          { column_name: 'caregiverUserId', is_nullable: 'YES' },
          { column_name: 'caregiverName', is_nullable: 'YES' },
          { column_name: 'invitationExpiresAt', is_nullable: 'YES' },
          { column_name: 'invitationToken', is_nullable: 'YES' },
          { column_name: 'invitationEmail', is_nullable: 'YES' },
          { column_name: 'invitationPhone', is_nullable: 'YES' },
        ]) as any;
      }
      return Promise.resolve([
        { indexname: 'caregiver_access_invitationEmail_status_idx' },
        { indexname: 'caregiver_access_active_pending_email_uidx' },
        { indexname: 'caregiver_access_active_pending_phone_uidx' },
        { indexname: 'caregiver_access_active_pending_user_uidx' },
      ]) as any;
    });

    process.env.DATABASE_SCHEMA = 'clinical_prod';
    const ok = await prisma.verifyCaregiverSchemaReadiness();
    expect(ok.compatible).toBe(true);
    expect(sqlSpy).toHaveBeenCalledWith(expect.stringContaining("'clinical_prod'"));

    process.env.DATABASE_SCHEMA = "public'; DROP TABLE users;--";
    await expect(prisma.verifyCaregiverSchemaReadiness()).rejects.toThrow(/DATABASE_SCHEMA_CONFIG_INVALID/);
    delete process.env.DATABASE_SCHEMA;
  });

  it('fails startup clearly in production when required columns or partial unique index are missing without leaking credentials', async () => {
    const prisma = new PrismaService();
    jest.spyOn(prisma, '$queryRawUnsafe').mockImplementation((sql: string) => {
      if (sql.includes('information_schema.columns')) {
        return Promise.resolve([
          { column_name: 'caregiverUserId', is_nullable: 'NO' },
          { column_name: 'invitationToken', is_nullable: 'YES' },
          { column_name: 'invitationEmail', is_nullable: 'YES' },
        ]) as any;
      }
      return Promise.resolve([{ indexname: 'caregiver_access_invitationEmail_status_idx' }]) as any;
    });

    const readiness = await prisma.verifyCaregiverSchemaReadiness();
    expect(readiness.compatible).toBe(false);
    expect(readiness.missingColumns).toEqual(expect.arrayContaining(['caregiverName', 'invitationExpiresAt']));
    expect(readiness.missingIndexes).toContain('caregiver_access_active_pending_email_uidx');
    expect(readiness.nonNullableCaregiverUserId).toBe(true);

    process.env.NODE_ENV = 'production';
    process.env.DATABASE_URL = 'postgresql://supersecret:password@host:5432/db';
    await expect(prisma.assertCaregiverSchemaReadiness()).rejects.toThrow(/DATABASE_SCHEMA_INCOMPATIBLE/);

    try {
      await prisma.assertCaregiverSchemaReadiness();
    } catch (err: any) {
      expect(err.message).not.toContain('supersecret');
      expect(err.message).not.toContain('password');
    }
  });
});
