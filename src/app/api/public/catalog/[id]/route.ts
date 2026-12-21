import { NextResponse } from "next/server";
import { getPublicCatalogById } from "@/lib/public-catalog";
import { checkPublicRateLimit } from "@/lib/public-rate-limit";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, must-revalidate",
} as const;

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const rl = checkPublicRateLimit(request, {
    bucket: "public_catalog_get",
    limit: 60,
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

  const { id } = await context.params;
  const result = await getPublicCatalogById(id);

  if (result.status === "invalid_id") {
    return NextResponse.json(
      { error: "Tautan katalog perumahan tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (result.status === "not_found") {
    return NextResponse.json(
      { error: "Katalog publik tidak ditemukan atau belum dibagikan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { catalog: result.catalog },
    { headers: NO_STORE_HEADERS }
  );
}
