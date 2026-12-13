import { and, desc, eq, ilike, inArray, or, type SQL } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { developers, photos, projects, unitListings } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, zodErrorResponse } from "@/lib/api-utils";
import { getThumbnailUrl } from "@/lib/cloudinary-urls";
import { requireApiSession } from "@/lib/session";
import { projectSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

const emptyToUndefined = (val: unknown) => {
  if (typeof val === "string" && val.trim() === "") return undefined;
  return val;
};

const projectsQuerySchema = z
  .object({
    q: z.preprocess(
      emptyToUndefined,
      z.string().trim().max(120, "Kata kunci pencarian maksimal 120 karakter.").optional()
    ),
    area: z.preprocess(
      emptyToUndefined,
      z.string().trim().max(120, "Filter daerah maksimal 120 karakter.").optional()
    ),
    housing_type: z.preprocess(
      emptyToUndefined,
      z
        .enum(["subsidi", "komersil"], {
          message: "Filter jenis perumahan harus subsidi atau komersil.",
        })
        .optional()
    ),
    building_status: z.preprocess(
      emptyToUndefined,
      z
        .enum(["siap_huni", "indent", "siap_bangun"], {
          message:
            "Filter jenis bangunan harus siap_huni, indent, atau siap_bangun.",
        })
        .optional()
    ),
    availability: z.preprocess(
      emptyToUndefined,
      z
        .enum(["tersedia", "terjual", "semua"], {
          message:
            "Filter ketersediaan harus tersedia, terjual, atau semua.",
        })
        .optional()
    ),
    price_min: z.preprocess(
      emptyToUndefined,
      z.coerce
        .number({ message: "Harga minimal harus berupa angka." })
        .nonnegative("Harga minimal tidak boleh negatif.")
        .optional()
    ),
    price_max: z.preprocess(
      emptyToUndefined,
      z.coerce
        .number({ message: "Harga maksimal harus berupa angka." })
        .nonnegative("Harga maksimal tidak boleh negatif.")
        .optional()
    ),
  })
  .refine(
    (q) =>
      q.price_min === undefined ||
      q.price_max === undefined ||
      q.price_min <= q.price_max,
    {
      message: "Harga minimal tidak boleh melebihi harga maksimal.",
      path: ["price_min"],
    }
  );

export async function GET(request: Request) {
  const { errorResponse } = await requireApiSession(request.headers);
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const parsedQuery = projectsQuerySchema.safeParse({
    q: searchParams.get("q") ?? undefined,
    area: searchParams.get("area") ?? undefined,
    housing_type:
      searchParams.get("housing_type") ??
      searchParams.get("housingType") ??
      undefined,
    building_status:
      searchParams.get("building_status") ??
      searchParams.get("buildingStatus") ??
      undefined,
    availability: searchParams.get("availability") ?? undefined,
    price_min:
      searchParams.get("price_min") ?? searchParams.get("priceMin") ?? undefined,
    price_max:
      searchParams.get("price_max") ?? searchParams.get("priceMax") ?? undefined,
  });

  if (!parsedQuery.success) {
    return zodErrorResponse(parsedQuery.error);
  }

  const query = parsedQuery.data;
  const conditions: SQL[] = [];

  if (query.area) {
    conditions.push(ilike(projects.area, `%${query.area}%`));
  }
  if (query.housing_type) {
    conditions.push(eq(projects.housingType, query.housing_type));
  }
  if (query.availability === "tersedia") {
    conditions.push(eq(projects.status, "active"));
  } else if (query.availability === "terjual") {
    conditions.push(eq(projects.status, "sold_out"));
  }
  if (query.q) {
    const pattern = `%${query.q}%`;
    const searchCond = or(
      ilike(projects.name, pattern),
      ilike(developers.name, pattern),
      ilike(projects.area, pattern)
    );
    if (searchCond) conditions.push(searchCond);
  }

  const projectRows = await db
    .select({
      id: projects.id,
      name: projects.name,
      developerId: projects.developerId,
      developerName: developers.name,
      area: projects.area,
      address: projects.address,
      mapsUrl: projects.mapsUrl,
      housingType: projects.housingType,
      status: projects.status,
      description: projects.description,
      coverPhotoId: projects.coverPhotoId,
      updatedAt: projects.updatedAt,
    })
    .from(projects)
    .innerJoin(developers, eq(projects.developerId, developers.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(projects.updatedAt));

  if (projectRows.length === 0) {
    return NextResponse.json({ projects: [] });
  }

  const projectIds = projectRows.map((p) => p.id);

  const [unitRows, photoRows] = await Promise.all([
    db
      .select({
        projectId: unitListings.projectId,
        unitsAvailable: unitListings.unitsAvailable,
        unitsTotal: unitListings.unitsTotal,
        price: unitListings.price,
        buildingStatus: unitListings.buildingStatus,
      })
      .from(unitListings)
      .where(inArray(unitListings.projectId, projectIds)),
    db
      .select({
        id: photos.id,
        projectId: photos.projectId,
        url: photos.url,
        cloudinaryPublicId: photos.cloudinaryPublicId,
        isCover: photos.isCover,
        sortOrder: photos.sortOrder,
      })
      .from(photos)
      .where(inArray(photos.projectId, projectIds)),
  ]);

  const unitsByProject = new Map<
    string,
    {
      unitsAvailable: number;
      unitsTotal: number;
      minPrice: number | null;
      buildingStatuses: Set<"siap_huni" | "indent" | "siap_bangun">;
    }
  >();

  for (const unit of unitRows) {
    const entry = unitsByProject.get(unit.projectId) ?? {
      unitsAvailable: 0,
      unitsTotal: 0,
      minPrice: null,
      buildingStatuses: new Set<"siap_huni" | "indent" | "siap_bangun">(),
    };
    entry.unitsAvailable += unit.unitsAvailable;
    entry.unitsTotal += unit.unitsTotal;
    entry.buildingStatuses.add(unit.buildingStatus);
    if (unit.price !== null) {
      const numericPrice = Number(unit.price);
      if (Number.isFinite(numericPrice)) {
        entry.minPrice =
          entry.minPrice === null
            ? numericPrice
            : Math.min(entry.minPrice, numericPrice);
      }
    }
    unitsByProject.set(unit.projectId, entry);
  }

  const coverByProject = new Map<string, string>();
  const photoById = new Map<string, string>();
  for (const photo of photoRows) {
    photoById.set(photo.id, photo.url);
    if (photo.projectId) {
      if (photo.isCover || !coverByProject.has(photo.projectId)) {
        coverByProject.set(photo.projectId, photo.url);
      }
    }
  }

  const hasUnitCriteria = Boolean(
    query.building_status ||
      query.price_min !== undefined ||
      query.price_max !== undefined
  );

  const matchingProjectsByUnit = new Set<string>();
  for (const unit of unitRows) {
    if (
      query.building_status &&
      unit.buildingStatus !== query.building_status
    ) {
      continue;
    }
    const priceNum = unit.price !== null ? Number(unit.price) : null;
    if (
      query.price_min !== undefined &&
      (priceNum === null || priceNum < query.price_min)
    ) {
      continue;
    }
    if (
      query.price_max !== undefined &&
      (priceNum === null || priceNum > query.price_max)
    ) {
      continue;
    }
    matchingProjectsByUnit.add(unit.projectId);
  }

  const result = projectRows
    .filter((p) => {
      if (hasUnitCriteria && !matchingProjectsByUnit.has(p.id)) {
        return false;
      }
      const agg = unitsByProject.get(p.id);
      if (query.availability === "tersedia") {
        return p.status === "active" && (agg?.unitsAvailable ?? 0) > 0;
      }
      if (query.availability === "terjual") {
        return p.status === "sold_out" || (agg?.unitsAvailable ?? 0) === 0;
      }
      return true;
    })
    .map((p) => {
      const agg = unitsByProject.get(p.id);
      const rawCoverUrl =
        (p.coverPhotoId ? photoById.get(p.coverPhotoId) : null) ??
        coverByProject.get(p.id) ??
        null;
      const coverUrl = rawCoverUrl ? getThumbnailUrl(rawCoverUrl) : null;
      return {
        id: p.id,
        name: p.name,
        developerId: p.developerId,
        developerName: p.developerName,
        area: p.area,
        address: p.address,
        mapsUrl: p.mapsUrl,
        housingType: p.housingType,
        status: p.status,
        description: p.description,
        coverUrl,
        unitsAvailable: agg?.unitsAvailable ?? 0,
        unitsTotal: agg?.unitsTotal ?? 0,
        minPrice: agg?.minPrice ?? null,
        buildingStatuses: agg ? Array.from(agg.buildingStatuses) : [],
        updatedAt: p.updatedAt,
      };
    });

  return NextResponse.json({ projects: result });
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse) return errorResponse;

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = projectSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const [dev] = await db
    .select({ id: developers.id, name: developers.name })
    .from(developers)
    .where(eq(developers.id, parsed.data.developerId))
    .limit(1);

  if (!dev) {
    return NextResponse.json(
      { error: "Developer yang dipilih tidak ditemukan." },
      { status: 404 }
    );
  }

  const created = await db.transaction(async (tx) => {
    const [proj] = await tx
      .insert(projects)
      .values({
        name: parsed.data.name,
        developerId: parsed.data.developerId,
        area: parsed.data.area,
        address: parsed.data.address ?? null,
        mapsUrl: parsed.data.mapsUrl ?? null,
        housingType: parsed.data.housingType,
        status: parsed.data.status,
        description: parsed.data.description ?? null,
        createdBy: session.user.id,
        updatedBy: session.user.id,
      })
      .returning();

    await logActivity(
      {
        entityType: "project",
        entityId: proj.id,
        action: "create",
        actorId: session.user.id,
        summary: `Menambahkan perumahan "${proj.name}" di ${proj.area}`,
      },
      tx
    );

    return proj;
  });

  return NextResponse.json({ project: created }, { status: 201 });
}

