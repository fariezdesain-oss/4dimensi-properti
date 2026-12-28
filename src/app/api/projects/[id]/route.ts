import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  developers,
  paymentOptions,
  photos,
  projectBrochures,
  projectUnitAssets,
  projects,
  publicCatalogShares,
  unitListings,
  user,
} from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import {
  extractOwnedBrochureCloudinaryPublicIds,
  findUnusedBrochureCloudinaryPublicIds,
} from "@/lib/brochure/cloudinary-assets";
import {
  deleteCloudinaryAsset,
  isSafeProjectAssetPublicId,
} from "@/lib/cloudinary";
import { deleteUnreferencedProjectCloudinaryAssets } from "@/lib/cloudinary-discard";
import {
  getHighResUrl,
  getOriginalCrispUrl,
  getThumbnailUrl,
} from "@/lib/cloudinary-urls";
import { clearMcpReadCache } from "@/lib/mcp-cache";
import { createAndPushNotifications } from "@/lib/notifications";
import {
  getAllowedPaymentMethods,
  normalizePropertyType,
  supportsSiteplan,
} from "@/lib/property-type";
import { requireApiSession } from "@/lib/session";
import { loadUnitAssetsMapForProject } from "@/lib/unit-assets-db";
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
      hideMaps: projects.hideMaps,
      propertyType: projects.propertyType,
      housingType: projects.housingType,
      status: projects.status,
      description: projects.description,
      paymentNotes: projects.paymentNotes,
      coverPhotoId: projects.coverPhotoId,
      siteplanUrl: projects.siteplanUrl,
      siteplanPublicId: projects.siteplanPublicId,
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

  const [units, payments, projectPhotos, unitAssetsMap] = await Promise.all([
    db
      .select()
      .from(unitListings)
      .where(eq(unitListings.projectId, projectId))
      .orderBy(
        asc(unitListings.blockName),
        asc(unitListings.unitCode),
        asc(unitListings.typeName),
        asc(unitListings.createdAt)
      ),
    db
      .select()
      .from(paymentOptions)
      .where(eq(paymentOptions.projectId, projectId)),
    db
      .select()
      .from(photos)
      .where(eq(photos.projectId, projectId))
      .orderBy(asc(photos.sortOrder)),
    loadUnitAssetsMapForProject(projectId),
  ]);

  const coverPhoto =
    (row.coverPhotoId
      ? projectPhotos.find((p) => p.id === row.coverPhotoId)
      : null) ??
    projectPhotos.find((p) => p.isCover) ??
    projectPhotos[0] ??
    null;

  const unitPhotoMap = new Map<string, string>();
  const unitFullPhotoMap = new Map<string, string>();
  for (const photo of projectPhotos) {
    if (photo.unitListingId && !unitPhotoMap.has(photo.unitListingId)) {
      unitPhotoMap.set(photo.unitListingId, getThumbnailUrl(photo.url));
      unitFullPhotoMap.set(photo.unitListingId, getHighResUrl(photo.url));
    }
  }

  return NextResponse.json({
    project: {
      ...row,
      propertyType: normalizePropertyType(row.propertyType),
      paymentNotes:
        row.paymentNotes?.trim() ||
        payments.find((p) => typeof p.notes === "string" && p.notes.trim())
          ?.notes ||
        null,
      coverUrl: coverPhoto ? getHighResUrl(coverPhoto.url) : null,
      coverFullUrl: coverPhoto ? getHighResUrl(coverPhoto.url) : null,
      siteplanUrl: row.siteplanUrl ? getOriginalCrispUrl(row.siteplanUrl) : null,
      siteplanThumbnailUrl: row.siteplanUrl
        ? getThumbnailUrl(row.siteplanUrl)
        : null,
      units: units.map((u) => {
        const assets = unitAssetsMap.get(u.id);
        const unitPhotos = assets?.unitPhotos ?? [];
        const floorPlans = assets?.floorPlans ?? [];
        return {
          ...u,
          price: u.price !== null ? Number(u.price) : null,
          photoUrl: unitPhotos[0]?.thumbnailUrl ?? unitPhotoMap.get(u.id) ?? null,
          photoFullUrl:
            unitPhotos[0]?.fullUrl ?? unitFullPhotoMap.get(u.id) ?? null,
          unitPhotos,
          floorPlans,
        };
      }),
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

  if (
    parsed.data.siteplan?.cloudinaryPublicId &&
    !isSafeProjectAssetPublicId(parsed.data.siteplan.cloudinaryPublicId)
  ) {
    return NextResponse.json(
      { error: "ID aset siteplan tidak diizinkan untuk perumahan." },
      { status: 400 }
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

  const incomingSiteplan = parsed.data.siteplan;
  const shouldRemoveSiteplan = Boolean(parsed.data.removeSiteplan);

  const txResult = await db.transaction(async (tx) => {
    if (typeof tx.execute === "function") {
      await tx.execute(
        sql`SELECT id FROM projects WHERE id = ${projectId} FOR UPDATE`
      );
    }

    const [existing] = await tx
      .select()
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);

    if (!existing) {
      return null;
    }

    const lockedPropertyType = normalizePropertyType(existing.propertyType);
    if (
      parsed.data.propertyType !== undefined &&
      normalizePropertyType(parsed.data.propertyType) !== lockedPropertyType
    ) {
      return {
        errorStatus: 400 as const,
        errorMessage: "Kategori properti tidak dapat diubah setelah dibuat.",
      };
    }

    const allowSiteplan = supportsSiteplan(lockedPropertyType);
    const allowedPaymentMethods = getAllowedPaymentMethods(lockedPropertyType);

    let nextSiteplanUrl = existing.siteplanUrl;
    let nextSiteplanPublicId = existing.siteplanPublicId;
    let oldSiteplanToDelete: string | null = null;

    if (allowSiteplan) {
      if (incomingSiteplan) {
        nextSiteplanUrl = incomingSiteplan.url;
        nextSiteplanPublicId = incomingSiteplan.cloudinaryPublicId;
        if (
          existing.siteplanPublicId &&
          existing.siteplanPublicId !== incomingSiteplan.cloudinaryPublicId
        ) {
          oldSiteplanToDelete = existing.siteplanPublicId;
        }
      } else if (shouldRemoveSiteplan || incomingSiteplan === null) {
        if (existing.siteplanPublicId) {
          oldSiteplanToDelete = existing.siteplanPublicId;
        }
        nextSiteplanUrl = null;
        nextSiteplanPublicId = null;
      }
    }

    const updateSet: Partial<typeof projects.$inferInsert> = {
      updatedBy: session.user.id,
      updatedAt: new Date(),
    };
    if (parsed.data.name !== undefined) updateSet.name = parsed.data.name;
    if (parsed.data.developerId !== undefined) {
      updateSet.developerId = parsed.data.developerId;
    }
    if (parsed.data.area !== undefined) updateSet.area = parsed.data.area;
    if (parsed.data.address !== undefined) {
      updateSet.address = parsed.data.address;
    }
    if (parsed.data.mapsUrl !== undefined) {
      updateSet.mapsUrl = parsed.data.mapsUrl;
    }
    if (parsed.data.hideMaps !== undefined) {
      updateSet.hideMaps = parsed.data.hideMaps;
    }
    if (lockedPropertyType === "perumahan") {
      if (parsed.data.housingType !== undefined) {
        updateSet.housingType = parsed.data.housingType;
      }
    } else {
      updateSet.housingType = "komersil";
    }
    if (parsed.data.status !== undefined) updateSet.status = parsed.data.status;
    if (parsed.data.description !== undefined) {
      updateSet.description = parsed.data.description;
    }
    if (parsed.data.paymentNotes !== undefined) {
      updateSet.paymentNotes = parsed.data.paymentNotes?.trim() || null;
    }
    if (
      allowSiteplan &&
      (incomingSiteplan !== undefined ||
        shouldRemoveSiteplan ||
        incomingSiteplan === null)
    ) {
      updateSet.siteplanUrl = nextSiteplanUrl;
      updateSet.siteplanPublicId = nextSiteplanPublicId;
      updateSet.siteplanWatermarked = incomingSiteplan
        ? Boolean(incomingSiteplan.isWatermarked)
        : false;
    }

    const [row] = await tx
      .update(projects)
      .set(updateSet)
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

      const prevByMethod = new Map(
        existingPayments.map((p) => [
          p.method,
          {
            downPayment: p.downPayment,
            tenorMonths: p.tenorMonths,
            installmentEstimate: p.installmentEstimate,
          },
        ])
      );

      const methodsToSave = (
        parsed.data.paymentMethods !== undefined
          ? Array.from(new Set(parsed.data.paymentMethods))
          : Array.from(new Set(existingPayments.map((p) => p.method)))
      ).filter((method) => allowedPaymentMethods.includes(method));
      const notesToSave =
        parsed.data.paymentNotes !== undefined
          ? parsed.data.paymentNotes?.trim() || null
          : existing.paymentNotes?.trim() ||
            existingPayments.find((p) => p.notes?.trim())?.notes ||
            null;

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
          methodsToSave.map((method, idx) => {
            const preserved = prevByMethod.get(method);
            return {
              projectId,
              unitListingId: null,
              method,
              downPayment: preserved?.downPayment ?? null,
              tenorMonths: preserved?.tenorMonths ?? null,
              installmentEstimate: preserved?.installmentEstimate ?? null,
              notes: idx === 0 ? notesToSave : null,
            };
          })
        );
      }
    }

    await logActivity(
      {
        entityType: "project",
        entityId: row.id,
        action: "update",
        actorId: session.user.id,
        summary: `Memperbarui data properti "${row.name}"`,
      },
      tx
    );

    return { row, oldSiteplanToDelete };
  });

  if (!txResult) {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404 }
    );
  }
  if ("errorStatus" in txResult) {
    return NextResponse.json(
      { error: txResult.errorMessage },
      { status: txResult.errorStatus }
    );
  }

  const { row: updated, oldSiteplanToDelete } = txResult;

  if (oldSiteplanToDelete) {
    await deleteUnreferencedProjectCloudinaryAssets([oldSiteplanToDelete], {
      excludePublicIds: updated.siteplanPublicId
        ? [updated.siteplanPublicId]
        : undefined,
    });
  }

  clearMcpReadCache();
  await createAndPushNotifications([
    {
      type: "project_update",
      projectId: updated.id,
      unitListingId: null,
      actorId: session.user.id,
      projectName: updated.name,
      message: `${session.user.name || session.user.email || "Sales"} memperbarui data properti ${updated.name}.`,
    },
  ]);
  return NextResponse.json({
    project: {
      ...updated,
      siteplanUrl: updated.siteplanUrl
        ? getOriginalCrispUrl(updated.siteplanUrl)
        : null,
      siteplanThumbnailUrl: updated.siteplanUrl
        ? getThumbnailUrl(updated.siteplanUrl)
        : null,
    },
  });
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
    const [projectPhotoRows, unitAssetRows, brochureRows] = await Promise.all([
      tx
        .select({ cloudinaryPublicId: photos.cloudinaryPublicId })
        .from(photos)
        .where(eq(photos.projectId, projectId)),
      tx
        .select({ cloudinaryPublicId: projectUnitAssets.cloudinaryPublicId })
        .from(projectUnitAssets)
        .where(eq(projectUnitAssets.projectId, projectId)),
      tx
        .select({
          ownerId: projectBrochures.ownerId,
          config: projectBrochures.config,
        })
        .from(projectBrochures)
        .where(eq(projectBrochures.projectId, projectId)),
    ]);

    const deletedRows = await tx
      .delete(projects)
      .where(eq(projects.id, projectId))
      .returning({ id: projects.id });
    if (Array.isArray(deletedRows) && deletedRows.length === 0) {
      return null;
    }
    await tx
      .update(publicCatalogShares)
      .set({
        selectedProjectIds: sql`${publicCatalogShares.selectedProjectIds} - ${projectId}::text`,
        updatedAt: new Date(),
      })
      .where(
        sql`${publicCatalogShares.selectedProjectIds} @> ${JSON.stringify([projectId])}::jsonb`
      );
    await logActivity(
      {
        entityType: "project",
        entityId: projectId,
        action: "delete",
        actorId: session.user.id,
        summary: `Menghapus properti "${existing.name}"`,
      },
      tx
    );

    const candidateMediaSet = new Set<string>();
    for (const row of projectPhotoRows) {
      if (row.cloudinaryPublicId) candidateMediaSet.add(row.cloudinaryPublicId);
    }
    for (const row of unitAssetRows) {
      if (row.cloudinaryPublicId) candidateMediaSet.add(row.cloudinaryPublicId);
    }
    if (existing.siteplanPublicId) {
      candidateMediaSet.add(existing.siteplanPublicId);
    }

    return {
      candidateMediaIds: Array.from(candidateMediaSet),
      brochureRows,
    };
  });

  if (!deleted) {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404 }
    );
  }

  const idsToDelete = new Set<string>();

  if (deleted.candidateMediaIds.length > 0) {
    const [remainingPhotos, remainingUnitAssets, remainingSiteplans] =
      await Promise.all([
        db
          .select({ cloudinaryPublicId: photos.cloudinaryPublicId })
          .from(photos)
          .where(inArray(photos.cloudinaryPublicId, deleted.candidateMediaIds)),
        db
          .select({ cloudinaryPublicId: projectUnitAssets.cloudinaryPublicId })
          .from(projectUnitAssets)
          .where(
            inArray(
              projectUnitAssets.cloudinaryPublicId,
              deleted.candidateMediaIds
            )
          ),
        db
          .select({ cloudinaryPublicId: projects.siteplanPublicId })
          .from(projects)
          .where(inArray(projects.siteplanPublicId, deleted.candidateMediaIds)),
      ]);

    const stillReferenced = new Set<string>();
    for (const row of remainingPhotos) {
      stillReferenced.add(row.cloudinaryPublicId);
    }
    for (const row of remainingUnitAssets) {
      stillReferenced.add(row.cloudinaryPublicId);
    }
    for (const row of remainingSiteplans) {
      if (row.cloudinaryPublicId) {
        stillReferenced.add(row.cloudinaryPublicId);
      }
    }

    for (const publicId of deleted.candidateMediaIds) {
      if (!stillReferenced.has(publicId) && isSafeProjectAssetPublicId(publicId)) {
        idsToDelete.add(publicId);
      }
    }
  }

  const candidatesByOwner = new Map<string, Set<string>>();
  for (const row of deleted.brochureRows) {
    const ownedIds = extractOwnedBrochureCloudinaryPublicIds(
      row.config,
      row.ownerId
    );
    if (ownedIds.length === 0) continue;

    let set = candidatesByOwner.get(row.ownerId);
    if (!set) {
      set = new Set<string>();
      candidatesByOwner.set(row.ownerId, set);
    }
    for (const publicId of ownedIds) {
      set.add(publicId);
    }
  }

  if (candidatesByOwner.size > 0) {
    const remainingBrochures = await db
      .select({
        ownerId: projectBrochures.ownerId,
        config: projectBrochures.config,
      })
      .from(projectBrochures)
      .where(
        inArray(projectBrochures.ownerId, Array.from(candidatesByOwner.keys()))
      );

    const unusedBrochureIds = findUnusedBrochureCloudinaryPublicIds(
      candidatesByOwner,
      remainingBrochures
    );
    for (const publicId of unusedBrochureIds) {
      idsToDelete.add(publicId);
    }
  }

  if (idsToDelete.size > 0) {
    await Promise.allSettled(
      Array.from(idsToDelete).map((publicId) => deleteCloudinaryAsset(publicId))
    );
  }

  clearMcpReadCache();
  await createAndPushNotifications([
    {
      type: "project_delete",
      projectId: null,
      unitListingId: null,
      actorId: session.user.id,
      projectName: existing.name,
      message: `${session.user.name || session.user.email || "Sales"} menghapus properti ${existing.name}.`,
    },
  ]);
  return NextResponse.json({ ok: true });
}

