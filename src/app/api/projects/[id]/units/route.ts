import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { photos, projects, unitListings } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import { isSafeProjectAssetPublicId } from "@/lib/cloudinary";
import { getHighResUrl, getThumbnailUrl } from "@/lib/cloudinary-urls";
import { createAndPushNotifications } from "@/lib/notifications";
import { serializeUnitListing, syncProjectStatus } from "@/lib/project-status";
import {
  normalizePropertyType,
  sanitizeUnitFieldsForPropertyType,
} from "@/lib/property-type";
import { requireApiSession } from "@/lib/session";
import { loadUnitAssetsMapForProject } from "@/lib/unit-assets-db";
import { unitListingSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { errorResponse } = await requireApiSession(request.headers);
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const projectId = validateUuid(id);
  if (!projectId) {
    return NextResponse.json(
      { error: "ID perumahan tidak valid." },
      { status: 400 }
    );
  }

  const [project] = await db
    .select({
      id: projects.id,
      name: projects.name,
      propertyType: projects.propertyType,
      status: projects.status,
    })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!project) {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404 }
    );
  }

  const [rows, projectPhotos, unitAssetsMap] = await Promise.all([
    db
      .select()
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
        unitListingId: photos.unitListingId,
        url: photos.url,
      })
      .from(photos)
      .where(eq(photos.projectId, projectId))
      .orderBy(asc(photos.sortOrder)),
    loadUnitAssetsMapForProject(projectId),
  ]);

  const unitPhotoMap = new Map<string, string>();
  const unitFullPhotoMap = new Map<string, string>();
  for (const photo of projectPhotos) {
    if (photo.unitListingId && !unitPhotoMap.has(photo.unitListingId)) {
      unitPhotoMap.set(photo.unitListingId, getThumbnailUrl(photo.url));
      unitFullPhotoMap.set(photo.unitListingId, getHighResUrl(photo.url));
    }
  }

  return NextResponse.json({
    project: {
      ...project,
      propertyType: normalizePropertyType(project.propertyType),
    },
    units: rows.map((row) => {
      const assets = unitAssetsMap.get(row.id);
      const unitPhotos = assets?.unitPhotos ?? [];
      const floorPlans = assets?.floorPlans ?? [];
      return {
        ...serializeUnitListing(row),
        photoUrl:
          unitPhotos[0]?.thumbnailUrl ?? unitPhotoMap.get(row.id) ?? null,
        photoFullUrl:
          unitPhotos[0]?.fullUrl ?? unitFullPhotoMap.get(row.id) ?? null,
        unitPhotos,
        floorPlans,
      };
    }),
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const { id } = await context.params;
  const projectId = validateUuid(id);
  if (!projectId) {
    return NextResponse.json(
      { error: "ID perumahan tidak valid." },
      { status: 400 }
    );
  }

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = unitListingSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const data = parsed.data;

  if (data.photo && !isSafeProjectAssetPublicId(data.photo.cloudinaryPublicId)) {
    return NextResponse.json(
      { error: "ID aset foto tidak diizinkan untuk unit." },
      { status: 400 }
    );
  }

  let result;
  try {
    result = await db.transaction(async (tx) => {
    const [project] = await tx
      .select({
        id: projects.id,
        name: projects.name,
        propertyType: projects.propertyType,
      })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);

    if (!project) {
      return { notFound: true as const };
    }

    const sanitized = sanitizeUnitFieldsForPropertyType(
      project.propertyType,
      data
    );

    const [created] = await tx
      .insert(unitListings)
      .values({
        projectId,
        blockName: data.blockName ?? null,
        unitCode: data.unitCode ?? null,
        typeName: data.typeName,
        buildingStatus: sanitized.buildingStatus,
        unitsTotal: data.unitsTotal,
        unitsAvailable: data.unitsAvailable,
        price:
          data.price !== null && data.price !== undefined
            ? String(data.price)
            : null,
        rentPeriod: sanitized.rentPeriod,
        landArea: sanitized.landArea,
        buildingArea: sanitized.buildingArea,
        bedrooms: sanitized.bedrooms,
        bathrooms: sanitized.bathrooms,
        notes: data.notes ?? null,
        createdBy: session.user.id,
        updatedBy: session.user.id,
      })
      .returning();

    let photoUrl: string | null = null;
    if (data.photo) {
      await tx.insert(photos).values({
        projectId,
        unitListingId: created.id,
        cloudinaryPublicId: data.photo.cloudinaryPublicId,
        url: data.photo.url,
        width: data.photo.width ?? null,
        height: data.photo.height ?? null,
        sortOrder: 0,
        isCover: true,
        isWatermarked: Boolean(data.photo.isWatermarked),
        uploadedBy: session.user.id,
      });
      photoUrl = getThumbnailUrl(data.photo.url);
    }

    const statusSync = await syncProjectStatus(tx, projectId, session.user.id);

    const unitLabel = created.blockName
      ? `${created.blockName} · Tipe ${created.typeName}`
      : `Tipe ${created.typeName}`;

    await logActivity(
      {
        entityType: "unit",
        entityId: created.id,
        action: "create",
        actorId: session.user.id,
        summary: `Menambahkan unit ${unitLabel} pada ${project.name} (${created.unitsAvailable}/${created.unitsTotal} tersedia)`,
      },
      tx
    );

    return {
      notFound: false as const,
      unit: {
        ...serializeUnitListing(created),
        photoUrl,
      },
      projectName: project.name,
      unitLabel,
      projectStatus: statusSync.status,
      totalAvailable: statusSync.totalAvailable,
    };
  });
  } catch (err) {
    const pgErr = err as { code?: string; cause?: { code?: string } };
    if (pgErr?.code === "23505" || pgErr?.cause?.code === "23505") {
      return NextResponse.json(
        { error: "Kode unit sudah digunakan pada blok ini. Gunakan kode unit lain." },
        { status: 409 }
      );
    }
    throw err;
  }

  if (result.notFound) {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404 }
    );
  }

  await createAndPushNotifications([
    {
      type: "unit_create",
      projectId,
      unitListingId: result.unit.id,
      actorId: session.user.id,
      projectName: result.projectName,
      message: `${session.user.name || session.user.email || "Sales"} menambahkan unit ${result.unitLabel} pada ${result.projectName}.`,
    },
  ]);

  return NextResponse.json(
    {
      unit: result.unit,
      projectStatus: result.projectStatus,
      totalAvailable: result.totalAvailable,
    },
    { status: 201 }
  );
}

