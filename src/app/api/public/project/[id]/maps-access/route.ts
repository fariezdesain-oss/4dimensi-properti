import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { projects, publicProjectShares } from "@/db/schema";
import { validateUuid } from "@/lib/api-utils";
import { resolvePublicMapsState } from "@/lib/public-project";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, must-revalidate",
} as const;

/**
 * Mengecek izin akses Google Maps secara langsung dari database setiap kali
 * tombol Maps diklik oleh klien, sehingga toggle Buka/Tutup Maps berlaku
 * seketika tanpa klien perlu me-refresh halaman.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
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
      projectId: publicProjectShares.projectId,
      hideMaps: publicProjectShares.hideMaps,
      isActive: publicProjectShares.isActive,
    })
    .from(publicProjectShares)
    .where(eq(publicProjectShares.id, targetId))
    .limit(1);

  if (shareRow && shareRow.isActive === false) {
    return NextResponse.json(
      { allowed: false, mapsUrl: null, mapsHidden: true, inactive: true },
      { headers: NO_STORE_HEADERS }
    );
  }

  const projectId = shareRow?.projectId ?? targetId;

  const [projectRow] = await db
    .select({
      id: projects.id,
      mapsUrl: projects.mapsUrl,
      hideMaps: projects.hideMaps,
    })
    .from(projects)
    .where(eq(projects.id, projectId))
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
    shareHideMaps: shareRow?.hideMaps ?? null,
    forceHideMaps,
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
