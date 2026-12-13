import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { photos, projects, unitListings } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import { deleteCloudinaryAsset } from "@/lib/cloudinary";
import { getThumbnailUrl } from "@/lib/cloudinary-urls";
import { serializeUnitListing, syncProjectStatus } from "@/lib/project-status";
import { requireApiSession } from "@/lib/session";
import { unitListingSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const { id } = await context.params;
  const unitId = validateUuid(id);
  if (!unitId) {
    return NextResponse.json(
      { error: "ID unit tidak valid." },
      { status: 400 }
    );
  }

  const rawBody = await parseJsonBody(request);
  if (!rawBody.ok) return rawBody.response;
  if (!rawBody.data || typeof rawBody.data !== "object" || Array.isArray(rawBody.data)) {
    return NextResponse.json(
      { error: "Data pembaruan unit harus berupa objek JSON." },
      { status: 400 }
    );
  }
  const patch = rawBody.data as Record<string, unknown>;

  const txResult = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(unitListings)
      .where(eq(unitListings.id, unitId))
      .limit(1);

    if (!existing) {
      return { status: "not_found" as const };
    }

    const mergedCandidate = {
      blockName:
        "blockName" in patch ? patch.blockName : existing.blockName,
      typeName:
        "typeName" in patch ? patch.typeName : existing.typeName,
      buildingStatus:
        "buildingStatus" in patch
          ? patch.buildingStatus
          : existing.buildingStatus,
      unitsTotal:
        "unitsTotal" in patch ? patch.unitsTotal : existing.unitsTotal,
      unitsAvailable:
        "unitsAvailable" in patch
          ? patch.unitsAvailable
          : existing.unitsAvailable,
      price:
        "price" in patch
          ? patch.price
          : existing.price !== null
            ? Number(existing.price)
            : null,
      notes: "notes" in patch ? patch.notes : existing.notes,
      photo: "photo" in patch ? patch.photo : undefined,
    };

    const parsed = unitListingSchema.safeParse(mergedCandidate);
    if (!parsed.success) {
      return { status: "invalid" as const, error: parsed.error };
    }

    const data = parsed.data;
    const [updated] = await tx
      .update(unitListings)
      .set({
        blockName: data.blockName ?? null,
        typeName: data.typeName,
        buildingStatus: data.buildingStatus,
        unitsTotal: data.unitsTotal,
        unitsAvailable: data.unitsAvailable,
        price:
          data.price !== null && data.price !== undefined
            ? String(data.price)
            : null,
        notes: data.notes ?? null,
        updatedBy: session.user.id,
        updatedAt: new Date(),
      })
      .where(eq(unitListings.id, unitId))
      .returning();

    let oldPhotoPublicIds: string[] = [];
    let resultingPhotoUrl: string | null = null;

    if ("photo" in patch) {
      const existingPhotos = await tx
        .select({ cloudinaryPublicId: photos.cloudinaryPublicId })
        .from(photos)
        .where(eq(photos.unitListingId, unitId));

      oldPhotoPublicIds = existingPhotos.map((p) => p.cloudinaryPublicId);
      await tx.delete(photos).where(eq(photos.unitListingId, unitId));

      if (data.photo) {
        await tx.insert(photos).values({
          projectId: updated.projectId,
          unitListingId: unitId,
          cloudinaryPublicId: data.photo.cloudinaryPublicId,
          url: data.photo.url,
          width: data.photo.width ?? null,
          height: data.photo.height ?? null,
          sortOrder: 0,
          isCover: true,
          uploadedBy: session.user.id,
        });
        resultingPhotoUrl = getThumbnailUrl(data.photo.url);
      }
    } else {
      const [existingPhoto] = await tx
        .select({ url: photos.url })
        .from(photos)
        .where(eq(photos.unitListingId, unitId))
        .orderBy(asc(photos.sortOrder))
        .limit(1);
      resultingPhotoUrl = existingPhoto ? getThumbnailUrl(existingPhoto.url) : null;
    }

    const sync = await syncProjectStatus(
      tx,
      updated.projectId,
      session.user.id
    );

    const [project] = await tx
      .select({ name: projects.name })
      .from(projects)
      .where(eq(projects.id, updated.projectId))
      .limit(1);

    const unitLabel = updated.blockName
      ? `${updated.blockName} · Tipe ${updated.typeName}`
      : `Tipe ${updated.typeName}`;

    await logActivity(
      {
        entityType: "unit",
        entityId: updated.id,
        action: "update",
        actorId: session.user.id,
        summary: `Memperbarui unit ${unitLabel} pada ${project?.name ?? "perumahan"} (stok ${updated.unitsAvailable}/${updated.unitsTotal})`,
      },
      tx
    );

    return {
      status: "ok" as const,
      unit: {
        ...serializeUnitListing(updated),
        photoUrl: resultingPhotoUrl,
      },
      projectStatus: sync.status,
      totalAvailable: sync.totalAvailable,
      oldPhotoPublicIds,
    };
  });

  if (txResult.status === "not_found") {
    return NextResponse.json(
      { error: "Unit tidak ditemukan." },
      { status: 404 }
    );
  }
  if (txResult.status === "invalid") {
    return zodErrorResponse(txResult.error);
  }

  if (txResult.oldPhotoPublicIds.length > 0) {
    await Promise.allSettled(
      txResult.oldPhotoPublicIds.map((publicId) => deleteCloudinaryAsset(publicId))
    );
  }

  return NextResponse.json({
    unit: txResult.unit,
    projectStatus: txResult.projectStatus,
    totalAvailable: txResult.totalAvailable,
  });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const { id } = await context.params;
  const unitId = validateUuid(id);
  if (!unitId) {
    return NextResponse.json(
      { error: "ID unit tidak valid." },
      { status: 400 }
    );
  }

  const deletedResult = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(unitListings)
      .where(eq(unitListings.id, unitId))
      .limit(1);

    if (!existing) {
      return null;
    }

    const [project] = await tx
      .select({ name: projects.name })
      .from(projects)
      .where(eq(projects.id, existing.projectId))
      .limit(1);

    const unitPhotoRows = await tx
      .select({ cloudinaryPublicId: photos.cloudinaryPublicId })
      .from(photos)
      .where(eq(photos.unitListingId, unitId));

    await tx.delete(unitListings).where(eq(unitListings.id, unitId));

    const sync = await syncProjectStatus(
      tx,
      existing.projectId,
      session.user.id
    );

    const unitLabel = existing.blockName
      ? `${existing.blockName} · Tipe ${existing.typeName}`
      : `Tipe ${existing.typeName}`;

    await logActivity(
      {
        entityType: "unit",
        entityId: existing.id,
        action: "delete",
        actorId: session.user.id,
        summary: `Menghapus unit ${unitLabel} dari ${project?.name ?? "perumahan"}`,
      },
      tx
    );

    return {
      deletedId: existing.id,
      projectStatus: sync.status,
      totalAvailable: sync.totalAvailable,
      photoPublicIds: unitPhotoRows.map((p) => p.cloudinaryPublicId),
    };
  });

  if (!deletedResult) {
    return NextResponse.json(
      { error: "Unit tidak ditemukan." },
      { status: 404 }
    );
  }

  if (deletedResult.photoPublicIds.length > 0) {
    await Promise.allSettled(
      deletedResult.photoPublicIds.map((publicId) =>
        deleteCloudinaryAsset(publicId)
      )
    );
  }

  return NextResponse.json({
    ok: true,
    deletedId: deletedResult.deletedId,
    projectStatus: deletedResult.projectStatus,
    totalAvailable: deletedResult.totalAvailable,
  });
}

