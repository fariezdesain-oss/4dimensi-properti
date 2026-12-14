import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  developers,
  paymentOptions,
  photos,
  projects,
  unitListings,
} from "@/db/schema";
import { validateUuid } from "@/lib/api-utils";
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
  developerName: string;
  area: string;
  address: string | null;
  mapsUrl: string | null;
  housingType: "subsidi" | "komersil";
  status: "active" | "sold_out";
  description: string | null;
  coverPhotoUrl: string | null;
  units: PublicBrochureUnit[];
  payments: PublicBrochurePayment[];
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
  rawProjectId: string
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
    .innerJoin(developers, eq(projects.developerId, developers.id))
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!row) {
    return { status: "not_found" };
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

  return {
    status: "ok",
    project: {
      id: row.id,
      name: row.name,
      developerName: row.developerName,
      area: row.area,
      address: row.address,
      mapsUrl: row.mapsUrl,
      housingType: row.housingType,
      status: row.status,
      description: row.description,
      coverPhotoUrl: coverPhoto ? getHighResUrl(coverPhoto.url) : null,
      units: units.map((u) => ({
        ...u,
        price: u.price !== null ? Number(u.price) : null,
      })),
      payments: payments.map((p) => ({
        ...p,
        downPayment: p.downPayment !== null ? Number(p.downPayment) : null,
        installmentEstimate:
          p.installmentEstimate !== null
            ? Number(p.installmentEstimate)
            : null,
      })),
    },
  };
}
