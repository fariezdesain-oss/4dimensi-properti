import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { photos, projectUnitAssets, projects } from "@/db/schema";
import { validateUuid } from "@/lib/api-utils";
import {
  deleteCloudinaryAsset,
  isSafeProjectAssetPublicId,
} from "@/lib/cloudinary";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; assetId: string }> }
) {
  const { errorResponse } = await requireApiSession(request.headers);
  if (errorResponse) return errorResponse;

  const { id, assetId: rawAssetId } = await context.params;
  const projectId = validateUuid(id);
  const assetId = validateUuid(rawAssetId);

  if (!projectId || !assetId) {
    return NextResponse.json(
      { error: "ID perumahan atau aset tidak valid." },
      { status: 400 }
    );
  }

  const [deleted] = await db
    .delete(projectUnitAssets)
    .where(
      and(
        eq(projectUnitAssets.id, assetId),
        eq(projectUnitAssets.projectId, projectId)
      )
    )
    .returning({
      id: projectUnitAssets.id,
      cloudinaryPublicId: projectUnitAssets.cloudinaryPublicId,
    });

  if (!deleted) {
    return NextResponse.json(
      { error: "Aset gambar atau denah tidak ditemukan." },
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
    await Promise.allSettled([deleteCloudinaryAsset(deleted.cloudinaryPublicId)]);
  }

  return NextResponse.json({
    ok: true,
    deletedId: deleted.id,
  });
}
