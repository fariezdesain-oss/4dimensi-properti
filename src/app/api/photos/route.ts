import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { photos, projects, unitListings } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import { isSafeProjectAssetPublicId } from "@/lib/cloudinary";
import { getFullUrl, getThumbnailUrl } from "@/lib/cloudinary-urls";
import { requireApiSession } from "@/lib/session";
import { photoInputSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { errorResponse } = await requireApiSession(request.headers);
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(request.url);
  const rawProjectId = searchParams.get("projectId");
  const rawUnitId = searchParams.get("unitListingId");

  const conditions = [];
  if (rawProjectId) {
    const projectId = validateUuid(rawProjectId);
    if (!projectId) {
      return NextResponse.json(
        { error: "ID perumahan tidak valid." },
        { status: 400 }
      );
    }
    conditions.push(eq(photos.projectId, projectId));
  }

  if (rawUnitId) {
    const unitId = validateUuid(rawUnitId);
    if (!unitId) {
      return NextResponse.json(
        { error: "ID unit tidak valid." },
        { status: 400 }
      );
    }
    conditions.push(eq(photos.unitListingId, unitId));
  }

  const rows = await db
    .select()
    .from(photos)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(photos.sortOrder), desc(photos.createdAt));

  return NextResponse.json({
    photos: rows.map((p) => ({
      ...p,
      thumbnailUrl: getThumbnailUrl(p.url),
      fullUrl: getFullUrl(p.url),
    })),
  });
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = photoInputSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const data = parsed.data;
  if (!isSafeProjectAssetPublicId(data.cloudinaryPublicId)) {
    return NextResponse.json(
      { error: "ID aset foto tidak diizinkan untuk galeri perumahan." },
      { status: 400 }
    );
  }

  const txResult = await db.transaction(async (tx) => {
    let resolvedProjectId = data.projectId ?? null;

    if (data.unitListingId) {
      const [unitRow] = await tx
        .select({ id: unitListings.id, projectId: unitListings.projectId })
        .from(unitListings)
        .where(eq(unitListings.id, data.unitListingId))
        .limit(1);

      if (!unitRow) {
        return { status: "unit_not_found" as const };
      }
      if (data.projectId && data.projectId !== unitRow.projectId) {
        return { status: "project_mismatch" as const };
      }
      if (!resolvedProjectId) {
        resolvedProjectId = unitRow.projectId;
      }
    }

    if (resolvedProjectId) {
      const [projectRow] = await tx
        .select({ id: projects.id, name: projects.name })
        .from(projects)
        .where(eq(projects.id, resolvedProjectId))
        .limit(1);

      if (!projectRow) {
        return { status: "project_not_found" as const };
      }
    }

    if (data.isCover) {
      if (data.unitListingId) {
        await tx
          .update(photos)
          .set({ isCover: false, updatedAt: new Date() })
          .where(eq(photos.unitListingId, data.unitListingId));
      } else if (resolvedProjectId) {
        await tx
          .update(photos)
          .set({ isCover: false, updatedAt: new Date() })
          .where(
            and(
              eq(photos.projectId, resolvedProjectId),
              isNull(photos.unitListingId)
            )
          );
      }
    }

    const [created] = await tx
      .insert(photos)
      .values({
        projectId: resolvedProjectId,
        unitListingId: data.unitListingId ?? null,
        cloudinaryPublicId: data.cloudinaryPublicId,
        url: data.url,
        width: data.width ?? null,
        height: data.height ?? null,
        sortOrder: data.sortOrder,
        isCover: data.isCover,
        isWatermarked: Boolean(data.isWatermarked),
        uploadedBy: session.user.id,
      })
      .returning();

    if (data.isCover && resolvedProjectId && !data.unitListingId) {
      await tx
        .update(projects)
        .set({
          coverPhotoId: created.id,
          updatedBy: session.user.id,
          updatedAt: new Date(),
        })
        .where(eq(projects.id, resolvedProjectId));
    }

    await logActivity(
      {
        entityType: "photo",
        entityId: created.id,
        action: "create",
        actorId: session.user.id,
        summary: `Mengunggah foto baru${created.isCover ? " (sampul)" : ""}`,
      },
      tx
    );

    return {
      status: "ok" as const,
      photo: {
        ...created,
        thumbnailUrl: getThumbnailUrl(created.url),
        fullUrl: getFullUrl(created.url),
      },
    };
  });

  if (txResult.status === "project_mismatch") {
    return NextResponse.json(
      { error: "Unit tidak termasuk dalam perumahan target foto." },
      { status: 400 }
    );
  }
  if (txResult.status === "project_not_found") {
    return NextResponse.json(
      { error: "Perumahan target foto tidak ditemukan." },
      { status: 404 }
    );
  }
  if (txResult.status === "unit_not_found") {
    return NextResponse.json(
      { error: "Unit target foto tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({ photo: txResult.photo }, { status: 201 });
}

