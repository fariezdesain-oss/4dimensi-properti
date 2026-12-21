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

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const targetId = validateUuid(id);
  if (!targetId) {
    return NextResponse.json(
      { error: "Tautan perumahan tidak valid." },
      { status: 400 }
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

  if (shareRow && shareRow.isActive === false) {
    return NextResponse.json(
      {
        error:
          "Tautan detail perumahan ini sedang dinonaktifkan oleh sales.",
      },
      { status: 404 }
    );
  }

  const projectId = shareRow?.projectId ?? targetId;

  const [projectRow] = await db
    .select({
      id: projects.id,
      name: projects.name,
      mapsUrl: projects.mapsUrl,
      hideMaps: projects.hideMaps,
      createdBy: projects.createdBy,
    })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!projectRow) {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404 }
    );
  }

  const mapsState = resolvePublicMapsState({
    rawMapsUrl: projectRow.mapsUrl,
    projectHideMaps: Boolean(projectRow.hideMaps),
    shareHideMaps: shareRow?.hideMaps ?? null,
    forceHideMaps,
  });

  if (!mapsState.mapsHidden) {
    return NextResponse.json({ ok: true, notified: false });
  }

  const throttleKey = shareRow
    ? `share:${shareRow.id}`
    : `public:${projectRow.id}`;
  if (!shouldNotifyMapsRequest(throttleKey)) {
    return NextResponse.json({ ok: true, notified: false, throttled: true });
  }

  const targetUserId = shareRow?.ownerId ?? projectRow.createdBy ?? null;

  await createAndPushNotifications([
    {
      type: "maps_request",
      projectId: projectRow.id,
      unitListingId: null,
      actorId: null,
      targetUserId,
      projectName: projectRow.name,
      message: `Klien membuka tombol lokasi Google Maps pada tampilan publik ${projectRow.name}. Segera hubungi/kirimkan lokasi ke klien.`,
    },
  ]);

  return NextResponse.json({ ok: true, notified: true });
}

