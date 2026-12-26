import { and, eq, inArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { projectBrochures, projects, publicCatalogShares } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import {
  computeShareMissingAssets,
  ensureProjectSharesForCatalog,
  type UserCatalogShareItem,
} from "@/lib/public-catalog";
import {
  normalizePublicCatalogLayoutId,
  renameCatalogShareSchema,
  toggleCatalogBrochureSchema,
  toggleCatalogMapsSchema,
  upsertCatalogShareSchema,
} from "@/lib/public-catalog-layouts";
import { normalizePublicLayoutId } from "@/lib/public-project-layouts";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, must-revalidate",
  Vary: "Cookie",
} as const;

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const { id } = await context.params;
  const catalogId = validateUuid(id);
  if (!catalogId) {
    return NextResponse.json(
      { error: "ID tautan katalog publik tidak valid." },
      { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const rawBody =
    body.data && typeof body.data === "object" && !Array.isArray(body.data)
      ? (body.data as Record<string, unknown>)
      : null;

  const isRenameOnly =
    rawBody !== null &&
    "label" in rawBody &&
    !("selectedProjectIds" in rawBody) &&
    !("layoutId" in rawBody) &&
    !("detailLayoutId" in rawBody) &&
    !("hideMaps" in rawBody) &&
    !("showBrochure" in rawBody);

  const isToggleMapsOnly =
    rawBody !== null &&
    "hideMaps" in rawBody &&
    !("selectedProjectIds" in rawBody) &&
    !("layoutId" in rawBody) &&
    !("detailLayoutId" in rawBody) &&
    !("label" in rawBody) &&
    !("showBrochure" in rawBody);

  const isToggleBrochureOnly =
    rawBody !== null &&
    "showBrochure" in rawBody &&
    !("selectedProjectIds" in rawBody) &&
    !("layoutId" in rawBody) &&
    !("detailLayoutId" in rawBody) &&
    !("label" in rawBody) &&
    !("hideMaps" in rawBody);

  if (isRenameOnly) {
    const parsedRename = renameCatalogShareSchema.safeParse(rawBody);
    if (!parsedRename.success) {
      return zodErrorResponse(parsedRename.error);
    }

    const cleanLabel = parsedRename.data.label?.trim() || null;

    try {
      const [updated] = await db
        .update(publicCatalogShares)
        .set({
          label: cleanLabel,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(publicCatalogShares.id, catalogId),
            eq(publicCatalogShares.ownerId, session.user.id)
          )
        )
        .returning({
          id: publicCatalogShares.id,
          label: publicCatalogShares.label,
          updatedAt: publicCatalogShares.updatedAt,
        });

      if (!updated) {
        return NextResponse.json(
          { error: "Tautan katalog publik tidak ditemukan." },
          { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
        );
      }

      await logActivity({
        entityType: "public_catalog",
        entityId: updated.id,
        action: "update",
        actorId: session.user.id,
        summary: cleanLabel
          ? `Memberi nama tautan katalog publik "${cleanLabel}".`
          : "Menghapus nama catatan internal tautan katalog publik.",
      });

      return NextResponse.json(
        {
          ok: true,
          catalogId: updated.id,
          label: updated.label ?? null,
          updatedAt: updated.updatedAt.toISOString(),
        },
        { headers: PRIVATE_NO_STORE_HEADERS }
      );
    } catch (err) {
      console.error("[PATCH /api/catalog/public-share/[id] rename] gagal:", err);
      return NextResponse.json(
        {
          error:
            "Terjadi kesalahan saat menyimpan nama link katalog. Silakan coba lagi.",
        },
        { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }
  }

  if (isToggleMapsOnly) {
    const parsedToggle = toggleCatalogMapsSchema.safeParse(rawBody);
    if (!parsedToggle.success) {
      return zodErrorResponse(parsedToggle.error);
    }

    const nextHideMaps = parsedToggle.data.hideMaps;

    try {
      const [updated] = await db
        .update(publicCatalogShares)
        .set({
          hideMaps: nextHideMaps,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(publicCatalogShares.id, catalogId),
            eq(publicCatalogShares.ownerId, session.user.id)
          )
        )
        .returning({
          id: publicCatalogShares.id,
          label: publicCatalogShares.label,
          hideMaps: publicCatalogShares.hideMaps,
          updatedAt: publicCatalogShares.updatedAt,
        });

      if (!updated) {
        return NextResponse.json(
          { error: "Tautan katalog publik tidak ditemukan." },
          { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
        );
      }

      const displayName = updated.label?.trim() || "";
      await logActivity({
        entityType: "public_catalog",
        entityId: updated.id,
        action: "update",
        actorId: session.user.id,
        summary: `${nextHideMaps ? "Mengunci" : "Membuka"} akses Google Maps pada tautan katalog publik${displayName ? ` "${displayName}"` : ""}.`,
      });

      return NextResponse.json(
        {
          ok: true,
          catalogId: updated.id,
          hideMaps: updated.hideMaps !== false,
          updatedAt: updated.updatedAt.toISOString(),
        },
        { headers: PRIVATE_NO_STORE_HEADERS }
      );
    } catch (err) {
      console.error("[PATCH /api/catalog/public-share/[id] toggle-maps] gagal:", err);
      return NextResponse.json(
        {
          error:
            "Terjadi kesalahan saat mengubah status Google Maps katalog. Silakan coba lagi.",
        },
        { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }
  }

  if (isToggleBrochureOnly) {
    const parsedToggle = toggleCatalogBrochureSchema.safeParse(rawBody);
    if (!parsedToggle.success) {
      return zodErrorResponse(parsedToggle.error);
    }

    const nextShowBrochure = parsedToggle.data.showBrochure;

    try {
      const [updated] = await db
        .update(publicCatalogShares)
        .set({
          showBrochure: nextShowBrochure,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(publicCatalogShares.id, catalogId),
            eq(publicCatalogShares.ownerId, session.user.id)
          )
        )
        .returning({
          id: publicCatalogShares.id,
          label: publicCatalogShares.label,
          showBrochure: publicCatalogShares.showBrochure,
          updatedAt: publicCatalogShares.updatedAt,
        });

      if (!updated) {
        return NextResponse.json(
          { error: "Tautan katalog publik tidak ditemukan." },
          { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
        );
      }

      const displayName = updated.label?.trim() || "";
      await logActivity({
        entityType: "public_catalog",
        entityId: updated.id,
        action: "update",
        actorId: session.user.id,
        summary: `${nextShowBrochure ? "Mengaktifkan" : "Menonaktifkan"} fitur brosur pada tautan katalog publik${displayName ? ` "${displayName}"` : ""}.`,
      });

      return NextResponse.json(
        {
          ok: true,
          catalogId: updated.id,
          showBrochure: Boolean(updated.showBrochure),
          updatedAt: updated.updatedAt.toISOString(),
        },
        { headers: PRIVATE_NO_STORE_HEADERS }
      );
    } catch (err) {
      console.error("[PATCH /api/catalog/public-share/[id] toggle-brochure] gagal:", err);
      return NextResponse.json(
        {
          error:
            "Terjadi kesalahan saat mengubah status brosur katalog. Silakan coba lagi.",
        },
        { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }
  }

  const parsed = upsertCatalogShareSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const dedupedIds: string[] = [];
  const seen = new Set<string>();
  for (const pid of parsed.data.selectedProjectIds) {
    if (!seen.has(pid)) {
      seen.add(pid);
      dedupedIds.push(pid);
    }
  }

  const existingProjects = await db
    .select({
      id: projects.id,
      name: projects.name,
      mapsUrl: projects.mapsUrl,
    })
    .from(projects)
    .where(inArray(projects.id, dedupedIds));

  const projectInfoById = new Map(
    existingProjects.map((row) => [
      row.id,
      { name: row.name, mapsUrl: row.mapsUrl ?? null },
    ])
  );
  const verifiedIds = dedupedIds.filter((pid) => projectInfoById.has(pid));

  if (verifiedIds.length === 0) {
    return NextResponse.json(
      {
        error:
          "Perumahan yang dipilih tidak ditemukan. Pilih minimal 1 perumahan terlebih dahulu.",
      },
      { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  const layoutId = normalizePublicCatalogLayoutId(parsed.data.layoutId);
  const detailLayoutId = normalizePublicLayoutId(parsed.data.detailLayoutId);
  const hideMaps = parsed.data.hideMaps !== false;
  const showBrochure = parsed.data.showBrochure === true;
  const label = parsed.data.label?.trim() || null;
  const title = parsed.data.title?.trim() || null;
  const subtitle = parsed.data.subtitle?.trim() || null;
  const salesName =
    parsed.data.salesName?.trim() || session.user.name?.trim() || null;
  const whatsappNumber = parsed.data.whatsappNumber?.trim() || null;
  const selectedProjectIdsJson = sql`${JSON.stringify(verifiedIds)}::jsonb`;

  try {
    const [updated] = await db
      .update(publicCatalogShares)
      .set({
        label,
        layoutId,
        detailLayoutId,
        hideMaps,
        showBrochure,
        selectedProjectIds: selectedProjectIdsJson,
        title,
        subtitle,
        salesName,
        whatsappNumber,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(publicCatalogShares.id, catalogId),
          eq(publicCatalogShares.ownerId, session.user.id)
        )
      )
      .returning({
        id: publicCatalogShares.id,
        label: publicCatalogShares.label,
        layoutId: publicCatalogShares.layoutId,
        detailLayoutId: publicCatalogShares.detailLayoutId,
        hideMaps: publicCatalogShares.hideMaps,
        showBrochure: publicCatalogShares.showBrochure,
        selectedProjectIds: publicCatalogShares.selectedProjectIds,
        title: publicCatalogShares.title,
        subtitle: publicCatalogShares.subtitle,
        salesName: publicCatalogShares.salesName,
        whatsappNumber: publicCatalogShares.whatsappNumber,
        createdAt: publicCatalogShares.createdAt,
        updatedAt: publicCatalogShares.updatedAt,
      });

    if (!updated) {
      return NextResponse.json(
        { error: "Tautan katalog publik tidak ditemukan." },
        { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    await ensureProjectSharesForCatalog({
      ownerId: session.user.id,
      projectIds: verifiedIds,
      salesName,
      whatsappNumber,
    });

    await logActivity({
      entityType: "public_catalog",
      entityId: updated.id,
      action: "update",
      actorId: session.user.id,
      summary: `Memperbarui tautan katalog publik${label ? ` "${label}"` : ""} (${verifiedIds.length} perumahan, katalog ${layoutId}, detail ${detailLayoutId}, maps ${hideMaps ? "terkunci" : "terbuka"}, brosur ${showBrochure ? "aktif" : "nonaktif"}).`,
    });

    const brochureRows = await db
      .select({ projectId: projectBrochures.projectId })
      .from(projectBrochures)
      .where(
        and(
          eq(projectBrochures.ownerId, session.user.id),
          inArray(projectBrochures.projectId, verifiedIds)
        )
      );
    const brochureProjectIds = new Set(brochureRows.map((row) => row.projectId));

    const finalIds = Array.isArray(updated.selectedProjectIds)
      ? updated.selectedProjectIds
      : verifiedIds;
    const { missingMapsProjects, missingBrochureProjects } =
      computeShareMissingAssets(finalIds, projectInfoById, brochureProjectIds);

    const item: UserCatalogShareItem = {
      catalogId: updated.id,
      label: updated.label ?? null,
      layoutId: normalizePublicCatalogLayoutId(updated.layoutId),
      detailLayoutId: updated.detailLayoutId
        ? normalizePublicLayoutId(updated.detailLayoutId)
        : null,
      hideMaps: updated.hideMaps !== false,
      showBrochure: Boolean(updated.showBrochure),
      selectedProjectIds: finalIds,
      selectedProjectNames: finalIds
        .map((pid) => projectInfoById.get(pid)?.name)
        .filter((name): name is string => Boolean(name)),
      missingMapsProjects,
      missingBrochureProjects,
      title: updated.title ?? null,
      subtitle: updated.subtitle ?? null,
      salesName: updated.salesName ?? null,
      whatsappNumber: updated.whatsappNumber ?? null,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };

    return NextResponse.json(
      { share: item, currentUserName: session.user.name ?? null },
      { headers: PRIVATE_NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("[PATCH /api/catalog/public-share/[id]] gagal:", err);
    return NextResponse.json(
      {
        error:
          "Terjadi kesalahan saat memperbarui tautan katalog publik. Silakan coba lagi.",
      },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const { id } = await context.params;
  const catalogId = validateUuid(id);
  if (!catalogId) {
    return NextResponse.json(
      { error: "ID tautan katalog publik tidak valid." },
      { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  try {
    const [deleted] = await db
      .delete(publicCatalogShares)
      .where(
        and(
          eq(publicCatalogShares.id, catalogId),
          eq(publicCatalogShares.ownerId, session.user.id)
        )
      )
      .returning({
        id: publicCatalogShares.id,
        label: publicCatalogShares.label,
        title: publicCatalogShares.title,
      });

    if (!deleted) {
      return NextResponse.json(
        { error: "Tautan katalog publik tidak ditemukan." },
        { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const displayName = deleted.label?.trim() || deleted.title?.trim() || "";
    await logActivity({
      entityType: "public_catalog",
      entityId: deleted.id,
      action: "delete",
      actorId: session.user.id,
      summary: `Menghapus tautan katalog publik${displayName ? ` "${displayName}"` : ""}.`,
    });

    return NextResponse.json(
      { ok: true, deletedId: deleted.id },
      { headers: PRIVATE_NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("[DELETE /api/catalog/public-share/[id]] gagal:", err);
    return NextResponse.json(
      {
        error:
          "Terjadi kesalahan saat menghapus tautan katalog publik. Silakan coba lagi.",
      },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
}
