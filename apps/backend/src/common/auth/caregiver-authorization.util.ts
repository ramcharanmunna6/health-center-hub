import { ForbiddenException } from '@nestjs/common';
import { CaregiverScope } from '../enums/caregiver-scope.enum';
import { CaregiverStatus } from '../enums/caregiver-status.enum';
import { UserRole } from '../enums/user-role.enum';

const VALID_CAREGIVER_SCOPES = new Set<string>(Object.values(CaregiverScope));

/**
 * Parse a comma-separated (or array) grantedScopes representation into exact CaregiverScope values.
 * Unknown or malformed scope entries are silently excluded (fail-closed) and never matched by substring.
 */
export function parseGrantedScopes(rawScopes: string | string[] | null | undefined): Set<CaregiverScope> {
  const result = new Set<CaregiverScope>();
  if (!rawScopes) {
    return result;
  }

  const tokens = Array.isArray(rawScopes) ? rawScopes : String(rawScopes).split(',');
  for (const raw of tokens) {
    const normalized = String(raw).trim().toUpperCase();
    if (normalized && VALID_CAREGIVER_SCOPES.has(normalized)) {
      result.add(normalized as CaregiverScope);
    }
  }
  return result;
}

/**
 * Determine whether a user's primary role is permitted to hold delegated caregiver access.
 * Medical/clinical and hospital administrative roles are strictly excluded by policy.
 */
export function isEligibleCaregiverRole(role: string | undefined | null): boolean {
  return role === UserRole.CAREGIVER || role === UserRole.PATIENT;
}

/**
 * Validate a CaregiverAccess record against status, revocation, expiry, and exact required scopes.
 */
export function validateCaregiverAccessRecord(
  access: any,
  requiredScopes: CaregiverScope[] = [],
  options: { matchMode?: 'ALL' | 'ANY'; now?: Date; targetPatientId?: string; expectedActorId?: string } = {},
): Set<CaregiverScope> {
  const now = options.now || new Date();
  const matchMode = options.matchMode || 'ALL';

  if (!access) {
    throw new ForbiddenException(
      options.targetPatientId
        ? `Caregiver Access Denied: No active caregiver relationship found for Patient ${options.targetPatientId}.`
        : 'Caregiver Access Denied: No active caregiver relationship found.',
    );
  }

  if (options.targetPatientId && access.patientId && access.patientId !== options.targetPatientId) {
    throw new ForbiddenException('Caregiver Access Denied: Caregiver relationship does not match target patient.');
  }

  if (options.expectedActorId && access.caregiverUserId && access.caregiverUserId !== options.expectedActorId) {
    throw new ForbiddenException('Caregiver Access Denied: Caregiver relationship does not belong to authenticated user.');
  }

  if (access.status !== CaregiverStatus.ACTIVE) {
    throw new ForbiddenException(`Caregiver Access Denied: Relationship status is '${access.status}'.`);
  }

  if (access.revokedAt !== null && access.revokedAt !== undefined) {
    throw new ForbiddenException('Caregiver Access Denied: Caregiver access has been revoked.');
  }

  if (access.duration && access.duration !== 'UNTIL_REVOKED' && !access.expiresAt) {
    throw new ForbiddenException('Caregiver Access Denied: Missing expiration timestamp for time-bounded access.');
  }

  if (access.expiresAt) {
    const expiresAtDate = access.expiresAt instanceof Date ? access.expiresAt : new Date(access.expiresAt);
    if (isNaN(expiresAtDate.getTime()) || expiresAtDate <= now) {
      throw new ForbiddenException(
        `Caregiver Access Expired: Authorization expired at ${expiresAtDate.toISOString()}.`,
      );
    }
  }

  const granted = parseGrantedScopes(access.grantedScopes);

  if (requiredScopes.length > 0) {
    const missing = requiredScopes.filter((s) => !granted.has(s));
    const hasMatch = matchMode === 'ANY' ? missing.length < requiredScopes.length : missing.length === 0;
    if (!hasMatch) {
      throw new ForbiddenException(
        `Caregiver Scope Isolation Violation: Operation requires [${requiredScopes.join(', ')}] (${matchMode}), but only valid scopes [${Array.from(granted).join(', ')}] were granted.`,
      );
    }
  }

  return granted;
}

/**
 * Shared fail-closed database lookup + validation helper for delegated caregiver access.
 * Supports CAREGIVER accounts and explicitly linked PATIENT accounts acting as caregivers.
 */
export async function authorizeDelegatedCaregiverAccess(
  prisma: { caregiverAccess?: { findFirst?: Function } } | undefined | null,
  actorId: string | undefined | null,
  actorRole: string | undefined | null,
  targetPatientId: string | undefined | null,
  requiredScopes: CaregiverScope[] = [],
  options: {
    matchMode?: 'ALL' | 'ANY';
    now?: Date;
    requireNonEmptyScopes?: boolean;
  } = {},
): Promise<Set<CaregiverScope>> {
  if (!actorId || !isEligibleCaregiverRole(actorRole)) {
    throw new ForbiddenException(
      'Caregiver Access Denied: Role is not eligible for delegated caregiver access.',
    );
  }
  if (!targetPatientId) {
    throw new ForbiddenException('Caregiver Access Denied: Target patient ID is required.');
  }

  const now = options.now || new Date();
  const access = prisma?.caregiverAccess?.findFirst
    ? await prisma.caregiverAccess.findFirst({
        where: {
          patientId: targetPatientId,
          caregiverUserId: actorId,
          status: CaregiverStatus.ACTIVE,
          revokedAt: null,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
      })
    : null;

  const granted = validateCaregiverAccessRecord(access, requiredScopes, {
    matchMode: options.matchMode || 'ALL',
    now,
    targetPatientId,
    expectedActorId: actorId,
  });

  if (options.requireNonEmptyScopes && granted.size === 0) {
    throw new ForbiddenException('Caregiver Access Denied: No valid recognized permission scopes were granted.');
  }

  return granted;
}
