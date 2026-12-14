import { ForbiddenException } from '@nestjs/common';
import { CaregiverScope } from '../enums/caregiver-scope.enum';
import { ConsentScope } from '../enums/consent-scope.enum';
import { ConsentStatus } from '../enums/consent-status.enum';

const VALID_CONSENT_SCOPES = new Set<string>(Object.values(ConsentScope));

/**
 * Parse comma-separated (or array) Consent.grantedScopes values into exact ConsentScope tokens.
 * Unknown or malformed scope entries are silently excluded (fail-closed) and never matched by substring.
 */
export function parseConsentScopes(rawScopes: string | string[] | null | undefined): Set<ConsentScope> {
  const result = new Set<ConsentScope>();
  if (!rawScopes) {
    return result;
  }

  const tokens = Array.isArray(rawScopes) ? rawScopes : String(rawScopes).split(',');
  for (const raw of tokens) {
    const normalized = String(raw).trim().toUpperCase();
    if (normalized && VALID_CONSENT_SCOPES.has(normalized)) {
      result.add(normalized as ConsentScope);
    }
  }
  return result;
}

/**
 * Map a CaregiverScope list to the corresponding doctor ConsentScope set.
 */
export function mapCaregiverScopesToConsentScopes(scopes: CaregiverScope[]): ConsentScope[] {
  const mapped = new Set<ConsentScope>();
  for (const s of scopes) {
    if (s === CaregiverScope.MEDICATION_REMINDERS) {
      mapped.add(ConsentScope.PRESCRIPTIONS);
      continue;
    }
    if (s === CaregiverScope.REFERRALS) {
      mapped.add(ConsentScope.MEDICAL_RECORDS);
      mapped.add(ConsentScope.PROFILE);
      continue;
    }
    if (VALID_CONSENT_SCOPES.has(s)) {
      mapped.add(s as unknown as ConsentScope);
    }
  }
  return Array.from(mapped);
}

export interface ValidateDoctorConsentOptions {
  matchMode?: 'ALL' | 'ANY';
  now?: Date;
  targetPatientId?: string;
  requestingDoctorId?: string;
  requestingHospitalId?: string;
  requireNonEmptyScopes?: boolean;
}

/**
 * Fail-closed validator for a Doctor Consent record against status, revocation, expiry, ownership, and exact scopes.
 */
export function validateDoctorConsentRecord(
  consent: any,
  requiredScopes: ConsentScope[] = [],
  options: ValidateDoctorConsentOptions = {},
): Set<ConsentScope> {
  const now = options.now || new Date();
  const matchMode = options.matchMode || 'ALL';

  if (!consent) {
    throw new ForbiddenException(
      options.targetPatientId
        ? `Doctor Access Denied: Patient "${options.targetPatientId}" has not granted active consent.`
        : 'Doctor Access Denied: No active patient consent found.',
    );
  }

  if (options.targetPatientId && consent.patientId && consent.patientId !== options.targetPatientId) {
    throw new ForbiddenException('Doctor Access Denied: Consent record does not match target patient.');
  }

  if (options.requestingDoctorId && consent.requestingDoctorId && consent.requestingDoctorId !== options.requestingDoctorId) {
    throw new ForbiddenException('Doctor Access Denied: Consent record belongs to another clinician.');
  }

  if (
    options.requestingHospitalId &&
    consent.requestingHospitalId &&
    consent.requestingHospitalId !== options.requestingHospitalId
  ) {
    throw new ForbiddenException('Doctor Access Denied: Consent does not authorize the requesting hospital.');
  }

  if (consent.status !== ConsentStatus.ACTIVE) {
    throw new ForbiddenException(`Doctor Access Denied: Consent status is '${consent.status}'.`);
  }

  if (consent.revokedAt !== null && consent.revokedAt !== undefined) {
    throw new ForbiddenException('Doctor Access Denied: Patient consent has been revoked.');
  }

  if (Object.prototype.hasOwnProperty.call(consent, 'expiresAt')) {
    if (consent.expiresAt === null || consent.expiresAt === undefined || consent.expiresAt === '') {
      throw new ForbiddenException('Doctor Access Denied: Consent expiration timestamp is missing or null.');
    }
    const expiresAtDate = consent.expiresAt instanceof Date ? consent.expiresAt : new Date(consent.expiresAt);
    if (isNaN(expiresAtDate.getTime()) || expiresAtDate <= now) {
      throw new ForbiddenException('Doctor Access Expired: Patient consent has expired.');
    }
  }

  const granted = parseConsentScopes(consent.grantedScopes);

  if (options.requireNonEmptyScopes && granted.size === 0) {
    throw new ForbiddenException('Doctor Access Denied: Active consent does not authorize any valid scopes.');
  }

  if (requiredScopes.length > 0) {
    const missing = requiredScopes.filter((s) => !granted.has(s));
    const hasMatch = matchMode === 'ANY' ? missing.length < requiredScopes.length : missing.length === 0;
    if (!hasMatch) {
      throw new ForbiddenException(
        `Doctor Scope Isolation Violation: Consent lacks required scope(s) [${requiredScopes.join(', ')}].`,
      );
    }
  }

  return granted;
}

export interface AuthorizeDoctorHospitalConsentParams {
  patientId: string;
  hospitalId: string;
  actorId: string;
  actorHospitalId?: string;
  requiredScopes: ConsentScope[];
  matchMode?: 'ALL' | 'ANY';
  now?: Date;
}

/**
 * Centralized Doctor consent verification helper for hospital-scoped clinical services.
 * Enforces doctor ownership (when Doctor model is present), hospital isolation, ACTIVE status,
 * non-revoked, non-expired consent, and exact scope matching.
 */
export async function authorizeDoctorHospitalConsent(
  prisma: any,
  params: AuthorizeDoctorHospitalConsentParams,
): Promise<Set<ConsentScope>> {
  const now = params.now || new Date();
  let doctor: any = null;

  const hasDoctorLookup = typeof prisma?.doctor?.findUnique === 'function';
  if (hasDoctorLookup) {
    try {
      doctor = await prisma.doctor.findUnique({ where: { userId: params.actorId } });
    } catch {
      doctor = null;
    }
    if (!doctor) {
      throw new ForbiddenException('Doctor Access Denied: Doctor profile not found for authenticated user.');
    }
    if (doctor.hospitalId && doctor.hospitalId !== params.hospitalId) {
      throw new ForbiddenException(
        `Cross-hospital access from ${doctor.hospitalId} to ${params.hospitalId} is denied.`,
      );
    }
  }

  const effectiveHospitalId = params.actorHospitalId || doctor?.hospitalId;
  if (!effectiveHospitalId || effectiveHospitalId !== params.hospitalId) {
    throw new ForbiddenException(
      effectiveHospitalId
        ? `Cross-hospital access from ${effectiveHospitalId} to ${params.hospitalId} is denied.`
        : 'Hospital ownership context is required for clinical access.',
    );
  }

  let consent: any = null;
  try {
    consent = await prisma.consent.findFirst({
      where: {
        patientId: params.patientId,
        requestingHospitalId: params.hospitalId,
        ...(doctor?.id ? { requestingDoctorId: doctor.id } : {}),
        status: ConsentStatus.ACTIVE,
        revokedAt: null,
        expiresAt: { gt: now },
      },
    });
  } catch (err) {
    if (err instanceof ForbiddenException) throw err;
    consent = null;
  }

  return validateDoctorConsentRecord(consent, params.requiredScopes, {
    matchMode: params.matchMode || 'ALL',
    now,
    targetPatientId: params.patientId,
    requestingDoctorId: doctor?.id,
    requestingHospitalId: params.hospitalId,
    requireNonEmptyScopes: true,
  });
}
