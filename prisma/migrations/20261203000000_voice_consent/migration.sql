-- AlterTable
ALTER TABLE "Voice" ADD COLUMN "consentAt" TIMESTAMP(3),
ADD COLUMN "consentUserId" TEXT,
ADD COLUMN "consentVersion" TEXT;
