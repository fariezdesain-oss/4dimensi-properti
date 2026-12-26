import { NextResponse } from "next/server";
import { validateUuid } from "@/lib/api-utils";
import { getPublicBrochureById } from "@/lib/public-brochure";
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
    bucket: "public_brochure_get",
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
  const { searchParams } = new URL(request.url);
  const rawFromCatalog = searchParams.get("fromCatalog");
  const rawFromShare = searchParams.get("fromShare");
  const fromCatalogId =
    rawFromCatalog && validateUuid(rawFromCatalog) ? rawFromCatalog : null;
  const fromShareId =
    rawFromShare && validateUuid(rawFromShare) ? rawFromShare : null;
  if ((rawFromCatalog && !fromCatalogId) || (rawFromShare && !fromShareId)) {
    return NextResponse.json(
      { error: "Brosur perumahan sedang dinonaktifkan oleh sales." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }
  const forceHideMaps = Boolean(fromCatalogId);
  const result = await getPublicBrochureById(id, {
    forceHideMaps,
    fromShareId,
    fromCatalogId,
  });

  if (result.status === "invalid_id") {
    return NextResponse.json(
      { error: "ID brosur perumahan tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (result.status === "disabled") {
    return NextResponse.json(
      { error: "Brosur perumahan sedang dinonaktifkan oleh sales." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (result.status === "not_found") {
    return NextResponse.json(
      { error: "Brosur perumahan tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { project: result.project },
    { headers: NO_STORE_HEADERS }
  );
}
