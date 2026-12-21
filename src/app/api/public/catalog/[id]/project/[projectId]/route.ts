import { NextResponse } from "next/server";
import { getPublicCatalogProjectDetail } from "@/lib/public-project";
import { checkPublicRateLimit } from "@/lib/public-rate-limit";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, must-revalidate",
} as const;

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; projectId: string }> }
) {
  const rl = checkPublicRateLimit(request, {
    bucket: "public_catalog_project_get",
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

  const { id, projectId } = await context.params;
  const result = await getPublicCatalogProjectDetail(id, projectId);

  if (result.status === "invalid_id") {
    return NextResponse.json(
      { error: "Tautan detail katalog perumahan tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (result.status !== "ok") {
    return NextResponse.json(
      {
        error:
          "Halaman detail perumahan ini tidak ditemukan atau tautan katalog sudah dinonaktifkan.",
      },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { project: result.project },
    { headers: NO_STORE_HEADERS }
  );
}
