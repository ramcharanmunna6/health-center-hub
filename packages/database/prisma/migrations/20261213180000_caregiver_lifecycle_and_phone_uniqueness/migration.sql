-- Non-destructive migration: caregiver lifecycle consistency, phone-only duplicate protection, and cross-email user uniqueness.
-- Note: Before applying to an environment with historical duplicate active/pending rows for the same (patientId, invitationPhone) or (patientId, caregiverUserId), reconcile or expire stale duplicates first.

CREATE UNIQUE INDEX IF NOT EXISTS "caregiver_access_active_pending_phone_uidx"
  ON "caregiver_access" ("patientId", regexp_replace("invitationPhone" COLLATE "C", '[^0-9+]', '', 'g'))
  WHERE "status" IN ('PENDING', 'ACTIVE') AND "invitationPhone" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "caregiver_access_active_pending_user_uidx"
  ON "caregiver_access" ("patientId", "caregiverUserId")
  WHERE "status" IN ('PENDING', 'ACTIVE') AND "caregiverUserId" IS NOT NULL;
