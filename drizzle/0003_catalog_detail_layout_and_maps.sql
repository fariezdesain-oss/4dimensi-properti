ALTER TABLE "public_catalog_shares" ADD COLUMN "detail_layout_id" text;--> statement-breakpoint
ALTER TABLE "public_catalog_shares" ADD COLUMN "hide_maps" boolean DEFAULT true NOT NULL;