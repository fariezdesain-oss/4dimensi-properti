import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { projects, publicCatalogShares } from "@/db/schema";
import { validateUuid } from "@/lib/api-utils";
import {
  createAndPushNotifications,
  shouldNotifyMapsRequest,
} from "@/lib/notifications";
import { resolvePublicMapsState } from "@/lib/public-project";
import {
  checkPublicRateLimit,
  isCrossSitePostBlocked,
} from "@/lib/public-rate-limit";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, must-revalidate",
} as const;

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; projectId: string }> }
) {
  if (isCrossSitePostBlocked(request)) {
    return NextResponse.json(
      { error: "Permintaan lintas situs ditolak." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const rl = checkPublicRateLimit(request, {
    bucket: "public_catalog_maps_request",
    limit: 10,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan lokasi. Silakan coba lagi sebentar." },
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
      ownerId: publicCatalogShares.ownerId,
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
      name: projects.name,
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

  if (!mapsState.mapsHidden) {
    return NextResponse.json(
      { ok: true, notified: false },
      { headers: NO_STORE_HEADERS }
    );
  }

  if (!shouldNotifyMapsRequest(`catalog:${catalogRow.id}:${projectRow.id}`)) {
    return NextResponse.json(
      { ok: true, notified: false, throttled: true },
      { headers: NO_STORE_HEADERS }
    );
  }

  await createAndPushNotifications([
    {
      type: "maps_request",
      projectId: projectRow.id,
      unitListingId: null,
      actorId: null,
      targetUserId: catalogRow.ownerId,
      projectName: projectRow.name,
      message: `Klien membuka tombol lokasi Google Maps dari katalog publik ${projectRow.name}. Segera hubungi/kirimkan lokasi ke klien.`,
    },
  ]);

  return NextResponse.json(
    { ok: true, notified: true },
    { headers: NO_STORE_HEADERS }
  );
}
