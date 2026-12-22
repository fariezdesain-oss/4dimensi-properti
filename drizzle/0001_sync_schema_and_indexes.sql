CREATE TYPE "public"."unit_asset_kind" AS ENUM('unit_photo', 'floor_plan');--> statement-breakpoint
ALTER TYPE "public"."housing_type" ADD VALUE 'campuran';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'unit_undo_sold';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'unit_booked';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'unit_undo_booked';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'project_create';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'project_update';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'project_delete';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'unit_create';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'unit_update';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'unit_delete';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'maps_request';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'account_pending';--> statement-breakpoint
CREATE TABLE "project_brochures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"owner_id" text NOT NULL,
	"template_id" text DEFAULT 'teal_glass' NOT NULL,
	"theme_id" text DEFAULT 'template_default' NOT NULL,
	"config" jsonb NOT NULL,
	"updated_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_unit_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"kind" "unit_asset_kind" NOT NULL,
	"label" text,
	"cloudinary_public_id" text NOT NULL,
	"url" text NOT NULL,
	"width" integer,
	"height" integer,
	"uploaded_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "public_catalog_shares" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"label" text,
	"layout_id" text DEFAULT 'signature_gallery' NOT NULL,
	"selected_project_ids" jsonb NOT NULL,
	"title" text,
	"subtitle" text,
	"sales_name" text,
	"whatsapp_number" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "public_project_shares" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"owner_id" text NOT NULL,
	"label" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"sales_name" text,
	"whatsapp_number" text,
	"hide_maps" boolean,
	"layout_id" text DEFAULT 'portal_modern' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "unit_listing_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_listing_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_project_layout_preferences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"owner_id" text NOT NULL,
	"layout_id" text DEFAULT 'portal_modern' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "unit_listings" DROP CONSTRAINT "unit_listings_stock_check";--> statement-breakpoint
ALTER TABLE "activity_log" DROP CONSTRAINT "activity_log_actor_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "unit_sale_events" DROP CONSTRAINT "unit_sale_events_actor_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "activity_log" ALTER COLUMN "actor_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ALTER COLUMN "developer_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "unit_sale_events" ALTER COLUMN "actor_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN "target_user_id" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "hide_maps" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "siteplan_url" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "siteplan_public_id" text;--> statement-breakpoint
ALTER TABLE "unit_listings" ADD COLUMN "unit_code" text;--> statement-breakpoint
ALTER TABLE "unit_listings" ADD COLUMN "units_booked" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "phone" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "role" text DEFAULT 'sales' NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "approval_status" text DEFAULT 'approved' NOT NULL;--> statement-breakpoint
ALTER TABLE "project_brochures" ADD CONSTRAINT "project_brochures_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_brochures" ADD CONSTRAINT "project_brochures_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_brochures" ADD CONSTRAINT "project_brochures_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_unit_assets" ADD CONSTRAINT "project_unit_assets_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_unit_assets" ADD CONSTRAINT "project_unit_assets_uploaded_by_user_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_catalog_shares" ADD CONSTRAINT "public_catalog_shares_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_project_shares" ADD CONSTRAINT "public_project_shares_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_project_shares" ADD CONSTRAINT "public_project_shares_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unit_listing_assets" ADD CONSTRAINT "unit_listing_assets_unit_listing_id_unit_listings_id_fk" FOREIGN KEY ("unit_listing_id") REFERENCES "public"."unit_listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unit_listing_assets" ADD CONSTRAINT "unit_listing_assets_asset_id_project_unit_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."project_unit_assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_project_layout_preferences" ADD CONSTRAINT "user_project_layout_preferences_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_project_layout_preferences" ADD CONSTRAINT "user_project_layout_preferences_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "project_brochures_project_owner_idx" ON "project_brochures" USING btree ("project_id","owner_id");--> statement-breakpoint
CREATE INDEX "project_brochures_owner_id_idx" ON "project_brochures" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "project_unit_assets_project_id_idx" ON "project_unit_assets" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "project_unit_assets_project_kind_idx" ON "project_unit_assets" USING btree ("project_id","kind");--> statement-breakpoint
CREATE INDEX "project_unit_assets_public_id_idx" ON "project_unit_assets" USING btree ("cloudinary_public_id");--> statement-breakpoint
CREATE INDEX "public_catalog_shares_owner_idx" ON "public_catalog_shares" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "public_catalog_shares_owner_updated_idx" ON "public_catalog_shares" USING btree ("owner_id","updated_at");--> statement-breakpoint
CREATE INDEX "public_project_shares_project_owner_idx" ON "public_project_shares" USING btree ("project_id","owner_id");--> statement-breakpoint
CREATE INDEX "public_project_shares_owner_id_idx" ON "public_project_shares" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "public_project_shares_owner_updated_idx" ON "public_project_shares" USING btree ("owner_id","updated_at");--> statement-breakpoint
CREATE INDEX "unit_listing_assets_unit_idx" ON "unit_listing_assets" USING btree ("unit_listing_id");--> statement-breakpoint
CREATE INDEX "unit_listing_assets_asset_idx" ON "unit_listing_assets" USING btree ("asset_id");--> statement-breakpoint
CREATE UNIQUE INDEX "unit_listing_assets_unique_idx" ON "unit_listing_assets" USING btree ("unit_listing_id","asset_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_project_layout_prefs_project_owner_idx" ON "user_project_layout_preferences" USING btree ("project_id","owner_id");--> statement-breakpoint
CREATE INDEX "user_project_layout_prefs_owner_idx" ON "user_project_layout_preferences" USING btree ("owner_id");--> statement-breakpoint
ALTER TABLE "activity_log" ADD CONSTRAINT "activity_log_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_target_user_id_user_id_fk" FOREIGN KEY ("target_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unit_sale_events" ADD CONSTRAINT "unit_sale_events_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activity_log_entity_action_created_idx" ON "activity_log" USING btree ("entity_type","action","created_at");--> statement-breakpoint
CREATE INDEX "notifications_target_user_idx" ON "notifications" USING btree ("target_user_id");--> statement-breakpoint
CREATE INDEX "notifications_target_user_created_idx" ON "notifications" USING btree ("target_user_id","created_at");--> statement-breakpoint
CREATE INDEX "payment_options_unit_listing_id_idx" ON "payment_options" USING btree ("unit_listing_id");--> statement-breakpoint
CREATE INDEX "photos_cloudinary_public_id_idx" ON "photos" USING btree ("cloudinary_public_id");--> statement-breakpoint
CREATE INDEX "projects_developer_id_idx" ON "projects" USING btree ("developer_id");--> statement-breakpoint
CREATE INDEX "projects_updated_at_idx" ON "projects" USING btree ("updated_at");--> statement-breakpoint
CREATE INDEX "push_subscriptions_user_id_idx" ON "push_subscriptions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "unit_listings_project_block_code_uidx" ON "unit_listings" USING btree ("project_id",coalesce(lower(trim("block_name")), ''),lower(trim("unit_code"))) WHERE "unit_listings"."unit_code" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "unit_listings" ADD CONSTRAINT "unit_listings_stock_check" CHECK ("unit_listings"."units_total" >= 0 AND "unit_listings"."units_available" >= 0 AND "unit_listings"."units_booked" >= 0 AND ("unit_listings"."units_available" + "unit_listings"."units_booked") <= "unit_listings"."units_total");