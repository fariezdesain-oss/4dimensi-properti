import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import {
  appSettings,
  mcpConnections,
  pushSubscriptions,
  session as sessionTable,
  user,
} from "@/db/schema";
import {
  isAdminEmail,
  resolveEffectiveApprovalStatus,
  USER_APPROVAL_STATUSES,
} from "@/lib/admin-auth";
import {
  deleteCloudinaryAsset,
  extractOwnedCloudinaryPublicId,
  getUserWatermarkCloudinaryFolder,
} from "@/lib/cloudinary";
import { requireAdminApiSession } from "@/lib/session";
import {
  getUserWatermarkSettingKey,
  parseStoredWatermarkConfig,
} from "@/lib/watermark-config";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, must-revalidate",
} as const;

const patchUserSchema = z
  .object({
    approvalStatus: z.enum(USER_APPROVAL_STATUSES).optional(),
    role: z.enum(["admin", "sales"]).optional(),
  })
  .refine(
    (data) => data.approvalStatus !== undefined || data.role !== undefined,
    { message: "Harus menyertakan status atau peran akun." }
  );

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireAdminApiSession(
    request.headers
  );
  if (errorResponse || !session) {
    return errorResponse;
  }

  const { id } = await context.params;
  const targetUserId = id?.trim();
  if (!targetUserId) {
    return NextResponse.json(
      { error: "ID akun tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = patchUserSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Perubahan status atau peran akun tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const [targetUser] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      approvalStatus: user.approvalStatus,
    })
    .from(user)
    .where(eq(user.id, targetUserId))
    .limit(1);

  if (!targetUser) {
    return NextResponse.json(
      { error: "Akun pengguna tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (targetUser.id === session.user.id || isAdminEmail(targetUser.email)) {
    return NextResponse.json(
      {
        error:
          "Status atau peran akun Admin utama dan akun Anda sendiri tidak dapat diubah.",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const callerIsPrimaryAdmin = isAdminEmail(session.user.email);
  const currentEffectiveStatus = resolveEffectiveApprovalStatus(targetUser);
  const nextStatus = parsed.data.approvalStatus;
  let nextRole = parsed.data.role;

  if (nextRole !== undefined && !callerIsPrimaryAdmin) {
    return NextResponse.json(
      { error: "Hanya Admin Utama yang dapat mengubah peran Admin." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  if (targetUser.role === "admin" && nextStatus !== undefined && nextStatus !== "approved") {
    if (!callerIsPrimaryAdmin) {
      return NextResponse.json(
        {
          error:
            "Hanya Admin Utama yang dapat menonaktifkan, menolak, atau mengubah status akun Admin lain.",
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
    // Menurunkan co-admin otomatis saat dinonaktifkan/ditolak/dipending
    nextRole = "sales";
  }

  if (nextRole === "admin") {
    const resultingStatus = nextStatus ?? currentEffectiveStatus;
    if (resultingStatus !== "approved") {
      return NextResponse.json(
        { error: "Hanya akun berstatus Aktif yang dapat dijadikan Admin." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
  }

  const updateFields: Partial<{ approvalStatus: string; role: string }> = {};
  if (nextStatus !== undefined) updateFields.approvalStatus = nextStatus;
  if (nextRole !== undefined) updateFields.role = nextRole;

  const [updated] = await db
    .update(user)
    .set(updateFields)
    .where(eq(user.id, targetUser.id))
    .returning({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      approvalStatus: user.approvalStatus,
    });

  if (
    nextStatus === "disabled" ||
    nextStatus === "rejected" ||
    nextStatus === "pending"
  ) {
    await db
      .delete(sessionTable)
      .where(eq(sessionTable.userId, targetUser.id));
    await db
      .update(mcpConnections)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(mcpConnections.userId, targetUser.id),
          isNull(mcpConnections.revokedAt)
        )
      );
    await db
      .delete(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, targetUser.id));
  }

  return NextResponse.json(
    { user: updated },
    { headers: NO_STORE_HEADERS }
  );
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { session, errorResponse } = await requireAdminApiSession(
    request.headers
  );
  if (errorResponse || !session) {
    return errorResponse;
  }

  const { id } = await context.params;
  const targetUserId = id?.trim();
  if (!targetUserId) {
    return NextResponse.json(
      { error: "ID akun tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const [targetUser] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      approvalStatus: user.approvalStatus,
    })
    .from(user)
    .where(eq(user.id, targetUserId))
    .limit(1);

  if (!targetUser) {
    return NextResponse.json(
      { error: "Akun pengguna tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (targetUser.id === session.user.id || isAdminEmail(targetUser.email)) {
    return NextResponse.json(
      {
        error:
          "Akun Admin utama dan akun Anda sendiri tidak dapat dihapus permanen.",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const callerIsPrimaryAdmin = isAdminEmail(session.user.email);
  if (targetUser.role === "admin" && !callerIsPrimaryAdmin) {
    return NextResponse.json(
      { error: "Hanya Admin Utama yang dapat menghapus akun Admin lain." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const effectiveStatus = resolveEffectiveApprovalStatus(targetUser);
  if (effectiveStatus !== "disabled" && effectiveStatus !== "rejected") {
    return NextResponse.json(
      {
        error:
          "Nonaktifkan akun terlebih dahulu sebelum menghapus secara permanen.",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const watermarkSettingKey = getUserWatermarkSettingKey(targetUser.id);
  const ownedWatermarkFolder = getUserWatermarkCloudinaryFolder(targetUser.id);
  const [watermarkRow] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, watermarkSettingKey))
    .limit(1);

  await db
    .delete(appSettings)
    .where(eq(appSettings.key, watermarkSettingKey));

  await db.delete(user).where(eq(user.id, targetUser.id));

  if (watermarkRow?.value) {
    const wmConfig = parseStoredWatermarkConfig(watermarkRow.value);
    const ownedLogoPublicId =
      extractOwnedCloudinaryPublicId(wmConfig.logoUrl, ownedWatermarkFolder) ??
      (wmConfig.logoPublicId?.startsWith(`${ownedWatermarkFolder}/`)
        ? wmConfig.logoPublicId
        : null);
    if (
      ownedLogoPublicId &&
      ownedLogoPublicId.startsWith(`${ownedWatermarkFolder}/`)
    ) {
      await deleteCloudinaryAsset(ownedLogoPublicId).catch(() => false);
    }
  }

  return NextResponse.json(
    { ok: true, deletedId: targetUser.id },
    { headers: NO_STORE_HEADERS }
  );
}
