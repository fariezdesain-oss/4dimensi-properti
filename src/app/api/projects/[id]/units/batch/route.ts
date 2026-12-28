import { eq, inArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  projectUnitAssets,
  projects,
  unitListingAssets,
  unitListings,
} from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import { getHighResUrl, getThumbnailUrl } from "@/lib/cloudinary-urls";
import { createAndPushNotifications } from "@/lib/notifications";
import { serializeUnitListing, syncProjectStatus } from "@/lib/project-status";
import { sanitizeUnitFieldsForPropertyType } from "@/lib/property-type";
import { requireApiSession } from "@/lib/session";
import {
  buildExistingUnitCodesByBlock,
  normalizeBlockKey,
  validateBatchBlocks,
  validateBatchUnitCodes,
  type UnitMediaItem,
} from "@/lib/unit-assets";
import { batchCreateUnitsSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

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

  const parsed = batchCreateUnitsSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const items = parsed.data.units;
  const allowExistingBlock = parsed.data.allowExistingBlock;

  const validProjectId = projectId;
  const actorId = session.user.id;
  async function runBatchTx() {
    return db.transaction(async (tx) => {
      if (typeof tx.execute === "function") {
        await tx.execute(
          sql`SELECT id FROM projects WHERE id = ${validProjectId} FOR UPDATE`
        );
      }

      const [project] = await tx
      .select({
        id: projects.id,
        name: projects.name,
        propertyType: projects.propertyType,
      })
      .from(projects)
      .where(eq(projects.id, validProjectId))
      .limit(1);

    if (!project) {
      return { status: "not_found" as const };
    }

    const existingBlockRows = await tx
      .select({
        blockName: unitListings.blockName,
        unitCode: unitListings.unitCode,
      })
      .from(unitListings)
      .where(eq(unitListings.projectId, validProjectId));

    const existingBlocks = existingBlockRows
      .map((r) => r.blockName)
      .filter((b): b is string => Boolean(b && b.trim()));

    const blockCheck = validateBatchBlocks(
      allowExistingBlock ? [] : existingBlocks,
      items.map((item) => item.blockName)
    );

    if (blockCheck.hasErrors) {
      const firstMessage =
        Object.values(blockCheck.errorsByIndex)[0] ??
        "Terdapat nama blok duplikat pada input unit.";
      return {
        status: "duplicate_block" as const,
        error: firstMessage,
        blockErrors: blockCheck.errorsByIndex,
      };
    }

    const canonicalBlockMap = new Map<string, string>();
    for (const block of existingBlocks) {
      const key = normalizeBlockKey(block);
      if (key && !canonicalBlockMap.has(key)) {
        canonicalBlockMap.set(key, block.trim().replace(/\s+/g, " "));
      }
    }

    const resolvedItems = items.map((item) => {
      const normalizedKey = normalizeBlockKey(item.blockName);
      const resolvedBlock =
        allowExistingBlock && normalizedKey && canonicalBlockMap.has(normalizedKey)
          ? canonicalBlockMap.get(normalizedKey)!
          : item.blockName ?? null;
      return {
        item,
        resolvedBlock,
      };
    });

    const existingUnitCodesByBlock =
      buildExistingUnitCodesByBlock(existingBlockRows);
    const unitCodeCheck = validateBatchUnitCodes(
      existingUnitCodesByBlock,
      resolvedItems.map(({ item, resolvedBlock }) => ({
        blockName: resolvedBlock,
        unitCode: item.unitCode,
      }))
    );

    if (unitCodeCheck.hasErrors) {
      const firstMessage =
        Object.values(unitCodeCheck.errorsByIndex)[0] ??
        "Terdapat kode unit duplikat pada input unit.";
      return {
        status: "duplicate_unit_code" as const,
        error: firstMessage,
        unitCodeErrors: unitCodeCheck.errorsByIndex,
      };
    }

    const requestedAssetIds = Array.from(
      new Set(
        items.flatMap((item) => [
          ...item.photoAssetIds,
          ...item.floorPlanAssetIds,
        ])
      )
    );

    const assetMap = new Map<
      string,
      {
        id: string;
        projectId: string;
        kind: "unit_photo" | "floor_plan";
        label: string | null;
        url: string;
      }
    >();

    if (requestedAssetIds.length > 0) {
      const assetRows = await tx
        .select({
          id: projectUnitAssets.id,
          projectId: projectUnitAssets.projectId,
          kind: projectUnitAssets.kind,
          label: projectUnitAssets.label,
          url: projectUnitAssets.url,
        })
        .from(projectUnitAssets)
        .where(inArray(projectUnitAssets.id, requestedAssetIds));

      for (const row of assetRows) {
        assetMap.set(row.id, row);
      }

      for (const item of items) {
        for (const photoId of item.photoAssetIds) {
          const asset = assetMap.get(photoId);
          if (
            !asset ||
            asset.projectId !== projectId ||
            asset.kind !== "unit_photo"
          ) {
            return {
              status: "invalid_asset" as const,
              error:
                "Ada foto unit yang tidak valid atau bukan milik perumahan ini.",
            };
          }
        }
        for (const fpId of item.floorPlanAssetIds) {
          const asset = assetMap.get(fpId);
          if (
            !asset ||
            asset.projectId !== projectId ||
            asset.kind !== "floor_plan"
          ) {
            return {
              status: "invalid_asset" as const,
              error:
                "Ada denah yang tidak valid atau bukan milik perumahan ini.",
            };
          }
        }
      }
    }

    const createdUnits = await tx
      .insert(unitListings)
      .values(
        resolvedItems.map(({ item, resolvedBlock }) => {
          const sanitized = sanitizeUnitFieldsForPropertyType(
            project.propertyType,
            item
          );
          return {
            projectId: validProjectId,
            blockName: resolvedBlock,
            unitCode: item.unitCode ?? null,
            typeName: item.typeName,
            buildingStatus: sanitized.buildingStatus,
            unitsTotal: 1,
            unitsAvailable: 1,
            price:
              item.price !== null && item.price !== undefined
                ? String(item.price)
                : null,
            rentPeriod: sanitized.rentPeriod,
            landArea: sanitized.landArea,
            buildingArea: sanitized.buildingArea,
            bedrooms: sanitized.bedrooms,
            bathrooms: sanitized.bathrooms,
            notes: item.notes ?? null,
            createdBy: actorId,
            updatedBy: actorId,
          };
        })
      )
      .returning();

    const relationValues: Array<{
      unitListingId: string;
      assetId: string;
      sortOrder: number;
    }> = [];

    const serializedUnits = createdUnits.map((unit, idx) => {
      const source = items[idx];
      const uniquePhotoIds = Array.from(new Set(source.photoAssetIds));
      const uniqueFloorPlanIds = Array.from(new Set(source.floorPlanAssetIds));

      uniquePhotoIds.forEach((assetId, order) => {
        relationValues.push({
          unitListingId: unit.id,
          assetId,
          sortOrder: order,
        });
      });
      uniqueFloorPlanIds.forEach((assetId, order) => {
        relationValues.push({
          unitListingId: unit.id,
          assetId,
          sortOrder: uniquePhotoIds.length + order,
        });
      });

      const unitPhotos: UnitMediaItem[] = uniquePhotoIds
        .map((assetId) => assetMap.get(assetId))
        .filter((a): a is NonNullable<typeof a> => Boolean(a))
        .map((a) => ({
          id: `${unit.id}:${a.id}`,
          assetId: a.id,
          kind: "unit_photo" as const,
          label: a.label,
          thumbnailUrl: getThumbnailUrl(a.url),
          fullUrl: getHighResUrl(a.url),
        }));

      const floorPlans: UnitMediaItem[] = uniqueFloorPlanIds
        .map((assetId) => assetMap.get(assetId))
        .filter((a): a is NonNullable<typeof a> => Boolean(a))
        .map((a) => ({
          id: `${unit.id}:${a.id}`,
          assetId: a.id,
          kind: "floor_plan" as const,
          label: a.label,
          thumbnailUrl: getThumbnailUrl(a.url),
          fullUrl: getHighResUrl(a.url),
        }));

      return {
        ...serializeUnitListing(unit),
        photoUrl: unitPhotos[0]?.thumbnailUrl ?? null,
        photoFullUrl: unitPhotos[0]?.fullUrl ?? null,
        unitPhotos,
        floorPlans,
      };
    });

    if (relationValues.length > 0) {
      await tx.insert(unitListingAssets).values(relationValues);
    }

    const statusSync = await syncProjectStatus(tx, validProjectId, actorId);

    const blockNames = Array.from(
      new Set(
        createdUnits
          .map((u) => (u.blockName ?? "").trim())
          .filter(Boolean)
      )
    );
    const blockSummary =
      blockNames.length > 0 ? ` (${blockNames.join(", ")})` : "";

    await logActivity(
      {
        entityType: "unit",
        entityId: createdUnits[0]?.id ?? validProjectId,
        action: "create",
        actorId,
        summary: `Menambahkan ${createdUnits.length} unit baru pada ${project.name}${blockSummary}`,
      },
      tx
    );

    return {
      status: "ok" as const,
      units: serializedUnits,
      count: createdUnits.length,
      projectName: project.name,
      blockSummary,
      firstUnitId: createdUnits[0]?.id ?? null,
      projectStatus: statusSync.status,
      totalAvailable: statusSync.totalAvailable,
      totalUnits: statusSync.totalUnits,
    };
  });
  }

  let txResult: Awaited<ReturnType<typeof runBatchTx>>;
  try {
    txResult = await runBatchTx();
  } catch (err) {
    const pgCode = (err as { code?: string; cause?: { code?: string } } | null)
      ?.code ?? (err as { cause?: { code?: string } } | null)?.cause?.code;
    if (pgCode === "23505") {
      return NextResponse.json(
        {
          error:
            "Ada kode unit duplikat yang tersimpan bersamaan. Muat ulang lalu coba lagi.",
        },
        { status: 409 }
      );
    }
    throw err;
  }

  if (txResult.status === "not_found") {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404 }
    );
  }
  if (txResult.status === "duplicate_block") {
    return NextResponse.json(
      { error: txResult.error, blockErrors: txResult.blockErrors },
      { status: 409 }
    );
  }
  if (txResult.status === "duplicate_unit_code") {
    return NextResponse.json(
      { error: txResult.error, unitCodeErrors: txResult.unitCodeErrors },
      { status: 409 }
    );
  }
  if (txResult.status === "invalid_asset") {
    return NextResponse.json({ error: txResult.error }, { status: 400 });
  }

  await createAndPushNotifications([
    {
      type: "unit_create",
      projectId,
      unitListingId: txResult.firstUnitId,
      actorId: session.user.id,
      projectName: txResult.projectName,
      message: `${session.user.name || session.user.email || "Sales"} menambahkan ${txResult.count} unit baru pada ${txResult.projectName}${txResult.blockSummary}.`,
    },
  ]);

  return NextResponse.json(
    {
      units: txResult.units,
      count: txResult.count,
      projectStatus: txResult.projectStatus,
      totalAvailable: txResult.totalAvailable,
      totalUnits: txResult.totalUnits,
    },
    { status: 201 }
  );
}
