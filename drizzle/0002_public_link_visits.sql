CREATE TYPE "public"."public_link_type" AS ENUM('catalog', 'project');--> statement-breakpoint
CREATE TABLE "public_link_visits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" text NOT NULL,
	"link_type" "public_link_type" NOT NULL,
	"catalog_share_id" uuid,
	"project_share_id" uuid,
	"project_id" uuid,
	"target_key" text NOT NULL,
	"link_label_snapshot" text NOT NULL,
	"visit_date" text NOT NULL,
	"visitor_key" text NOT NULL,
	"ip_hash" text NOT NULL,
	"ip_masked" text NOT NULL,
	"ua_signature" text NOT NULL,
	"device_type" text NOT NULL,
	"os_name" text NOT NULL,
	"browser_name" text NOT NULL,
	"hit_count" integer DEFAULT 1 NOT NULL,
	"first_visited_at" timestamp DEFAULT now() NOT NULL,
	"last_visited_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "public_link_visits" ADD CONSTRAINT "public_link_visits_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_link_visits" ADD CONSTRAINT "public_link_visits_catalog_share_id_public_catalog_shares_id_fk" FOREIGN KEY ("catalog_share_id") REFERENCES "public"."public_catalog_shares"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_link_visits" ADD CONSTRAINT "public_link_visits_project_share_id_public_project_shares_id_fk" FOREIGN KEY ("project_share_id") REFERENCES "public"."public_project_shares"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_link_visits" ADD CONSTRAINT "public_link_visits_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "public_link_visits_dedup_uidx" ON "public_link_visits" USING btree ("owner_id","target_key","visit_date","visitor_key");--> statement-breakpoint
CREATE INDEX "public_link_visits_owner_date_idx" ON "public_link_visits" USING btree ("owner_id","visit_date","first_visited_at");--> statement-breakpoint
CREATE INDEX "public_link_visits_owner_ip_date_idx" ON "public_link_visits" USING btree ("owner_id","target_key","visit_date","ip_hash","ua_signature");