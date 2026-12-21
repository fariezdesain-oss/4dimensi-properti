import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  developers,
  paymentOptions,
  photos,
  projectBrochures,
  projects,
  unitListings,
  user,
} from "@/db/schema";
import { validateUuid } from "@/lib/api-utils";
import {
  type BrochureOwnerDefaults,
  brochurePayloadSchema,
  buildDefaultBrochureState,
  type BrochureState,
} from "@/lib/brochure/schema";
import { getHighResUrl } from "@/lib/cloudinary-urls";
import type { HousingType } from "@/lib/format";

export interface PublicBrochureUnit {
  id: string;
  blockName: string | null;
  typeName: string;
  buildingStatus: "siap_huni" | "indent" | "siap_bangun";
  unitsAvailable: number;
  price: number | null;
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
  | { status: "ok"; project: PublicBrochureProject };

interface ProjectBaseData {
  id: string;
  name: string;
  developerName: string | null;
  area: string;
  address: string | null;
  mapsUrl: string | null;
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
      housingType: projects.housingType,
      status: projects.status,
      description: projects.description,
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
    payments.find((p) => typeof p.notes === "string" && p.notes.trim() !== "")
      ?.notes ?? null;

  return {
    id: row.id,
    name: row.name,
    developerName: row.developerName ?? null,
    area: row.area,
    address: row.address,
    mapsUrl: row.mapsUrl,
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
  hasSavedBrochure: boolean
): PublicBrochureProject {
  return {
    id: base.id,
    brochureId,
    name: base.name,
    developerName: base.developerName,
    area: base.area,
    address: base.address,
    mapsUrl: base.mapsUrl,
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
          logoScale: ownerDefaults?.logoScale ?? 100,
          logoBadgeEnabled: ownerDefaults?.logoBadgeEnabled ?? false,
          logoBadgeColor: ownerDefaults?.logoBadgeColor ?? "#0F5132",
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
 * Prioritas 1: mencari berdasarkan ID baris brosur unik per akun (`project_brochures.id`).
 * Prioritas 2: fallback ke ID perumahan (`projects.id`) untuk tautan lama sebagai brosur bawaan bersih.
 */
export async function getPublicBrochureById(
  rawId: string
): Promise<PublicBrochureResult> {
  const id = validateUuid(rawId);
  if (!id) {
    return { status: "invalid_id" };
  }

  const [savedRow] = await db
    .select({
      id: projectBrochures.id,
      projectId: projectBrochures.projectId,
      templateId: projectBrochures.templateId,
      themeId: projectBrochures.themeId,
      config: projectBrochures.config,
    })
    .from(projectBrochures)
    .where(eq(projectBrochures.id, id))
    .limit(1);

  if (savedRow) {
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
          true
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
        false
      ),
    };
  }

  // Fallback kompatibilitas untuk tautan lama (/brosur/[projectId]) tanpa kontak pribadi akun tertentu
  const base = await loadProjectBaseData(id);
  if (!base) {
    return { status: "not_found" };
  }

  return {
    status: "ok",
    project: buildPublicProjectPayload(
      base,
      null,
      buildDefaultBrochureState({
        coverPhotoUrl: base.coverPhotoUrl,
        galleryUrls: base.fallbackGallery,
      }),
      false
    ),
  };
}
