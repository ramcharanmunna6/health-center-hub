import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { isProductionOrPilotEnv } from '../common/env/environment.util';

export interface CaregiverSchemaReadinessResult {
  compatible: boolean;
  missingColumns: string[];
  missingIndexes: string[];
  nonNullableCaregiverUserId: boolean;
  details: string;
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    await this.$connect();
    await this.assertCaregiverSchemaReadiness();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /**
   * Resolve and validate an explicit PostgreSQL schema identifier (from DATABASE_SCHEMA
   * or DATABASE_URL ?schema=...), falling back to PostgreSQL current_schema() dynamically.
   */
  private resolveValidatedSchemaName(): string | null {
    let rawSchema = (process.env.DATABASE_SCHEMA || '').trim();
    if (!rawSchema && process.env.DATABASE_URL) {
      try {
        const parsed = new URL(process.env.DATABASE_URL);
        rawSchema = (parsed.searchParams.get('schema') || '').trim();
      } catch {
        // Ignore unparseable URL here; PrismaClient connection handles URL errors without exposing credentials.
      }
    }
    if (!rawSchema) {
      return null;
    }
    if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/.test(rawSchema)) {
      throw new Error('DATABASE_SCHEMA_CONFIG_INVALID: Configured PostgreSQL schema name is invalid.');
    }
    return rawSchema;
  }

  /**
   * Non-destructive startup schema compatibility check for caregiver onboarding.
   * Ensures the application does not silently run against an un-migrated caregiver_access table.
   * Fails startup in PRODUCTION/PILOT; logs clear warning in DEVELOPMENT/TEST without leaking credentials.
   * Local development override: set SKIP_SCHEMA_READINESS_CHECK=true (strictly blocked in PRODUCTION/PILOT).
   */
  async verifyCaregiverSchemaReadiness(): Promise<CaregiverSchemaReadinessResult> {
    const configuredSchema = this.resolveValidatedSchemaName();
    const schemaExpr = configuredSchema ? `'${configuredSchema}'` : 'current_schema()';

    const columns = (await this.$queryRawUnsafe(`
      SELECT column_name, is_nullable
      FROM information_schema.columns
      WHERE table_schema = ${schemaExpr} AND table_name = 'caregiver_access'
    `)) as Array<{ column_name: string; is_nullable: string }>;

    const colMap = new Map<string, string>();
    for (const c of columns || []) {
      colMap.set(c.column_name, c.is_nullable);
    }

    const requiredColumns = [
      'caregiverUserId',
      'caregiverName',
      'invitationExpiresAt',
      'invitationToken',
      'invitationEmail',
      'invitationPhone',
    ];
    const missingColumns = requiredColumns.filter((col) => !colMap.has(col));
    const nonNullableCaregiverUserId = colMap.get('caregiverUserId') === 'NO';

    const indexes = (await this.$queryRawUnsafe(`
      SELECT indexname
      FROM pg_indexes
      WHERE schemaname = ${schemaExpr} AND tablename = 'caregiver_access'
    `)) as Array<{ indexname: string }>;
    const idxSet = new Set((indexes || []).map((i) => i.indexname));
    const requiredIndexes = [
      'caregiver_access_invitationEmail_status_idx',
      'caregiver_access_active_pending_email_uidx',
      'caregiver_access_active_pending_phone_uidx',
      'caregiver_access_active_pending_user_uidx',
    ];
    const missingIndexes = requiredIndexes.filter((idx) => !idxSet.has(idx));

    const compatible =
      missingColumns.length === 0 && !nonNullableCaregiverUserId && missingIndexes.length === 0;

    const reasons: string[] = [];
    if (missingColumns.length > 0) reasons.push(`missing columns [${missingColumns.join(', ')}]`);
    if (nonNullableCaregiverUserId) reasons.push('caregiverUserId is NOT NULL (must be nullable)');
    if (missingIndexes.length > 0) reasons.push(`missing indexes [${missingIndexes.join(', ')}]`);

    return {
      compatible,
      missingColumns,
      missingIndexes,
      nonNullableCaregiverUserId,
      details: compatible
        ? 'Caregiver onboarding schema verified.'
        : `Caregiver schema incompatible: ${reasons.join('; ')}. Apply migrations 20261213160000_caregiver_onboarding_tokens and 20261213180000_caregiver_lifecycle_and_phone_uniqueness.`,
    };
  }

  async assertCaregiverSchemaReadiness(): Promise<void> {
    const isRestricted = isProductionOrPilotEnv();

    if (process.env.SKIP_SCHEMA_READINESS_CHECK === 'true') {
      if (isRestricted) {
        const bypassMsg =
          'DATABASE_SCHEMA_READINESS_BYPASS_FORBIDDEN: SKIP_SCHEMA_READINESS_CHECK=true is prohibited in PRODUCTION and PILOT environments.';
        this.logger.error(bypassMsg);
        throw new Error(bypassMsg);
      }
      this.logger.warn(
        'SKIP_SCHEMA_READINESS_CHECK=true is active in non-production environment; bypassing caregiver schema check.',
      );
      return;
    }

    let readiness: CaregiverSchemaReadinessResult;
    try {
      readiness = await this.verifyCaregiverSchemaReadiness();
    } catch (err: any) {
      const msg = 'Unable to verify caregiver_access database schema compatibility at startup.';
      if (isRestricted) {
        this.logger.error(`DATABASE_SCHEMA_CHECK_FAILED: ${msg}`);
        throw new Error(`DATABASE_SCHEMA_INCOMPATIBLE: ${msg}`);
      }
      this.logger.warn(`${msg} Continuing in non-production environment.`);
      return;
    }

    if (!readiness.compatible) {
      if (isRestricted) {
        this.logger.error(`DATABASE_SCHEMA_INCOMPATIBLE: ${readiness.details}`);
        throw new Error(`DATABASE_SCHEMA_INCOMPATIBLE: ${readiness.details}`);
      }
      this.logger.warn(`Local development schema notice: ${readiness.details}`);
    }
  }
}
