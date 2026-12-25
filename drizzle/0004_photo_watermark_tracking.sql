ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "siteplan_watermarked" boolean DEFAULT false NOT NULL;
ALTER TABLE "photos" ADD COLUMN IF NOT EXISTS "is_watermarked" boolean DEFAULT false NOT NULL;
ALTER TABLE "project_unit_assets" ADD COLUMN IF NOT EXISTS "is_watermarked" boolean DEFAULT false NOT NULL;
