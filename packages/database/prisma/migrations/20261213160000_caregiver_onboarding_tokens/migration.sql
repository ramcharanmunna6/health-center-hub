-- AlterTable: Allow nullable caregiverUserId until caregiver accepts/activates, and track invitation link expiry + caregiver display name
ALTER TABLE "caregiver_access" ALTER COLUMN "caregiverUserId" DROP NOT NULL;
ALTER TABLE "caregiver_access" ADD COLUMN IF NOT EXISTS "caregiverName" TEXT;
ALTER TABLE "caregiver_access" ADD COLUMN IF NOT EXISTS "invitationExpiresAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "caregiver_access_invitationEmail_status_idx" ON "caregiver_access"("invitationEmail", "status");

-- CreateIndex: Prevent concurrent duplicate PENDING or ACTIVE invitations for the same patient and normalized email
CREATE UNIQUE INDEX IF NOT EXISTS "caregiver_access_active_pending_email_uidx"
ON "caregiver_access" ("patientId", LOWER("invitationEmail"))
WHERE "status" IN ('PENDING', 'ACTIVE') AND "invitationEmail" IS NOT NULL;
