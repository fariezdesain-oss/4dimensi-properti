import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { user } from "@/db/schema";
import {
  isAdminEmail,
  resolveEffectiveApprovalStatus,
} from "@/lib/admin-auth";
import {
  createAdminPasswordResetLink,
  resolveAppOrigin,
} from "@/lib/password-reset";
import { requireAdminApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, must-revalidate",
} as const;

export async function POST(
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
      phone: user.phone,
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
          "Gunakan halaman Lupa Password untuk mereset akun Anda sendiri atau Admin Utama.",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const callerIsPrimaryAdmin = isAdminEmail(session.user.email);
  if (targetUser.role === "admin" && !callerIsPrimaryAdmin) {
    return NextResponse.json(
      {
        error:
          "Hanya Admin Utama yang dapat membuat tautan reset untuk akun Admin lain.",
      },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  if (resolveEffectiveApprovalStatus(targetUser) !== "approved") {
    return NextResponse.json(
      {
        error:
          "Hanya akun berstatus Aktif yang dapat dibuatkan tautan reset password.",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const origin = resolveAppOrigin(request);
  const { resetUrl, expiresAt } = await createAdminPasswordResetLink({
    userId: targetUser.id,
    origin,
  });

  return NextResponse.json(
    {
      resetUrl,
      expiresAt: expiresAt.toISOString(),
      user: {
        id: targetUser.id,
        name: targetUser.name,
        email: targetUser.email,
        phone: targetUser.phone,
      },
    },
    { headers: NO_STORE_HEADERS }
  );
}
