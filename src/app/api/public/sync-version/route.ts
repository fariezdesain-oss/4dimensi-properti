import { NextResponse } from "next/server";
import { checkPublicRateLimit } from "@/lib/public-rate-limit";
import { getPublicSyncVersion } from "@/lib/realtime-bus";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, must-revalidate",
} as const;

export async function GET(request: Request) {
  const rl = checkPublicRateLimit(request, {
    bucket: "public_sync_version",
    limit: 120,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan. Silakan coba lagi sebentar." },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(rl.retryAfterSec),
        },
      }
    );
  }

  const version = await getPublicSyncVersion();
  return NextResponse.json({ version }, { headers: NO_STORE_HEADERS });
}
