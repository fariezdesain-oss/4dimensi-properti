import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  developers,
  paymentOptions,
  photos,
  projectBrochures,
  projects,
  unitListings,
} from "@/db/schema";
import { validateUuid } from "@/lib/api-utils";
import {
  brochurePayloadSchema,
  buildDefaultBrochureState,
  type BrochureState,
} from "@/lib/brochure/schema";
import { getHighResUrl } from "@/lib/cloudinary-urls";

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
  name: string;
  developerName: string | null;
  area: string;
  address: string | null;
  mapsUrl: string | null;
  housingType: "subsidi" | "komersil";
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

/**
 * Mengambil data brosur perumahan yang aman ditampilkan secara publik
 * (tanpa kontak pribadi developer, catatan internal tim, atau ID pelaku).
 */
export async function getPublicBrochureById(
  rawProjectId: string,
  options?: { defaultSalesName?: string | null }
): Promise<PublicBrochureResult> {
  const projectId = validateUuid(rawProjectId);
  if (!projectId) {
    return { status: "invalid_id" };
  }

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
    return { status: "not_found" };
  }

  const [units, payments, projectPhotos, savedBrochureRows] = await Promise.all([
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
    db
      .select({
        templateId: projectBrochures.templateId,
        themeId: projectBrochures.themeId,
        config: projectBrochures.config,
      })
      .from(projectBrochures)
      .where(eq(projectBrochures.projectId, projectId))
      .limit(1),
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

  const savedRow = savedBrochureRows[0] ?? null;
  let brochure: BrochureState = buildDefaultBrochureState(
    { coverPhotoUrl, galleryUrls: fallbackGallery },
    options?.defaultSalesName
  );
  let hasSavedBrochure = false;

  if (savedRow) {
    const parsedSaved = brochurePayloadSchema.safeParse({
      templateId: savedRow.templateId,
      themeId: savedRow.themeId,
      config: savedRow.config,
    });
    if (parsedSaved.success) {
      brochure = parsedSaved.data;
      hasSavedBrochure = true;
    }
  }

  const paymentNotes =
    payments.find((p) => typeof p.notes === "string" && p.notes.trim() !== "")
      ?.notes ?? null;

  return {
    status: "ok",
    project: {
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
      brochure,
      hasSavedBrochure,
    },
  };
}
