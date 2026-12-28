import { and, asc, desc, eq } from "drizzle-orm";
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
import { resolveEffectiveApprovalStatus } from "@/lib/admin-auth";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import {
  type BrochureOwnerDefaults,
  brochurePayloadSchema,
  buildDefaultBrochureState,
  DEFAULT_LOGO_BADGE_COLOR,
  type BrochureState,
} from "@/lib/brochure/schema";
import { getHighResUrl } from "@/lib/cloudinary-urls";
import type { HousingType } from "@/lib/format";
import {
  normalizePropertyType,
  type PropertyType,
  type RentPeriod,
} from "@/lib/property-type";

export interface PublicBrochureUnit {
  id: string;
  blockName: string | null;
  typeName: string;
  buildingStatus: "siap_huni" | "indent" | "siap_bangun";
  unitsAvailable: number;
  price: number | null;
  rentPeriod?: RentPeriod | null;
  landArea?: number | null;
  buildingArea?: number | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
}

export interface PublicBrochurePayment {
  id: string;
  method: "kpr" | "cash" | "tempo";
  downPayment: number | null;
  tenorMonths: number | null;
  installmentEstimate: number | null;
}

export interface PublicBrochureProject {
  id: string;
  brochureId: string | null;
  name: string;
  developerName: string | null;
  area: string;
  address: string | null;
  mapsUrl: string | null;
  propertyType?: PropertyType;
  housingType: HousingType;
  status: "active" | "sold_out";
  description: string | null;
  coverPhotoUrl: string | null;
  paymentNotes: string | null;
  units: PublicBrochureUnit[];
  payments: PublicBrochurePayment[];
  brochure: BrochureState;
  hasSavedBrochure: boolean;
}

export type PublicBrochureResult =
  | { status: "invalid_id" }
  | { status: "not_found" }
  | { status: "disabled" }
  | { status: "ok"; project: PublicBrochureProject };

interface ProjectBaseData {
  id: string;
  name: string;
  developerName: string | null;
  area: string;
  address: string | null;
  mapsUrl: string | null;
  hideMaps: boolean;
  propertyType: PropertyType;
  housingType: HousingType;
  status: "active" | "sold_out";
  description: string | null;
  coverPhotoUrl: string | null;
  fallbackGallery: string[];
  paymentNotes: string | null;
  units: PublicBrochureUnit[];
  payments: PublicBrochurePayment[];
}

function extractOwnerDefaults(
  config: BrochureState["config"]
): BrochureOwnerDefaults {
  return {
    brandName: config.brand.brandName,
    brandTagline: config.brand.brandTagline,
    logoUrl: config.brand.logoUrl,
    logoScale: config.brand.logoScale,
    logoBadgeEnabled: config.brand.logoBadgeEnabled,
    logoBadgeColor: config.brand.logoBadgeColor,
    salesName: config.contact.salesName,
    whatsappNumber: config.contact.whatsappNumber,
    secondaryPhone: config.contact.secondaryPhone,
    email: config.contact.email,
    website: config.contact.website,
  };
}

async function loadProjectBaseData(
  projectId: string
): Promise<ProjectBaseData | null> {
  const [row] = await db
    .select({
      id: projects.id,
      name: projects.name,
      developerName: developers.name,
      area: projects.area,
      address: projects.address,
      mapsUrl: projects.mapsUrl,
      hideMaps: projects.hideMaps,
      propertyType: projects.propertyType,
      housingType: projects.housingType,
      status: projects.status,
      description: projects.description,
      paymentNotes: projects.paymentNotes,
      coverPhotoId: projects.coverPhotoId,
    })
    .from(projects)
    .leftJoin(developers, eq(projects.developerId, developers.id))
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!row) {
    return null;
  }

  const [units, payments, projectPhotos] = await Promise.all([
    db
      .select({
        id: unitListings.id,
        blockName: unitListings.blockName,
        typeName: unitListings.typeName,
        buildingStatus: unitListings.buildingStatus,
        unitsAvailable: unitListings.unitsAvailable,
        price: unitListings.price,
        rentPeriod: unitListings.rentPeriod,
        landArea: unitListings.landArea,
        buildingArea: unitListings.buildingArea,
        bedrooms: unitListings.bedrooms,
        bathrooms: unitListings.bathrooms,
      })
      .from(unitListings)
      .where(eq(unitListings.projectId, projectId))
      .orderBy(asc(unitListings.blockName), asc(unitListings.typeName)),
    db
      .select({
        id: paymentOptions.id,
        method: paymentOptions.method,
        downPayment: paymentOptions.downPayment,
        tenorMonths: paymentOptions.tenorMonths,
        installmentEstimate: paymentOptions.installmentEstimate,
        notes: paymentOptions.notes,
      })
      .from(paymentOptions)
      .where(eq(paymentOptions.projectId, projectId)),
    db
      .select({
        id: photos.id,
        url: photos.url,
        isCover: photos.isCover,
      })
      .from(photos)
      .where(eq(photos.projectId, projectId))
      .orderBy(asc(photos.sortOrder)),
  ]);

  const coverPhoto =
    (row.coverPhotoId
      ? projectPhotos.find((p) => p.id === row.coverPhotoId)
      : null) ??
    projectPhotos.find((p) => p.isCover) ??
    projectPhotos[0] ??
    null;

  const coverPhotoUrl = coverPhoto ? getHighResUrl(coverPhoto.url) : null;
  const fallbackGallery = projectPhotos
    .filter((p) => !coverPhoto || p.id !== coverPhoto.id)
    .slice(0, 5)
    .map((p) => getHighResUrl(p.url));

  const paymentNotes =
    row.paymentNotes?.trim() ||
    payments.find((p) => typeof p.notes === "string" && p.notes.trim() !== "")
      ?.notes ||
    null;

  return {
    id: row.id,
    name: row.name,
    developerName: row.developerName ?? null,
    area: row.area,
    address: row.address,
    mapsUrl: row.mapsUrl,
    hideMaps: Boolean(row.hideMaps),
    propertyType: normalizePropertyType(row.propertyType),
    housingType: row.housingType,
    status: row.status,
    description: row.description,
    coverPhotoUrl,
    fallbackGallery,
    paymentNotes,
    units: units.map((u) => ({
      ...u,
      price: u.price !== null ? Number(u.price) : null,
    })),
    payments: payments.map((p) => ({
      id: p.id,
      method: p.method,
      downPayment: p.downPayment !== null ? Number(p.downPayment) : null,
      tenorMonths: p.tenorMonths,
      installmentEstimate:
        p.installmentEstimate !== null
          ? Number(p.installmentEstimate)
          : null,
    })),
  };
}

function buildPublicProjectPayload(
  base: ProjectBaseData,
  brochureId: string | null,
  brochure: BrochureState,
  hasSavedBrochure: boolean,
  options?: { forceHideMaps?: boolean; isPublicView?: boolean }
): PublicBrochureProject {
  const shouldHideMaps = Boolean(
    options?.isPublicView &&
      (base.hideMaps ||
        options.forceHideMaps ||
        !brochure.config.visibility.showMapsQr)
  );
  return {
    id: base.id,
    brochureId,
    name: base.name,
    developerName: base.developerName,
    area: base.area,
    address: base.address,
    mapsUrl: shouldHideMaps ? null : sanitizeExternalHttpUrl(base.mapsUrl),
    propertyType: base.propertyType,
    housingType: base.housingType,
    status: base.status,
    description: base.description,
    coverPhotoUrl: base.coverPhotoUrl,
    paymentNotes: base.paymentNotes,
    units: base.units,
    payments: base.payments,
    brochure,
    hasSavedBrochure,
  };
}

/**
 * Mengambil konfigurasi brosur milik akun tertentu pada suatu perumahan.
 * Bila akun belum pernah menyimpan brosur di perumahan ini, otomatis
 * mewarisi logo/brand dan kontak WA dari brosur terakhir milik akun tersebut.
 */
export async function getUserProjectBrochure(
  rawProjectId: string,
  ownerId: string,
  options?: { defaultSalesName?: string | null }
): Promise<PublicBrochureResult> {
  const projectId = validateUuid(rawProjectId);
  if (!projectId) {
    return { status: "invalid_id" };
  }

  const [base, savedRows, ownerRows] = await Promise.all([
    loadProjectBaseData(projectId),
    db
      .select({
        id: projectBrochures.id,
        templateId: projectBrochures.templateId,
        themeId: projectBrochures.themeId,
        config: projectBrochures.config,
      })
      .from(projectBrochures)
      .where(
        and(
          eq(projectBrochures.projectId, projectId),
          eq(projectBrochures.ownerId, ownerId)
        )
      )
      .limit(1),
    db
      .select({ name: user.name, phone: user.phone })
      .from(user)
      .where(eq(user.id, ownerId))
      .limit(1),
  ]);

  if (!base) {
    return { status: "not_found" };
  }

  const profileName =
    ownerRows[0]?.name?.trim() || options?.defaultSalesName?.trim() || null;
  const profilePhone = ownerRows[0]?.phone?.trim() || null;

  const savedRow = savedRows[0] ?? null;
  if (savedRow) {
    const parsedSaved = brochurePayloadSchema.safeParse({
      templateId: savedRow.templateId,
      themeId: savedRow.themeId,
      config: savedRow.config,
    });
    if (parsedSaved.success) {
      const contact = parsedSaved.data.config.contact;
      const hydratedBrochure: BrochureState = {
        ...parsedSaved.data,
        config: {
          ...parsedSaved.data.config,
          contact: {
            ...contact,
            salesName: contact.salesName?.trim() || profileName || "",
            whatsappNumber:
              contact.whatsappNumber?.trim() || profilePhone || "",
          },
        },
      };
      return {
        status: "ok",
        project: buildPublicProjectPayload(
          base,
          savedRow.id,
          hydratedBrochure,
          true
        ),
      };
    }
  }

  // Warisi logo, nama brand, dan kontak WA dari brosur terakhir milik akun ini
  const [latestOwnerRow] = await db
    .select({
      templateId: projectBrochures.templateId,
      themeId: projectBrochures.themeId,
      config: projectBrochures.config,
    })
    .from(projectBrochures)
    .where(eq(projectBrochures.ownerId, ownerId))
    .orderBy(desc(projectBrochures.updatedAt))
    .limit(1);

  let ownerDefaults: BrochureOwnerDefaults | null = null;
  if (latestOwnerRow) {
    const parsedLatest = brochurePayloadSchema.safeParse({
      templateId: latestOwnerRow.templateId,
      themeId: latestOwnerRow.themeId,
      config: latestOwnerRow.config,
    });
    if (parsedLatest.success) {
      ownerDefaults = extractOwnerDefaults(parsedLatest.data.config);
    }
  }

  const effectiveOwnerDefaults: BrochureOwnerDefaults | null =
    ownerDefaults || profileName || profilePhone
      ? {
          brandName: ownerDefaults?.brandName ?? "4Dimensi Properti",
          brandTagline: ownerDefaults?.brandTagline ?? "",
          logoUrl: ownerDefaults?.logoUrl ?? null,
          logoScale: ownerDefaults?.logoScale ?? 1,
          logoBadgeEnabled: ownerDefaults?.logoBadgeEnabled ?? true,
          logoBadgeColor:
            ownerDefaults?.logoBadgeColor ?? DEFAULT_LOGO_BADGE_COLOR,
          salesName: profileName || ownerDefaults?.salesName || "",
          whatsappNumber: profilePhone || ownerDefaults?.whatsappNumber || "",
          secondaryPhone: ownerDefaults?.secondaryPhone ?? "",
          email: ownerDefaults?.email ?? "",
          website: ownerDefaults?.website ?? "",
        }
      : null;

  const defaultBrochure = buildDefaultBrochureState(
    { coverPhotoUrl: base.coverPhotoUrl, galleryUrls: base.fallbackGallery },
    profileName,
    effectiveOwnerDefaults
  );

  return {
    status: "ok",
    project: buildPublicProjectPayload(base, null, defaultBrochure, false),
  };
}

/**
 * Mengambil data brosur perumahan yang aman ditampilkan secara publik.
 * Wajib memakai ID baris brosur tersimpan (`project_brochures.id`), tanpa
 * fallback ke `projects.id` mentah. URL Google Maps disaring di server saat
 * `projects.hideMaps`, `forceHideMaps` (`?fromCatalog`), atau `showMapsQr: false`.
 */
export async function getPublicBrochureById(
  rawId: string,
  options?: {
    forceHideMaps?: boolean;
    fromShareId?: string | null;
    fromCatalogId?: string | null;
  }
): Promise<PublicBrochureResult> {
  const id = validateUuid(rawId);
  if (!id) {
    return { status: "invalid_id" };
  }

  const [savedRow] = await db
    .select({
      id: projectBrochures.id,
      projectId: projectBrochures.projectId,
      ownerId: projectBrochures.ownerId,
      templateId: projectBrochures.templateId,
      themeId: projectBrochures.themeId,
      config: projectBrochures.config,
    })
    .from(projectBrochures)
    .where(eq(projectBrochures.id, id))
    .limit(1);

  if (!savedRow) {
    return { status: "not_found" };
  }

  if (savedRow.ownerId) {
    const [ownerRow] = await db
      .select({
        email: user.email,
        approvalStatus: user.approvalStatus,
      })
      .from(user)
      .where(eq(user.id, savedRow.ownerId))
      .limit(1);
    if (
      ownerRow &&
      ownerRow.approvalStatus !== undefined &&
      resolveEffectiveApprovalStatus({
        email: ownerRow.email ?? "",
        approvalStatus: ownerRow.approvalStatus,
      }) !== "approved"
    ) {
      return { status: "not_found" };
    }
  }

  let effectiveForceHideMaps = Boolean(options?.forceHideMaps);
  const validCatalogId = options?.fromCatalogId
    ? validateUuid(options.fromCatalogId)
    : null;
  const validShareId = options?.fromShareId
    ? validateUuid(options.fromShareId)
    : null;

  if (validCatalogId) {
    const [catalogRow] = await db
      .select({
        ownerId: publicCatalogShares.ownerId,
        showBrochure: publicCatalogShares.showBrochure,
        hideMaps: publicCatalogShares.hideMaps,
        selectedProjectIds: publicCatalogShares.selectedProjectIds,
      })
      .from(publicCatalogShares)
      .where(eq(publicCatalogShares.id, validCatalogId))
      .limit(1);

    const includesProject =
      Boolean(catalogRow) &&
      Array.isArray(catalogRow.selectedProjectIds) &&
      catalogRow.selectedProjectIds.includes(savedRow.projectId);

    if (
      !catalogRow ||
      catalogRow.ownerId !== savedRow.ownerId ||
      !includesProject ||
      catalogRow.showBrochure !== true
    ) {
      return { status: "disabled" };
    }

    if (catalogRow.hideMaps !== false) {
      effectiveForceHideMaps = true;
    }
  } else if (validShareId) {
    const [shareRow] = await db
      .select({
        ownerId: publicProjectShares.ownerId,
        projectId: publicProjectShares.projectId,
        hideMaps: publicProjectShares.hideMaps,
        showBrochure: publicProjectShares.showBrochure,
        isActive: publicProjectShares.isActive,
      })
      .from(publicProjectShares)
      .where(eq(publicProjectShares.id, validShareId))
      .limit(1);
    if (
      !shareRow ||
      shareRow.projectId !== savedRow.projectId ||
      shareRow.ownerId !== savedRow.ownerId ||
      shareRow.isActive === false ||
      shareRow.showBrochure !== true
    ) {
      return { status: "disabled" };
    }
    if (shareRow.hideMaps === true) {
      effectiveForceHideMaps = true;
    }
  } else if (!effectiveForceHideMaps && !validShareId && savedRow.ownerId) {
    const [lockedShareRows, lockedCatalogRows] = await Promise.all([
      db
        .select({ id: publicProjectShares.id })
        .from(publicProjectShares)
        .where(
          and(
            eq(publicProjectShares.ownerId, savedRow.ownerId),
            eq(publicProjectShares.projectId, savedRow.projectId),
            eq(publicProjectShares.isActive, true),
            eq(publicProjectShares.hideMaps, true)
          )
        )
        .limit(1),
      db
        .select({ selectedProjectIds: publicCatalogShares.selectedProjectIds })
        .from(publicCatalogShares)
        .where(
          and(
            eq(publicCatalogShares.ownerId, savedRow.ownerId),
            eq(publicCatalogShares.hideMaps, true)
          )
        )
        .limit(50),
    ]);

    if (
      lockedShareRows.length > 0 ||
      lockedCatalogRows.some(
        (row) =>
          Array.isArray(row.selectedProjectIds) &&
          row.selectedProjectIds.includes(savedRow.projectId)
      )
    ) {
      effectiveForceHideMaps = true;
    }
  }

  const base = await loadProjectBaseData(savedRow.projectId);
  if (!base) {
    return { status: "not_found" };
  }

  const parsedSaved = brochurePayloadSchema.safeParse({
    templateId: savedRow.templateId,
    themeId: savedRow.themeId,
    config: savedRow.config,
  });

  if (parsedSaved.success) {
    return {
      status: "ok",
      project: buildPublicProjectPayload(
        base,
        savedRow.id,
        parsedSaved.data,
        true,
        { forceHideMaps: effectiveForceHideMaps, isPublicView: true }
      ),
    };
  }

  return {
    status: "ok",
    project: buildPublicProjectPayload(
      base,
      savedRow.id,
      buildDefaultBrochureState({
        coverPhotoUrl: base.coverPhotoUrl,
        galleryUrls: base.fallbackGallery,
      }),
      false,
      { forceHideMaps: effectiveForceHideMaps, isPublicView: true }
    ),
  };
}
