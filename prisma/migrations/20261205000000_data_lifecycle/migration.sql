-- Refuse to run if existing rows would break the new constraints, rather than
-- deleting anything. Fix the rows listed in the error, then run it again.
DO $$
DECLARE
  orphan_voices integer;
  orphan_generations integer;
  duplicate_members integer;
BEGIN
  SELECT count(*) INTO orphan_voices
  FROM "Voice" v
  WHERE v."orgId" IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM "organization" o WHERE o."id" = v."orgId");

  SELECT count(*) INTO orphan_generations
  FROM "Generation" g
  WHERE NOT EXISTS (SELECT 1 FROM "organization" o WHERE o."id" = g."orgId");

  SELECT count(*) INTO duplicate_members FROM (
    SELECT 1 FROM "member" GROUP BY "organizationId", "userId" HAVING count(*) > 1
  ) d;

  IF orphan_voices > 0 OR orphan_generations > 0 OR duplicate_members > 0 THEN
    RAISE EXCEPTION
      'Cannot add constraints: % voice(s) and % generation(s) belong to a missing organization, and % member pair(s) are duplicated. Review them (and their R2 objects) before retrying.',
      orphan_voices, orphan_generations, duplicate_members;
  END IF;
END $$;

-- CreateIndex
CREATE UNIQUE INDEX "member_organizationId_userId_key" ON "member"("organizationId", "userId");

-- AddForeignKey
ALTER TABLE "Voice" ADD CONSTRAINT "Voice_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Generation" ADD CONSTRAINT "Generation_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
