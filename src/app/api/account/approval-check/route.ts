import { eq, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { user } from "@/db/schema";
import {
  PRIMARY_ADMIN_EMAIL,
  resolveEffectiveApprovalStatus,
} from "@/lib/admin-auth";
import { auth } from "@/lib/auth";
import {
  createAndPushNotifications,
  shouldNotifyMapsRequest,
} from "@/lib/notifications";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, must-revalidate",
} as const;

export async function GET(request: Request) {
  let session: Awaited<ReturnType<typeof auth.api.getSession>> = null;
  try {
    session = await auth.api.getSession({ headers: request.headers });
  } catch {
    session = null;
  }

  if (!session) {
    return NextResponse.json(
      { error: "Sesi tidak ditemukan. Silakan masuk terlebih dahulu." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const [account] = await db
    .select({
      id: user.id,
      email: user.email,
      approvalStatus: user.approvalStatus,
    })
    .from(user)
    .where(eq(user.id, session.user.id))
    .limit(1);

  if (!account) {
    return NextResponse.json(
      { error: "Akun pengguna tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  const status = resolveEffectiveApprovalStatus(account);
  return NextResponse.json(
    { approved: status === "approved", status },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: Request) {
  let session: Awaited<ReturnType<typeof auth.api.getSession>> = null;
  try {
    session = await auth.api.getSession({ headers: request.headers });
  } catch {
    session = null;
  }

  if (!session) {
    return NextResponse.json(
      { error: "Sesi tidak ditemukan. Silakan masuk terlebih dahulu." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const [account] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      approvalStatus: user.approvalStatus,
    })
    .from(user)
    .where(eq(user.id, session.user.id))
    .limit(1);

  if (!account) {
    return NextResponse.json(
      { error: "Akun pengguna tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  const status = resolveEffectiveApprovalStatus(account);
  if (status === "approved") {
    return NextResponse.json(
      { approved: true, status: "approved", notified: false, throttled: false },
      { headers: NO_STORE_HEADERS }
    );
  }

  if (!shouldNotifyMapsRequest(`account_check:${account.id}`)) {
    return NextResponse.json(
      { approved: false, status, notified: false, throttled: true },
      { headers: NO_STORE_HEADERS }
    );
  }

  const adminRows = await db
    .select({ id: user.id })
    .from(user)
    .where(
      or(
        eq(user.role, "admin"),
        eq(sql`lower(${user.email})`, PRIMARY_ADMIN_EMAIL)
      )
    );

  const targetAdminIds = Array.from(new Set(adminRows.map((row) => row.id)));
  const message =
    status === "disabled"
      ? `Permintaan aktivasi kembali: ${account.name} (${account.email}) menekan Periksa Status dan meminta akses akunnya diaktifkan kembali.`
      : status === "rejected"
        ? `Permintaan peninjauan ulang: ${account.name} (${account.email}) meminta peninjauan ulang persetujuan akun.`
        : `Pengingat persetujuan akun: ${account.name} (${account.email}) menunggu persetujuan Admin.`;

  if (targetAdminIds.length > 0) {
    await createAndPushNotifications(
      targetAdminIds.map((adminId) => ({
        type: "account_pending",
        projectId: null,
        unitListingId: null,
        actorId: null,
        targetUserId: adminId,
        message,
      }))
    );
  }

  return NextResponse.json(
    {
      approved: false,
      status,
      notified: targetAdminIds.length > 0,
      throttled: false,
    },
    { headers: NO_STORE_HEADERS }
  );
}
