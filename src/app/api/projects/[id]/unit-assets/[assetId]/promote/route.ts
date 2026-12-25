import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { photos, projectUnitAssets, projects } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import { getFullUrl, getThumbnailUrl } from "@/lib/cloudinary-urls";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const promoteSchema = z.object({
  isCover: z.boolean().optional(),
  sortOrder: z.number().int().nonnegative("Urutan tidak boleh negatif.").optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; assetId: string }> }
) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const { id, assetId: rawAssetId } = await context.params;
  const projectId = validateUuid(id);
  const assetId = validateUuid(rawAssetId);

  if (!projectId || !assetId) {
    return NextResponse.json(
      { error: "ID perumahan atau aset tidak valid." },
      { status: 400 }
    );
  }

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = promoteSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const { isCover, sortOrder } = parsed.data;

  const txResult = await db.transaction(async (tx) => {
    const [asset] = await tx
      .select()
      .from(projectUnitAssets)
      .where(
        and(
          eq(projectUnitAssets.id, assetId),
          eq(projectUnitAssets.projectId, projectId)
        )
      )
      .limit(1);

    if (!asset) {
      return null;
    }

    const [existingPhoto] = await tx
      .select()
      .from(photos)
      .where(
        and(
          eq(photos.projectId, projectId),
          eq(photos.cloudinaryPublicId, asset.cloudinaryPublicId)
        )
      )
      .limit(1);

    if (isCover === true) {
      await tx
        .update(photos)
        .set({ isCover: false, updatedAt: new Date() })
        .where(
          and(eq(photos.projectId, projectId), isNull(photos.unitListingId))
        );
    }

    let saved;
    if (existingPhoto) {
      const [updated] = await tx
        .update(photos)
        .set({
          ...(isCover !== undefined ? { isCover } : {}),
          ...(sortOrder !== undefined ? { sortOrder } : {}),
          ...(asset.isWatermarked ? { isWatermarked: true } : {}),
          updatedAt: new Date(),
        })
        .where(eq(photos.id, existingPhoto.id))
        .returning();
      saved = updated;
    } else {
      const [inserted] = await tx
        .insert(photos)
        .values({
          projectId,
          unitListingId: null,
          cloudinaryPublicId: asset.cloudinaryPublicId,
          url: asset.url,
          width: asset.width ?? null,
          height: asset.height ?? null,
          sortOrder: sortOrder ?? 0,
          isCover: Boolean(isCover),
          isWatermarked: asset.isWatermarked,
          uploadedBy: session.user.id,
        })
        .returning();
      saved = inserted;
    }

    if (isCover === true) {
      await tx
        .update(projects)
        .set({
          coverPhotoId: saved.id,
          updatedBy: session.user.id,
          updatedAt: new Date(),
        })
        .where(eq(projects.id, projectId));
    }

    await logActivity(
      {
        entityType: "photo",
        entityId: saved.id,
        action: existingPhoto ? "update" : "create",
        actorId: session.user.id,
        summary: isCover
          ? "Menjadikan foto unit sebagai sampul perumahan"
          : "Memperbarui urutan foto unit di galeri perumahan",
      },
      tx
    );

    return {
      ...saved,
      thumbnailUrl: getThumbnailUrl(saved.url),
      fullUrl: getFullUrl(saved.url),
    };
  });

  if (!txResult) {
    return NextResponse.json(
      { error: "Foto unit tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({ photo: txResult });
}

