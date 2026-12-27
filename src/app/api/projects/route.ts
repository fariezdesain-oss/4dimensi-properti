import { and, desc, eq, ilike, inArray, or, type SQL } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import {
  developers,
  paymentOptions,
  photos,
  projects,
  unitListings,
} from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, zodErrorResponse } from "@/lib/api-utils";
import { isSafeProjectAssetPublicId } from "@/lib/cloudinary";
import { getThumbnailUrl } from "@/lib/cloudinary-urls";
import { clearMcpReadCache } from "@/lib/mcp-cache";
import { createAndPushNotifications } from "@/lib/notifications";
import { requireApiSession } from "@/lib/session";
import { createProjectSchema } from "@/lib/validators";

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
        .enum(["subsidi", "komersil", "campuran"], {
          message:
            "Filter jenis perumahan harus subsidi, komersil, atau campuran.",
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
        .enum(["tersedia", "dibooking", "terjual", "semua"], {
          message:
            "Filter ketersediaan harus tersedia, dibooking, terjual, atau semua.",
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
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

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
    if (query.housing_type === "campuran") {
      conditions.push(eq(projects.housingType, "campuran"));
    } else {
      conditions.push(
        inArray(projects.housingType, [query.housing_type, "campuran"])
      );
    }
  }
  if (query.availability === "tersedia") {
    conditions.push(eq(projects.status, "active"));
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
      hideMaps: projects.hideMaps,
      housingType: projects.housingType,
      status: projects.status,
      description: projects.description,
      coverPhotoId: projects.coverPhotoId,
      updatedAt: projects.updatedAt,
    })
    .from(projects)
    .leftJoin(developers, eq(projects.developerId, developers.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(projects.updatedAt));
  const brochureFeatureEnabled = true;

  if (projectRows.length === 0) {
    return NextResponse.json(
      { projects: [], brochureFeatureEnabled },
      {
        headers: {
          "Cache-Control": "private, no-store, must-revalidate",
          Vary: "Cookie",
        },
      }
    );
  }

  const projectIds = projectRows.map((p) => p.id);

  const [unitRows, photoRows] = await Promise.all([
    db
      .select({
        projectId: unitListings.projectId,
        unitsAvailable: unitListings.unitsAvailable,
        unitsBooked: unitListings.unitsBooked,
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
      unitCount: number;
      unitsAvailable: number;
      unitsBooked: number;
      unitsTotal: number;
      minPrice: number | null;
      buildingStatuses: Set<"siap_huni" | "indent" | "siap_bangun">;
    }
  >();

  for (const unit of unitRows) {
    const entry = unitsByProject.get(unit.projectId) ?? {
      unitCount: 0,
      unitsAvailable: 0,
      unitsBooked: 0,
      unitsTotal: 0,
      minPrice: null,
      buildingStatuses: new Set<"siap_huni" | "indent" | "siap_bangun">(),
    };
    entry.unitCount += 1;
    entry.unitsAvailable += unit.unitsAvailable;
    entry.unitsBooked += unit.unitsBooked ?? 0;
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
    if (query.availability === "tersedia") {
      if (unit.unitsAvailable <= 0) continue;
    } else if (query.availability === "dibooking") {
      if ((unit.unitsBooked ?? 0) <= 0) continue;
    } else if (query.availability === "terjual") {
      if (
        unit.unitsTotal <= 0 ||
        unit.unitsAvailable !== 0 ||
        (unit.unitsBooked ?? 0) !== 0
      ) {
        continue;
      }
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
      if (query.availability === "dibooking") {
        return (agg?.unitsBooked ?? 0) > 0;
      }
      if (query.availability === "terjual") {
        return (
          (agg?.unitsBooked ?? 0) === 0 &&
          (p.status === "sold_out" ||
            ((agg?.unitsTotal ?? 0) > 0 && (agg?.unitsAvailable ?? 0) === 0))
        );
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
        developerName: p.developerName ?? null,
        area: p.area,
        address: p.address,
        mapsUrl: p.mapsUrl,
        hideMaps: Boolean(p.hideMaps),
        housingType: p.housingType,
        status: p.status,
        description: p.description,
        coverUrl,
        unitCount: agg?.unitCount ?? 0,
        unitsAvailable: agg?.unitsAvailable ?? 0,
        unitsBooked: agg?.unitsBooked ?? 0,
        unitsTotal: agg?.unitsTotal ?? 0,
        minPrice: agg?.minPrice ?? null,
        buildingStatuses: agg ? Array.from(agg.buildingStatuses) : [],
        updatedAt: p.updatedAt,
      };
    });

  return NextResponse.json(
    { projects: result, brochureFeatureEnabled },
    {
      headers: {
        "Cache-Control": "private, no-store, must-revalidate",
        Vary: "Cookie",
      },
    }
  );
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse) return errorResponse;

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = createProjectSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  if (
    parsed.data.siteplan?.cloudinaryPublicId &&
    !isSafeProjectAssetPublicId(parsed.data.siteplan.cloudinaryPublicId)
  ) {
    return NextResponse.json(
      { error: "ID aset siteplan tidak diizinkan untuk perumahan." },
      { status: 400 }
    );
  }
  if (
    parsed.data.coverPhoto?.cloudinaryPublicId &&
    !isSafeProjectAssetPublicId(parsed.data.coverPhoto.cloudinaryPublicId)
  ) {
    return NextResponse.json(
      { error: "ID aset foto sampul tidak diizinkan untuk perumahan." },
      { status: 400 }
    );
  }

  if (parsed.data.developerId) {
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
  }

  const uniqueMethods = parsed.data.paymentMethods
    ? Array.from(new Set(parsed.data.paymentMethods))
    : [];

  const created = await db.transaction(async (tx) => {
    const [proj] = await tx
      .insert(projects)
      .values({
        name: parsed.data.name,
        developerId: parsed.data.developerId ?? null,
        area: parsed.data.area,
        address: parsed.data.address ?? null,
        mapsUrl: parsed.data.mapsUrl ?? null,
        hideMaps: parsed.data.hideMaps ?? false,
        housingType: parsed.data.housingType,
        status: parsed.data.status,
        description: parsed.data.description ?? null,
        siteplanUrl: parsed.data.siteplan?.url ?? null,
        siteplanPublicId: parsed.data.siteplan?.cloudinaryPublicId ?? null,
        siteplanWatermarked: Boolean(parsed.data.siteplan?.isWatermarked),
        createdBy: session.user.id,
        updatedBy: session.user.id,
      })
      .returning();

    let coverPhotoId = proj.coverPhotoId ?? null;
    if (parsed.data.coverPhoto) {
      const [insertedCover] = await tx
        .insert(photos)
        .values({
          projectId: proj.id,
          unitListingId: null,
          cloudinaryPublicId: parsed.data.coverPhoto.cloudinaryPublicId,
          url: parsed.data.coverPhoto.url,
          width: parsed.data.coverPhoto.width ?? null,
          height: parsed.data.coverPhoto.height ?? null,
          sortOrder: parsed.data.coverPhoto.sortOrder ?? 0,
          isCover: true,
          isWatermarked: Boolean(parsed.data.coverPhoto.isWatermarked),
          uploadedBy: session.user.id,
        })
        .returning({ id: photos.id });

      if (insertedCover) {
        coverPhotoId = insertedCover.id;
        await tx
          .update(projects)
          .set({ coverPhotoId: insertedCover.id })
          .where(eq(projects.id, proj.id));
      }
    }

    if (uniqueMethods.length > 0) {
      await tx.insert(paymentOptions).values(
        uniqueMethods.map((method, idx) => ({
          projectId: proj.id,
          unitListingId: null,
          method,
          downPayment: null,
          tenorMonths: null,
          installmentEstimate: null,
          notes: idx === 0 ? (parsed.data.paymentNotes ?? null) : null,
        }))
      );
    }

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

    return {
      ...proj,
      coverPhotoId,
    };
  });

  clearMcpReadCache();
  await createAndPushNotifications([
    {
      type: "project_create",
      projectId: created.id,
      unitListingId: null,
      actorId: session.user.id,
      projectName: created.name,
      message: `${session.user.name || session.user.email || "Sales"} menambahkan perumahan baru: ${created.name} (${created.area}).`,
    },
  ]);
  return NextResponse.json({ project: created }, { status: 201 });
}

