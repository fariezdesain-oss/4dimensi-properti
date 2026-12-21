import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { projects, publicCatalogShares } from "@/db/schema";
import { validateUuid } from "@/lib/api-utils";
import {
  createAndPushNotifications,
  shouldNotifyMapsRequest,
} from "@/lib/notifications";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string; projectId: string }> }
) {
  const { id, projectId } = await context.params;
  const catalogId = validateUuid(id);
  const validProjectId = validateUuid(projectId);
  if (!catalogId || !validProjectId) {
    return NextResponse.json(
      { error: "Tautan detail katalog perumahan tidak valid." },
      { status: 400 }
    );
  }

  const [catalogRow] = await db
    .select({
      id: publicCatalogShares.id,
      ownerId: publicCatalogShares.ownerId,
      selectedProjectIds: publicCatalogShares.selectedProjectIds,
    })
    .from(publicCatalogShares)
    .where(eq(publicCatalogShares.id, catalogId))
    .limit(1);

  if (!catalogRow) {
    return NextResponse.json(
      { error: "Tautan katalog publik tidak ditemukan." },
      { status: 404 }
    );
  }

  const selectedIds = Array.isArray(catalogRow.selectedProjectIds)
    ? catalogRow.selectedProjectIds
    : [];
  if (!selectedIds.includes(validProjectId)) {
    return NextResponse.json(
      { error: "Perumahan tidak terdaftar pada katalog publik ini." },
      { status: 404 }
    );
  }

  const [projectRow] = await db
    .select({
      id: projects.id,
      name: projects.name,
      mapsUrl: projects.mapsUrl,
    })
    .from(projects)
    .where(eq(projects.id, validProjectId))
    .limit(1);

  if (!projectRow) {
    return NextResponse.json(
      { error: "Perumahan tidak ditemukan." },
      { status: 404 }
    );
  }

  if (!projectRow.mapsUrl?.trim()) {
    return NextResponse.json({ ok: true, notified: false });
  }

  if (!shouldNotifyMapsRequest(`catalog:${catalogRow.id}:${projectRow.id}`)) {
    return NextResponse.json({ ok: true, notified: false, throttled: true });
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

  return NextResponse.json({ ok: true, notified: true });
}
