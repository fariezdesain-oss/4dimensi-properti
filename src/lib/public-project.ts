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
  userProjectLayoutPreferences,
} from "@/db/schema";
import { validateUuid } from "@/lib/api-utils";
import { resolveEffectiveApprovalStatus } from "@/lib/admin-auth";
import { brochurePayloadSchema } from "@/lib/brochure/schema";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import type { HousingType } from "@/lib/format";
import {
  normalizePropertyType,
  type PropertyType,
  type RentPeriod,
} from "@/lib/property-type";
import {
  getAvatarUrl,
  getHighResUrl,
  getOriginalCrispUrl,
  getThumbnailUrl,
} from "@/lib/cloudinary-urls";
import {
  DEFAULT_PUBLIC_LAYOUT_ID,
  normalizePublicLayoutId,
  type PublicProjectLayoutId,
} from "@/lib/public-project-layouts";
import {
  mergeProjectGalleryPhotos,
  type UnitMediaItem,
} from "@/lib/unit-assets";
import { loadUnitAssetsMapForProject } from "@/lib/unit-assets-db";

export interface PublicProjectPhoto {
  id: string;
  thumbnailUrl: string;
  fullUrl: string;
  isCover: boolean;
  unitListingId: string | null;
}

export interface PublicProjectUnit {
  id: string;
  blockName: string | null;
  unitCode?: string | null;
  typeName: string;
  buildingStatus: "siap_huni" | "indent" | "siap_bangun";
  unitsTotal: number;
  unitsAvailable: number;
  unitsBooked?: number;
  price: number | null;
  rentPeriod?: RentPeriod | null;
  landArea?: number | null;
  buildingArea?: number | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  notes: string | null;
  photoUrl: string | null;
  photoFullUrl: string | null;
  unitPhotos?: UnitMediaItem[];
  floorPlans?: UnitMediaItem[];
}

export interface PublicProjectPayment {
  id: string;
  method: "kpr" | "cash" | "tempo";
  downPayment: number | null;
  tenorMonths: number | null;
  installmentEstimate: number | null;
  notes: string | null;
}

export interface PublicProjectSalesContact {
  salesName: string | null;
  whatsappNumber: string | null;
  salesAvatarUrl?: string | null;
}

export interface PublicProjectDetailData {
  id: string;
  shareId: string | null;
  layoutId: PublicProjectLayoutId;
  brochureId: string | null;
  name: string;
  developerName: string | null;
  area: string;
  address: string | null;
  mapsUrl: string | null;
  mapsHidden: boolean;
  propertyType?: PropertyType;
  housingType: HousingType;
  status: "active" | "sold_out";
  description: string | null;
  paymentNotes?: string | null;
  coverUrl: string | null;
  coverFullUrl: string | null;
  siteplanUrl: string | null;
  siteplanThumbnailUrl: string | null;
  photos: PublicProjectPhoto[];
  units: PublicProjectUnit[];
  payments: PublicProjectPayment[];
  salesContact: PublicProjectSalesContact | null;
}

export function resolvePublicMapsState(params: {
  rawMapsUrl: string | null | undefined;
  projectHideMaps: boolean;
  shareHideMaps: boolean | null | undefined;
  forceHideMaps?: boolean;
}): { mapsUrl: string | null; mapsHidden: boolean } {
  const cleanUrl = sanitizeExternalHttpUrl(params.rawMapsUrl);
  if (!cleanUrl) {
    return { mapsUrl: null, mapsHidden: false };
  }
  if (params.forceHideMaps) {
    return { mapsUrl: null, mapsHidden: true };
  }
  const effectiveHide =
    params.shareHideMaps !== null && params.shareHideMaps !== undefined
      ? params.shareHideMaps
      : Boolean(params.projectHideMaps);

  if (effectiveHide) {
    return { mapsUrl: null, mapsHidden: true };
  }
  return { mapsUrl: cleanUrl, mapsHidden: false };
}

export type PublicProjectResult =
  | { status: "invalid_id" }
  | { status: "not_found" }
  | { status: "inactive" }
  | { status: "ok"; project: PublicProjectDetailData };

export interface UserProjectShareItem {
  shareId: string;
  label: string | null;
  layoutId: PublicProjectLayoutId;
  salesName: string | null;
  whatsappNumber: string | null;
  hideMaps: boolean | null;
  showBrochure: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type UserProjectSharesListResult =
  | { status: "invalid_id" }
  | { status: "not_found" }
  | {
      status: "ok";
      shares: UserProjectShareItem[];
      defaults: {
        layoutId: PublicProjectLayoutId;
        salesName: string | null;
        whatsappNumber: string | null;
        projectHideMaps: boolean;
        brochureId: string | null;
        brochureFeatureEnabled: boolean;
      };
    };

export type UserProjectShareDraftResult =
  | { status: "invalid_id" }
  | { status: "not_found" }
  | {
      status: "ok";
      share: {
        shareId: string | null;
        layoutId: PublicProjectLayoutId;
        salesName: string | null;
        whatsappNumber: string | null;
        hideMaps: boolean | null;
        projectHideMaps: boolean;
        brochureId: string | null;
        brochureFeatureEnabled: boolean;
      };
    };

async function loadProjectPublicBase(projectId: string) {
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
      siteplanUrl: projects.siteplanUrl,
    })
    .from(projects)
    .leftJoin(developers, eq(projects.developerId, developers.id))
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!row) {
    return null;
  }

  const [units, payments, projectPhotos, unitAssetsMap] = await Promise.all([
    db
      .select({
        id: unitListings.id,
        blockName: unitListings.blockName,
        unitCode: unitListings.unitCode,
        typeName: unitListings.typeName,
        buildingStatus: unitListings.buildingStatus,
        unitsTotal: unitListings.unitsTotal,
        unitsAvailable: unitListings.unitsAvailable,
        unitsBooked: unitListings.unitsBooked,
        price: unitListings.price,
        rentPeriod: unitListings.rentPeriod,
        landArea: unitListings.landArea,
        buildingArea: unitListings.buildingArea,
        bedrooms: unitListings.bedrooms,
        bathrooms: unitListings.bathrooms,
        notes: unitListings.notes,
      })
      .from(unitListings)
      .where(eq(unitListings.projectId, projectId))
      .orderBy(
        asc(unitListings.blockName),
        asc(unitListings.unitCode),
        asc(unitListings.typeName),
        asc(unitListings.createdAt)
      ),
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
        unitListingId: photos.unitListingId,
        sortOrder: photos.sortOrder,
      })
      .from(photos)
      .where(eq(photos.projectId, projectId))
      .orderBy(asc(photos.sortOrder)),
    loadUnitAssetsMapForProject(projectId),
  ]);

  const coverPhoto =
    (row.coverPhotoId
      ? projectPhotos.find((p) => p.id === row.coverPhotoId)
      : null) ??
    projectPhotos.find((p) => p.isCover) ??
    projectPhotos[0] ??
    null;

  const unitThumbMap = new Map<string, string>();
  const unitFullMap = new Map<string, string>();
  for (const photo of projectPhotos) {
    if (photo.unitListingId && !unitThumbMap.has(photo.unitListingId)) {
      unitThumbMap.set(photo.unitListingId, getThumbnailUrl(photo.url));
      unitFullMap.set(photo.unitListingId, getHighResUrl(photo.url));
    }
  }

  const mappedProjectPhotos = projectPhotos.map((p) => ({
    id: p.id,
    thumbnailUrl: getThumbnailUrl(p.url),
    fullUrl: getHighResUrl(p.url),
    isCover: p.isCover,
    unitListingId: p.unitListingId,
  }));

  const mappedUnits = units.map((u) => {
    const assets = unitAssetsMap.get(u.id);
    const unitPhotos = assets?.unitPhotos ?? [];
    const floorPlans = assets?.floorPlans ?? [];
    return {
      ...u,
      unitsBooked: u.unitsBooked ?? 0,
      price: u.price !== null ? Number(u.price) : null,
      photoUrl: unitPhotos[0]?.thumbnailUrl ?? unitThumbMap.get(u.id) ?? null,
      photoFullUrl: unitPhotos[0]?.fullUrl ?? unitFullMap.get(u.id) ?? null,
      unitPhotos,
      floorPlans,
    };
  });

  const mergedPhotos = mergeProjectGalleryPhotos(
    mappedProjectPhotos,
    mappedUnits
  );
  const resolvedCoverUrl = coverPhoto
    ? getHighResUrl(coverPhoto.url)
    : (mergedPhotos[0]?.fullUrl ?? null);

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
    paymentNotes:
      row.paymentNotes?.trim() ||
      payments.find((p) => typeof p.notes === "string" && p.notes.trim() !== "")
        ?.notes ||
      null,
    coverUrl: resolvedCoverUrl,
    coverFullUrl: resolvedCoverUrl,
    siteplanUrl: row.siteplanUrl ? getOriginalCrispUrl(row.siteplanUrl) : null,
    siteplanThumbnailUrl: row.siteplanUrl
      ? getThumbnailUrl(row.siteplanUrl)
      : null,
    photos: mergedPhotos,
    units: mappedUnits,
    payments: payments.map((p) => ({
      id: p.id,
      method: p.method,
      downPayment: p.downPayment !== null ? Number(p.downPayment) : null,
      tenorMonths: p.tenorMonths,
      installmentEstimate:
        p.installmentEstimate !== null
          ? Number(p.installmentEstimate)
          : null,
      notes: p.notes,
    })),
  };
}

/**
 * Mengambil konfigurasi Tampilan Publik Detail milik akun tertentu untuk suatu perumahan.
 * Bila belum pernah disimpan, otomatis mewarisi nama & nomor WhatsApp dari bagikan atau brosur terakhir akun tersebut.
 */
export async function getUserProjectShareDraft(
  rawProjectId: string,
  ownerId: string,
  defaultSalesName?: string | null
): Promise<UserProjectShareDraftResult> {
  const projectId = validateUuid(rawProjectId);
  if (!projectId) {
    return { status: "invalid_id" };
  }

  const [projectRows, existingShareRows, brochureRows, ownerRows] =
    await Promise.all([
      db
        .select({ id: projects.id, hideMaps: projects.hideMaps })
        .from(projects)
        .where(eq(projects.id, projectId))
        .limit(1),
      db
        .select({
          id: publicProjectShares.id,
          layoutId: publicProjectShares.layoutId,
          salesName: publicProjectShares.salesName,
          whatsappNumber: publicProjectShares.whatsappNumber,
          hideMaps: publicProjectShares.hideMaps,
        })
        .from(publicProjectShares)
        .where(
          and(
            eq(publicProjectShares.projectId, projectId),
            eq(publicProjectShares.ownerId, ownerId)
          )
        )
        .limit(1),
      db
        .select({ id: projectBrochures.id })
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

  if (!projectRows[0]) {
    return { status: "not_found" };
  }

  const brochureEnabled = true;
  const brochureId = brochureRows[0]?.id ?? null;
  const existingShare = existingShareRows[0] ?? null;
  const projectHideMaps = Boolean(projectRows[0].hideMaps);
  const profileName =
    ownerRows[0]?.name?.trim() || defaultSalesName?.trim() || null;
  const profilePhone = ownerRows[0]?.phone?.trim() || null;

  if (existingShare) {
    return {
      status: "ok",
      share: {
        shareId: existingShare.id,
        layoutId: normalizePublicLayoutId(existingShare.layoutId),
        salesName: profileName || existingShare.salesName?.trim() || null,
        whatsappNumber:
          existingShare.whatsappNumber?.trim() || profilePhone || null,
        hideMaps:
          typeof existingShare.hideMaps === "boolean"
            ? existingShare.hideMaps
            : null,
        projectHideMaps,
        brochureId,
        brochureFeatureEnabled: brochureEnabled,
      },
    };
  }

  const [latestShareRows, latestBrochureRows] = await Promise.all([
    db
      .select({
        layoutId: publicProjectShares.layoutId,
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

  let inheritedSalesName =
    profileName || latestShareRows[0]?.salesName?.trim() || null;
  let inheritedWhatsapp =
    profilePhone || latestShareRows[0]?.whatsappNumber?.trim() || null;

  if (!inheritedWhatsapp && latestBrochureRows[0]) {
    const parsedBrochure = brochurePayloadSchema.safeParse({
      templateId: latestBrochureRows[0].templateId,
      themeId: latestBrochureRows[0].themeId,
      config: latestBrochureRows[0].config,
    });
    if (parsedBrochure.success) {
      inheritedWhatsapp =
        parsedBrochure.data.config.contact.whatsappNumber?.trim() || null;
      if (!inheritedSalesName) {
        inheritedSalesName =
          parsedBrochure.data.config.contact.salesName?.trim() || null;
      }
    }
  }

  return {
    status: "ok",
    share: {
      shareId: null,
      layoutId: normalizePublicLayoutId(latestShareRows[0]?.layoutId),
      salesName: inheritedSalesName,
      whatsappNumber: inheritedWhatsapp,
      hideMaps: null,
      projectHideMaps,
      brochureId,
      brochureFeatureEnabled: brochureEnabled,
    },
  };
}

/**
 * Mengambil data detail perumahan yang aman ditampilkan ke klien publik
 * (tanpa kontak pribadi developer, catatan internal developer, maupun ID penginput).
 * Prioritas 1: mencari berdasarkan `public_project_shares.id` unik per akun.
 * Prioritas 2: fallback ke `projects.id` untuk tampilan bawaan bersih.
 */
export async function listUserProjectShares(
  rawProjectId: string,
  ownerId: string,
  defaultSalesName?: string | null
): Promise<UserProjectSharesListResult> {
  const projectId = validateUuid(rawProjectId);
  if (!projectId) {
    return { status: "invalid_id" };
  }

  const [
    projectRows,
    shareRows,
    prefRows,
    latestPrefRows,
    brochureRows,
    ownerRows,
  ] = await Promise.all([
    db
      .select({ id: projects.id, hideMaps: projects.hideMaps })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1),
    db
      .select({
        id: publicProjectShares.id,
        label: publicProjectShares.label,
        isActive: publicProjectShares.isActive,
        layoutId: publicProjectShares.layoutId,
        salesName: publicProjectShares.salesName,
        whatsappNumber: publicProjectShares.whatsappNumber,
        hideMaps: publicProjectShares.hideMaps,
        showBrochure: publicProjectShares.showBrochure,
        createdAt: publicProjectShares.createdAt,
        updatedAt: publicProjectShares.updatedAt,
      })
      .from(publicProjectShares)
      .where(
        and(
          eq(publicProjectShares.projectId, projectId),
          eq(publicProjectShares.ownerId, ownerId)
        )
      )
      .orderBy(
        desc(publicProjectShares.updatedAt),
        desc(publicProjectShares.createdAt)
      ),
    db
      .select({ layoutId: userProjectLayoutPreferences.layoutId })
      .from(userProjectLayoutPreferences)
      .where(
        and(
          eq(userProjectLayoutPreferences.projectId, projectId),
          eq(userProjectLayoutPreferences.ownerId, ownerId)
        )
      )
      .limit(1),
    db
      .select({ layoutId: userProjectLayoutPreferences.layoutId })
      .from(userProjectLayoutPreferences)
      .where(eq(userProjectLayoutPreferences.ownerId, ownerId))
      .orderBy(desc(userProjectLayoutPreferences.updatedAt))
      .limit(1),
    db
      .select({ id: projectBrochures.id })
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

  if (!projectRows[0]) {
    return { status: "not_found" };
  }

  const brochureEnabled = true;

  const shares: UserProjectShareItem[] = shareRows.map((row) => ({
    shareId: row.id,
    label: row.label ?? null,
    layoutId: normalizePublicLayoutId(row.layoutId),
    salesName: row.salesName?.trim() || null,
    whatsappNumber: row.whatsappNumber?.trim() || null,
    hideMaps: typeof row.hideMaps === "boolean" ? row.hideMaps : null,
    showBrochure: Boolean(row.showBrochure),
    isActive: row.isActive !== false,
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
    updatedAt:
      row.updatedAt instanceof Date
        ? row.updatedAt.toISOString()
        : String(row.updatedAt),
  }));

  const profileName =
    ownerRows[0]?.name?.trim() || defaultSalesName?.trim() || null;
  const profilePhone = ownerRows[0]?.phone?.trim() || null;

  let inheritedWhatsapp =
    profilePhone || shares.find((s) => Boolean(s.whatsappNumber))?.whatsappNumber || null;

  if (!inheritedWhatsapp) {
    const [latestShareRows, latestBrochureRows] = await Promise.all([
      db
        .select({ whatsappNumber: publicProjectShares.whatsappNumber })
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
    inheritedWhatsapp = latestShareRows[0]?.whatsappNumber?.trim() || null;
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
  }

  const defaultLayoutId = prefRows[0]
    ? normalizePublicLayoutId(prefRows[0].layoutId)
    : shares[0]
      ? shares[0].layoutId
      : latestPrefRows[0]
        ? normalizePublicLayoutId(latestPrefRows[0].layoutId)
        : DEFAULT_PUBLIC_LAYOUT_ID;

  return {
    status: "ok",
    shares,
    defaults: {
      layoutId: defaultLayoutId,
      salesName: profileName,
      whatsappNumber: inheritedWhatsapp,
      projectHideMaps: Boolean(projectRows[0].hideMaps),
      brochureId: brochureEnabled ? (brochureRows[0]?.id ?? null) : null,
      brochureFeatureEnabled: brochureEnabled,
    },
  };
}

export async function getPublicProjectById(
  rawId: string,
  options?: { forceHideMaps?: boolean }
): Promise<PublicProjectResult> {
  const id = validateUuid(rawId);
  if (!id) {
    return { status: "invalid_id" };
  }

  const [shareRow] = await db
    .select({
      id: publicProjectShares.id,
      projectId: publicProjectShares.projectId,
      ownerId: publicProjectShares.ownerId,
      isActive: publicProjectShares.isActive,
      layoutId: publicProjectShares.layoutId,
      salesName: publicProjectShares.salesName,
      whatsappNumber: publicProjectShares.whatsappNumber,
      hideMaps: publicProjectShares.hideMaps,
      showBrochure: publicProjectShares.showBrochure,
    })
    .from(publicProjectShares)
    .where(eq(publicProjectShares.id, id))
    .limit(1);

  if (shareRow) {
    if (shareRow.isActive === false) {
      return { status: "inactive" };
    }

    const [base, brochureRows, ownerRows] = await Promise.all([
      loadProjectPublicBase(shareRow.projectId),
      db
        .select({ id: projectBrochures.id })
        .from(projectBrochures)
        .where(
          and(
            eq(projectBrochures.projectId, shareRow.projectId),
            eq(projectBrochures.ownerId, shareRow.ownerId)
          )
        )
        .limit(1),
      db
        .select({
          name: user.name,
          image: user.image,
          phone: user.phone,
          email: user.email,
          approvalStatus: user.approvalStatus,
        })
        .from(user)
        .where(eq(user.id, shareRow.ownerId))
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

    const brochureEnabled = Boolean(shareRow.showBrochure);

    if (!base) {
      return { status: "not_found" };
    }

    const salesName =
      ownerRows[0]?.name?.trim() || shareRow.salesName?.trim() || null;
    const whatsappNumber =
      shareRow.whatsappNumber?.trim() || ownerRows[0]?.phone?.trim() || null;
    const salesAvatarUrl = ownerRows[0]?.image
      ? getAvatarUrl(ownerRows[0].image)
      : null;

    const { hideMaps: projectHideMaps, mapsUrl: rawMapsUrl, ...publicBase } =
      base;
    const mapsState = resolvePublicMapsState({
      rawMapsUrl,
      projectHideMaps,
      shareHideMaps: shareRow.hideMaps,
      forceHideMaps: Boolean(options?.forceHideMaps),
    });

    return {
      status: "ok",
      project: {
        ...publicBase,
        mapsUrl: mapsState.mapsUrl,
        mapsHidden: mapsState.mapsHidden,
        shareId: shareRow.id,
        layoutId: normalizePublicLayoutId(shareRow.layoutId),
        brochureId: brochureEnabled ? (brochureRows[0]?.id ?? null) : null,
        salesContact:
          salesName || whatsappNumber || salesAvatarUrl
            ? { salesName, whatsappNumber, salesAvatarUrl }
            : null,
      },
    };
  }

  return { status: "not_found" };
}

/**
 * Mengambil detail perumahan publik yang terikat pada 1 link katalog aktif.
 * Selalu memaksa kunci Google Maps di level server agar URL Maps tidak pernah
 * dikirim ke klien, meskipun detail mandiri mengizinkan Google Maps dibuka.
 */
export async function getPublicCatalogProjectDetail(
  rawCatalogId: string,
  rawProjectId: string
): Promise<PublicProjectResult> {
  const catalogId = validateUuid(rawCatalogId);
  const projectId = validateUuid(rawProjectId);
  if (!catalogId || !projectId) {
    return { status: "invalid_id" };
  }

  const [catalogRow] = await db
    .select({
      id: publicCatalogShares.id,
      ownerId: publicCatalogShares.ownerId,
      detailLayoutId: publicCatalogShares.detailLayoutId,
      hideMaps: publicCatalogShares.hideMaps,
      showBrochure: publicCatalogShares.showBrochure,
      selectedProjectIds: publicCatalogShares.selectedProjectIds,
      salesName: publicCatalogShares.salesName,
      whatsappNumber: publicCatalogShares.whatsappNumber,
    })
    .from(publicCatalogShares)
    .where(eq(publicCatalogShares.id, catalogId))
    .limit(1);

  if (!catalogRow) {
    return { status: "not_found" };
  }

  const selectedIds = Array.isArray(catalogRow.selectedProjectIds)
    ? catalogRow.selectedProjectIds
    : [];
  if (!selectedIds.includes(projectId)) {
    return { status: "not_found" };
  }

  const [base, prefRows, shareRows, brochureRows, ownerRows] = await Promise.all([
    loadProjectPublicBase(projectId),
    db
      .select({ layoutId: userProjectLayoutPreferences.layoutId })
      .from(userProjectLayoutPreferences)
      .where(
        and(
          eq(userProjectLayoutPreferences.projectId, projectId),
          eq(userProjectLayoutPreferences.ownerId, catalogRow.ownerId)
        )
      )
      .limit(1),
    db
      .select({
        id: publicProjectShares.id,
        layoutId: publicProjectShares.layoutId,
        salesName: publicProjectShares.salesName,
        whatsappNumber: publicProjectShares.whatsappNumber,
      })
      .from(publicProjectShares)
      .where(
        and(
          eq(publicProjectShares.projectId, projectId),
          eq(publicProjectShares.ownerId, catalogRow.ownerId)
        )
      )
      .orderBy(desc(publicProjectShares.updatedAt))
      .limit(1),
    db
      .select({ id: projectBrochures.id })
      .from(projectBrochures)
      .where(
        and(
          eq(projectBrochures.projectId, projectId),
          eq(projectBrochures.ownerId, catalogRow.ownerId)
        )
      )
      .limit(1),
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

  if (!base) {
    return { status: "not_found" };
  }

  const shareRow = shareRows[0] ?? null;
  const resolvedLayoutId = catalogRow.detailLayoutId
    ? normalizePublicLayoutId(catalogRow.detailLayoutId)
    : normalizePublicLayoutId(prefRows[0]?.layoutId ?? shareRow?.layoutId);
  const salesName =
    ownerRows[0]?.name?.trim() ||
    catalogRow.salesName?.trim() ||
    shareRow?.salesName?.trim() ||
    null;
  const whatsappNumber =
    catalogRow.whatsappNumber?.trim() ||
    shareRow?.whatsappNumber?.trim() ||
    ownerRows[0]?.phone?.trim() ||
    null;
  const salesAvatarUrl = ownerRows[0]?.image
    ? getAvatarUrl(ownerRows[0].image)
    : null;

  const { hideMaps: projectHideMaps, mapsUrl: rawMapsUrl, ...publicBase } =
    base;
  const effectiveHideMaps = catalogRow.hideMaps !== false;
  const mapsState = resolvePublicMapsState({
    rawMapsUrl,
    projectHideMaps,
    shareHideMaps: effectiveHideMaps,
    forceHideMaps: effectiveHideMaps,
  });

  return {
    status: "ok",
    project: {
      ...publicBase,
      mapsUrl: mapsState.mapsUrl,
      mapsHidden: mapsState.mapsHidden,
      shareId: null,
      layoutId: resolvedLayoutId,
      brochureId: brochureEnabled ? (brochureRows[0]?.id ?? null) : null,
      salesContact:
        salesName || whatsappNumber || salesAvatarUrl
          ? { salesName, whatsappNumber, salesAvatarUrl }
          : null,
    },
  };
}
