import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { projects, publicProjectShares } from "@/db/schema";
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
  context: { params: Promise<{ id: string }> }
) {
  if (isCrossSitePostBlocked(request)) {
    return NextResponse.json(
      { error: "Permintaan lintas situs ditolak." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const rl = checkPublicRateLimit(request, {
    bucket: "public_maps_request",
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

  const { id } = await context.params;
  const targetId = validateUuid(id);
  if (!targetId) {
    return NextResponse.json(
      { error: "Tautan perumahan tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  const { searchParams } = new URL(request.url);
  const rawFromCatalog = searchParams.get("fromCatalog");
  const forceHideMaps = Boolean(
    rawFromCatalog && validateUuid(rawFromCatalog)
  );

  const [shareRow] = await db
    .select({
      id: publicProjectShares.id,
      projectId: publicProjectShares.projectId,
      ownerId: publicProjectShares.ownerId,
      hideMaps: publicProjectShares.hideMaps,
      isActive: publicProjectShares.isActive,
    })
    .from(publicProjectShares)
    .where(eq(publicProjectShares.id, targetId))
    .limit(1);

  if (!shareRow) {
    return NextResponse.json(
      { error: "Tautan detail perumahan tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (shareRow.isActive === false) {
    return NextResponse.json(
      {
        error:
          "Tautan detail perumahan ini sedang dinonaktifkan oleh sales.",
      },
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
    .where(eq(projects.id, shareRow.projectId))
    .limit(1);

  if (!projectRow) {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  const mapsState = resolvePublicMapsState({
    rawMapsUrl: projectRow.mapsUrl,
    projectHideMaps: Boolean(projectRow.hideMaps),
    shareHideMaps: shareRow.hideMaps ?? null,
    forceHideMaps,
  });

  if (!mapsState.mapsHidden) {
    return NextResponse.json(
      { ok: true, notified: false },
      { headers: NO_STORE_HEADERS }
    );
  }

  const throttleKey = `share:${shareRow.id}`;
  if (!shouldNotifyMapsRequest(throttleKey)) {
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
      targetUserId: shareRow.ownerId,
      projectName: projectRow.name,
      message: `Klien membuka tombol lokasi Google Maps pada tampilan publik ${projectRow.name}. Segera hubungi/kirimkan lokasi ke klien.`,
    },
  ]);

  return NextResponse.json(
    { ok: true, notified: true },
    { headers: NO_STORE_HEADERS }
  );
}
