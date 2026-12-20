import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { projectBrochures, projects, publicProjectShares } from "@/db/schema";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import { getUserProjectShareDraft } from "@/lib/public-project";
import {
  DEFAULT_PUBLIC_LAYOUT_ID,
  normalizePublicLayoutId,
  PUBLIC_PROJECT_LAYOUT_IDS,
} from "@/lib/public-project-layouts";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, must-revalidate",
  Vary: "Cookie",
} as const;

const upsertShareSchema = z.object({
  layoutId: z.enum(PUBLIC_PROJECT_LAYOUT_IDS).optional(),
  salesName: z
    .string()
    .trim()
    .max(120, "Nama sales maksimal 120 karakter.")
    .nullable()
    .optional(),
  whatsappNumber: z
    .string()
    .trim()
    .max(40, "Nomor WhatsApp maksimal 40 karakter.")
    .nullable()
    .optional(),
  hideMaps: z.boolean().nullable().optional(),
});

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

  const result = await getUserProjectShareDraft(
    projectId,
    session.user.id,
    session.user.name ?? null
  );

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

  return NextResponse.json(
    {
      share: result.share,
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

  const parsed = upsertShareSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const [existingProject] = await db
    .select({ id: projects.id, hideMaps: projects.hideMaps })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!existingProject) {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404 }
    );
  }

  const [[existingShare], [brochureRow]] = await Promise.all([
    db
      .select({
        layoutId: publicProjectShares.layoutId,
        salesName: publicProjectShares.salesName,
        whatsappNumber: publicProjectShares.whatsappNumber,
        hideMaps: publicProjectShares.hideMaps,
      })
      .from(publicProjectShares)
      .where(
        and(
          eq(publicProjectShares.projectId, projectId),
          eq(publicProjectShares.ownerId, session.user.id)
        )
      )
      .limit(1),
    db
      .select({ id: projectBrochures.id })
      .from(projectBrochures)
      .where(
        and(
          eq(projectBrochures.projectId, projectId),
          eq(projectBrochures.ownerId, session.user.id)
        )
      )
      .limit(1),
  ]);

  const shouldInheritContact =
    !existingShare &&
    (parsed.data.salesName === undefined ||
      parsed.data.whatsappNumber === undefined);
  const inheritedDraft = shouldInheritContact
    ? await getUserProjectShareDraft(
        projectId,
        session.user.id,
        session.user.name ?? null
      )
    : null;
  const fallbackDraftShare =
    inheritedDraft && inheritedDraft.status === "ok"
      ? inheritedDraft.share
      : null;

  const cleanSalesName =
    parsed.data.salesName !== undefined
      ? parsed.data.salesName?.trim() || null
      : existingShare?.salesName ??
        fallbackDraftShare?.salesName ??
        session.user.name?.trim() ??
        null;
  const cleanWhatsapp =
    parsed.data.whatsappNumber !== undefined
      ? parsed.data.whatsappNumber?.trim() || null
      : existingShare?.whatsappNumber ?? fallbackDraftShare?.whatsappNumber ?? null;
  const nextHideMaps =
    parsed.data.hideMaps !== undefined
      ? parsed.data.hideMaps
      : existingShare?.hideMaps ?? null;
  const nextLayoutId =
    parsed.data.layoutId ??
    normalizePublicLayoutId(
      existingShare?.layoutId ??
        fallbackDraftShare?.layoutId ??
        DEFAULT_PUBLIC_LAYOUT_ID
    );

  const [saved] = await db
    .insert(publicProjectShares)
    .values({
      projectId,
      ownerId: session.user.id,
      layoutId: nextLayoutId,
      salesName: cleanSalesName,
      whatsappNumber: cleanWhatsapp,
      hideMaps: nextHideMaps,
    })
    .onConflictDoUpdate({
      target: [publicProjectShares.projectId, publicProjectShares.ownerId],
      set: {
        layoutId: nextLayoutId,
        salesName: cleanSalesName,
        whatsappNumber: cleanWhatsapp,
        hideMaps: nextHideMaps,
        updatedAt: new Date(),
      },
    })
    .returning({
      id: publicProjectShares.id,
      layoutId: publicProjectShares.layoutId,
      salesName: publicProjectShares.salesName,
      whatsappNumber: publicProjectShares.whatsappNumber,
      hideMaps: publicProjectShares.hideMaps,
    });

  return NextResponse.json(
    {
      share: {
        shareId: saved?.id ?? null,
        layoutId: normalizePublicLayoutId(saved?.layoutId ?? nextLayoutId),
        salesName: saved?.salesName ?? cleanSalesName,
        whatsappNumber: saved?.whatsappNumber ?? cleanWhatsapp,
        hideMaps:
          saved?.hideMaps !== undefined ? saved.hideMaps : nextHideMaps,
        projectHideMaps: Boolean(existingProject.hideMaps),
        brochureId: brochureRow?.id ?? null,
      },
      currentUserName: session.user.name ?? null,
    },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}
