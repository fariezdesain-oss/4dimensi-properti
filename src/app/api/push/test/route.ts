import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { requireApiSession } from "@/lib/session";
import { isWebPushConfigured, sendWebPushToUser } from "@/lib/web-push";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  if (!isWebPushConfigured()) {
    return NextResponse.json(
      {
        error:
          "Web Push belum dikonfigurasi. Pastikan VAPID_PUBLIC_KEY dan VAPID_PRIVATE_KEY terisi.",
      },
      { status: 503 }
    );
  }

  const userSubs = await db
    .select({ id: pushSubscriptions.id })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, session.user.id));

  if (userSubs.length === 0) {
    return NextResponse.json(
      {
        error:
          "Perangkat ini belum terdaftar. Klik Aktifkan Notif HP terlebih dahulu lalu coba lagi.",
      },
      { status: 400 }
    );
  }

  const result = await sendWebPushToUser(session.user.id, {
    title: "Tes Notifikasi 4Dimensi Properti",
    body: "Notifikasi latar belakang HP aktif dan siap menerima pembaruan tim.",
    url: "/notifikasi",
    tag: "dp-push-test",
    type: "unit_booked",
  });

  if (result.sent === 0) {
    return NextResponse.json(
      {
        error:
          "Gagal mengirim tes push ke perangkat terdaftar. Coba nonaktifkan lalu aktifkan ulang Notif HP.",
        ...result,
      },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    ...result,
  });
}
