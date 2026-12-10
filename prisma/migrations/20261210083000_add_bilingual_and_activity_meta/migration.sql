-- AlterTable: Add optional bilingual fields & extensible activity vertical metadata
ALTER TABLE "Event"
  ADD COLUMN IF NOT EXISTS "titleEn" TEXT,
  ADD COLUMN IF NOT EXISTS "descriptionEn" TEXT,
  ADD COLUMN IF NOT EXISTS "activityMeta" JSONB;
