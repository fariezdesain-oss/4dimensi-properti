import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { photos, projectBrochures, projects } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import {
  brochurePayloadSchema,
  type BrochureState,
} from "@/lib/brochure/schema";
import { getHighResUrl, getThumbnailUrl } from "@/lib/cloudinary-urls";
import { getPublicBrochureById } from "@/lib/public-brochure";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(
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

  const result = await getPublicBrochureById(projectId, {
    defaultSalesName: session.user.name ?? null,
  });

  if (result.status === "invalid_id") {
    return NextResponse.json(
      { error: "ID perumahan tidak valid." },
      { status: 400 }
    );
  }

  if (result.status === "not_found") {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404 }
    );
  }

  const projectPhotos = await db
    .select({
      id: photos.id,
      url: photos.url,
      isCover: photos.isCover,
      unitListingId: photos.unitListingId,
      sortOrder: photos.sortOrder,
    })
    .from(photos)
    .where(eq(photos.projectId, projectId))
    .orderBy(asc(photos.sortOrder));

  return NextResponse.json({
    project: result.project,
    galleryPhotos: projectPhotos.map((p) => ({
      id: p.id,
      url: p.url,
      thumbnailUrl: getThumbnailUrl(p.url),
      highResUrl: getHighResUrl(p.url),
      isCover: p.isCover,
      unitListingId: p.unitListingId,
    })),
    currentUserName: session.user.name ?? null,
  });
}

export async function PUT(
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

  const parsed = brochurePayloadSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const [existingProject] = await db
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!existingProject) {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404 }
    );
  }

  const brochureData: BrochureState = parsed.data;

  await db.transaction(async (tx) => {
    await tx
      .insert(projectBrochures)
      .values({
        projectId,
        templateId: brochureData.templateId,
        themeId: brochureData.themeId,
        config: brochureData.config as unknown as Record<string, unknown>,
        updatedBy: session.user.id,
      })
      .onConflictDoUpdate({
        target: projectBrochures.projectId,
        set: {
          templateId: brochureData.templateId,
          themeId: brochureData.themeId,
          config: brochureData.config as unknown as Record<string, unknown>,
          updatedBy: session.user.id,
          updatedAt: new Date(),
        },
      });

    await logActivity(
      {
        entityType: "project",
        entityId: projectId,
        action: "update",
        actorId: session.user.id,
        summary: `Memperbarui konfigurasi brosur "${existingProject.name}" (${brochureData.templateId})`,
      },
      tx
    );
  });

  return NextResponse.json({ brochure: brochureData });
}
