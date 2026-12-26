import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import {
  projects,
  publicProjectShares,
  userProjectLayoutPreferences,
} from "@/db/schema";
import { logActivity } from "@/lib/activity";
import { parseJsonBody, validateUuid, zodErrorResponse } from "@/lib/api-utils";
import {
  listUserProjectShares,
  type UserProjectShareItem,
} from "@/lib/public-project";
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

const createShareSchema = z.object({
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
});

const upsertLayoutPrefSchema = z.object({
  layoutId: z.enum(PUBLIC_PROJECT_LAYOUT_IDS),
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

  const result = await listUserProjectShares(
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

  const latestShare = result.shares[0] ?? null;

  return NextResponse.json(
    {
      shares: result.shares,
      defaults: result.defaults,
      brochureFeatureEnabled: result.defaults.brochureFeatureEnabled,
      share: {
        shareId: latestShare?.shareId ?? null,
        layoutId: result.defaults.layoutId,
        salesName: result.defaults.salesName,
        whatsappNumber: result.defaults.whatsappNumber,
        hideMaps: latestShare?.hideMaps ?? null,
        projectHideMaps: result.defaults.projectHideMaps,
        brochureId: result.defaults.brochureId,
        brochureFeatureEnabled: result.defaults.brochureFeatureEnabled,
      },
      currentUserName: session.user.name ?? null,
    },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}

/**
 * Membuat link publik detail perumahan baru dengan UUID unik tanpa mengubah
 * link publik maupun preferensi gaya internal yang sudah ada.
 */
export async function POST(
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
      { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = createShareSchema.safeParse(body.data);
  if (!parsed.success) {
    return zodErrorResponse(parsed.error);
  }

  const draftResult = await listUserProjectShares(
    projectId,
    session.user.id,
    session.user.name ?? null
  );
  if (draftResult.status === "invalid_id") {
    return NextResponse.json(
      { error: "ID perumahan tidak valid." },
      { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
  if (draftResult.status === "not_found") {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  const label = parsed.data.label?.trim() || null;
  const layoutId = normalizePublicLayoutId(
    parsed.data.layoutId ?? draftResult.defaults.layoutId ?? DEFAULT_PUBLIC_LAYOUT_ID
  );
  const salesName =
    parsed.data.salesName !== undefined
      ? parsed.data.salesName?.trim() || draftResult.defaults.salesName || null
      : draftResult.defaults.salesName || session.user.name?.trim() || null;
  const whatsappNumber =
    parsed.data.whatsappNumber !== undefined
      ? parsed.data.whatsappNumber?.trim() || null
      : draftResult.defaults.whatsappNumber ?? null;
  // Default aman saat membuat link baru: Maps disembunyikan (pop-up sales)
  const hideMaps =
    parsed.data.hideMaps !== undefined && parsed.data.hideMaps !== null
      ? parsed.data.hideMaps
      : true;
  // Default aman saat membuat link baru: brosur nonaktif (Opsi 1B)
  const showBrochure = parsed.data.showBrochure === true;
  const isActive = parsed.data.isActive ?? true;

  const [created] = await db
    .insert(publicProjectShares)
    .values({
      projectId,
      ownerId: session.user.id,
      label,
      isActive,
      layoutId,
      salesName,
      whatsappNumber,
      hideMaps,
      showBrochure,
    })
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

  await logActivity({
    entityType: "public_project",
    entityId: created.id,
    action: "create",
    actorId: session.user.id,
    summary: `Membuat tautan detail publik baru${label ? ` "${label}"` : ""} (gaya ${layoutId}, maps ${hideMaps ? "terkunci" : "terbuka"}, brosur ${showBrochure ? "aktif" : "nonaktif"}).`,
  });

  const item: UserProjectShareItem = {
    shareId: created.id,
    label: created.label ?? null,
    layoutId: normalizePublicLayoutId(created.layoutId),
    salesName: created.salesName ?? null,
    whatsappNumber: created.whatsappNumber ?? null,
    hideMaps: typeof created.hideMaps === "boolean" ? created.hideMaps : null,
    showBrochure: Boolean(created.showBrochure),
    isActive: created.isActive !== false,
    createdAt: created.createdAt.toISOString(),
    updatedAt: created.updatedAt.toISOString(),
  };

  return NextResponse.json(
    {
      share: item,
      currentUserName: session.user.name ?? null,
    },
    { status: 201, headers: PRIVATE_NO_STORE_HEADERS }
  );
}

/**
 * Menyimpan preferensi gaya tampilan internal akun pada user_project_layout_preferences
 * tanpa mengubah gaya maupun pengaturan link publik yang sudah pernah dibuat.
 */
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
      { status: 400, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  const body = await parseJsonBody(request);
  if (!body.ok) return body.response;

  const parsed = upsertLayoutPrefSchema.safeParse(body.data);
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
      { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  const nextLayoutId = normalizePublicLayoutId(parsed.data.layoutId);

  await db
    .insert(userProjectLayoutPreferences)
    .values({
      projectId,
      ownerId: session.user.id,
      layoutId: nextLayoutId,
    })
    .onConflictDoUpdate({
      target: [
        userProjectLayoutPreferences.projectId,
        userProjectLayoutPreferences.ownerId,
      ],
      set: {
        layoutId: nextLayoutId,
        updatedAt: new Date(),
      },
    });

  return NextResponse.json(
    {
      preference: {
        projectId,
        layoutId: nextLayoutId,
      },
      share: {
        shareId: null,
        layoutId: nextLayoutId,
        projectHideMaps: Boolean(existingProject.hideMaps),
      },
      currentUserName: session.user.name ?? null,
    },
    { headers: PRIVATE_NO_STORE_HEADERS }
  );
}
