import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  developers,
  paymentOptions,
  photos,
  projectBrochures,
  projects,
  publicProjectShares,
  unitListings,
  user,
} from "@/db/schema";
import { validateUuid } from "@/lib/api-utils";
import { brochurePayloadSchema } from "@/lib/brochure/schema";
import type { HousingType } from "@/lib/format";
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
  housingType: HousingType;
  status: "active" | "sold_out";
  description: string | null;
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
}): { mapsUrl: string | null; mapsHidden: boolean } {
  const cleanUrl = params.rawMapsUrl?.trim() || null;
  if (!cleanUrl) {
    return { mapsUrl: null, mapsHidden: false };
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
  | { status: "ok"; project: PublicProjectDetailData };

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
      housingType: projects.housingType,
      status: projects.status,
      description: projects.description,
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
    housingType: row.housingType,
    status: row.status,
    description: row.description,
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

  const [projectRows, existingShareRows, brochureRows] = await Promise.all([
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
  ]);

  if (!projectRows[0]) {
    return { status: "not_found" };
  }

  const brochureId = brochureRows[0]?.id ?? null;
  const existingShare = existingShareRows[0] ?? null;
  const projectHideMaps = Boolean(projectRows[0].hideMaps);

  if (existingShare) {
    return {
      status: "ok",
      share: {
        shareId: existingShare.id,
        layoutId: normalizePublicLayoutId(existingShare.layoutId),
        salesName:
          existingShare.salesName?.trim() || defaultSalesName?.trim() || null,
        whatsappNumber: existingShare.whatsappNumber ?? null,
        hideMaps:
          typeof existingShare.hideMaps === "boolean"
            ? existingShare.hideMaps
            : null,
        projectHideMaps,
        brochureId,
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
    defaultSalesName?.trim() || latestShareRows[0]?.salesName?.trim() || null;
  let inheritedWhatsapp =
    latestShareRows[0]?.whatsappNumber?.trim() || null;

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
    },
  };
}

/**
 * Mengambil data detail perumahan yang aman ditampilkan ke klien publik
 * (tanpa kontak pribadi developer, catatan internal developer, maupun ID penginput).
 * Prioritas 1: mencari berdasarkan `public_project_shares.id` unik per akun.
 * Prioritas 2: fallback ke `projects.id` untuk tampilan bawaan bersih.
 */
export async function getPublicProjectById(
  rawId: string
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
      layoutId: publicProjectShares.layoutId,
      salesName: publicProjectShares.salesName,
      whatsappNumber: publicProjectShares.whatsappNumber,
      hideMaps: publicProjectShares.hideMaps,
    })
    .from(publicProjectShares)
    .where(eq(publicProjectShares.id, id))
    .limit(1);

  if (shareRow) {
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
        .select({ name: user.name, image: user.image })
        .from(user)
        .where(eq(user.id, shareRow.ownerId))
        .limit(1),
    ]);

    if (!base) {
      return { status: "not_found" };
    }

    const salesName =
      shareRow.salesName?.trim() || ownerRows[0]?.name?.trim() || null;
    const whatsappNumber = shareRow.whatsappNumber?.trim() || null;
    const salesAvatarUrl = ownerRows[0]?.image
      ? getAvatarUrl(ownerRows[0].image)
      : null;

    const { hideMaps: projectHideMaps, mapsUrl: rawMapsUrl, ...publicBase } =
      base;
    const mapsState = resolvePublicMapsState({
      rawMapsUrl,
      projectHideMaps,
      shareHideMaps: shareRow.hideMaps,
    });

    return {
      status: "ok",
      project: {
        ...publicBase,
        mapsUrl: mapsState.mapsUrl,
        mapsHidden: mapsState.mapsHidden,
        shareId: shareRow.id,
        layoutId: normalizePublicLayoutId(shareRow.layoutId),
        brochureId: brochureRows[0]?.id ?? null,
        salesContact:
          salesName || whatsappNumber || salesAvatarUrl
            ? { salesName, whatsappNumber, salesAvatarUrl }
            : null,
      },
    };
  }

  const base = await loadProjectPublicBase(id);
  if (!base) {
    return { status: "not_found" };
  }

  const { hideMaps: projectHideMaps, mapsUrl: rawMapsUrl, ...publicBase } =
    base;
  const mapsState = resolvePublicMapsState({
    rawMapsUrl,
    projectHideMaps,
    shareHideMaps: null,
  });

  return {
    status: "ok",
    project: {
      ...publicBase,
      mapsUrl: mapsState.mapsUrl,
      mapsHidden: mapsState.mapsHidden,
      shareId: null,
      layoutId: DEFAULT_PUBLIC_LAYOUT_ID,
      brochureId: null,
      salesContact: null,
    },
  };
}
