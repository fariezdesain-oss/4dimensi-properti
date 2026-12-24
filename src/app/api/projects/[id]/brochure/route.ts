import { and, asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { photos, projectBrochures, projects } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import { isUserBrochureFeatureEnabled } from "@/lib/brochure-feature";
import {
  extractOwnedBrochureCloudinaryPublicIds,
  findUnusedBrochureCloudinaryPublicIds,
} from "@/lib/brochure/cloudinary-assets";
import {
  brochurePayloadSchema,
  type BrochureState,
} from "@/lib/brochure/schema";
import { deleteCloudinaryAsset } from "@/lib/cloudinary";
import { getHighResUrl, getThumbnailUrl } from "@/lib/cloudinary-urls";
import { getUserProjectBrochure } from "@/lib/public-brochure";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, must-revalidate",
  Vary: "Cookie",
} as const;

function brochureDisabledResponse() {
  return NextResponse.json(
    {
      error:
        "Fitur brosur pada akun Anda sedang dinonaktifkan. Aktifkan kembali di Pengaturan untuk mengelola brosur.",
      code: "BROCHURE_DISABLED",
    },
    { status: 403, headers: PRIVATE_NO_STORE_HEADERS }
  );
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const brochureEnabled = await isUserBrochureFeatureEnabled(session.user.id);
  if (!brochureEnabled) {
    return brochureDisabledResponse();
  }

  const { id } = await context.params;
  const projectId = validateUuid(id);
  if (!projectId) {
    return NextResponse.json(
      { error: "ID perumahan tidak valid." },
      { status: 400 }
    );
  }

  const result = await getUserProjectBrochure(projectId, session.user.id, {
    defaultSalesName: session.user.name ?? null,
  });

  if (result.status === "invalid_id") {
    return NextResponse.json(
      { error: "ID perumahan tidak valid." },
      { status: 400 }
    );
  }

  if (result.status === "disabled") {
    return brochureDisabledResponse();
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

  return NextResponse.json(
    {
      project: result.project,
      brochureId: result.project.brochureId,
      galleryPhotos: projectPhotos.map((p) => ({
        id: p.id,
        url: p.url,
        thumbnailUrl: getThumbnailUrl(p.url),
        highResUrl: getHighResUrl(p.url),
        isCover: p.isCover,
        unitListingId: p.unitListingId,
      })),
      currentUserName: session.user.name ?? null,
    },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const brochureEnabled = await isUserBrochureFeatureEnabled(session.user.id);
  if (!brochureEnabled) {
    return brochureDisabledResponse();
  }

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

  const { savedId, previousConfig } = await db.transaction(async (tx) => {
    const [previousRow] = await tx
      .select({ config: projectBrochures.config })
      .from(projectBrochures)
      .where(
        and(
          eq(projectBrochures.projectId, projectId),
          eq(projectBrochures.ownerId, session.user.id)
        )
      )
      .limit(1);

    const [upserted] = await tx
      .insert(projectBrochures)
      .values({
        projectId,
        ownerId: session.user.id,
        templateId: brochureData.templateId,
        themeId: brochureData.themeId,
        config: brochureData.config as unknown as Record<string, unknown>,
        updatedBy: session.user.id,
      })
      .onConflictDoUpdate({
        target: [projectBrochures.projectId, projectBrochures.ownerId],
        set: {
          templateId: brochureData.templateId,
          themeId: brochureData.themeId,
          config: brochureData.config as unknown as Record<string, unknown>,
          updatedBy: session.user.id,
          updatedAt: new Date(),
        },
      })
      .returning({ id: projectBrochures.id });

    await logActivity(
      {
        entityType: "project",
        entityId: projectId,
        action: "update",
        actorId: session.user.id,
        summary: `Memperbarui brosur pribadi "${existingProject.name}" (${brochureData.templateId})`,
      },
      tx
    );

    return {
      savedId: upserted?.id ?? null,
      previousConfig: previousRow?.config ?? null,
    };
  });

  const previousIds = extractOwnedBrochureCloudinaryPublicIds(
    previousConfig,
    session.user.id
  );
  if (previousIds.length > 0) {
    const nextIds = new Set(
      extractOwnedBrochureCloudinaryPublicIds(
        brochureData.config,
        session.user.id
      )
    );
    const removedIds = previousIds.filter((id) => !nextIds.has(id));

    if (removedIds.length > 0) {
      const remainingBrochures = await db
        .select({
          ownerId: projectBrochures.ownerId,
          config: projectBrochures.config,
        })
        .from(projectBrochures)
        .where(eq(projectBrochures.ownerId, session.user.id));

      const unusedIds = findUnusedBrochureCloudinaryPublicIds(
        new Map([[session.user.id, new Set(removedIds)]]),
        remainingBrochures
      );

      if (unusedIds.length > 0) {
        await Promise.allSettled(
          unusedIds.map((publicId) => deleteCloudinaryAsset(publicId))
        );
      }
    }
  }

  return NextResponse.json(
    { brochure: brochureData, brochureId: savedId },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}
