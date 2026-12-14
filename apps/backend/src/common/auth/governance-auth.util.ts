import { BadRequestException, ForbiddenException } from '@nestjs/common';

export interface GovernanceAuthContext {
  userId?: string;
  role?: string;
  hospitalId?: string;
}

/**
 * Resolve authenticated governance context from an Express HTTP request or direct unit-test invocation.
 * When invoked with an HTTP request object, ignores any fallback/query parameters and binds identity & hospital strictly to req.user.
 */
export function resolveGovernanceAuth(
  reqOrActor: any,
  fallbackUserId?: string,
  fallbackRole?: string,
  fallbackHospitalId?: string,
): GovernanceAuthContext {
  const isHttpRequestObject =
    reqOrActor !== null &&
    typeof reqOrActor === 'object' &&
    ('user' in reqOrActor || 'headers' in reqOrActor || 'method' in reqOrActor || 'ip' in reqOrActor);

  if (isHttpRequestObject) {
    const u = reqOrActor.user;
    if (!u || !u.id || !u.role) {
      throw new ForbiddenException('Unauthenticated request or missing required role.');
    }
    return {
      userId: u.id,
      role: u.role,
      hospitalId: u.doctor?.hospitalId || u.staff?.hospitalId || u.hospitalId,
    };
  }

  if (reqOrActor && typeof reqOrActor === 'object' && (reqOrActor.userId || reqOrActor.role || reqOrActor.id)) {
    return {
      userId: reqOrActor.userId || reqOrActor.id || fallbackUserId,
      role: reqOrActor.role || fallbackRole,
      hospitalId: reqOrActor.doctor?.hospitalId || reqOrActor.staff?.hospitalId || reqOrActor.hospitalId,
    };
  }

  if (typeof reqOrActor === 'string') {
    return {
      userId: reqOrActor,
      role: fallbackUserId,
      hospitalId: fallbackRole,
    };
  }

  return {
    userId: fallbackUserId,
    role: fallbackRole,
    hospitalId: fallbackHospitalId,
  };
}

/**
 * Resolve required target hospital ID without falling back to any hardcoded hospital tenant.
 */
export function resolveRequiredHospitalId(explicitHospitalId?: string, authHospitalId?: string): string {
  const resolved = explicitHospitalId || authHospitalId;
  if (!resolved) {
    throw new BadRequestException('Missing required hospitalId.');
  }
  return resolved;
}

/**
 * Enforce role-based access and mandatory multi-tenant hospital boundary verification.
 * Non-SYSTEM_ADMIN callers MUST carry a bound actorHospitalId matching the target hospitalId.
 */
export function enforceHospitalTenantBoundary(params: {
  hospitalId: string;
  actorId?: string;
  actorRole?: string;
  actorHospitalId?: string;
  allowedRoles: string[];
  patientCaregiverDeniedMessage: string;
  unauthorizedRoleMessage: string;
  missingActorAsBadRequest?: boolean;
}): void {
  const {
    hospitalId,
    actorId,
    actorRole,
    actorHospitalId,
    allowedRoles,
    patientCaregiverDeniedMessage,
    unauthorizedRoleMessage,
    missingActorAsBadRequest = false,
  } = params;

  if (!actorId || !actorRole) {
    if (missingActorAsBadRequest) {
      throw new BadRequestException('Missing required authentication headers (actorId, actorRole).');
    }
    throw new ForbiddenException('Missing authenticated actor context.');
  }

  if (actorRole === 'PATIENT' || actorRole === 'CAREGIVER') {
    throw new ForbiddenException(patientCaregiverDeniedMessage);
  }

  if (!allowedRoles.includes(actorRole)) {
    throw new ForbiddenException(unauthorizedRoleMessage);
  }

  if (actorRole !== 'SYSTEM_ADMIN') {
    if (!actorHospitalId) {
      throw new ForbiddenException('Hospital ownership context is required for tenant-scoped access.');
    }
    if (actorHospitalId !== hospitalId) {
      throw new ForbiddenException(`Cross-hospital access from ${actorHospitalId} to ${hospitalId} is denied.`);
    }
  }
}
