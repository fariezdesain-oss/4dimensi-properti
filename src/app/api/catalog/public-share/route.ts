import { inArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { projects, publicCatalogShares } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, zodErrorResponse } from "@/lib/api-utils";
import {
  ensureProjectSharesForCatalog,
  getUserCatalogShareDraft,
} from "@/lib/public-catalog";
import {
  normalizePublicCatalogLayoutId,
  upsertCatalogShareSchema,
} from "@/lib/public-catalog-layouts";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, must-revalidate",
  Vary: "Cookie",
} as const;

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const share = await getUserCatalogShareDraft(
    session.user.id,
    session.user.name ?? null
  );

  return NextResponse.json(
    {
      share,
      currentUserName: session.user.name ?? null,
    },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}

export async function PUT(request: Request) {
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
    .select({ id: projects.id })
    .from(projects)
    .where(inArray(projects.id, dedupedIds));

  const validSet = new Set(existingProjects.map((row) => row.id));
  const verifiedIds = dedupedIds.filter((id) => validSet.has(id));

  if (verifiedIds.length === 0) {
    return NextResponse.json(
      {
        error:
          "Perumahan yang dipilih tidak ditemukan. Pilih minimal 1 perumahan aktif terlebih dahulu.",
      },
      { status: 400 }
    );
  }

  const layoutId = normalizePublicCatalogLayoutId(parsed.data.layoutId);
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
        layoutId,
        selectedProjectIds: selectedProjectIdsJson,
        title,
        subtitle,
        salesName,
        whatsappNumber,
      })
      .onConflictDoUpdate({
        target: publicCatalogShares.ownerId,
        set: {
          layoutId,
          selectedProjectIds: selectedProjectIdsJson,
          title,
          subtitle,
          salesName,
          whatsappNumber,
          updatedAt: new Date(),
        },
      })
      .returning({
        id: publicCatalogShares.id,
        layoutId: publicCatalogShares.layoutId,
        selectedProjectIds: publicCatalogShares.selectedProjectIds,
        title: publicCatalogShares.title,
        subtitle: publicCatalogShares.subtitle,
        salesName: publicCatalogShares.salesName,
        whatsappNumber: publicCatalogShares.whatsappNumber,
      });

    // Pastikan setiap perumahan terpilih memiliki tautan detail publik milik akun sales ini.
    await ensureProjectSharesForCatalog({
      ownerId: session.user.id,
      projectIds: verifiedIds,
      salesName,
      whatsappNumber,
    });

    await logActivity({
      entityType: "public_catalog",
      entityId: saved.id,
      action: "update",
      actorId: session.user.id,
      summary: `Memperbarui tampilan publik katalog (${verifiedIds.length} perumahan, gaya ${layoutId}).`,
    });

    return NextResponse.json(
      {
        share: {
          catalogId: saved.id,
          layoutId: normalizePublicCatalogLayoutId(saved.layoutId),
          selectedProjectIds: Array.isArray(saved.selectedProjectIds)
            ? saved.selectedProjectIds
            : verifiedIds,
          title: saved.title ?? null,
          subtitle: saved.subtitle ?? null,
          salesName: saved.salesName ?? null,
          whatsappNumber: saved.whatsappNumber ?? null,
        },
        currentUserName: session.user.name ?? null,
      },
      { headers: PRIVATE_NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("[PUT /api/catalog/public-share] gagal menyimpan:", err);
    return NextResponse.json(
      {
        error:
          "Terjadi kesalahan saat menyimpan katalog publik. Silakan coba lagi.",
      },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
}
