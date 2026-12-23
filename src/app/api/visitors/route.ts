import { NextResponse } from "next/server";
import type { PublicLinkType } from "@/db/schema";
import { getOwnerVisitorReport } from "@/lib/public-visits";
import { requireApiSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, must-revalidate",
  Vary: "Cookie",
} as const;

export async function GET(request: Request) {
  const { session, errorResponse } = await requireApiSession(request.headers);
  if (errorResponse || !session) return errorResponse;

  const url = new URL(request.url);
  const rawType = url.searchParams.get("type");
  const type: "all" | PublicLinkType =
    rawType === "catalog" || rawType === "project" ? rawType : "all";
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const targetKey = url.searchParams.get("targetKey");
  const rawLimit = Number(url.searchParams.get("limit") ?? "100");
  const limit = Number.isFinite(rawLimit) ? rawLimit : 100;

  try {
    const report = await getOwnerVisitorReport({
      ownerId: session.user.id,
      type,
      from,
      to,
      targetKey,
      limit,
    });

    return NextResponse.json(report, { headers: PRIVATE_NO_STORE_HEADERS });
  } catch (err) {
    console.error("[api/visitors] Gagal memuat data pengunjung:", err);
    return NextResponse.json(
      { error: "Gagal memuat data pengunjung link publik." },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
}
