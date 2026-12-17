import { and, asc, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  developers,
  paymentOptions,
  photos,
  projects,
  unitListings,
  user,
} from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import { deleteCloudinaryAsset } from "@/lib/cloudinary";
import { getHighResUrl, getThumbnailUrl } from "@/lib/cloudinary-urls";
import { clearMcpReadCache } from "@/lib/mcp-cache";
import { requireApiSession } from "@/lib/session";
import { updateProjectSchema } from "@/lib/validators";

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

  const [row] = await db
    .select({
      id: projects.id,
      name: projects.name,
      developerId: projects.developerId,
      developerName: developers.name,
      area: projects.area,
      address: projects.address,
      mapsUrl: projects.mapsUrl,
      housingType: projects.housingType,
      status: projects.status,
      description: projects.description,
      coverPhotoId: projects.coverPhotoId,
      updatedAt: projects.updatedAt,
      updatedByName: user.name,
    })
    .from(projects)
    .leftJoin(developers, eq(projects.developerId, developers.id))
    .leftJoin(user, eq(projects.updatedBy, user.id))
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!row) {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404 }
    );
  }

  const [units, payments, projectPhotos] = await Promise.all([
    db
      .select()
      .from(unitListings)
      .where(eq(unitListings.projectId, projectId))
      .orderBy(asc(unitListings.blockName), asc(unitListings.typeName)),
    db
      .select()
      .from(paymentOptions)
      .where(eq(paymentOptions.projectId, projectId)),
    db
      .select()
      .from(photos)
      .where(eq(photos.projectId, projectId))
      .orderBy(asc(photos.sortOrder)),
  ]);

  const coverPhoto =
    (row.coverPhotoId
      ? projectPhotos.find((p) => p.id === row.coverPhotoId)
      : null) ??
    projectPhotos.find((p) => p.isCover) ??
    projectPhotos[0] ??
    null;

  const unitPhotoMap = new Map<string, string>();
  for (const photo of projectPhotos) {
    if (photo.unitListingId && !unitPhotoMap.has(photo.unitListingId)) {
      unitPhotoMap.set(photo.unitListingId, getThumbnailUrl(photo.url));
    }
  }

  return NextResponse.json({
    project: {
      ...row,
      coverUrl: coverPhoto ? getHighResUrl(coverPhoto.url) : null,
      coverFullUrl: coverPhoto ? getHighResUrl(coverPhoto.url) : null,
      units: units.map((u) => ({
        ...u,
        price: u.price !== null ? Number(u.price) : null,
        photoUrl: unitPhotoMap.get(u.id) ?? null,
      })),
      payments: payments.map((pay) => ({
        ...pay,
        downPayment:
          pay.downPayment !== null ? Number(pay.downPayment) : null,
        installmentEstimate:
          pay.installmentEstimate !== null
            ? Number(pay.installmentEstimate)
            : null,
      })),
      photos: projectPhotos.map((p) => ({
        ...p,
        thumbnailUrl: getThumbnailUrl(p.url),
        fullUrl: getHighResUrl(p.url),
      })),
    },
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse) return errorResponse;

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

  const parsed = updateProjectSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const [existing] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!existing) {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404 }
    );
  }

  if (parsed.data.developerId) {
    const [dev] = await db
      .select({ id: developers.id })
      .from(developers)
      .where(eq(developers.id, parsed.data.developerId))
      .limit(1);
    if (!dev) {
      return NextResponse.json(
        { error: "Developer yang dipilih tidak ditemukan." },
        { status: 404 }
      );
    }
  }

  const updated = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(projects)
      .set({
        name: parsed.data.name ?? existing.name,
        developerId:
          parsed.data.developerId !== undefined
            ? parsed.data.developerId
            : existing.developerId,
        area: parsed.data.area ?? existing.area,
        address:
          parsed.data.address !== undefined
            ? parsed.data.address
            : existing.address,
        mapsUrl:
          parsed.data.mapsUrl !== undefined
            ? parsed.data.mapsUrl
            : existing.mapsUrl,
        housingType: parsed.data.housingType ?? existing.housingType,
        status: parsed.data.status ?? existing.status,
        description:
          parsed.data.description !== undefined
            ? parsed.data.description
            : existing.description,
        updatedBy: session.user.id,
      })
      .where(eq(projects.id, projectId))
      .returning();

    if (
      parsed.data.paymentMethods !== undefined ||
      parsed.data.paymentNotes !== undefined
    ) {
      const existingPayments = await tx
        .select()
        .from(paymentOptions)
        .where(
          and(
            eq(paymentOptions.projectId, projectId),
            isNull(paymentOptions.unitListingId)
          )
        );

      const methodsToSave =
        parsed.data.paymentMethods !== undefined
          ? Array.from(new Set(parsed.data.paymentMethods))
          : Array.from(new Set(existingPayments.map((p) => p.method)));
      const notesToSave =
        parsed.data.paymentNotes !== undefined
          ? parsed.data.paymentNotes
          : (existingPayments.find((p) => p.notes)?.notes ?? null);

      await tx
        .delete(paymentOptions)
        .where(
          and(
            eq(paymentOptions.projectId, projectId),
            isNull(paymentOptions.unitListingId)
          )
        );

      if (methodsToSave.length > 0) {
        await tx.insert(paymentOptions).values(
          methodsToSave.map((method, idx) => ({
            projectId,
            unitListingId: null,
            method,
            downPayment: null,
            tenorMonths: null,
            installmentEstimate: null,
            notes: idx === 0 ? notesToSave : null,
          }))
        );
      }
    }

    await logActivity(
      {
        entityType: "project",
        entityId: row.id,
        action: "update",
        actorId: session.user.id,
        summary: `Memperbarui data perumahan "${row.name}"`,
      },
      tx
    );

    return row;
  });

  clearMcpReadCache();
  return NextResponse.json({ project: updated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const projectId = validateUuid(id);
  if (!projectId) {
    return NextResponse.json(
      { error: "ID perumahan tidak valid." },
      { status: 400 }
    );
  }

  const [existing] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!existing) {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404 }
    );
  }

  const deleted = await db.transaction(async (tx) => {
    const projectPhotoRows = await tx
      .select({ cloudinaryPublicId: photos.cloudinaryPublicId })
      .from(photos)
      .where(eq(photos.projectId, projectId));

    await tx.delete(projects).where(eq(projects.id, projectId));
    await logActivity(
      {
        entityType: "project",
        entityId: projectId,
        action: "delete",
        actorId: session.user.id,
        summary: `Menghapus perumahan "${existing.name}"`,
      },
      tx
    );

    return projectPhotoRows.map((p) => p.cloudinaryPublicId);
  });

  if (deleted.length > 0) {
    await Promise.allSettled(
      deleted.map((publicId) => deleteCloudinaryAsset(publicId))
    );
  }

  clearMcpReadCache();
  return NextResponse.json({ ok: true });
}

