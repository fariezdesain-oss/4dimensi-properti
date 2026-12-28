import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

export * from "./auth-schema";

export const propertyTypeEnum = pgEnum("property_type", [
  "perumahan",
  "kavling",
  "kontrakan",
]);
export const rentPeriodEnum = pgEnum("rent_period", ["monthly", "yearly"]);
export const housingTypeEnum = pgEnum("housing_type", [
  "subsidi",
  "komersil",
  "campuran",
]);
export const projectStatusEnum = pgEnum("project_status", [
  "active",
  "sold_out",
]);
export const buildingStatusEnum = pgEnum("building_status", [
  "siap_huni",
  "indent",
  "siap_bangun",
]);
export const paymentMethodEnum = pgEnum("payment_method", [
  "kpr",
  "cash",
  "tempo",
]);
export const unitSaleActionEnum = pgEnum("unit_sale_action", [
  "sold",
  "undo_sold",
]);
export const notificationTypeEnum = pgEnum("notification_type", [
  "low_stock",
  "unit_sold",
  "unit_undo_sold",
  "unit_booked",
  "unit_undo_booked",
  "project_create",
  "project_update",
  "project_delete",
  "unit_create",
  "unit_update",
  "unit_delete",
  "maps_request",
  "account_pending",
]);
export type NotificationType = (typeof notificationTypeEnum.enumValues)[number];
export const unitAssetKindEnum = pgEnum("unit_asset_kind", [
  "unit_photo",
  "floor_plan",
]);
export const publicLinkTypeEnum = pgEnum("public_link_type", [
  "catalog",
  "project",
]);
export type PublicLinkType = (typeof publicLinkTypeEnum.enumValues)[number];

export const developers = pgTable("developers", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  contactName: text("contact_name"),
  phone: text("phone"),
  notes: text("notes"),
  createdBy: text("created_by").references(() => user.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    developerId: uuid("developer_id").references(() => developers.id, {
      onDelete: "restrict",
    }),
    area: text("area").notNull(),
    address: text("address"),
    mapsUrl: text("maps_url"),
    hideMaps: boolean("hide_maps").default(false).notNull(),
    propertyType: propertyTypeEnum("property_type")
      .default("perumahan")
      .notNull(),
    housingType: housingTypeEnum("housing_type").notNull(),
    status: projectStatusEnum("status").default("active").notNull(),
    description: text("description"),
    paymentNotes: text("payment_notes"),
    coverPhotoId: uuid("cover_photo_id").references(
      (): AnyPgColumn => photos.id,
      { onDelete: "set null" }
    ),
    siteplanUrl: text("siteplan_url"),
    siteplanPublicId: text("siteplan_public_id"),
    siteplanWatermarked: boolean("siteplan_watermarked").default(false).notNull(),
    createdBy: text("created_by").references(() => user.id, {
      onDelete: "set null",
    }),
    updatedBy: text("updated_by").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("projects_area_idx").on(table.area),
    index("projects_property_type_idx").on(table.propertyType),
    index("projects_housing_type_idx").on(table.housingType),
    index("projects_status_idx").on(table.status),
    index("projects_developer_id_idx").on(table.developerId),
    index("projects_updated_at_idx").on(table.updatedAt),
  ]
);

export const unitListings = pgTable(
  "unit_listings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    blockName: text("block_name"),
    unitCode: text("unit_code"),
    typeName: text("type_name").notNull(),
    buildingStatus: buildingStatusEnum("building_status").notNull(),
    unitsTotal: integer("units_total").notNull(),
    unitsAvailable: integer("units_available").notNull(),
    unitsBooked: integer("units_booked").default(0).notNull(),
    price: numeric("price", { precision: 15, scale: 0 }),
    rentPeriod: rentPeriodEnum("rent_period"),
    landArea: integer("land_area"),
    buildingArea: integer("building_area"),
    bedrooms: integer("bedrooms"),
    bathrooms: integer("bathrooms"),
    notes: text("notes"),
    createdBy: text("created_by").references(() => user.id, {
      onDelete: "set null",
    }),
    updatedBy: text("updated_by").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("unit_listings_project_id_idx").on(table.projectId),
    index("unit_listings_building_status_idx").on(table.buildingStatus),
    index("unit_listings_price_idx").on(table.price),
    uniqueIndex("unit_listings_project_block_code_uidx")
      .on(
        table.projectId,
        sql`coalesce(lower(trim(${table.blockName})), '')`,
        sql`lower(trim(${table.unitCode}))`
      )
      .where(sql`${table.unitCode} IS NOT NULL`),
    check(
      "unit_listings_stock_check",
      sql`${table.unitsTotal} >= 0 AND ${table.unitsAvailable} >= 0 AND ${table.unitsBooked} >= 0 AND (${table.unitsAvailable} + ${table.unitsBooked}) <= ${table.unitsTotal}`
    ),
  ]
);

export const paymentOptions = pgTable(
  "payment_options",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    unitListingId: uuid("unit_listing_id").references(() => unitListings.id, {
      onDelete: "cascade",
    }),
    method: paymentMethodEnum("method").notNull(),
    downPayment: numeric("down_payment", { precision: 15, scale: 0 }),
    tenorMonths: integer("tenor_months"),
    installmentEstimate: numeric("installment_estimate", {
      precision: 15,
      scale: 0,
    }),
    notes: text("notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("payment_options_project_id_idx").on(table.projectId),
    index("payment_options_unit_listing_id_idx").on(table.unitListingId),
  ]
);

export const photos = pgTable(
  "photos",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "cascade",
    }),
    unitListingId: uuid("unit_listing_id").references(() => unitListings.id, {
      onDelete: "cascade",
    }),
    cloudinaryPublicId: text("cloudinary_public_id").notNull(),
    url: text("url").notNull(),
    width: integer("width"),
    height: integer("height"),
    sortOrder: integer("sort_order").default(0).notNull(),
    isCover: boolean("is_cover").default(false).notNull(),
    isWatermarked: boolean("is_watermarked").default(false).notNull(),
    uploadedBy: text("uploaded_by").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("photos_project_id_idx").on(table.projectId),
    index("photos_unit_listing_id_idx").on(table.unitListingId),
    index("photos_cloudinary_public_id_idx").on(table.cloudinaryPublicId),
    check(
      "photos_target_check",
      sql`${table.projectId} IS NOT NULL OR ${table.unitListingId} IS NOT NULL`
    ),
  ]
);

export const mcpConnections = pgTable(
  "mcp_connections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    slug: text("slug").notNull().unique(),
    keyPrefix: text("key_prefix").notNull(),
    keyHash: text("key_hash").notNull(),
    lastUsedAt: timestamp("last_used_at"),
    revokedAt: timestamp("revoked_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("mcp_connections_user_id_idx").on(table.userId),
    uniqueIndex("mcp_connections_active_user_idx")
      .on(table.userId)
      .where(sql`${table.revokedAt} IS NULL`),
  ]
);

export const unitSaleEvents = pgTable(
  "unit_sale_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    unitListingId: uuid("unit_listing_id")
      .notNull()
      .references(() => unitListings.id, { onDelete: "cascade" }),
    action: unitSaleActionEnum("action").notNull(),
    actorId: text("actor_id").references(() => user.id, {
      onDelete: "set null",
    }),
    occurredAt: timestamp("occurred_at").defaultNow().notNull(),
  },
  (table) => [index("unit_sale_events_unit_id_idx").on(table.unitListingId)]
);

export const activityLog = pgTable(
  "activity_log",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    action: text("action").notNull(),
    actorId: text("actor_id").references(() => user.id, {
      onDelete: "set null",
    }),
    summary: text("summary").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("activity_log_created_at_idx").on(table.createdAt),
    index("activity_log_entity_action_created_idx").on(
      table.entityType,
      table.action,
      table.createdAt
    ),
  ]
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    type: notificationTypeEnum("type").notNull(),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "cascade",
    }),
    unitListingId: uuid("unit_listing_id").references(() => unitListings.id, {
      onDelete: "cascade",
    }),
    actorId: text("actor_id").references(() => user.id, {
      onDelete: "set null",
    }),
    targetUserId: text("target_user_id").references(() => user.id, {
      onDelete: "cascade",
    }),
    message: text("message").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("notifications_created_at_idx").on(table.createdAt),
    index("notifications_target_user_idx").on(table.targetUserId),
    index("notifications_target_user_created_idx").on(
      table.targetUserId,
      table.createdAt
    ),
  ]
);

export const notificationReads = pgTable(
  "notification_reads",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    notificationId: uuid("notification_id")
      .notNull()
      .references(() => notifications.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    readAt: timestamp("read_at").defaultNow().notNull(),
  },
  (table) => [
    index("notification_reads_user_id_idx").on(table.userId),
    uniqueIndex("notification_reads_notif_user_idx").on(
      table.notificationId,
      table.userId
    ),
  ]
);

export const appSettings = pgTable("app_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  key: text("key").notNull().unique(),
  value: text("value").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    keys: jsonb("keys").$type<{ p256dh: string; auth: string }>().notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("push_subscriptions_user_id_idx").on(table.userId)]
);

export const projectBrochures = pgTable(
  "project_brochures",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    templateId: text("template_id").default("teal_glass").notNull(),
    themeId: text("theme_id").default("template_default").notNull(),
    config: jsonb("config").$type<Record<string, unknown>>().notNull(),
    updatedBy: text("updated_by").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("project_brochures_project_owner_idx").on(
      table.projectId,
      table.ownerId
    ),
    index("project_brochures_owner_id_idx").on(table.ownerId),
  ]
);

export const publicProjectShares = pgTable(
  "public_project_shares",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    label: text("label"),
    isActive: boolean("is_active").default(true).notNull(),
    salesName: text("sales_name"),
    whatsappNumber: text("whatsapp_number"),
    hideMaps: boolean("hide_maps"),
    showBrochure: boolean("show_brochure").default(false).notNull(),
    layoutId: text("layout_id").default("portal_modern").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("public_project_shares_project_owner_idx").on(
      table.projectId,
      table.ownerId
    ),
    index("public_project_shares_owner_id_idx").on(table.ownerId),
    index("public_project_shares_owner_updated_idx").on(
      table.ownerId,
      table.updatedAt
    ),
  ]
);

export const userProjectLayoutPreferences = pgTable(
  "user_project_layout_preferences",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    layoutId: text("layout_id").default("portal_modern").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("user_project_layout_prefs_project_owner_idx").on(
      table.projectId,
      table.ownerId
    ),
    index("user_project_layout_prefs_owner_idx").on(table.ownerId),
  ]
);

export const projectUnitAssets = pgTable(
  "project_unit_assets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    kind: unitAssetKindEnum("kind").notNull(),
    label: text("label"),
    cloudinaryPublicId: text("cloudinary_public_id").notNull(),
    url: text("url").notNull(),
    width: integer("width"),
    height: integer("height"),
    isWatermarked: boolean("is_watermarked").default(false).notNull(),
    uploadedBy: text("uploaded_by").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("project_unit_assets_project_id_idx").on(table.projectId),
    index("project_unit_assets_project_kind_idx").on(table.projectId, table.kind),
    index("project_unit_assets_public_id_idx").on(table.cloudinaryPublicId),
  ]
);

export const unitListingAssets = pgTable(
  "unit_listing_assets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    unitListingId: uuid("unit_listing_id")
      .notNull()
      .references(() => unitListings.id, { onDelete: "cascade" }),
    assetId: uuid("asset_id")
      .notNull()
      .references(() => projectUnitAssets.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").default(0).notNull(),
  },
  (table) => [
    index("unit_listing_assets_unit_idx").on(table.unitListingId),
    index("unit_listing_assets_asset_idx").on(table.assetId),
    uniqueIndex("unit_listing_assets_unique_idx").on(
      table.unitListingId,
      table.assetId
    ),
  ]
);

export const publicCatalogShares = pgTable(
  "public_catalog_shares",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    label: text("label"),
    layoutId: text("layout_id").default("signature_gallery").notNull(),
    detailLayoutId: text("detail_layout_id"),
    hideMaps: boolean("hide_maps").default(true).notNull(),
    showBrochure: boolean("show_brochure").default(false).notNull(),
    selectedProjectIds: jsonb("selected_project_ids")
      .$type<string[]>()
      .notNull(),
    title: text("title"),
    subtitle: text("subtitle"),
    salesName: text("sales_name"),
    whatsappNumber: text("whatsapp_number"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("public_catalog_shares_owner_idx").on(table.ownerId),
    index("public_catalog_shares_owner_updated_idx").on(
      table.ownerId,
      table.updatedAt
    ),
  ]
);

export const publicLinkVisits = pgTable(
  "public_link_visits",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    linkType: publicLinkTypeEnum("link_type").notNull(),
    catalogShareId: uuid("catalog_share_id").references(
      () => publicCatalogShares.id,
      { onDelete: "set null" }
    ),
    projectShareId: uuid("project_share_id").references(
      () => publicProjectShares.id,
      { onDelete: "set null" }
    ),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    targetKey: text("target_key").notNull(),
    linkLabelSnapshot: text("link_label_snapshot").notNull(),
    visitDate: text("visit_date").notNull(),
    visitorKey: text("visitor_key").notNull(),
    ipHash: text("ip_hash").notNull(),
    ipMasked: text("ip_masked").notNull(),
    uaSignature: text("ua_signature").notNull(),
    deviceType: text("device_type").notNull(),
    osName: text("os_name").notNull(),
    browserName: text("browser_name").notNull(),
    hitCount: integer("hit_count").default(1).notNull(),
    firstVisitedAt: timestamp("first_visited_at").defaultNow().notNull(),
    lastVisitedAt: timestamp("last_visited_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("public_link_visits_dedup_uidx").on(
      table.ownerId,
      table.targetKey,
      table.visitDate,
      table.visitorKey
    ),
    index("public_link_visits_owner_date_idx").on(
      table.ownerId,
      table.visitDate,
      table.firstVisitedAt
    ),
    index("public_link_visits_owner_ip_date_idx").on(
      table.ownerId,
      table.targetKey,
      table.visitDate,
      table.ipHash,
      table.uaSignature
    ),
  ]
);
