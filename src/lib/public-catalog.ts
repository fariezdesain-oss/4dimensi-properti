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
  userProjectLayoutPreferences,
} from "@/db/schema";
import { validateUuid } from "@/lib/api-utils";
import { resolveEffectiveApprovalStatus } from "@/lib/admin-auth";
import { brochurePayloadSchema } from "@/lib/brochure/schema";
import {
  getAvatarUrl,
  getHighResUrl,
  getThumbnailUrl,
} from "@/lib/cloudinary-urls";
import type { HousingType } from "@/lib/format";
import {
  normalizePropertyType,
  normalizeRentPeriod,
  resolvePublicCatalogTitle,
  supportsBuildingStatus,
  type PropertyType,
  type RentPeriod,
} from "@/lib/property-type";
import {
  DEFAULT_PUBLIC_CATALOG_LAYOUT_ID,
  normalizePublicCatalogLayoutId,
  type PublicCatalogLayoutId,
} from "@/lib/public-catalog-layouts";
import {
  DEFAULT_PUBLIC_LAYOUT_ID,
  normalizePublicLayoutId,
  type PublicProjectLayoutId,
} from "@/lib/public-project-layouts";

export interface PublicCatalogProjectItem {
  id: string;
  name: string;
  area: string;
  developerName: string | null;
  propertyType: PropertyType;
  housingType: HousingType;
  status: "active" | "sold_out";
  description: string | null;
  coverUrl: string | null;
  coverFullUrl: string | null;
  minPrice: number | null;
  minPriceRentPeriod: RentPeriod | null;
  unitsAvailable: number;
  unitsTotal: number;
  buildingStatuses: Array<"siap_huni" | "indent" | "siap_bangun">;
  paymentMethods: Array<"kpr" | "cash" | "tempo">;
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

export interface MissingAssetProjectRef {
  id: string;
  name: string;
}

export interface ProjectShareReadiness {
  name: string;
  hasMaps: boolean;
  hasBrochure: boolean;
}

export interface UserCatalogShareItem {
  catalogId: string;
  label: string | null;
  layoutId: PublicCatalogLayoutId;
  detailLayoutId: PublicProjectLayoutId | null;
  hideMaps: boolean;
  showBrochure: boolean;
  selectedProjectIds: string[];
  selectedProjectNames: string[];
  missingMapsProjects: MissingAssetProjectRef[];
  missingBrochureProjects: MissingAssetProjectRef[];
  title: string | null;
  subtitle: string | null;
  salesName: string | null;
  whatsappNumber: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserCatalogSharesList {
  shares: UserCatalogShareItem[];
  projectReadiness: Record<string, ProjectShareReadiness>;
  defaults: {
    salesName: string | null;
    whatsappNumber: string | null;
  };
}

export function computeShareMissingAssets(
  projectIds: string[],
  projectInfoById: Map<string, { name: string; mapsUrl: string | null }>,
  brochureProjectIds: Set<string>
): {
  missingMapsProjects: MissingAssetProjectRef[];
  missingBrochureProjects: MissingAssetProjectRef[];
} {
  const missingMapsProjects: MissingAssetProjectRef[] = [];
  const missingBrochureProjects: MissingAssetProjectRef[] = [];

  for (const id of projectIds) {
    const info = projectInfoById.get(id);
    if (!info) continue;
    if (!info.mapsUrl?.trim()) {
      missingMapsProjects.push({ id, name: info.name });
    }
    if (!brochureProjectIds.has(id)) {
      missingBrochureProjects.push({ id, name: info.name });
    }
  }

  return { missingMapsProjects, missingBrochureProjects };
}

export type PublicCatalogResult =
  | { status: "invalid_id" }
  | { status: "not_found" }
  | { status: "ok"; catalog: PublicCatalogData };

export async function listUserCatalogShares(
  ownerId: string,
  fallbackSalesName: string | null
): Promise<UserCatalogSharesList> {
  const [rows, ownerRows] = await Promise.all([
    db
      .select({
        id: publicCatalogShares.id,
        label: publicCatalogShares.label,
        layoutId: publicCatalogShares.layoutId,
        detailLayoutId: publicCatalogShares.detailLayoutId,
        hideMaps: publicCatalogShares.hideMaps,
        showBrochure: publicCatalogShares.showBrochure,
        selectedProjectIds: publicCatalogShares.selectedProjectIds,
        title: publicCatalogShares.title,
        subtitle: publicCatalogShares.subtitle,
        salesName: publicCatalogShares.salesName,
        whatsappNumber: publicCatalogShares.whatsappNumber,
        createdAt: publicCatalogShares.createdAt,
        updatedAt: publicCatalogShares.updatedAt,
      })
      .from(publicCatalogShares)
      .where(eq(publicCatalogShares.ownerId, ownerId))
      .orderBy(
        desc(publicCatalogShares.updatedAt),
        desc(publicCatalogShares.createdAt)
      ),
    db
      .select({ name: user.name, phone: user.phone })
      .from(user)
      .where(eq(user.id, ownerId))
      .limit(1),
  ]);

  const profileName =
    ownerRows[0]?.name?.trim() || fallbackSalesName?.trim() || null;
  const profilePhone = ownerRows[0]?.phone?.trim() || null;

  const [allProjectRows, ownerBrochureRows] = await Promise.all([
    db
      .select({
        id: projects.id,
        name: projects.name,
        mapsUrl: projects.mapsUrl,
      })
      .from(projects),
    db
      .select({ projectId: projectBrochures.projectId })
      .from(projectBrochures)
      .where(eq(projectBrochures.ownerId, ownerId)),
  ]);

  const projectInfoById = new Map<
    string,
    { name: string; mapsUrl: string | null }
  >();
  const brochureProjectIds = new Set(
    ownerBrochureRows.map((row) => row.projectId)
  );
  const projectReadiness: Record<string, ProjectShareReadiness> = {};

  for (const p of allProjectRows) {
    projectInfoById.set(p.id, { name: p.name, mapsUrl: p.mapsUrl ?? null });
    projectReadiness[p.id] = {
      name: p.name,
      hasMaps: Boolean(p.mapsUrl?.trim()),
      hasBrochure: brochureProjectIds.has(p.id),
    };
  }

  const shares: UserCatalogShareItem[] = rows.map((row) => {
    const cleanIds = Array.isArray(row.selectedProjectIds)
      ? row.selectedProjectIds.filter(
          (id): id is string => typeof id === "string" && Boolean(validateUuid(id))
        )
      : [];
    const seen = new Set<string>();
    const dedupedIds: string[] = [];
    for (const id of cleanIds) {
      if (!seen.has(id)) {
        seen.add(id);
        dedupedIds.push(id);
      }
    }
    const selectedProjectNames = dedupedIds
      .map((id) => projectInfoById.get(id)?.name)
      .filter((name): name is string => Boolean(name));
    const { missingMapsProjects, missingBrochureProjects } =
      computeShareMissingAssets(
        dedupedIds,
        projectInfoById,
        brochureProjectIds
      );

    return {
      catalogId: row.id,
      label: row.label ?? null,
      layoutId: normalizePublicCatalogLayoutId(row.layoutId),
      detailLayoutId: row.detailLayoutId
        ? normalizePublicLayoutId(row.detailLayoutId)
        : null,
      hideMaps: row.hideMaps !== false,
      showBrochure: Boolean(row.showBrochure),
      selectedProjectIds: dedupedIds,
      selectedProjectNames,
      missingMapsProjects,
      missingBrochureProjects,
      title: row.title ?? null,
      subtitle: row.subtitle ?? null,
      salesName: row.salesName?.trim() || null,
      whatsappNumber: row.whatsappNumber?.trim() || null,
      createdAt:
        row.createdAt instanceof Date
          ? row.createdAt.toISOString()
          : String(row.createdAt),
      updatedAt:
        row.updatedAt instanceof Date
          ? row.updatedAt.toISOString()
          : String(row.updatedAt),
    };
  });

  if (shares.length > 0) {
    const latestWithPhone = shares.find((s) => Boolean(s.whatsappNumber));
    const latest = shares[0];
    return {
      shares,
      projectReadiness,
      defaults: {
        salesName: profileName || latest.salesName || null,
        whatsappNumber: profilePhone || latestWithPhone?.whatsappNumber || null,
      },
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

  let inheritedWhatsapp =
    profilePhone || latestShareRows[0]?.whatsappNumber?.trim() || null;
  const inheritedSalesName =
    profileName || latestShareRows[0]?.salesName?.trim() || null;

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
    shares,
    projectReadiness,
    defaults: {
      salesName: inheritedSalesName,
      whatsappNumber: inheritedWhatsapp,
    },
  };
}

export async function getUserCatalogShareDraft(
  ownerId: string,
  fallbackSalesName: string | null
): Promise<UserCatalogShareDraft> {
  const [existingRows, ownerRows] = await Promise.all([
    db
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
      .limit(1),
    db
      .select({ name: user.name, phone: user.phone })
      .from(user)
      .where(eq(user.id, ownerId))
      .limit(1),
  ]);

  const existing = existingRows[0] ?? null;
  const profileName =
    ownerRows[0]?.name?.trim() || fallbackSalesName?.trim() || null;
  const profilePhone = ownerRows[0]?.phone?.trim() || null;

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
      salesName: profileName || existing.salesName?.trim() || null,
      whatsappNumber: profilePhone || existing.whatsappNumber?.trim() || null,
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

  let inheritedWhatsapp =
    profilePhone || latestShareRows[0]?.whatsappNumber?.trim() || null;
  const inheritedSalesName =
    profileName || latestShareRows[0]?.salesName?.trim() || null;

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
 * Memastikan setiap perumahan terpilih memiliki preferensi gaya detail milik akun sales terkait,
 * tanpa mencemari daftar link detail publik mandiri (public_project_shares).
 */
export async function ensureProjectSharesForCatalog(params: {
  ownerId: string;
  projectIds: string[];
  salesName: string | null;
  whatsappNumber: string | null;
}): Promise<void> {
  const { ownerId, projectIds } = params;
  if (projectIds.length === 0) return;

  const [existingRows, latestPrefRow, latestShareRow] = await Promise.all([
    db
      .select({ projectId: userProjectLayoutPreferences.projectId })
      .from(userProjectLayoutPreferences)
      .where(
        and(
          eq(userProjectLayoutPreferences.ownerId, ownerId),
          inArray(userProjectLayoutPreferences.projectId, projectIds)
        )
      ),
    db
      .select({ layoutId: userProjectLayoutPreferences.layoutId })
      .from(userProjectLayoutPreferences)
      .where(eq(userProjectLayoutPreferences.ownerId, ownerId))
      .orderBy(desc(userProjectLayoutPreferences.updatedAt))
      .limit(1),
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

  const inheritedLayoutId = latestPrefRow[0]
    ? normalizePublicLayoutId(latestPrefRow[0].layoutId)
    : latestShareRow[0]
      ? normalizePublicLayoutId(latestShareRow[0].layoutId)
      : DEFAULT_PUBLIC_LAYOUT_ID;

  await db
    .insert(userProjectLayoutPreferences)
    .values(
      missingIds.map((projectId) => ({
        projectId,
        ownerId,
        layoutId: inheritedLayoutId,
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
      showBrochure: publicCatalogShares.showBrochure,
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
      .select({
        name: user.name,
        image: user.image,
        phone: user.phone,
        email: user.email,
        approvalStatus: user.approvalStatus,
      })
      .from(user)
      .where(eq(user.id, catalogRow.ownerId))
      .limit(1),
  ]);
  if (
    ownerRows[0] &&
    ownerRows[0].approvalStatus !== undefined &&
    resolveEffectiveApprovalStatus({
      email: ownerRows[0].email ?? "",
      approvalStatus: ownerRows[0].approvalStatus,
    }) !== "approved"
  ) {
    return { status: "not_found" };
  }
  const brochureEnabled = Boolean(catalogRow.showBrochure);

  const resolvedSalesName =
    ownerRows[0]?.name?.trim() || catalogRow.salesName?.trim() || null;
  const resolvedWhatsapp =
    catalogRow.whatsappNumber?.trim() || ownerRows[0]?.phone?.trim() || null;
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
        title: resolvePublicCatalogTitle(catalogRow.title, []),
        subtitle: catalogRow.subtitle?.trim() || null,
        salesContact,
        projects: [],
      },
    };
  }

  // Proyeksi kolom publik ketat: tanpa nomor HP/catatan internal developer, ID link detail mandiri, maupun data sensitif akun.
  const [projectRows, photoRows, unitRows, paymentRows, brochureRows] =
    await Promise.all([
      db
        .select({
          id: projects.id,
          name: projects.name,
          area: projects.area,
          developerName: developers.name,
          propertyType: projects.propertyType,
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
          rentPeriod: unitListings.rentPeriod,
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
      brochureEnabled
        ? db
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
            )
        : Promise.resolve([]),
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
      minPriceRentPeriod: RentPeriod | null;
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
        minPriceRentPeriod: null,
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
          agg.minPriceRentPeriod = u.rentPeriod ?? null;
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

    const propType = normalizePropertyType(row.propertyType);
    items.push({
      id: row.id,
      name: row.name,
      area: row.area,
      developerName: row.developerName ?? null,
      propertyType: propType,
      housingType: row.housingType,
      status: row.status,
      description: row.description ?? null,
      coverUrl: rawCover ? getThumbnailUrl(rawCover) : null,
      coverFullUrl: rawCover ? getHighResUrl(rawCover) : null,
      minPrice: agg?.minPrice ?? null,
      minPriceRentPeriod: normalizeRentPeriod(
        agg?.minPriceRentPeriod,
        propType
      ),
      unitsAvailable: agg?.unitsAvailable ?? 0,
      unitsTotal: agg?.unitsTotal ?? 0,
      buildingStatuses:
        supportsBuildingStatus(propType) && agg
          ? Array.from(agg.buildingStatuses)
          : [],
      paymentMethods: payments ? Array.from(payments) : [],
      publicBrochureId: brochureByProject.get(row.id) ?? null,
    });
  }

  return {
    status: "ok",
    catalog: {
      catalogId: catalogRow.id,
      layoutId: normalizePublicCatalogLayoutId(catalogRow.layoutId),
      title: resolvePublicCatalogTitle(catalogRow.title, items),
      subtitle: catalogRow.subtitle?.trim() || null,
      salesContact,
      projects: items,
    },
  };
}
