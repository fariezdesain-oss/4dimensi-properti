import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  developers,
  paymentOptions,
  photos,
  projectBrochures,
  projects,
  publicCatalogShares,
  publicProjectShares,
  unitListings,
  user,
} from "@/db/schema";
import { validateUuid } from "@/lib/api-utils";
import { brochurePayloadSchema } from "@/lib/brochure/schema";
import {
  getAvatarUrl,
  getHighResUrl,
  getThumbnailUrl,
} from "@/lib/cloudinary-urls";
import type { HousingType } from "@/lib/format";
import {
  DEFAULT_PUBLIC_CATALOG_LAYOUT_ID,
  normalizePublicCatalogLayoutId,
  type PublicCatalogLayoutId,
} from "@/lib/public-catalog-layouts";
import {
  DEFAULT_PUBLIC_LAYOUT_ID,
  normalizePublicLayoutId,
} from "@/lib/public-project-layouts";

export interface PublicCatalogProjectItem {
  id: string;
  name: string;
  area: string;
  developerName: string | null;
  housingType: HousingType;
  status: "active" | "sold_out";
  description: string | null;
  coverUrl: string | null;
  coverFullUrl: string | null;
  minPrice: number | null;
  unitsAvailable: number;
  unitsTotal: number;
  buildingStatuses: Array<"siap_huni" | "indent" | "siap_bangun">;
  paymentMethods: Array<"kpr" | "cash" | "tempo">;
  publicDetailShareId: string | null;
  publicBrochureId: string | null;
}

export interface PublicCatalogSalesContact {
  salesName: string | null;
  whatsappNumber: string | null;
  salesAvatarUrl: string | null;
}

export interface PublicCatalogData {
  catalogId: string;
  layoutId: PublicCatalogLayoutId;
  title: string;
  subtitle: string | null;
  salesContact: PublicCatalogSalesContact | null;
  projects: PublicCatalogProjectItem[];
}

export interface UserCatalogShareDraft {
  catalogId: string | null;
  layoutId: PublicCatalogLayoutId;
  selectedProjectIds: string[];
  title: string | null;
  subtitle: string | null;
  salesName: string | null;
  whatsappNumber: string | null;
}

export type PublicCatalogResult =
  | { status: "invalid_id" }
  | { status: "not_found" }
  | { status: "ok"; catalog: PublicCatalogData };

export async function getUserCatalogShareDraft(
  ownerId: string,
  fallbackSalesName: string | null
): Promise<UserCatalogShareDraft> {
  const [existing] = await db
    .select({
      id: publicCatalogShares.id,
      layoutId: publicCatalogShares.layoutId,
      selectedProjectIds: publicCatalogShares.selectedProjectIds,
      title: publicCatalogShares.title,
      subtitle: publicCatalogShares.subtitle,
      salesName: publicCatalogShares.salesName,
      whatsappNumber: publicCatalogShares.whatsappNumber,
    })
    .from(publicCatalogShares)
    .where(eq(publicCatalogShares.ownerId, ownerId))
    .limit(1);

  if (existing) {
    const cleanIds = Array.isArray(existing.selectedProjectIds)
      ? existing.selectedProjectIds.filter((id): id is string => typeof id === "string")
      : [];
    return {
      catalogId: existing.id,
      layoutId: normalizePublicCatalogLayoutId(existing.layoutId),
      selectedProjectIds: cleanIds,
      title: existing.title ?? null,
      subtitle: existing.subtitle ?? null,
      salesName: existing.salesName?.trim() || fallbackSalesName?.trim() || null,
      whatsappNumber: existing.whatsappNumber?.trim() || null,
    };
  }

  const [latestShareRows, latestBrochureRows] = await Promise.all([
    db
      .select({
        salesName: publicProjectShares.salesName,
        whatsappNumber: publicProjectShares.whatsappNumber,
      })
      .from(publicProjectShares)
      .where(eq(publicProjectShares.ownerId, ownerId))
      .orderBy(desc(publicProjectShares.updatedAt))
      .limit(1),
    db
      .select({
        templateId: projectBrochures.templateId,
        themeId: projectBrochures.themeId,
        config: projectBrochures.config,
      })
      .from(projectBrochures)
      .where(eq(projectBrochures.ownerId, ownerId))
      .orderBy(desc(projectBrochures.updatedAt))
      .limit(1),
  ]);

  let inheritedWhatsapp = latestShareRows[0]?.whatsappNumber?.trim() || null;
  const inheritedSalesName =
    fallbackSalesName?.trim() || latestShareRows[0]?.salesName?.trim() || null;

  if (!inheritedWhatsapp && latestBrochureRows[0]) {
    const parsedBrochure = brochurePayloadSchema.safeParse({
      templateId: latestBrochureRows[0].templateId,
      themeId: latestBrochureRows[0].themeId,
      config: latestBrochureRows[0].config,
    });
    if (parsedBrochure.success) {
      inheritedWhatsapp =
        parsedBrochure.data.config.contact?.whatsappNumber?.trim() || null;
    }
  }

  return {
    catalogId: null,
    layoutId: DEFAULT_PUBLIC_CATALOG_LAYOUT_ID,
    selectedProjectIds: [],
    title: null,
    subtitle: null,
    salesName: inheritedSalesName,
    whatsappNumber: inheritedWhatsapp,
  };
}

/**
 * Memastikan setiap perumahan terpilih memiliki tautan detail publik milik akun sales terkait,
 * mewarisi gaya detail terakhir serta kontak sales tanpa menimpa pengaturan perumahan yang sudah ada.
 */
export async function ensureProjectSharesForCatalog(params: {
  ownerId: string;
  projectIds: string[];
  salesName: string | null;
  whatsappNumber: string | null;
}): Promise<void> {
  const { ownerId, projectIds, salesName, whatsappNumber } = params;
  if (projectIds.length === 0) return;

  const [existingRows, latestRow] = await Promise.all([
    db
      .select({ projectId: publicProjectShares.projectId })
      .from(publicProjectShares)
      .where(
        and(
          eq(publicProjectShares.ownerId, ownerId),
          inArray(publicProjectShares.projectId, projectIds)
        )
      ),
    db
      .select({ layoutId: publicProjectShares.layoutId })
      .from(publicProjectShares)
      .where(eq(publicProjectShares.ownerId, ownerId))
      .orderBy(desc(publicProjectShares.updatedAt))
      .limit(1),
  ]);

  const existingSet = new Set(existingRows.map((r) => r.projectId));
  const missingIds = projectIds.filter((id) => !existingSet.has(id));
  if (missingIds.length === 0) return;

  const inheritedLayoutId = latestRow[0]
    ? normalizePublicLayoutId(latestRow[0].layoutId)
    : DEFAULT_PUBLIC_LAYOUT_ID;

  await db
    .insert(publicProjectShares)
    .values(
      missingIds.map((projectId) => ({
        projectId,
        ownerId,
        layoutId: inheritedLayoutId,
        salesName: salesName?.trim() || null,
        whatsappNumber: whatsappNumber?.trim() || null,
      }))
    )
    .onConflictDoNothing();
}

export async function getPublicCatalogById(
  rawCatalogId: string
): Promise<PublicCatalogResult> {
  const catalogId = validateUuid(rawCatalogId);
  if (!catalogId) {
    return { status: "invalid_id" };
  }

  const [catalogRow] = await db
    .select({
      id: publicCatalogShares.id,
      ownerId: publicCatalogShares.ownerId,
      layoutId: publicCatalogShares.layoutId,
      selectedProjectIds: publicCatalogShares.selectedProjectIds,
      title: publicCatalogShares.title,
      subtitle: publicCatalogShares.subtitle,
      salesName: publicCatalogShares.salesName,
      whatsappNumber: publicCatalogShares.whatsappNumber,
    })
    .from(publicCatalogShares)
    .where(eq(publicCatalogShares.id, catalogId))
    .limit(1);

  if (!catalogRow) {
    return { status: "not_found" };
  }

  const orderedIds: string[] = [];
  const seen = new Set<string>();
  const rawList = Array.isArray(catalogRow.selectedProjectIds)
    ? catalogRow.selectedProjectIds
    : [];
  for (const item of rawList) {
    const valid = typeof item === "string" ? validateUuid(item) : null;
    if (valid && !seen.has(valid)) {
      seen.add(valid);
      orderedIds.push(valid);
    }
  }

  const [ownerRows] = await Promise.all([
    db
      .select({ name: user.name, image: user.image })
      .from(user)
      .where(eq(user.id, catalogRow.ownerId))
      .limit(1),
  ]);

  const resolvedSalesName =
    catalogRow.salesName?.trim() || ownerRows[0]?.name?.trim() || null;
  const resolvedWhatsapp = catalogRow.whatsappNumber?.trim() || null;
  const resolvedAvatar = ownerRows[0]?.image
    ? getAvatarUrl(ownerRows[0].image)
    : null;

  const salesContact =
    resolvedSalesName || resolvedWhatsapp || resolvedAvatar
      ? {
          salesName: resolvedSalesName,
          whatsappNumber: resolvedWhatsapp,
          salesAvatarUrl: resolvedAvatar,
        }
      : null;

  if (orderedIds.length === 0) {
    return {
      status: "ok",
      catalog: {
        catalogId: catalogRow.id,
        layoutId: normalizePublicCatalogLayoutId(catalogRow.layoutId),
        title: catalogRow.title?.trim() || "Katalog Perumahan",
        subtitle: catalogRow.subtitle?.trim() || null,
        salesContact,
        projects: [],
      },
    };
  }

  // Proyeksi kolom publik ketat: tanpa nomor HP/catatan internal developer maupun data sensitif akun.
  const [projectRows, photoRows, unitRows, paymentRows, shareRows, brochureRows] =
    await Promise.all([
      db
        .select({
          id: projects.id,
          name: projects.name,
          area: projects.area,
          developerName: developers.name,
          housingType: projects.housingType,
          status: projects.status,
          description: projects.description,
          coverPhotoId: projects.coverPhotoId,
        })
        .from(projects)
        .leftJoin(developers, eq(projects.developerId, developers.id))
        .where(inArray(projects.id, orderedIds)),
      db
        .select({
          id: photos.id,
          projectId: photos.projectId,
          url: photos.url,
          isCover: photos.isCover,
          sortOrder: photos.sortOrder,
        })
        .from(photos)
        .where(inArray(photos.projectId, orderedIds))
        .orderBy(asc(photos.sortOrder)),
      db
        .select({
          projectId: unitListings.projectId,
          buildingStatus: unitListings.buildingStatus,
          unitsTotal: unitListings.unitsTotal,
          unitsAvailable: unitListings.unitsAvailable,
          price: unitListings.price,
        })
        .from(unitListings)
        .where(inArray(unitListings.projectId, orderedIds)),
      db
        .select({
          projectId: paymentOptions.projectId,
          method: paymentOptions.method,
        })
        .from(paymentOptions)
        .where(inArray(paymentOptions.projectId, orderedIds)),
      db
        .select({
          id: publicProjectShares.id,
          projectId: publicProjectShares.projectId,
        })
        .from(publicProjectShares)
        .where(
          and(
            eq(publicProjectShares.ownerId, catalogRow.ownerId),
            inArray(publicProjectShares.projectId, orderedIds)
          )
        ),
      db
        .select({
          id: projectBrochures.id,
          projectId: projectBrochures.projectId,
        })
        .from(projectBrochures)
        .where(
          and(
            eq(projectBrochures.ownerId, catalogRow.ownerId),
            inArray(projectBrochures.projectId, orderedIds)
          )
        ),
    ]);

  const coverByProject = new Map<string, string>();
  const projectMap = new Map(projectRows.map((p) => [p.id, p]));

  for (const photo of photoRows) {
    if (!photo.projectId) continue;
    const project = projectMap.get(photo.projectId);
    if (!project) continue;
    if (project.coverPhotoId && photo.id === project.coverPhotoId) {
      coverByProject.set(photo.projectId, photo.url);
    } else if (photo.isCover && !coverByProject.has(photo.projectId)) {
      coverByProject.set(photo.projectId, photo.url);
    } else if (!coverByProject.has(photo.projectId)) {
      coverByProject.set(photo.projectId, photo.url);
    }
  }

  const unitsAggByProject = new Map<
    string,
    {
      unitsTotal: number;
      unitsAvailable: number;
      minPrice: number | null;
      buildingStatuses: Set<"siap_huni" | "indent" | "siap_bangun">;
    }
  >();

  for (const u of unitRows) {
    let agg = unitsAggByProject.get(u.projectId);
    if (!agg) {
      agg = {
        unitsTotal: 0,
        unitsAvailable: 0,
        minPrice: null,
        buildingStatuses: new Set(),
      };
      unitsAggByProject.set(u.projectId, agg);
    }
    agg.unitsTotal += Number(u.unitsTotal) || 0;
    agg.unitsAvailable += Number(u.unitsAvailable) || 0;
    agg.buildingStatuses.add(u.buildingStatus);
    if (u.price !== null && u.price !== undefined) {
      const numericPrice = Number(u.price);
      if (Number.isFinite(numericPrice) && numericPrice > 0) {
        if (agg.minPrice === null || numericPrice < agg.minPrice) {
          agg.minPrice = numericPrice;
        }
      }
    }
  }

  const paymentsByProject = new Map<string, Set<"kpr" | "cash" | "tempo">>();
  for (const p of paymentRows) {
    let set = paymentsByProject.get(p.projectId);
    if (!set) {
      set = new Set();
      paymentsByProject.set(p.projectId, set);
    }
    set.add(p.method);
  }

  const shareByProject = new Map(shareRows.map((s) => [s.projectId, s.id]));
  const brochureByProject = new Map(
    brochureRows.map((b) => [b.projectId, b.id])
  );

  const items: PublicCatalogProjectItem[] = [];
  for (const projectId of orderedIds) {
    const row = projectMap.get(projectId);
    if (!row) continue;
    const rawCover = coverByProject.get(row.id) ?? null;
    const agg = unitsAggByProject.get(row.id);
    const payments = paymentsByProject.get(row.id);

    items.push({
      id: row.id,
      name: row.name,
      area: row.area,
      developerName: row.developerName ?? null,
      housingType: row.housingType,
      status: row.status,
      description: row.description ?? null,
      coverUrl: rawCover ? getThumbnailUrl(rawCover) : null,
      coverFullUrl: rawCover ? getHighResUrl(rawCover) : null,
      minPrice: agg?.minPrice ?? null,
      unitsAvailable: agg?.unitsAvailable ?? 0,
      unitsTotal: agg?.unitsTotal ?? 0,
      buildingStatuses: agg ? Array.from(agg.buildingStatuses) : [],
      paymentMethods: payments ? Array.from(payments) : [],
      publicDetailShareId: shareByProject.get(row.id) ?? null,
      publicBrochureId: brochureByProject.get(row.id) ?? null,
    });
  }

  return {
    status: "ok",
    catalog: {
      catalogId: catalogRow.id,
      layoutId: normalizePublicCatalogLayoutId(catalogRow.layoutId),
      title: catalogRow.title?.trim() || "Katalog Perumahan",
      subtitle: catalogRow.subtitle?.trim() || null,
      salesContact,
      projects: items,
    },
  };
}
