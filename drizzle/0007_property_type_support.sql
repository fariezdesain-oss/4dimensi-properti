DO $$ BEGIN
  CREATE TYPE "public"."property_type" AS ENUM('perumahan', 'kavling', 'kontrakan');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "public"."rent_period" AS ENUM('monthly', 'yearly');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "property_type" "property_type" DEFAULT 'perumahan' NOT NULL;
CREATE INDEX IF NOT EXISTS "projects_property_type_idx" ON "projects" USING btree ("property_type");

ALTER TABLE "unit_listings" ADD COLUMN IF NOT EXISTS "rent_period" "rent_period";
