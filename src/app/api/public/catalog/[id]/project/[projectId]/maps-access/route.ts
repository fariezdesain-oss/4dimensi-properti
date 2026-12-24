import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { projects, publicCatalogShares } from "@/db/schema";
import { validateUuid } from "@/lib/api-utils";
import { resolvePublicMapsState } from "@/lib/public-project";
import { checkPublicRateLimit } from "@/lib/public-rate-limit";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, must-revalidate",
} as const;

/**
 * Mengecek izin akses Google Maps secara langsung dari database untuk detail
 * perumahan yang terikat pada suatu link katalog publik, sehingga perubahan
 * Buka/Kunci Maps pada katalog berlaku seketika tanpa klien refresh halaman.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; projectId: string }> }
) {
  const rl = checkPublicRateLimit(request, {
    bucket: "public_catalog_maps_access",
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
  const catalogId = validateUuid(id);
  const validProjectId = validateUuid(projectId);
  if (!catalogId || !validProjectId) {
    return NextResponse.json(
      { error: "Tautan detail katalog perumahan tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const [catalogRow] = await db
    .select({
      id: publicCatalogShares.id,
      selectedProjectIds: publicCatalogShares.selectedProjectIds,
      hideMaps: publicCatalogShares.hideMaps,
    })
    .from(publicCatalogShares)
    .where(eq(publicCatalogShares.id, catalogId))
    .limit(1);

  if (!catalogRow) {
    return NextResponse.json(
      { error: "Tautan katalog publik tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  const selectedIds = Array.isArray(catalogRow.selectedProjectIds)
    ? catalogRow.selectedProjectIds
    : [];
  if (!selectedIds.includes(validProjectId)) {
    return NextResponse.json(
      { error: "Perumahan tidak terdaftar pada katalog publik ini." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  const [projectRow] = await db
    .select({
      id: projects.id,
      mapsUrl: projects.mapsUrl,
      hideMaps: projects.hideMaps,
    })
    .from(projects)
    .where(eq(projects.id, validProjectId))
    .limit(1);

  if (!projectRow) {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  const effectiveHideMaps = catalogRow.hideMaps !== false;
  const mapsState = resolvePublicMapsState({
    rawMapsUrl: projectRow.mapsUrl,
    projectHideMaps: Boolean(projectRow.hideMaps),
    shareHideMaps: effectiveHideMaps,
    forceHideMaps: effectiveHideMaps,
  });

  if (mapsState.mapsUrl) {
    return NextResponse.json(
      { allowed: true, mapsUrl: mapsState.mapsUrl, mapsHidden: false },
      { headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    { allowed: false, mapsUrl: null, mapsHidden: mapsState.mapsHidden },
    { headers: NO_STORE_HEADERS }
  );
}
