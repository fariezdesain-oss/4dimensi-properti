ALTER TABLE "unit_listings" ADD COLUMN IF NOT EXISTS "land_area" integer;
ALTER TABLE "unit_listings" ADD COLUMN IF NOT EXISTS "building_area" integer;
ALTER TABLE "unit_listings" ADD COLUMN IF NOT EXISTS "bedrooms" integer;
ALTER TABLE "unit_listings" ADD COLUMN IF NOT EXISTS "bathrooms" integer;

