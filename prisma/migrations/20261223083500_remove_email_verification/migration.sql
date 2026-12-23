-- Migrate any existing rows before removing enum values
UPDATE "users" SET "status" = 'ACTIVE' WHERE "status"::text = 'PENDING_VERIFICATION';
DELETE FROM "verification_tokens" WHERE "purpose"::text = 'EMAIL_VERIFY';

-- AlterEnum: UserStatus (remove PENDING_VERIFICATION)
ALTER TABLE "users" ALTER COLUMN "status" DROP DEFAULT;
CREATE TYPE "UserStatus_new" AS ENUM ('ACTIVE', 'SUSPENDED', 'LOCKED', 'DEACTIVATED');
ALTER TABLE "users" ALTER COLUMN "status" TYPE "UserStatus_new" USING ("status"::text::"UserStatus_new");
ALTER TYPE "UserStatus" RENAME TO "UserStatus_old";
ALTER TYPE "UserStatus_new" RENAME TO "UserStatus";
DROP TYPE "UserStatus_old";
ALTER TABLE "users" ALTER COLUMN "status" SET DEFAULT 'ACTIVE';

-- AlterEnum: VerificationTokenPurpose (remove EMAIL_VERIFY)
CREATE TYPE "VerificationTokenPurpose_new" AS ENUM ('PASSWORD_RESET');
ALTER TABLE "verification_tokens" ALTER COLUMN "purpose" TYPE "VerificationTokenPurpose_new" USING ("purpose"::text::"VerificationTokenPurpose_new");
ALTER TYPE "VerificationTokenPurpose" RENAME TO "VerificationTokenPurpose_old";
ALTER TYPE "VerificationTokenPurpose_new" RENAME TO "VerificationTokenPurpose";
DROP TYPE "VerificationTokenPurpose_old";

-- AlterTable: drop email_verified_at column
ALTER TABLE "users" DROP COLUMN IF EXISTS "email_verified_at";
