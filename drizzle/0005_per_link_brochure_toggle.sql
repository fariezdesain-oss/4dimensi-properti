ALTER TABLE "public_catalog_shares" ADD COLUMN IF NOT EXISTS "show_brochure" boolean DEFAULT false NOT NULL;
ALTER TABLE "public_project_shares" ADD COLUMN IF NOT EXISTS "show_brochure" boolean DEFAULT false NOT NULL;
