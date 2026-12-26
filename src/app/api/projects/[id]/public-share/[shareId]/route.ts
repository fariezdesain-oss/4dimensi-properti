import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { publicProjectShares } from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import type { UserProjectShareItem } from "@/lib/public-project";
import {
  normalizePublicLayoutId,
  PUBLIC_PROJECT_LAYOUT_IDS,
} from "@/lib/public-project-layouts";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, must-revalidate",
  Vary: "Cookie",
} as const;

const patchShareSchema = z
  .object({
    label: z
      .string()
      .trim()
      .max(100, "Nama link maksimal 100 karakter.")
      .nullable()
      .optional(),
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
    showBrochure: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.label !== undefined ||
      data.layoutId !== undefined ||
      data.salesName !== undefined ||
      data.whatsappNumber !== undefined ||
      data.hideMaps !== undefined ||
      data.showBrochure !== undefined ||
      data.isActive !== undefined,
    { message: "Tidak ada perubahan yang dikirim." }
  );

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; shareId: string }> }
) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const { id, shareId: rawShareId } = await context.params;
  const projectId = validateUuid(id);
  const shareId = validateUuid(rawShareId);
  if (!projectId || !shareId) {
    return NextResponse.json(
      { error: "ID perumahan atau tautan tidak valid." },
      { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = patchShareSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const updateSet: Partial<typeof publicProjectShares.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (parsed.data.label !== undefined) {
    updateSet.label = parsed.data.label?.trim() || null;
  }
  if (parsed.data.layoutId !== undefined) {
    updateSet.layoutId = normalizePublicLayoutId(parsed.data.layoutId);
  }
  if (parsed.data.salesName !== undefined) {
    updateSet.salesName = parsed.data.salesName?.trim() || null;
  }
  if (parsed.data.whatsappNumber !== undefined) {
    updateSet.whatsappNumber = parsed.data.whatsappNumber?.trim() || null;
  }
  if (parsed.data.hideMaps !== undefined) {
    updateSet.hideMaps = parsed.data.hideMaps;
  }
  if (parsed.data.showBrochure !== undefined) {
    updateSet.showBrochure = parsed.data.showBrochure;
  }
  if (parsed.data.isActive !== undefined) {
    updateSet.isActive = parsed.data.isActive;
  }

  const [updated] = await db
    .update(publicProjectShares)
    .set(updateSet)
    .where(
      and(
        eq(publicProjectShares.id, shareId),
        eq(publicProjectShares.projectId, projectId),
        eq(publicProjectShares.ownerId, session.user.id)
      )
    )
    .returning({
      id: publicProjectShares.id,
      label: publicProjectShares.label,
      isActive: publicProjectShares.isActive,
      layoutId: publicProjectShares.layoutId,
      salesName: publicProjectShares.salesName,
      whatsappNumber: publicProjectShares.whatsappNumber,
      hideMaps: publicProjectShares.hideMaps,
      showBrochure: publicProjectShares.showBrochure,
      createdAt: publicProjectShares.createdAt,
      updatedAt: publicProjectShares.updatedAt,
    });

  if (!updated) {
    return NextResponse.json(
      { error: "Tautan detail publik tidak ditemukan." },
      { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  const displayName = updated.label?.trim() || "";
  await logActivity({
    entityType: "public_project",
    entityId: updated.id,
    action: "update",
    actorId: session.user.id,
    summary: `Memperbarui tautan detail publik${displayName ? ` "${displayName}"` : ""}${parsed.data.isActive !== undefined ? ` (status: ${updated.isActive ? "aktif" : "nonaktif"})` : ""}${parsed.data.showBrochure !== undefined ? ` (brosur: ${updated.showBrochure ? "aktif" : "nonaktif"})` : ""}.`,
  });

  const item: UserProjectShareItem = {
    shareId: updated.id,
    label: updated.label ?? null,
    layoutId: normalizePublicLayoutId(updated.layoutId),
    salesName: updated.salesName ?? null,
    whatsappNumber: updated.whatsappNumber ?? null,
    hideMaps: typeof updated.hideMaps === "boolean" ? updated.hideMaps : null,
    showBrochure: Boolean(updated.showBrochure),
    isActive: updated.isActive !== false,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  };

  return NextResponse.json(
    { share: item },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; shareId: string }> }
) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const { id, shareId: rawShareId } = await context.params;
  const projectId = validateUuid(id);
  const shareId = validateUuid(rawShareId);
  if (!projectId || !shareId) {
    return NextResponse.json(
      { error: "ID perumahan atau tautan tidak valid." },
      { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  const [deleted] = await db
    .delete(publicProjectShares)
    .where(
      and(
        eq(publicProjectShares.id, shareId),
        eq(publicProjectShares.projectId, projectId),
        eq(publicProjectShares.ownerId, session.user.id)
      )
    )
    .returning({
      id: publicProjectShares.id,
      label: publicProjectShares.label,
    });

  if (!deleted) {
    return NextResponse.json(
      { error: "Tautan detail publik tidak ditemukan." },
      { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  const displayName = deleted.label?.trim() || "";
  await logActivity({
    entityType: "public_project",
    entityId: deleted.id,
    action: "delete",
    actorId: session.user.id,
    summary: `Menghapus tautan detail publik${displayName ? ` "${displayName}"` : ""}.`,
  });

  return NextResponse.json(
    { ok: true, deletedId: deleted.id },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}
