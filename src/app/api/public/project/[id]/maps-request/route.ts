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
  _request: Request,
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

  const [shareRow] = await db
    .select({
      projectId: publicProjectShares.projectId,
      hideMaps: publicProjectShares.hideMaps,
    })
    .from(publicProjectShares)
    .where(eq(publicProjectShares.id, targetId))
    .limit(1);

  const projectId = shareRow?.projectId ?? targetId;

  const [projectRow] = await db
    .select({
      id: projects.id,
      name: projects.name,
      mapsUrl: projects.mapsUrl,
      hideMaps: projects.hideMaps,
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
  });

  if (!mapsState.mapsHidden) {
    return NextResponse.json({ ok: true, notified: false });
  }

  if (!shouldNotifyMapsRequest(`public:${projectRow.id}`)) {
    return NextResponse.json({ ok: true, notified: false, throttled: true });
  }

  await createAndPushNotifications([
    {
      type: "maps_request",
      projectId: projectRow.id,
      unitListingId: null,
      actorId: null,
      projectName: projectRow.name,
      message: `Klien membuka tombol lokasi Google Maps pada tampilan publik ${projectRow.name}. Segera hubungi/kirimkan lokasi ke klien.`,
    },
  ]);

  return NextResponse.json({ ok: true, notified: true });
}

