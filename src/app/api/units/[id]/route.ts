import { asc, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  photos,
  projectUnitAssets,
  projects,
  unitListingAssets,
  unitListings,
} from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import { deleteCloudinaryAsset } from "@/lib/cloudinary";
import { getHighResUrl, getThumbnailUrl } from "@/lib/cloudinary-urls";
import {
  checkAndPushProjectLowStock,
  createAndPushNotifications,
} from "@/lib/notifications";
import { serializeUnitListing, syncProjectStatus } from "@/lib/project-status";
import { requireApiSession } from "@/lib/session";
import type { UnitMediaItem } from "@/lib/unit-assets";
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
      unitCode:
        "unitCode" in patch ? patch.unitCode : existing.unitCode,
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
      photoAssetIds: "photoAssetIds" in patch ? patch.photoAssetIds : undefined,
      floorPlanAssetIds:
        "floorPlanAssetIds" in patch ? patch.floorPlanAssetIds : undefined,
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
        unitCode: data.unitCode ?? null,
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
    let resultingPhotoFullUrl: string | null = null;
    let unitPhotos: UnitMediaItem[] = [];
    let floorPlans: UnitMediaItem[] = [];

    if ("photoAssetIds" in patch || "floorPlanAssetIds" in patch) {
      const currentRelations = await tx
        .select({
          assetId: unitListingAssets.assetId,
          kind: projectUnitAssets.kind,
        })
        .from(unitListingAssets)
        .innerJoin(
          projectUnitAssets,
          eq(unitListingAssets.assetId, projectUnitAssets.id)
        )
        .where(eq(unitListingAssets.unitListingId, unitId))
        .orderBy(asc(unitListingAssets.sortOrder));

      const nextPhotoIds =
        "photoAssetIds" in patch
          ? Array.from(new Set(data.photoAssetIds ?? []))
          : currentRelations
              .filter((r) => r.kind === "unit_photo")
              .map((r) => r.assetId);
      const nextFloorPlanIds =
        "floorPlanAssetIds" in patch
          ? Array.from(new Set(data.floorPlanAssetIds ?? []))
          : currentRelations
              .filter((r) => r.kind === "floor_plan")
              .map((r) => r.assetId);

      const allRequested = Array.from(
        new Set([...nextPhotoIds, ...nextFloorPlanIds])
      );

      if (allRequested.length > 0) {
        const assetRows = await tx
          .select({
            id: projectUnitAssets.id,
            projectId: projectUnitAssets.projectId,
            kind: projectUnitAssets.kind,
            label: projectUnitAssets.label,
            url: projectUnitAssets.url,
          })
          .from(projectUnitAssets)
          .where(inArray(projectUnitAssets.id, allRequested));

        const assetMap = new Map(assetRows.map((a) => [a.id, a]));
        for (const idItem of nextPhotoIds) {
          const found = assetMap.get(idItem);
          if (
            !found ||
            found.projectId !== updated.projectId ||
            found.kind !== "unit_photo"
          ) {
            return {
              status: "invalid_asset" as const,
              error:
                "Ada foto unit yang tidak valid atau bukan milik perumahan ini.",
            };
          }
        }
        for (const idItem of nextFloorPlanIds) {
          const found = assetMap.get(idItem);
          if (
            !found ||
            found.projectId !== updated.projectId ||
            found.kind !== "floor_plan"
          ) {
            return {
              status: "invalid_asset" as const,
              error:
                "Ada denah yang tidak valid atau bukan milik perumahan ini.",
            };
          }
        }

        await tx
          .delete(unitListingAssets)
          .where(eq(unitListingAssets.unitListingId, unitId));

        await tx.insert(unitListingAssets).values([
          ...nextPhotoIds.map((assetId, idx) => ({
            unitListingId: unitId,
            assetId,
            sortOrder: idx,
          })),
          ...nextFloorPlanIds.map((assetId, idx) => ({
            unitListingId: unitId,
            assetId,
            sortOrder: nextPhotoIds.length + idx,
          })),
        ]);

        unitPhotos = nextPhotoIds.map((assetId) => {
          const found = assetMap.get(assetId)!;
          return {
            id: `${unitId}:${found.id}`,
            assetId: found.id,
            kind: "unit_photo" as const,
            label: found.label,
            thumbnailUrl: getThumbnailUrl(found.url),
            fullUrl: getHighResUrl(found.url),
          };
        });
        floorPlans = nextFloorPlanIds.map((assetId) => {
          const found = assetMap.get(assetId)!;
          return {
            id: `${unitId}:${found.id}`,
            assetId: found.id,
            kind: "floor_plan" as const,
            label: found.label,
            thumbnailUrl: getThumbnailUrl(found.url),
            fullUrl: getHighResUrl(found.url),
          };
        });
      } else {
        await tx
          .delete(unitListingAssets)
          .where(eq(unitListingAssets.unitListingId, unitId));
      }
    } else {
      const relationRows = await tx
        .select({
          relationId: unitListingAssets.id,
          assetId: projectUnitAssets.id,
          kind: projectUnitAssets.kind,
          label: projectUnitAssets.label,
          url: projectUnitAssets.url,
        })
        .from(unitListingAssets)
        .innerJoin(
          projectUnitAssets,
          eq(unitListingAssets.assetId, projectUnitAssets.id)
        )
        .where(eq(unitListingAssets.unitListingId, unitId))
        .orderBy(asc(unitListingAssets.sortOrder));

      for (const rel of relationRows) {
        const mediaItem: UnitMediaItem = {
          id: rel.relationId,
          assetId: rel.assetId,
          kind: rel.kind,
          label: rel.label,
          thumbnailUrl: getThumbnailUrl(rel.url),
          fullUrl: getHighResUrl(rel.url),
        };
        if (rel.kind === "floor_plan") {
          floorPlans.push(mediaItem);
        } else {
          unitPhotos.push(mediaItem);
        }
      }
    }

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
        resultingPhotoFullUrl = getHighResUrl(data.photo.url);
      }
    } else {
      const [existingPhoto] = await tx
        .select({ url: photos.url })
        .from(photos)
        .where(eq(photos.unitListingId, unitId))
        .orderBy(asc(photos.sortOrder))
        .limit(1);
      resultingPhotoUrl = existingPhoto ? getThumbnailUrl(existingPhoto.url) : null;
      resultingPhotoFullUrl = existingPhoto ? getHighResUrl(existingPhoto.url) : null;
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
      ? `${updated.blockName} · ${updated.unitCode ? `${updated.unitCode} · ` : ""}Tipe ${updated.typeName}`
      : `${updated.unitCode ? `${updated.unitCode} · ` : ""}Tipe ${updated.typeName}`;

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
        photoUrl: unitPhotos[0]?.thumbnailUrl ?? resultingPhotoUrl,
        photoFullUrl: unitPhotos[0]?.fullUrl ?? resultingPhotoFullUrl,
        unitPhotos,
        floorPlans,
      },
      projectId: updated.projectId,
      projectName: project?.name ?? "Perumahan",
      unitLabel,
      stockDecreased: updated.unitsAvailable < existing.unitsAvailable,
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
  if (txResult.status === "invalid_asset") {
    return NextResponse.json({ error: txResult.error }, { status: 400 });
  }

  if (txResult.oldPhotoPublicIds.length > 0) {
    await Promise.allSettled(
      txResult.oldPhotoPublicIds.map((publicId) => deleteCloudinaryAsset(publicId))
    );
  }

  await createAndPushNotifications([
    {
      type: "unit_update",
      projectId: txResult.projectId,
      unitListingId: txResult.unit.id,
      actorId: session.user.id,
      projectName: txResult.projectName,
      message: `${session.user.name || session.user.email || "Sales"} memperbarui unit ${txResult.unitLabel} pada ${txResult.projectName}.`,
    },
  ]);

  if (txResult.stockDecreased) {
    await checkAndPushProjectLowStock({
      projectId: txResult.projectId,
      projectName: txResult.projectName,
      actorId: session.user.id,
    });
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
      projectId: existing.projectId,
      projectName: project?.name ?? "Perumahan",
      unitLabel,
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

  await createAndPushNotifications([
    {
      type: "unit_delete",
      projectId: deletedResult.projectId,
      unitListingId: null,
      actorId: session.user.id,
      projectName: deletedResult.projectName,
      message: `${session.user.name || session.user.email || "Sales"} menghapus unit ${deletedResult.unitLabel} dari ${deletedResult.projectName}.`,
    },
  ]);

  await checkAndPushProjectLowStock({
    projectId: deletedResult.projectId,
    projectName: deletedResult.projectName,
    actorId: session.user.id,
  });

  return NextResponse.json({
    ok: true,
    deletedId: deletedResult.deletedId,
    projectStatus: deletedResult.projectStatus,
    totalAvailable: deletedResult.totalAvailable,
  });
}

