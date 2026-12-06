-- CreateEnum
CREATE TYPE "GenerationStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

-- Existing rows were all produced before this existed, so they are complete.
-- The default is switched afterwards, so new rows start as PENDING.
ALTER TABLE "Generation"
  ADD COLUMN "status" "GenerationStatus" NOT NULL DEFAULT 'COMPLETED',
  ADD COLUMN "error" TEXT,
  ADD COLUMN "startedAt" TIMESTAMP(3),
  ADD COLUMN "completedAt" TIMESTAMP(3);

ALTER TABLE "Generation" ALTER COLUMN "status" SET DEFAULT 'PENDING';

-- Backfill the time they finished, so history stays consistent.
UPDATE "Generation" SET "completedAt" = "createdAt";

-- CreateIndex
CREATE INDEX "Generation_status_startedAt_idx" ON "Generation"("status", "startedAt");
