import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { photos, projectUnitAssets, projects } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import {
  deleteCloudinaryAsset,
  isSafeProjectAssetPublicId,
} from "@/lib/cloudinary";
import { getFullUrl, getThumbnailUrl } from "@/lib/cloudinary-urls";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const patchPhotoSchema = z.object({
  isCover: z.boolean().optional(),
  sortOrder: z.number().int().nonnegative("Urutan tidak boleh negatif.").optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const { id } = await context.params;
  const photoId = validateUuid(id);
  if (!photoId) {
    return NextResponse.json(
      { error: "ID foto tidak valid." },
      { status: 400 }
    );
  }

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = patchPhotoSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const { isCover, sortOrder } = parsed.data;

  const txResult = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(photos)
      .where(eq(photos.id, photoId))
      .limit(1);

    if (!existing) {
      return null;
    }

    if (isCover === true) {
      if (existing.unitListingId) {
        await tx
          .update(photos)
          .set({ isCover: false, updatedAt: new Date() })
          .where(eq(photos.unitListingId, existing.unitListingId));
      } else if (existing.projectId) {
        await tx
          .update(photos)
          .set({ isCover: false, updatedAt: new Date() })
          .where(
            and(
              eq(photos.projectId, existing.projectId),
              isNull(photos.unitListingId)
            )
          );
      }
    }

    const [updated] = await tx
      .update(photos)
      .set({
        ...(isCover !== undefined ? { isCover } : {}),
        ...(sortOrder !== undefined ? { sortOrder } : {}),
        updatedAt: new Date(),
      })
      .where(eq(photos.id, photoId))
      .returning();

    if (existing.projectId && !existing.unitListingId) {
      if (isCover === true) {
        await tx
          .update(projects)
          .set({
            coverPhotoId: updated.id,
            updatedBy: session.user.id,
            updatedAt: new Date(),
          })
          .where(eq(projects.id, existing.projectId));
      } else if (isCover === false) {
        await tx
          .update(projects)
          .set({
            coverPhotoId: null,
            updatedBy: session.user.id,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(projects.id, existing.projectId),
              eq(projects.coverPhotoId, updated.id)
            )
          );
      }
    }

    await logActivity(
      {
        entityType: "photo",
        entityId: updated.id,
        action: "update",
        actorId: session.user.id,
        summary: `Memperbarui ${isCover === true ? "foto sampul" : "urutan foto"}`,
      },
      tx
    );

    return {
      ...updated,
      thumbnailUrl: getThumbnailUrl(updated.url),
      fullUrl: getFullUrl(updated.url),
    };
  });

  if (!txResult) {
    return NextResponse.json(
      { error: "Foto tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({ photo: txResult });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const { id } = await context.params;
  const photoId = validateUuid(id);
  if (!photoId) {
    return NextResponse.json(
      { error: "ID foto tidak valid." },
      { status: 400 }
    );
  }

  const deleted = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(photos)
      .where(eq(photos.id, photoId))
      .limit(1);

    if (!existing) return null;

    if (existing.projectId) {
      await tx
        .update(projects)
        .set({ coverPhotoId: null, updatedBy: session.user.id })
        .where(
          and(
            eq(projects.id, existing.projectId),
            eq(projects.coverPhotoId, existing.id)
          )
        );
    }

    const [deletedRow] = await tx
      .delete(photos)
      .where(eq(photos.id, photoId))
      .returning({ id: photos.id });
    if (!deletedRow) return null;

    await logActivity(
      {
        entityType: "photo",
        entityId: existing.id,
        action: "delete",
        actorId: session.user.id,
        summary: `Menghapus foto (${existing.cloudinaryPublicId})`,
      },
      tx
    );

    return existing;
  });

  if (!deleted) {
    return NextResponse.json(
      { error: "Foto tidak ditemukan." },
      { status: 404 }
    );
  }

  const [stillInPhotos, stillInUnitAssets, stillInSiteplan] = await Promise.all([
    db
      .select({ id: photos.id })
      .from(photos)
      .where(eq(photos.cloudinaryPublicId, deleted.cloudinaryPublicId))
      .limit(1),
    db
      .select({ id: projectUnitAssets.id })
      .from(projectUnitAssets)
      .where(eq(projectUnitAssets.cloudinaryPublicId, deleted.cloudinaryPublicId))
      .limit(1),
    db
      .select({ id: projects.id })
      .from(projects)
      .where(eq(projects.siteplanPublicId, deleted.cloudinaryPublicId))
      .limit(1),
  ]);

  if (
    !stillInPhotos[0] &&
    !stillInUnitAssets[0] &&
    !stillInSiteplan[0] &&
    isSafeProjectAssetPublicId(deleted.cloudinaryPublicId)
  ) {
    await deleteCloudinaryAsset(deleted.cloudinaryPublicId);
  }

  return NextResponse.json({ ok: true, id: deleted.id });
}

