import { and, eq, inArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { projectBrochures, projects, publicCatalogShares } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, zodErrorResponse } from "@/lib/api-utils";
import {
  computeShareMissingAssets,
  ensureProjectSharesForCatalog,
  listUserCatalogShares,
  type UserCatalogShareItem,
} from "@/lib/public-catalog";
import {
  normalizePublicCatalogLayoutId,
  upsertCatalogShareSchema,
} from "@/lib/public-catalog-layouts";
import { normalizePublicLayoutId } from "@/lib/public-project-layouts";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, must-revalidate",
  Vary: "Cookie",
} as const;

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const { shares, projectReadiness, defaults } = await listUserCatalogShares(
    session.user.id,
    session.user.name ?? null
  );

  return NextResponse.json(
    {
      shares,
      projectReadiness,
      defaults,
      currentUserName: session.user.name ?? null,
    },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = upsertCatalogShareSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const dedupedIds: string[] = [];
  const seen = new Set<string>();
  for (const id of parsed.data.selectedProjectIds) {
    if (!seen.has(id)) {
      seen.add(id);
      dedupedIds.push(id);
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
  const verifiedIds = dedupedIds.filter((id) => projectInfoById.has(id));

  if (verifiedIds.length === 0) {
    return NextResponse.json(
      {
        error:
          "Perumahan yang dipilih tidak ditemukan. Pilih minimal 1 perumahan terlebih dahulu.",
      },
      { status: 400 }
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
    const [saved] = await db
      .insert(publicCatalogShares)
      .values({
        ownerId: session.user.id,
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
      })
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

    await ensureProjectSharesForCatalog({
      ownerId: session.user.id,
      projectIds: verifiedIds,
      salesName,
      whatsappNumber,
    });

    await logActivity({
      entityType: "public_catalog",
      entityId: saved.id,
      action: "create",
      actorId: session.user.id,
      summary: `Membuat tautan katalog publik baru${label ? ` "${label}"` : ""} (${verifiedIds.length} perumahan, katalog ${layoutId}, detail ${detailLayoutId}, maps ${hideMaps ? "terkunci" : "terbuka"}, brosur ${showBrochure ? "aktif" : "nonaktif"}).`,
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

    const finalIds = Array.isArray(saved.selectedProjectIds)
      ? saved.selectedProjectIds
      : verifiedIds;
    const { missingMapsProjects, missingBrochureProjects } =
      computeShareMissingAssets(finalIds, projectInfoById, brochureProjectIds);

    const item: UserCatalogShareItem = {
      catalogId: saved.id,
      label: saved.label ?? null,
      layoutId: normalizePublicCatalogLayoutId(saved.layoutId),
      detailLayoutId: saved.detailLayoutId
        ? normalizePublicLayoutId(saved.detailLayoutId)
        : null,
      hideMaps: saved.hideMaps !== false,
      showBrochure: Boolean(saved.showBrochure),
      selectedProjectIds: finalIds,
      selectedProjectNames: finalIds
        .map((id) => projectInfoById.get(id)?.name)
        .filter((name): name is string => Boolean(name)),
      missingMapsProjects,
      missingBrochureProjects,
      title: saved.title ?? null,
      subtitle: saved.subtitle ?? null,
      salesName: saved.salesName ?? null,
      whatsappNumber: saved.whatsappNumber ?? null,
      createdAt: saved.createdAt.toISOString(),
      updatedAt: saved.updatedAt.toISOString(),
    };

    return NextResponse.json(
      {
        share: item,
        currentUserName: session.user.name ?? null,
      },
      { status: 201, headers: PRIVATE_NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("[POST /api/catalog/public-share] gagal menyimpan:", err);
    return NextResponse.json(
      {
        error:
          "Terjadi kesalahan saat membuat tautan katalog publik. Silakan coba lagi.",
      },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
}
